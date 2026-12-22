import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { checkChangesets } from './check-pr-changesets.mjs';

const sdk = '@sugarcasino/sdk';
const display = '@sugarcasino/suifrens-display-system';
const sdkSource = 'packages/sdk/src/index.ts';
const displaySource = 'packages/suifrens-display-system/src/index.ts';
const exampleSource = 'packages/suifrens-display-system/examples/fastify/src/index.ts';
const storySource = 'packages/suifrens-display-system/storybook/src/example.stories.ts';
const inherited = '.changeset/inherited.md';

const note = (...packages) =>
	`---\n${packages.map((name) => `"${name}": patch # release bump`).join('\n')}\n---\n\nDescribe the package change.\n`;

function fixture(t) {
	const cwd = mkdtempSync(path.join(tmpdir(), 'changesets-policy-test-'));
	t.after(() => rmSync(cwd, { recursive: true, force: true }));
	const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
	const write = (file, contents) => {
		const destination = path.join(cwd, file);
		mkdirSync(path.dirname(destination), { recursive: true });
		writeFileSync(destination, contents);
	};
	function commit(message) {
		git('add', '--all');
		git(
			'-c',
			'core.hooksPath=/dev/null',
			'-c',
			'commit.gpgsign=false',
			'commit',
			'--quiet',
			'-m',
			message,
		);
		return git('rev-parse', 'HEAD');
	}
	git('init', '--quiet');
	git('config', 'user.name', 'Changesets Test');
	git('config', 'user.email', 'changesets@example.invalid');
	write('package.json', JSON.stringify({ name: 'workspace-root', private: true }));
	write(
		'pnpm-workspace.yaml',
		"packages: ['packages/*', 'packages/*/examples/*', 'packages/*/storybook']\n",
	);
	for (const [source, name, privateWorkspace] of [
		[sdkSource, sdk, false],
		[displaySource, display, false],
		[exampleSource, 'fastify', true],
		[storySource, 'storybook', true],
	]) {
		write(
			path.join(path.dirname(path.dirname(source)), 'package.json'),
			JSON.stringify({ name, version: '1.0.0', private: privateWorkspace }),
		);
		write(source, '// base source\n');
	}
	write(inherited, note(sdk));
	write('.changeset/inherited-display.md', note(display));
	const base = commit('Base');
	return {
		write,
		git,
		check() {
			commit('PR changes');
			return checkChangesets(base, cwd);
		},
	};
}

void describe('Per-package Changesets policy', () => {
	void it('reports the directly affected package missing a new note', (t) => {
		const f = fixture(t);
		f.write(sdkSource, '// modified SDK\n');
		assert.deepEqual(f.check(), [`Missing a newly introduced changeset for "${sdk}".`]);
	});

	void it('requires a separate single-package note for each affected workspace', (t) => {
		const f = fixture(t);
		f.write(sdkSource, '// modified SDK\n');
		f.write(displaySource, '// modified display\n');
		f.write('.changeset/sdk.md', note(sdk));
		f.write('.changeset/display.md', note(display));
		assert.deepEqual(f.check(), []);
	});

	void it('identifies the missing package when a two-package PR has one note', (t) => {
		const f = fixture(t);
		f.write(sdkSource, '// modified SDK\n');
		f.write(displaySource, '// modified display\n');
		f.write('.changeset/sdk.md', note(sdk));
		assert.deepEqual(f.check(), [`Missing a newly introduced changeset for "${display}".`]);
	});

	void it('reports duplicate notes for the same package', (t) => {
		const f = fixture(t);
		f.write(sdkSource, '// modified SDK\n');
		f.write('.changeset/sdk-one.md', note(sdk));
		f.write('.changeset/sdk-two.md', note(sdk));
		assert.match(
			f.check().join('\n'),
			/Expected one newly introduced changeset.*sdk-one\.md.*sdk-two\.md/,
		);
	});

	void it('does not count edited or renamed inherited notes', (t) => {
		const f = fixture(t);
		f.write(sdkSource, '// modified SDK\n');
		f.write(inherited, note(sdk) + '\nAn edit to the inherited note.\n');
		f.git('mv', '.changeset/inherited-display.md', '.changeset/renamed.md');
		f.write(displaySource, '// modified display\n');
		assert.deepEqual(f.check(), [
			`Missing a newly introduced changeset for "${sdk}".`,
			`Missing a newly introduced changeset for "${display}".`,
		]);
	});

	void it('rejects a note for the wrong package even with a correct note present', (t) => {
		const f = fixture(t);
		f.write(sdkSource, '// modified SDK\n');
		f.write('.changeset/sdk.md', note(sdk));
		f.write('.changeset/wrong.md', note(display));
		assert.match(f.check().join('\n'), /wrong\.md.*not a directly affected publishable workspace/);
	});

	void it('rejects a multi-package note', (t) => {
		const f = fixture(t);
		f.write(sdkSource, '// modified SDK\n');
		f.write(displaySource, '// modified display\n');
		f.write('.changeset/grouped.md', note(sdk, display));
		assert.match(f.check().join('\n'), /grouped\.md.*exactly one package/);
	});

	void it('rejects a summary that opens with a bullet', (t) => {
		const f = fixture(t);
		f.write(sdkSource, '// modified SDK\n');
		f.write(displaySource, '// modified display\n');
		f.write(
			'.changeset/sdk.md',
			`---\n"${sdk}": patch\n---\n\n- First change.\n- Second change.\n`,
		);
		f.write(
			'.changeset/display.md',
			`---\n"${display}": patch\n---\n\nSummary sentence.\n\n- First change.\n- Second change.\n`,
		);
		assert.deepEqual(f.check(), [
			'".changeset/sdk.md" must open its summary with a sentence, not a bullet. List changes below it.',
		]);
	});

	void it('excludes changes confined to nested private workspaces and the root', (t) => {
		const f = fixture(t);
		f.write(exampleSource, '// modified private example\n');
		f.write(storySource, '// modified private story\n');
		f.write('README.md', 'Root documentation\n');
		assert.deepEqual(f.check(), []);
	});

	void it('excludes a package changelog edit but not other package documentation', (t) => {
		const f = fixture(t);
		f.write('packages/sdk/CHANGELOG.md', '# @sugarcasino/sdk\n');
		f.write('packages/suifrens-display-system/docs/CHANGELOG.md', 'Nested file\n');
		assert.deepEqual(f.check(), [`Missing a newly introduced changeset for "${display}".`]);
	});

	void it('excludes package agent instructions', (t) => {
		const f = fixture(t);
		f.write('packages/sdk/AGENTS.md', '# SDK agent instructions\n');
		f.write('packages/sdk/CLAUDE.md', '# SDK agent instructions\n');
		assert.deepEqual(f.check(), []);
	});

	void it('excludes a deleted nested private workspace', (t) => {
		const f = fixture(t);
		f.git('rm', '-r', path.dirname(path.dirname(exampleSource)));
		assert.deepEqual(f.check(), []);
	});
});
