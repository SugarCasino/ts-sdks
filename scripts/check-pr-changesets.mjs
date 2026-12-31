import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseChangesetFile } from '@changesets/parse';
import { getPackagesSync } from '@manypkg/get-packages';

// Agent instructions are never published, and a generated changelog fix ships with the next release.
const NO_RELEASE_FILES = ['AGENTS.md', 'CHANGELOG.md', 'CLAUDE.md'];

const COMMIT_SHA_PATTERN = /^[0-9a-f]{40}$/u;
const NOTE_PATTERN = /^\.changeset\/[^/]+\.md$/u;
const LEADING_BULLET_PATTERN = /^[-*+]\s/u;

const isNote = (file) => NOTE_PATTERN.test(file) && file !== '.changeset/README.md';

export function checkChangesets(base, cwd = process.cwd()) {
	if (!COMMIT_SHA_PATTERN.test(base ?? '')) {
		throw new Error('Expected the PR base commit SHA.');
	}

	const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' });
	const changes = git('diff', '--name-status', '-z', '--find-renames', base, 'HEAD', '--').split(
		'\0',
	);
	changes.pop();

	const workspaces = (root) =>
		getPackagesSync(root)
			.packages.map(({ dir, packageJson }) => ({
				prefix: path.relative(root, dir) + '/',
				packageJson,
			}))
			.filter(({ prefix }) => prefix !== '/')
			.sort((a, b) => b.prefix.length - a.prefix.length);
	const current = workspaces(cwd);
	let previous = current;

	// Deleted paths need the base workspace boundaries when manifests or workspace patterns changed.
	if (changes.some((file) => file.endsWith('/package.json') || file === 'pnpm-workspace.yaml')) {
		const snapshot = mkdtempSync(path.join(tmpdir(), 'changesets-base-'));
		try {
			const files = git('ls-tree', '-r', '--name-only', '-z', base, '--').split('\0');
			for (const file of files) {
				if (
					file === 'pnpm-workspace.yaml' ||
					file === 'package.json' ||
					file.endsWith('/package.json')
				) {
					const destination = path.join(snapshot, file);
					mkdirSync(path.dirname(destination), { recursive: true });
					writeFileSync(destination, git('show', `${base}:${file}`));
				}
			}
			previous = workspaces(snapshot);
		} finally {
			rmSync(snapshot, { recursive: true, force: true });
		}
	}

	const affected = new Set();
	// A removed or newly private package cannot be listed in a new release note.
	const publishable = new Set(
		current
			.filter(({ packageJson }) => !packageJson.private)
			.map(({ packageJson }) => packageJson.name),
	);
	const noteFiles = [];
	function markAffected(file, inventory) {
		const workspace = inventory.find(({ prefix }) => file.startsWith(prefix));
		if (workspace == null || NO_RELEASE_FILES.includes(file.slice(workspace.prefix.length))) {
			return;
		}
		const owner = workspace.packageJson;
		if (!owner.private && publishable.has(owner.name)) {
			affected.add(owner.name);
		}
	}

	for (let index = 0; index < changes.length;) {
		const status = changes[index++];
		const file = changes[index++];
		if (status.startsWith('R')) {
			markAffected(file, previous);
			markAffected(changes[index++], current);
			continue;
		}
		markAffected(file, status === 'D' ? previous : current);
		if (status === 'A' && isNote(file)) {
			noteFiles.push(file);
		}
	}

	const issues = [];
	const notesByPackage = new Map();
	for (const file of noteFiles) {
		const contents = git('show', `HEAD:${file}`);
		let releases;
		let summary;
		try {
			({ releases, summary } = parseChangesetFile(contents));
		} catch {
			issues.push(`${JSON.stringify(file)} has invalid Changesets frontmatter.`);
			continue;
		}
		// The changelog already renders the summary as a bullet, so a leading bullet shows as `- - `.
		if (LEADING_BULLET_PATTERN.test(summary)) {
			issues.push(
				`${JSON.stringify(file)} must open its summary with a sentence, not a bullet. List changes below it.`,
			);
		}
		if (releases.length !== 1 || releases[0].type === 'none') {
			issues.push(
				`${JSON.stringify(file)} must list exactly one package with a patch, minor, or major bump.`,
			);
			continue;
		}
		const [{ name }] = releases;
		if (!affected.has(name)) {
			issues.push(
				`${JSON.stringify(file)} lists ${JSON.stringify(name)}, which is not a directly affected publishable workspace.`,
			);
			continue;
		}
		const files = notesByPackage.get(name) ?? [];
		files.push(file);
		notesByPackage.set(name, files);
	}

	for (const name of [...affected].sort()) {
		const files = notesByPackage.get(name) ?? [];
		if (files.length === 0) {
			issues.push(`Missing a newly introduced changeset for ${JSON.stringify(name)}.`);
		} else if (files.length > 1) {
			issues.push(
				`Expected one newly introduced changeset for ${JSON.stringify(name)}. Found ${files.map((file) => JSON.stringify(file)).join(', ')}.`,
			);
		}
	}
	return issues;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const issues = checkChangesets(process.env.BASE_SHA);
	if (issues.length > 0) {
		console.log(
			'Changesets CI requires exactly one new single-package changeset per directly affected publishable workspace, opening with a sentence.',
		);
		console.log(issues.join('\n'));
		if (process.env.GITHUB_OUTPUT) {
			appendFileSync(process.env.GITHUB_OUTPUT, 'violation=true\n');
		}
		process.exitCode = 1;
	}
}
