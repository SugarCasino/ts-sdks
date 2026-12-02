// Pins the agent-skills URLs in published SKILL.md stubs to the current agent-skills commit.
import { execFileSync } from 'node:child_process';
import { globSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repository = 'https://github.com/SugarCasino/agent-skills';
const stubPattern = 'packages/*/skills/*/SKILL.md';
// Matches raw (`agent-skills/<ref>/`) and browse (`agent-skills/tree/<ref>/`) URLs, pinned or not.
const refPattern = /(SugarCasino\/agent-skills\/(?:tree\/)?)(?:main|[0-9a-f]{40})\//gu;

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
	return source.replaceAll(refPattern, `$1${sha}/`);
}

export function pinStubs(root, sha) {
	const stubs = globSync(stubPattern, { cwd: root });
	if (stubs.length === 0) {
		throw new Error(`No SKILL.md stubs match ${stubPattern}.`);
	}
	for (const stub of stubs) {
		const file = path.join(root, stub);
		const source = readFileSync(file, 'utf8');
		let pinned;
		try {
			pinned = pinSkillUrls(source, sha);
		} catch (error) {
			throw new Error(`${stub}: ${error.message}`, { cause: error });
		}
		if (pinned !== source) {
			writeFileSync(file, pinned);
		}
	}
	return stubs;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const sha = parseRemoteHead(
		execFileSync('git', ['ls-remote', repository, 'HEAD'], { encoding: 'utf8' }),
	);
	const root = fileURLToPath(new URL('..', import.meta.url));
	for (const stub of pinStubs(root, sha)) {
		console.log(`Pinned ${stub} to SugarCasino/agent-skills@${sha}.`);
	}
}
