import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
	parseRemoteHead,
	pinSkillUrls,
	pinStubs,
	setDocumentationUrl,
} from './pin-agent-skills.mjs';

const sha = 'a'.repeat(40);
const nextSha = 'b'.repeat(40);

const stub = [
	'https://raw.githubusercontent.com/SugarCasino/agent-skills/main/skills/sugar-mcp/SKILL.md',
	'https://github.com/SugarCasino/agent-skills/tree/main/skills/sugar-mcp',
	'https://github.com/SugarCasino/ts-sdks/tree/main/packages/suifrens-display-system',
	'https://github.com/SugarCasino/ts-sdks/blob/main/packages/mcp/README.md',
].join('\n');

const documented = `${stub}\n- Documentation: https://github.com/SugarCasino/ts-sdks\n`;

describe('parseRemoteHead', () => {
	it('returns the HEAD commit from git ls-remote output', () => {
		assert.equal(parseRemoteHead(`${sha}\tHEAD\n`), sha);
	});

	for (const output of ['', 'fatal: repository not found\n', `${sha.slice(1)}\tHEAD\n`]) {
		it(`rejects unusable output ${JSON.stringify(output)}`, () => {
			assert.throws(() => parseRemoteHead(output), /Could not resolve the HEAD commit/u);
		});
	}
});

describe('pinSkillUrls', () => {
	it('pins raw and browse agent-skills URLs and leaves other repositories on main', () => {
		assert.equal(
			pinSkillUrls(stub, sha),
			[
				`https://raw.githubusercontent.com/SugarCasino/agent-skills/${sha}/skills/sugar-mcp/SKILL.md`,
				`https://github.com/SugarCasino/agent-skills/tree/${sha}/skills/sugar-mcp`,
				'https://github.com/SugarCasino/ts-sdks/tree/main/packages/suifrens-display-system',
				'https://github.com/SugarCasino/ts-sdks/blob/main/packages/mcp/README.md',
			].join('\n'),
		);
	});

	it('moves previously pinned URLs to the new commit', () => {
		assert.equal(pinSkillUrls(pinSkillUrls(stub, sha), nextSha), pinSkillUrls(stub, nextSha));
	});

	it('rejects an abbreviated commit', () => {
		assert.throws(() => pinSkillUrls(stub, sha.slice(0, 7)), /full agent-skills commit SHA/u);
	});

	it('rejects an agent-skills URL it cannot pin', () => {
		const source = `${stub}\nhttps://github.com/SugarCasino/agent-skills/blob/main/skills/sugar-mcp/SKILL.md`;
		assert.throws(() => pinSkillUrls(source, sha), /Unpinned SugarCasino\/agent-skills URL/u);
	});

	it('rejects a stub without agent-skills URLs', () => {
		assert.throws(() => pinSkillUrls('No links.', sha), /Missing SugarCasino\/agent-skills URLs/u);
	});
});

describe('setDocumentationUrl', () => {
	it('points the documentation line at the homepage', () => {
		assert.equal(
			setDocumentationUrl('- Documentation: https://example.com/old\n', 'https://sugar.win/docs/a'),
			'- Documentation: https://sugar.win/docs/a\n',
		);
	});

	it('rejects a missing line or a non-https homepage', () => {
		assert.throws(() => setDocumentationUrl('No links.', 'https://a.test'), /Documentation/u);
		assert.throws(() => setDocumentationUrl(documented, undefined), /https package homepage/u);
	});
});

describe('pinStubs', () => {
	it('rewrites every package SKILL.md stub', (t) => {
		const root = mkdtempSync(path.join(tmpdir(), 'pin-agent-skills-test-'));
		t.after(() => rmSync(root, { recursive: true, force: true }));
		const files = ['packages/a/skills/one/SKILL.md', 'packages/b/skills/two/SKILL.md'];
		for (const file of files) {
			mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
			writeFileSync(path.join(root, file), documented);
			const homepage = `https://sugar.win/docs/${file.split('/')[1]}`;
			writeFileSync(path.join(root, file, '../../../package.json'), JSON.stringify({ homepage }));
		}

		assert.deepEqual(pinStubs(root, sha).toSorted(), files);
		for (const file of files) {
			assert.equal(
				readFileSync(path.join(root, file), 'utf8'),
				setDocumentationUrl(
					pinSkillUrls(documented, sha),
					`https://sugar.win/docs/${file.split('/')[1]}`,
				),
			);
		}
	});

	it('fails when no stubs exist', (t) => {
		const root = mkdtempSync(path.join(tmpdir(), 'pin-agent-skills-test-'));
		t.after(() => rmSync(root, { recursive: true, force: true }));
		assert.throws(() => pinStubs(root, sha), /No SKILL\.md stubs/u);
	});
});
