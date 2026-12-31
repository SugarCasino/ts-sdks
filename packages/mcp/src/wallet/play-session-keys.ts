// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { join } from 'node:path';
import type { Keypair } from '@mysten/sui/cryptography';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import type { SugarNetwork } from '@sugarcasino/sdk';
import { isNonArrayRecord } from '../utils/record.js';
import { FileMutex } from './file-mutex.js';
import {
	ensureSugarMcpDataDirectory,
	readWalletJson,
	SUGAR_MCP_DATA_DIRECTORY,
	SUGAR_MCP_DATA_DIRECTORY_LABEL,
	writeWalletJson,
} from './storage.js';

/** Play session keys belong to one wallet on one network: their gas returns to that wallet. */
type PlaySessionKeyScope = { network: SugarNetwork; owner: string };

/** `<network>:<owner>` → `{ createdAtMs, secretKey }` per key, newest first. */
type StoredKeys = Record<string, unknown>;

const PLAY_SESSION_KEYS_FILE_NAME = 'play-session-keys.json';

/** Owner-only file, like the other files of the data directory. */
const PLAY_SESSION_KEYS_FILE: string = join(SUGAR_MCP_DATA_DIRECTORY, PLAY_SESSION_KEYS_FILE_NAME);

const PLAY_SESSION_KEYS_LABEL = `${SUGAR_MCP_DATA_DIRECTORY_LABEL}/${PLAY_SESSION_KEYS_FILE_NAME}`;

/** Removing the file would lose keys that still hold gas, so recovery is a restore. */
const INVALID_KEYS_MESSAGE = `Invalid play session keys in ${PLAY_SESSION_KEYS_LABEL}. Restore the file before retrying.`;

const PLAY_SESSION_KEYS_MUTEX = new FileMutex(
	join(SUGAR_MCP_DATA_DIRECTORY, 'play-session-keys-lock.sqlite'),
);

/** Play session keys kept per wallet and network. */
const MAX_PLAY_SESSION_KEYS = 8;

/** An opening built with a key may still be approved this long after: the key stays until then. */
const PLAY_SESSION_KEY_GRACE_MS = 3_600_000;

function scopeKey({ network, owner }: PlaySessionKeyScope) {
	return `${network}:${owner}`;
}

async function readStoredKeys(): Promise<StoredKeys> {
	let stored: unknown;
	try {
		stored = await readWalletJson(PLAY_SESSION_KEYS_FILE);
	} catch (error) {
		// The message keeps only the code: a parse error quotes the file and a file system error names
		// its path. Tool results never include the cause.
		const code =
			error instanceof Error && 'code' in error && typeof error.code === 'string'
				? ` (${error.code})`
				: '';
		throw new Error(
			`Unable to read the play session keys in ${PLAY_SESSION_KEYS_LABEL}${code}. Restore the file before retrying.`,
			{ cause: error },
		);
	}
	if (stored === undefined) {
		return {};
	}
	if (!isNonArrayRecord(stored) || stored['version'] !== 1 || !isNonArrayRecord(stored['keys'])) {
		throw new TypeError(INVALID_KEYS_MESSAGE);
	}
	return stored['keys'];
}

async function readPlaySessionKeys(scope: PlaySessionKeyScope) {
	const keys = (await readStoredKeys())[scopeKey(scope)] ?? [];
	// Keep the stored key out of the message, which tool results return.
	const invalid = new TypeError(INVALID_KEYS_MESSAGE);
	if (!Array.isArray(keys)) {
		throw invalid;
	}
	return keys.map((key: unknown) => {
		if (
			!isNonArrayRecord(key) ||
			typeof key['createdAtMs'] !== 'number' ||
			typeof key['secretKey'] !== 'string'
		) {
			throw invalid;
		}
		try {
			return {
				createdAtMs: key['createdAtMs'],
				signer: Ed25519Keypair.fromSecretKey(key['secretKey']),
			};
		} catch {
			throw invalid;
		}
	});
}

/** The local play session keys of `owner`, one per opening, newest first. */
export async function loadPlaySessionSigners(scope: PlaySessionKeyScope): Promise<Array<Keypair>> {
	return (await readPlaySessionKeys(scope)).map(({ signer }) => signer);
}

/**
 * Creates the key of one opening. It only ever holds gas, so it has no recovery phrase: a lost key
 * is replaced by opening a new session. Past the limit, the oldest key makes room if its opening
 * can no longer be approved and `isUnused` accepts it.
 */
export async function createPlaySessionSigner({
	isUnused,
	...scope
}: PlaySessionKeyScope & {
	isUnused: (signer: Keypair) => Promise<boolean>;
}): Promise<Keypair> {
	await ensureSugarMcpDataDirectory();
	return PLAY_SESSION_KEYS_MUTEX.runExclusive(async () => {
		const keys = await readPlaySessionKeys(scope);
		const now = Date.now();
		if (keys.length >= MAX_PLAY_SESSION_KEYS) {
			const unused = await Promise.all(
				keys.map(
					async ({ createdAtMs, signer }) =>
						now - createdAtMs > PLAY_SESSION_KEY_GRACE_MS && (await isUnused(signer)),
				),
			);
			const oldest = unused.lastIndexOf(true);
			if (oldest === -1) {
				throw new Error(
					'This device keeps too many play session keys. Close their sessions and return their gas, or wait an hour, before opening another.',
				);
			}
			keys.splice(oldest, 1);
		}
		const signer = Ed25519Keypair.generate();
		const stored = await readStoredKeys();
		stored[scopeKey(scope)] = [{ createdAtMs: now, signer }, ...keys].map((key) => ({
			createdAtMs: key.createdAtMs,
			secretKey: key.signer.getSecretKey(),
		}));
		await writeWalletJson({ path: PLAY_SESSION_KEYS_FILE, value: { version: 1, keys: stored } });
		return signer;
	});
}
