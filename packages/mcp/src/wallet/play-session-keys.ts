// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { join } from 'node:path';
import type { Keypair } from '@mysten/sui/cryptography';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import type { Entry } from '@napi-rs/keyring';
import type { SugarNetwork } from '@sugarcasino/sdk';
import { FileMutex } from './file-mutex.js';
import { ensureSugarMcpDataDirectory, SUGAR_MCP_DATA_DIRECTORY } from './storage.js';

const KEYCHAIN_SERVICE: string = 'com.sugar.mcp';

const playSessionKeysMutex = new FileMutex(
	join(SUGAR_MCP_DATA_DIRECTORY, 'play-session-keys-lock.sqlite'),
);

const KEYCHAIN_UNAVAILABLE_MESSAGE: string =
	'Play session key storage is unavailable. Configure the operating-system keychain and retry.';

/**
 * Play session keys kept per wallet and network: they share one keychain entry, whose size some
 * systems limit.
 */
const MAX_PLAY_SESSION_KEYS = 8;
/** An opening built with a key may still be approved this long after: the key stays until then. */
const PLAY_SESSION_KEY_GRACE_MS = 3_600_000;

/** Play session keys belong to one wallet on one network: their gas returns to that wallet. */
type PlaySessionKeyScope = { network: SugarNetwork; owner: string };

/** Keychain entry holding every play session key of a wallet on a network. */
async function keychain({ network, owner }: PlaySessionKeyScope): Promise<Entry> {
	try {
		const { Entry } = await import('@napi-rs/keyring');
		return new Entry(KEYCHAIN_SERVICE, `play-session:${network}:${owner}`);
	} catch (error) {
		throw new Error(KEYCHAIN_UNAVAILABLE_MESSAGE, { cause: error });
	}
}

/** One `<created ms> <secret>` line per key, newest first. */
async function readPlaySessionKeys(scope: PlaySessionKeyScope) {
	const entry = await readSecret(scope);
	if (entry == null || entry === '') {
		return [];
	}
	try {
		return entry.split('\n').map((line) => {
			const [createdAtMs, secret = ''] = line.split(' ');
			return { createdAtMs: Number(createdAtMs), signer: Ed25519Keypair.fromSecretKey(secret) };
		});
	} catch {
		// Keep the stored key out of the message, which tool results return.
		throw new TypeError('Invalid play session keys in secure storage.');
	}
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
	return playSessionKeysMutex.runExclusive(async () => {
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
		await writeSecret({
			scope,
			secret: [{ createdAtMs: now, signer }, ...keys]
				.map((key) => `${key.createdAtMs} ${key.signer.getSecretKey()}`)
				.join('\n'),
		});
		return signer;
	});
}

async function readSecret(scope: PlaySessionKeyScope): Promise<string | null> {
	try {
		return (await keychain(scope)).getPassword();
	} catch (error) {
		if (error instanceof Error && error.message === KEYCHAIN_UNAVAILABLE_MESSAGE) {
			throw error;
		}
		throw new Error('Unable to read the play session keys from secure storage.', {
			cause: error,
		});
	}
}

async function writeSecret({
	scope,
	secret,
}: {
	scope: PlaySessionKeyScope;
	secret: string;
}): Promise<void> {
	try {
		(await keychain(scope)).setPassword(secret);
	} catch (error) {
		if (error instanceof Error && error.message === KEYCHAIN_UNAVAILABLE_MESSAGE) {
			throw error;
		}
		throw new Error('Unable to save the play session keys to secure storage.', {
			cause: error,
		});
	}
}
