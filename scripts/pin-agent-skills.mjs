// Pins the agent-skills URLs in the SKILL.md stubs of packages being released to the current
// agent-skills commit and points each stub's documentation link at its package homepage.
import { execFileSync } from 'node:child_process';
import { globSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repository = 'https://github.com/SugarCasino/agent-skills';
const stubPattern = 'packages/*/skills/*/SKILL.md';
// Matches raw (`agent-skills/<ref>/`) and browse (`agent-skills/tree/<ref>/`) URLs, pinned or not.
const refPattern = /(SugarCasino\/agent-skills\/(?:tree\/)?)(?:main|[0-9a-f]{40})\//gu;
// Any agent-skills path left that is not on a full commit, such as `blob/main/` or `refs/heads/main/`.
const unpinnedPattern = /SugarCasino\/agent-skills\/(?!(?:tree\/)?[0-9a-f]{40}\/)\S*/u;

const documentationPattern = /^- Documentation: \S+$/mu;

export function parseRemoteHead(output) {
	const match = /^([0-9a-f]{40})\tHEAD$/mu.exec(output);
	if (match == null) {
		throw new Error(`Could not resolve the HEAD commit of ${repository}.`);
	}
	return match[1];
}

export function pinSkillUrls(source, sha) {
	if (!/^[0-9a-f]{40}$/u.test(sha)) {
		throw new Error('Expected a full agent-skills commit SHA.');
	}
	if (source.match(refPattern) == null) {
		throw new Error('Missing SugarCasino/agent-skills URLs.');
	}
	const pinned = source.replaceAll(refPattern, `$1${sha}/`);
	const unpinned = unpinnedPattern.exec(pinned);
	if (unpinned != null) {
		throw new Error(`Unpinned SugarCasino/agent-skills URL: ${unpinned[0]}`);
	}
	return pinned;
}

export function setDocumentationUrl(source, homepage) {
	if (typeof homepage !== 'string' || !homepage.startsWith('https://')) {
		throw new Error('Expected an https package homepage.');
	}
	if (!documentationPattern.test(source)) {
		throw new Error('Missing "- Documentation:" line.');
	}
	return source.replace(documentationPattern, `- Documentation: ${homepage}`);
}

// `committedVersion(manifest)` returns the version of a package.json path, relative to `root`,
// before `changeset version` ran, or null for a new package.
export function pinStubs(root, sha, committedVersion) {
	const stubs = globSync(stubPattern, { cwd: root });
	if (stubs.length === 0) {
		throw new Error(`No SKILL.md stubs match ${stubPattern}.`);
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
		if (/exists on disk, but not in|does not exist in/u.test(String(error.stderr))) {
			return null;
		}
		throw error;
	}
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const sha = parseRemoteHead(
		execFileSync('git', ['ls-remote', repository, 'HEAD'], { encoding: 'utf8' }),
	);
	const root = fileURLToPath(new URL('..', import.meta.url));
	for (const stub of pinStubs(root, sha, (manifest) => versionAtHead(root, manifest))) {
		console.log(`Pinned ${stub} to SugarCasino/agent-skills@${sha}.`);
	}
}
