// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { normalizeSuiAddress } from '@mysten/sui/utils';
import { type SugarNetwork, SUPPORTED_SUI_NETWORKS } from '@sugarcasino/sdk';
import { DEFAULT_NETWORK } from '../runtime/defaults.js';
import { isNonArrayRecord } from '../utils/record.js';
import { FileMutex } from './file-mutex.js';
import {
	ensureSugarMcpDataDirectory,
	readWalletJson,
	readWalletJsonSync,
	SUGAR_MCP_DATA_DIRECTORY,
	writeWalletJson,
} from './storage.js';

const CREDENTIALS_FILE: string = join(SUGAR_MCP_DATA_DIRECTORY, 'credentials.json');

const credentialsMutex = new FileMutex(join(SUGAR_MCP_DATA_DIRECTORY, 'credentials-lock.sqlite'));

type WalletType = 'wallet' | 'zklogin';

export type WalletProfile = {
	address: string;
	walletType: WalletType;
	frontendOrigin: string;
	connectedAt: string;
};

type Credentials = {
	version: 1;
	defaultNetwork: SugarNetwork;
	profiles: Partial<Record<SugarNetwork, WalletProfile>>;
};

type StoredCredentials = Omit<Credentials, 'profiles'> & { profiles: Record<string, unknown> };

export function normalizeWalletAddress(value: unknown): string | undefined {
	if (typeof value !== 'string' || !/^(?:0x)?[0-9a-f]{1,64}$/iu.test(value.trim())) {
		return undefined;
	}
	return normalizeSuiAddress(value.trim());
}

function isValidSugarNetwork(value: unknown): value is SugarNetwork {
	return SUPPORTED_SUI_NETWORKS.some((network) => network === value);
}

/** Only version 1 files are read; any other envelope is ignored as a whole, including its network. */
function isRecognizedCredentials(value: unknown): value is Record<string, unknown> & {
	profiles: Record<string, unknown>;
} {
	return isNonArrayRecord(value) && value['version'] === 1 && isNonArrayRecord(value['profiles']);
}

function parseWalletProfile(value: unknown): WalletProfile | undefined {
	if (!isNonArrayRecord(value)) {
		return undefined;
	}
	const address = normalizeWalletAddress(value['address']);
	const { walletType, frontendOrigin, connectedAt } = value;
	if (
		address == null ||
		(walletType !== 'wallet' && walletType !== 'zklogin') ||
		typeof frontendOrigin !== 'string' ||
		typeof connectedAt !== 'string'
	) {
		return undefined;
	}
	return { address, walletType, frontendOrigin, connectedAt };
}

function usableCredentials(stored: StoredCredentials): Credentials {
	const profiles: Credentials['profiles'] = {};
	for (const network of SUPPORTED_SUI_NETWORKS) {
		const profile = parseWalletProfile(stored.profiles[network]);
		if (profile != null) {
			profiles[network] = profile;
		}
	}
	return { ...stored, profiles };
}

export function credentialsPath(): string {
	return CREDENTIALS_FILE;
}

/**
 * Reads the configured network without requiring callers to load full credentials. This is
 * intentionally synchronous because runtime client creation is synchronous. A corrupt or unreadable
 * file throws, like other credential reads, instead of silently selecting the default network.
 */
export function readPersistedDefaultNetwork(): SugarNetwork {
	const value = readWalletJsonSync(CREDENTIALS_FILE);
	const network = isRecognizedCredentials(value) ? value['defaultNetwork'] : undefined;
	return isValidSugarNetwork(network) ? network : DEFAULT_NETWORK;
}

function emptyCredentials(): StoredCredentials {
	return { version: 1, defaultNetwork: DEFAULT_NETWORK, profiles: {} };
}

async function readCredentials({ forUpdate = false } = {}): Promise<StoredCredentials> {
	const stored = await readWalletJson(CREDENTIALS_FILE);
	if (stored === undefined) {
		return emptyCredentials();
	}
	if (!isRecognizedCredentials(stored)) {
		if (forUpdate) {
			throw new Error(
				'Invalid connected wallet metadata. Restore credentials.json before retrying.',
			);
		}
		return emptyCredentials();
	}
	const network = stored['defaultNetwork'];
	return {
		...stored,
		version: 1,
		defaultNetwork: isValidSugarNetwork(network) ? network : DEFAULT_NETWORK,
		profiles: stored['profiles'],
	};
}

export async function loadCredentials(): Promise<Credentials> {
	return usableCredentials(await readCredentials());
}

async function withCredentialsLock<T>(operation: () => Promise<T>): Promise<T> {
	await ensureSugarMcpDataDirectory();
	return credentialsMutex.runExclusive(operation);
}

export function saveCredentials(credentials: Credentials): Promise<void> {
	return withCredentialsLock(async () => {
		await readCredentials({ forUpdate: true });
		await writeWalletJson(CREDENTIALS_FILE, credentials);
	});
}

function updateCredentials(mutate: (credentials: StoredCredentials) => void): Promise<Credentials> {
	return withCredentialsLock(async () => {
		const credentials = await readCredentials({ forUpdate: true });
		mutate(credentials);
		await writeWalletJson(CREDENTIALS_FILE, credentials);
		return usableCredentials(credentials);
	});
}

export function saveProfile({
	network,
	profile,
}: {
	network: SugarNetwork;
	profile: WalletProfile;
}): Promise<Credentials> {
	return updateCredentials((credentials) => {
		const normalized = parseWalletProfile(profile);
		if (normalized == null) {
			throw new TypeError('Invalid connected wallet profile.');
		}
		credentials.defaultNetwork = network;
		credentials.profiles[network] = normalized;
	});
}

export function setDefaultNetwork(network: SugarNetwork): Promise<Credentials> {
	return updateCredentials((credentials) => {
		credentials.defaultNetwork = network;
	});
}

export function removeProfile(network: SugarNetwork): Promise<Credentials> {
	return updateCredentials((credentials) => {
		delete credentials.profiles[network];
	});
}

export function clearCredentials(): Promise<void> {
	return withCredentialsLock(() => rm(CREDENTIALS_FILE, { force: true }));
}
