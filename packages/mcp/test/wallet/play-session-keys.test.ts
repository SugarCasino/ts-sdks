// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { rm } from 'node:fs/promises';
import { normalizeSuiAddress } from '@mysten/sui/utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	createPlaySessionSigner,
	loadPlaySessionSigners,
} from '../../src/wallet/play-session-keys.js';
import { testHome } from '../system-mocks.js';

const keychain = vi.hoisted(() => new Map<string, string>());

vi.mock('@napi-rs/keyring', () => ({
	Entry: class Entry {
		constructor(
			private readonly service: string,
			private readonly account: string,
		) {}

		getPassword() {
			return keychain.get(`${this.service}:${this.account}`) ?? null;
		}

		setPassword(secret: string) {
			keychain.set(`${this.service}:${this.account}`, secret);
		}
	},
}));

const scope = { network: 'testnet', owner: normalizeSuiAddress('0xa') } as const;
const account = `com.sugar.mcp:play-session:testnet:${scope.owner}`;

const createSigner = () =>
	createPlaySessionSigner({ ...scope, isUnused: () => Promise.resolve(false) });

describe('play session keys', () => {
	beforeEach(() => {
		keychain.clear();
	});

	afterEach(async () => {
		await rm(testHome, { force: true, recursive: true });
	});

	it('serializes concurrent openings and keeps both keys', async () => {
		const created = await Promise.all([createSigner(), createSigner()]);
		const addresses = created.map((signer) => signer.toSuiAddress());
		const stored = (await loadPlaySessionSigners(scope)).map((signer) => signer.toSuiAddress());
		expect(stored.toSorted()).toEqual(addresses.toSorted());
	});

	it('keeps a malformed stored key out of the error', async () => {
		const secret = 'suiprivkey1malformed';
		keychain.set(account, `1 ${secret}`);
		const error: unknown = await loadPlaySessionSigners(scope).catch((cause: unknown) => cause);
		expect(error).toBeInstanceOf(TypeError);
		expect(String(error)).toContain('Invalid play session keys');
		expect(String(error)).not.toContain(secret);
	});
});
