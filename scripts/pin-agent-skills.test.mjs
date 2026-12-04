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
	function writeStubs(t, versions) {
		const root = mkdtempSync(path.join(tmpdir(), 'pin-agent-skills-test-'));
		t.after(() => rmSync(root, { recursive: true, force: true }));
		for (const [name, version] of Object.entries(versions)) {
			const file = path.join(root, `packages/${name}/skills/${name}/SKILL.md`);
			mkdirSync(path.dirname(file), { recursive: true });
			writeFileSync(file, documented);
			const homepage = `https://sugar.win/docs/${name}`;
			writeFileSync(
				path.join(file, '../../../package.json'),
				JSON.stringify({ homepage, version }),
			);
		}
		return root;
	}

	it('rewrites the stubs of bumped and new packages only', (t) => {
		const root = writeStubs(t, { bumped: '1.1.0', added: '0.1.0', unchanged: '2.0.0' });
		const committed = {
			'packages/bumped/package.json': '1.0.0',
			'packages/unchanged/package.json': '2.0.0',
		};
		const committedVersion = (manifest) => committed[manifest.split(path.sep).join('/')] ?? null;

		assert.deepEqual(pinStubs(root, sha, committedVersion).toSorted(), [
			path.join('packages/added/skills/added/SKILL.md'),
			path.join('packages/bumped/skills/bumped/SKILL.md'),
		]);
		for (const name of ['added', 'bumped']) {
			assert.equal(
				readFileSync(path.join(root, `packages/${name}/skills/${name}/SKILL.md`), 'utf8'),
				setDocumentationUrl(pinSkillUrls(documented, sha), `https://sugar.win/docs/${name}`),
			);
		}
		assert.equal(
			readFileSync(path.join(root, 'packages/unchanged/skills/unchanged/SKILL.md'), 'utf8'),
			documented,
		);
	});

	it('fails when no stubs exist', (t) => {
		const root = writeStubs(t, {});
		assert.throws(() => pinStubs(root, sha, () => null), /No SKILL\.md stubs/u);
	});
});
