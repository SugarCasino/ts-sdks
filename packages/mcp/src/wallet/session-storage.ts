// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { decodeSuiPrivateKey, type Keypair } from '@mysten/sui/cryptography';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { Secp256k1Keypair } from '@mysten/sui/keypairs/secp256k1';
import { Secp256r1Keypair } from '@mysten/sui/keypairs/secp256r1';
import type { Entry } from '@napi-rs/keyring';
import type { SugarNetwork } from '@sugarcasino/sdk';
import { randomUuid } from '../utils/crypto.js';
import { isNonArrayRecord } from '../utils/record.js';
import { FileMutex } from './file-mutex.js';
import {
	ensureSugarMcpDataDirectory,
	readWalletJson,
	SUGAR_MCP_DATA_DIRECTORY,
	syncWalletDirectory,
	writeWalletJson,
} from './storage.js';

const KEYCHAIN_SERVICE: string = 'com.sugar.mcp';
export const SESSION_WALLET_NAME_MAX_LENGTH: number = 80;
export const SESSION_WALLETS_FILE: string = join(SUGAR_MCP_DATA_DIRECTORY, 'session-wallets.json');
const PENDING_SESSION_WALLET_FILE = join(SUGAR_MCP_DATA_DIRECTORY, 'session-wallet-pending.json');

const sessionWalletMutex = new FileMutex(
	join(SUGAR_MCP_DATA_DIRECTORY, 'session-wallet-lock.sqlite'),
);

const KEYCHAIN_UNAVAILABLE_MESSAGE: string =
	'Session wallet secure storage is unavailable. Configure the operating-system keychain and retry.';

/**
 * Play session keys kept per wallet and network: they share one keychain entry, whose size some
 * systems limit.
 */
const MAX_PLAY_SESSION_KEYS = 8;
/** An opening built with a key may still be approved this long after: the key stays until then. */
const PLAY_SESSION_KEY_GRACE_MS = 3_600_000;

export type SessionWallet = {
	id: string;
	name: string;
	address: string;
	createdAt: string;
	source: 'created' | 'imported' | 'private-key';
};

/** Play session keys belong to one wallet on one network: their gas returns to that wallet. */
type PlaySessionKeyScope = { network: SugarNetwork; owner: string };

async function keychain(id: string): Promise<Entry> {
	try {
		const { Entry } = await import('@napi-rs/keyring');
		return new Entry(KEYCHAIN_SERVICE, `session-wallet:${id}`);
	} catch (error) {
		throw new Error(KEYCHAIN_UNAVAILABLE_MESSAGE, { cause: error });
	}
}

async function readSessionWalletIndex(): Promise<Array<unknown>> {
	const stored = await readWalletJson(SESSION_WALLETS_FILE);
	if (stored === undefined) {
		return [];
	}
	if (!Array.isArray(stored)) {
		throw new TypeError(
			'Invalid session wallet metadata. Restore session-wallets.json before retrying.',
		);
	}
	const wallets: Array<unknown> = stored;
	return wallets;
}

function hasWalletId(wallets: ReadonlyArray<unknown>, id: string): boolean {
	return wallets.some((wallet) => isNonArrayRecord(wallet) && wallet['id'] === id);
}

async function clearPendingWallet(): Promise<void> {
	await rm(PENDING_SESSION_WALLET_FILE);
	await syncWalletDirectory(PENDING_SESSION_WALLET_FILE);
}

// The journal contains metadata only. A matching key proves the keychain write completed.
async function recoverSessionWalletIndex(): Promise<Array<unknown>> {
	const wallets = await readSessionWalletIndex();
	const pending = await readWalletJson(PENDING_SESSION_WALLET_FILE);
	if (pending === undefined) {
		return wallets;
	}
	if (!isSessionWallet(pending)) {
		throw new Error(
			'Invalid pending session wallet metadata. Restore session-wallet-pending.json before retrying.',
		);
	}
	if (!hasWalletId(wallets, pending.id)) {
		const secret = await readSessionWalletSecret(pending.id);
		if (secret != null) {
			if (signerFromPrivateKey(secret).toSuiAddress() !== pending.address) {
				throw new Error('The pending session wallet does not match the key in secure storage.');
			}
			wallets.push(pending);
			await writeWalletJson(SESSION_WALLETS_FILE, wallets);
		}
	}
	await clearPendingWallet();
	return wallets;
}

async function withSessionWalletLock<T>(operation: () => Promise<T>): Promise<T> {
	await ensureSugarMcpDataDirectory();
	return sessionWalletMutex.runExclusive(operation);
}

export function listSessionWallets(): Promise<Array<SessionWallet>> {
	return withSessionWalletLock(async () =>
		(await recoverSessionWalletIndex()).filter((value) => isSessionWallet(value)),
	);
}

export function selectSessionWallet(
	wallets: ReadonlyArray<SessionWallet>,
	id?: string,
): SessionWallet | null {
	return (
		wallets.find((wallet) => wallet.id === id) ??
		(id != null && id !== '' ? null : (wallets[0] ?? null))
	);
}

export async function loadSessionWallet(id?: string): Promise<SessionWallet | null> {
	return selectSessionWallet(await listSessionWallets(), id);
}

