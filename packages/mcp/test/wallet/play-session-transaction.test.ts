// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { Transaction } from '@mysten/sui/transactions';
import { normalizeSuiAddress, toBase64 } from '@mysten/sui/utils';
import { describe, expect, it } from 'vitest';
import { DEFAULT_GAS_BUDGET_MIST } from '@sugarcasino/sdk/utils';
import { createSugarClient } from '../../src/runtime/client.js';
import { verifiedPlaySessionBytes } from '../../src/wallet/play-session-transaction.js';

const sender = normalizeSuiAddress('0x7');
const gamePackage = normalizeSuiAddress('0x42');
const playSessionPackage = normalizeSuiAddress('0x51');
const coinType = '0x2::sui::SUI';

const bundle = createSugarClient({
	network: 'testnet',
	config: { packageIds: { playSession: playSessionPackage } },
});

/** The two calls of a session bet, with what a test changes about them. */
async function sessionBet({
	stakeFunction = 'stake_none',
	house = bundle.config.sdk.objectIds.sweetHouse,
	extraCommand = false,
	gasBudget = DEFAULT_GAS_BUDGET_MIST,
}: {
	stakeFunction?: string;
	house?: string;
	extraCommand?: boolean;
	gasBudget?: bigint;
} = {}): Promise<string> {
	const tx = new Transaction();
	tx.setSender(sender);
	tx.setGasBudget(gasBudget);
	tx.setGasPrice(1);
	tx.setGasPayment([
		{
			objectId: normalizeSuiAddress('0x9'),
			version: '1',
			digest: '11111111111111111111111111111111',
		},
	]);
	const shared = (objectId: string) =>
		tx.sharedObjectRef({ objectId, initialSharedVersion: '1', mutable: true });
	const registry = shared(normalizeSuiAddress('0x53'));
	const terms = shared(normalizeSuiAddress('0x52'));
	const stake = tx.moveCall({
		target: `${playSessionPackage}::play_session::${stakeFunction}`,
		typeArguments: [coinType],
		arguments: [registry, terms],
	});
	tx.moveCall({
		target: `${gamePackage}::coinflip::play_with_session`,
		typeArguments: [coinType],
		arguments: [shared(house), registry, terms, stake],
	});
	if (extraCommand) {
		tx.transferObjects([tx.gas], tx.pure.address(normalizeSuiAddress('0xbad')));
	}
	return toBase64(await tx.build());
}

describe('play session signing policy', () => {
	it('accepts only the session stake followed by the game play_with_session', async () => {
		const policy: Omit<Parameters<typeof verifiedPlaySessionBytes>[0], 'encoded'> = {
			bundle,
			sender,
			game: 'coinflip',
			gamePackageName: gamePackage,
			coinType,
		};
		const verify = (encoded: string, changes: Partial<typeof policy> = {}) =>
			verifiedPlaySessionBytes({ ...policy, ...changes, encoded });
		const bet = await sessionBet();

		await expect(verify(bet)).resolves.toBeInstanceOf(Uint8Array);
		await expect(verify(await sessionBet({ stakeFunction: 'stake' }))).resolves.toBeInstanceOf(
			Uint8Array,
		);

		await expect(verify(bet, { sender: gamePackage })).rejects.toThrow(/signer/u);
		await expect(verify(bet, { game: 'limbo' })).rejects.toThrow(/unexpected action/u);
		await expect(verify(bet, { gamePackageName: playSessionPackage })).rejects.toThrow(
			/unexpected action/u,
		);
		await expect(verify(bet, { coinType: `${gamePackage}::usdc::USDC` })).rejects.toThrow(
			/unexpected action/u,
		);
		// Wins cost more gas than losses: a low budget would only let losses land.
		await expect(
			verify(await sessionBet({ gasBudget: DEFAULT_GAS_BUDGET_MIST - 1n })),
		).rejects.toThrow(/default gas budget/u);
		// The session key moves nothing itself: any other command is refused.
		await expect(verify(await sessionBet({ extraCommand: true }))).rejects.toThrow(
			/unexpected action/u,
		);
		await expect(verify(await sessionBet({ stakeFunction: 'end_session' }))).rejects.toThrow(
			/unexpected action/u,
		);
		await expect(verify(await sessionBet({ house: normalizeSuiAddress('0xbad') }))).rejects.toThrow(
			/unexpected action/u,
		);
	});
});
