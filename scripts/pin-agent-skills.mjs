// Pins the agent-skills URLs in the SKILL.md stubs of packages being released to the current
// agent-skills commit and points each stub's documentation link at its package homepage.
import { execFileSync } from 'node:child_process';
import { globSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPOSITORY = 'https://github.com/SugarCasino/agent-skills';
const STUB_PATTERN = 'packages/*/skills/*/SKILL.md';
// Matches raw (`agent-skills/<ref>/`) and browse (`agent-skills/tree/<ref>/`) URLs, pinned or not.
const REF_PATTERN = /(SugarCasino\/agent-skills\/(?:tree\/)?)(?:main|[0-9a-f]{40})\//gu;
// Any agent-skills path left that is not on a full commit, such as `blob/main/` or `refs/heads/main/`.
const UNPINNED_PATTERN = /SugarCasino\/agent-skills\/(?!(?:tree\/)?[0-9a-f]{40}\/)\S*/u;

const DOCUMENTATION_PATTERN = /^- Documentation: \S+$/mu;
const COMMIT_SHA_PATTERN = /^[0-9a-f]{40}$/u;
const REMOTE_HEAD_PATTERN = /^([0-9a-f]{40})\tHEAD$/mu;
const MISSING_FILE_ERROR_PATTERN = /exists on disk, but not in|does not exist in/u;

export function parseRemoteHead(output) {
	const match = REMOTE_HEAD_PATTERN.exec(output);
	if (match == null) {
		throw new Error(`Could not resolve the HEAD commit of ${REPOSITORY}.`);
	}
	return match[1];
}

export function pinSkillUrls(source, sha) {
	if (!COMMIT_SHA_PATTERN.test(sha)) {
		throw new Error('Expected a full agent-skills commit SHA.');
	}
	if (source.match(REF_PATTERN) == null) {
		throw new Error('Missing SugarCasino/agent-skills URLs.');
	}
	const pinned = source.replaceAll(REF_PATTERN, `$1${sha}/`);
	const unpinned = UNPINNED_PATTERN.exec(pinned);
	if (unpinned != null) {
		throw new Error(`Unpinned SugarCasino/agent-skills URL: ${unpinned[0]}`);
	}
	return pinned;
}

export function setDocumentationUrl(source, homepage) {
	if (typeof homepage !== 'string' || !homepage.startsWith('https://')) {
		throw new Error('Expected an https package homepage.');
	}
	if (!DOCUMENTATION_PATTERN.test(source)) {
		throw new Error('Missing "- Documentation:" line.');
	}
	return source.replace(DOCUMENTATION_PATTERN, `- Documentation: ${homepage}`);
}

// `committedVersion(manifest)` returns the version of a package.json path, relative to `root`,
// before `changeset version` ran, or null for a new package.
export function pinStubs(root, sha, committedVersion) {
	const stubs = globSync(STUB_PATTERN, { cwd: root });
	if (stubs.length === 0) {
		throw new Error(`No SKILL.md stubs match ${STUB_PATTERN}.`);
	}
	const pinnedStubs = [];
	for (const stub of stubs) {
		const file = path.join(root, stub);
		const source = readFileSync(file, 'utf8');
		// packages/<package>/skills/<skill>/SKILL.md
		const manifest = path.join(stub, '..', '..', '..', 'package.json');
		let pinned;
		try {
			const { homepage, version } = JSON.parse(readFileSync(path.join(root, manifest), 'utf8'));
			// A package without a version bump keeps the stub it already published.
			if (version === committedVersion(manifest)) {
				continue;
			}
			pinned = setDocumentationUrl(pinSkillUrls(source, sha), homepage);
		} catch (error) {
			throw new Error(`${stub}: ${error.message}`, { cause: error });
		}
		if (pinned !== source) {
			writeFileSync(file, pinned);
		}
		pinnedStubs.push(stub);
	}
	return pinnedStubs;
}

function versionAtHead(root, manifest) {
	try {
		const committed = execFileSync('git', ['show', `HEAD:${manifest.split(path.sep).join('/')}`], {
			cwd: root,
			encoding: 'utf8',
			stdio: ['ignore', 'pipe', 'pipe'],
		});
		return JSON.parse(committed).version;
	} catch (error) {
		// A package added since HEAD has no committed manifest.
		if (MISSING_FILE_ERROR_PATTERN.test(String(error.stderr))) {
			return null;
		}
		throw error;
	}
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const sha = parseRemoteHead(
		execFileSync('git', ['ls-remote', REPOSITORY, 'HEAD'], { encoding: 'utf8' }),
	);
	const root = fileURLToPath(new URL('..', import.meta.url));
	for (const stub of pinStubs(root, sha, (manifest) => versionAtHead(root, manifest))) {
		console.log(`Pinned ${stub} to SugarCasino/agent-skills@${sha}.`);
	}
}