export async function loadSessionSigner(id?: string): Promise<Keypair> {
	const wallet = await loadSessionWallet(id);
	if (!wallet) {
		throw new Error('No session wallet is available. Create or recover one first.');
	}
	const secret = await readSessionWalletSecret(wallet.id);
	if (secret == null || secret === '') {
		throw new Error('No session wallet is available. Create or recover one first.');
	}
	return signerFromPrivateKey(secret);
}

/** Keychain entry of a wallet's play session keys, beside the session wallets: their IDs are UUIDs. */
function playSessionKeysId({ network, owner }: PlaySessionKeyScope): string {
	return `play-session:${network}:${owner}`;
}

/** One `<created ms> <secret>` line per key, newest first. */
async function readPlaySessionKeys(scope: PlaySessionKeyScope) {
	const entry = await readSessionWalletSecret(playSessionKeysId(scope));
	return entry == null || entry === ''
		? []
		: entry.split('\n').map((line) => {
				const [createdAtMs, secret = ''] = line.split(' ');
				return { createdAtMs: Number(createdAtMs), signer: signerFromPrivateKey(secret) };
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
export function createPlaySessionSigner({
	isUnused,
	...scope
}: PlaySessionKeyScope & {
	isUnused: (signer: Keypair) => Promise<boolean>;
}): Promise<Keypair> {
	return withSessionWalletLock(async () => {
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
		await writeSessionWalletSecret({
			id: playSessionKeysId(scope),
			secret: [{ createdAtMs: now, signer }, ...keys]
				.map((key) => `${key.createdAtMs} ${key.signer.getSecretKey()}`)
				.join('\n'),
		});
		return signer;
	});
}

async function readSessionWalletSecret(id: string): Promise<string | null> {
	try {
		return (await keychain(id)).getPassword();
	} catch (error) {
		if (error instanceof Error && error.message === KEYCHAIN_UNAVAILABLE_MESSAGE) {
			throw error;
		}
		throw new Error('Unable to read the session wallet signing key from secure storage.', {
			cause: error,
		});
	}
}

export function signerFromPrivateKey(privateKey: string): Keypair {
	let decoded: ReturnType<typeof decodeSuiPrivateKey>;
	try {
		decoded = decodeSuiPrivateKey(privateKey);
	} catch {
		// Keep the pasted key out of the message, which the setup page displays.
		throw new TypeError('Invalid Sui private key. Paste a key that starts with suiprivkey.');
	}
	const { scheme, secretKey } = decoded;
	switch (scheme) {
		case 'ED25519':
			return Ed25519Keypair.fromSecretKey(secretKey);
		case 'Secp256k1':
			return Secp256k1Keypair.fromSecretKey(secretKey);
		case 'Secp256r1':
			return Secp256r1Keypair.fromSecretKey(secretKey);
		case 'MLDSA65':
		case 'MultiSig':
		case 'Passkey':
		case 'Secp384r1':
		case 'ZkLogin':
			throw new RangeError(`Unsupported Sui private-key scheme: ${scheme}.`);
	}
}

export async function persistSessionWallet({
	signer,
	source,
	name,
}: {
	signer: Pick<Keypair, 'getSecretKey' | 'toSuiAddress'>;
	source: SessionWallet['source'];
	name: string;
}): Promise<SessionWallet> {
	if (name.trim().length > SESSION_WALLET_NAME_MAX_LENGTH) {
		throw new RangeError(
			`Session wallet name must be at most ${SESSION_WALLET_NAME_MAX_LENGTH} characters.`,
		);
	}
	const id = randomUuid();
	const wallet: SessionWallet = {
		id,
		name: name.trim() || `Session ${new Date().toLocaleDateString('en-CA')}`,
		address: signer.toSuiAddress(),
		createdAt: new Date().toISOString(),
		source,
	};
	return withSessionWalletLock(async () => {
		const wallets = await recoverSessionWalletIndex();
		if (hasWalletId(wallets, id) || (await readSessionWalletSecret(id)) != null) {
			throw new Error('Session wallet ID already exists. Restart setup to try again.');
		}
		await writeWalletJson(PENDING_SESSION_WALLET_FILE, wallet);
		await writeSessionWalletSecret({ id, secret: signer.getSecretKey() });
		await writeWalletJson(SESSION_WALLETS_FILE, [...wallets, wallet]);
		await clearPendingWallet();
		return wallet;
	});
}

async function writeSessionWalletSecret({
	id,
	secret,
}: {
	id: string;
	secret: string;
}): Promise<void> {
	try {
		(await keychain(id)).setPassword(secret);
	} catch (error) {
		if (error instanceof Error && error.message === KEYCHAIN_UNAVAILABLE_MESSAGE) {
			throw error;
		}
		throw new Error('Unable to save the session wallet signing key to secure storage.', {
			cause: error,
		});
	}
}

function isSessionWallet(value: unknown): value is SessionWallet {
	return (
		isNonArrayRecord(value) &&
		typeof value['id'] === 'string' &&
		typeof value['name'] === 'string' &&
		typeof value['address'] === 'string' &&
		typeof value['createdAt'] === 'string' &&
		(value['source'] === 'created' ||
			value['source'] === 'imported' ||
			value['source'] === 'private-key')
	);
}
