// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { normalizeSuiAddress } from '@mysten/sui/utils';
import { afterEach, describe, expect, it } from 'vitest';
import {
	createPlaySessionSigner,
	loadPlaySessionSigners,
} from '../../src/wallet/play-session-keys.js';
import { testHome } from '../system-mocks.js';

const scope = { network: 'testnet', owner: normalizeSuiAddress('0xa') } as const;
const keysFile = join(testHome, '.sugar-mcp', 'play-session-keys.json');

const createSigner = () =>
	createPlaySessionSigner({ ...scope, isUnused: () => Promise.resolve(false) });

describe('play session keys', () => {
	afterEach(async () => {
		await rm(testHome, { force: true, recursive: true });
	});

	it('serializes concurrent openings and keeps both keys', async () => {
		const created = await Promise.all([createSigner(), createSigner()]);
		const addresses = created.map((signer) => signer.toSuiAddress());
		const stored = (await loadPlaySessionSigners(scope)).map((signer) => signer.toSuiAddress());
		expect(stored.toSorted()).toEqual(addresses.toSorted());
	});

	it('keeps the keys in a file only the user can read', async () => {
		await createSigner();
		expect((await stat(keysFile)).mode & 0o777).toBe(0o600);
		expect(await loadPlaySessionSigners({ ...scope, network: 'mainnet' })).toEqual([]);
	});

	it('keeps a malformed stored key out of the error', async () => {
		const secret = 'suiprivkey1malformed';
		await mkdir(join(testHome, '.sugar-mcp'), { recursive: true });
		await writeFile(
			keysFile,
			JSON.stringify({
				version: 1,
				keys: { [`testnet:${scope.owner}`]: [{ createdAtMs: 1, secretKey: secret }] },
			}),
		);
		const error: unknown = await loadPlaySessionSigners(scope).catch((cause: unknown) => cause);
		expect(error).toBeInstanceOf(TypeError);
		expect(String(error)).toContain('Invalid play session keys');
		expect(String(error)).not.toContain(secret);
		expect(String(error)).not.toContain(testHome);
	});

	it('names the file and its error code without its path when the file cannot be read', async () => {
		await mkdir(keysFile, { recursive: true });
		const error: unknown = await loadPlaySessionSigners(scope).catch((cause: unknown) => cause);
		expect(String(error)).toContain('~/.sugar-mcp/play-session-keys.json (EISDIR)');
		expect(String(error)).toContain('Restore the file');
		expect(String(error)).not.toContain(testHome);
	});
});
