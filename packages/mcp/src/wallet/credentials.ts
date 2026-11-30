// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isValidSuiAddress } from '@mysten/sui/utils';
import lockfile from 'proper-lockfile';
import { type SugarNetwork, SUPPORTED_SUI_NETWORKS } from '@sugarcasino/sdk';
import { DEFAULT_NETWORK } from '../runtime/defaults.js';
import { isNonArrayRecord } from '../utils/record.js';
import { ensureSugarMcpDataDirectory, SUGAR_MCP_DATA_DIRECTORY } from './storage.js';

const CREDENTIALS_FILE: string = join(SUGAR_MCP_DATA_DIRECTORY, 'credentials.json');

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

function empty(): Credentials {
	return {
		version: 1,
		defaultNetwork: DEFAULT_NETWORK,
		profiles: {},
	};
}

function isValidSugarNetwork(value: unknown): value is SugarNetwork {
	return SUPPORTED_SUI_NETWORKS.some((network) => network === value);
}

function isValidWalletProfile(value: unknown): value is WalletProfile {
	if (!isNonArrayRecord(value)) {
		return false;
	}
	return (
		typeof value['address'] === 'string' &&
		isValidSuiAddress(value['address']) &&
		(value['walletType'] === 'wallet' || value['walletType'] === 'zklogin') &&
		typeof value['frontendOrigin'] === 'string' &&
		typeof value['connectedAt'] === 'string'
	);
}

function isValidCredentials(value: unknown): value is Credentials {
	if (!isNonArrayRecord(value)) {
		return false;
	}
	if (
		value['version'] !== 1 ||
		!isValidSugarNetwork(value['defaultNetwork']) ||
		!isNonArrayRecord(value['profiles'])
	) {
		return false;
	}

	return Object.entries(value['profiles']).every(
		([network, profile]) => isValidSugarNetwork(network) && isValidWalletProfile(profile),
	);
}

export function credentialsPath(): string {
	return CREDENTIALS_FILE;
}

/**
 * Reads the configured network without requiring callers to load full credentials. This is
 * intentionally synchronous because runtime client creation is synchronous.
 */
export function readPersistedDefaultNetwork(): SugarNetwork {
	try {
		const value: unknown = JSON.parse(readFileSync(CREDENTIALS_FILE, 'utf8'));
		const network = isNonArrayRecord(value) ? value['defaultNetwork'] : undefined;
		return isValidSugarNetwork(network) ? network : DEFAULT_NETWORK;
	} catch {
		return DEFAULT_NETWORK;
	}
}

export async function loadCredentials(): Promise<Credentials> {
	try {
		const parsed: unknown = JSON.parse(await readFile(CREDENTIALS_FILE, 'utf8'));
		return isValidCredentials(parsed) ? parsed : empty();
	} catch (error) {
		if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
			return empty();
		}
		throw error;
	}
}

async function withCredentialsLock<T>(operation: () => Promise<T>): Promise<T> {
	await ensureSugarMcpDataDirectory();
	const release = await lockfile.lock(CREDENTIALS_FILE, {
		realpath: false,
		retries: { retries: 25, factor: 1.5, minTimeout: 10, maxTimeout: 200, randomize: true },
	});
	try {
		return await operation();
	} finally {
		await release();
	}
}

async function writeCredentials(credentials: Credentials): Promise<void> {
	const temporary = `${CREDENTIALS_FILE}.${randomUUID()}.tmp`;
	try {
		await writeFile(temporary, `${JSON.stringify(credentials, null, 2)}\n`, {
			flag: 'wx',
			mode: 0o600,
		});
		await rename(temporary, CREDENTIALS_FILE);
	} finally {
		await rm(temporary, { force: true });
	}
}

export function saveCredentials(credentials: Credentials): Promise<void> {
	return withCredentialsLock(() => writeCredentials(credentials));
}

function updateCredentials(mutate: (credentials: Credentials) => void): Promise<Credentials> {
	return withCredentialsLock(async () => {
		const credentials = await loadCredentials();
		mutate(credentials);
		await writeCredentials(credentials);
		return credentials;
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
		credentials.defaultNetwork = network;
		credentials.profiles[network] = profile;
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
