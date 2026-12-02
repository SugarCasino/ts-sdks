// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { createInspectorViewModel } from '../../../src/app/src/lib/inspector.js';
import { GameMetadataView } from '../../../src/app/src/views/game-metadata.js';
import { resolveAppView } from '../../../src/app/src/views/index.js';
import { TransactionView } from '../../../src/app/src/views/transaction.js';

const testAddress = (fill: string) => `0x${fill.repeat(64)}`;
const address = testAddress('a');
const packageId = testAddress('b');
const objectId = testAddress('c');
const usdcCoinType = `${testAddress('d')}::usdc::USDC`;

describe('createInspectorViewModel', () => {
	it('derives transaction, event, and display data from a transaction result', () => {
		const view = createInspectorViewModel({
			payload: {
				network: 'testnet',
				summary: {
					game: 'coinflip',
					coinType: '0x2::sui::SUI',
					stake: '1000000000',
					stakeDisplay: '1 SUI',
					betCount: '2',
					commands: [{ target: `${packageId}::coinflip::play` }],
					gameInputs: { side: 'tails' },
				},
				plan: {
					target: `${packageId}::coinflip::play`,
					notes: ['Review before approving.'],
				},
				dryRun: {},
				dryRunSummary: {
					success: true,
					events: [
						{
							event: 'BetResultEvent',
							fields: { coin_outcome: 'tails' },
						},
					],
				},
			},
			explicitErrors: [],
		});

		expect(view.coinBadge).toBe('SUI');
		expect(view.transactionEntries).toContainEqual(['Stake', '1 SUI (1000000000 base units)']);
		expect(view.transactionEntries).toContainEqual(['Bets', '2']);
		expect(view.dryRunEntries).toContainEqual(['Coin Outcome', 'tails']);
		expect(view.targets).toEqual([`${packageId}::coinflip::play`, `${packageId}::coinflip::play`]);
		expect(view.notes).toEqual(['Review before approving.']);
	});

	it('presents SweetHouse and NFT transaction plans with feature context', () => {
		const sweetHouseView = createInspectorViewModel({
			payload: {
				network: 'testnet',
				plan: {
					target: `${packageId}::sweethouse::redeem_request`,
					typeArguments: [usdcCoinType],
					requiredInputs: ['owner', 'amount'],
				},
				sweethouse: {
					action: 'redeem-request',
					coinType: usdcCoinType,
					packageId,
					sweetHouseId: objectId,
				},
			},
			explicitErrors: [],
		});
		const nftView = createInspectorViewModel({
			payload: {
				network: 'testnet',
				plan: { target: `${packageId}::nft::mint_to_sender`, requiredInputs: ['owner', 'specId'] },
				nft: { packageId, factoryId: objectId },
			},
			explicitErrors: [],
		});

		expect(sweetHouseView.contextEntries).toContainEqual(['Feature', 'SweetHouse']);
		expect(sweetHouseView.contextEntries).toContainEqual(['Action', 'redeem-request']);
		expect(sweetHouseView.transactionEntries).toContainEqual([
			'Required inputs',
			['owner', 'amount'],
		]);
		expect(nftView.contextEntries).toContainEqual(['Feature', 'NFT']);
	});

	it('recognizes feature metadata carried in built transaction summaries', () => {
		const sweetHouseView = createInspectorViewModel({
			payload: {
				summary: {
					coinType: usdcCoinType,
					stake: '10000000',
					stakeDisplay: '10 USDC',
					gameInputs: { sweetHouseAction: 'deposit' },
				},
			},
			explicitErrors: [],
		});
		const nftView = createInspectorViewModel({
			payload: { summary: { gameInputs: { nftSpecId: '0xspec' } } },
			explicitErrors: [],
		});
		const referralView = createInspectorViewModel({
			payload: { summary: { gameInputs: { referralClaim: 'commission' } } },
			explicitErrors: [],
		});

		expect(sweetHouseView.contextEntries).toContainEqual(['Feature', 'SweetHouse']);
		expect(sweetHouseView.contextEntries).toContainEqual(['Action', 'deposit']);
		expect(sweetHouseView.transactionEntries).toContainEqual([
			'Amount',
			'10 USDC (10000000 base units)',
		]);
		expect(nftView.contextEntries).toContainEqual(['Feature', 'NFT']);
		expect(referralView.contextEntries).toContainEqual(['Feature', 'Referral']);
	});

	it('prioritizes explicit host errors over errors in the tool payload', () => {
		const view = createInspectorViewModel({
			payload: { errors: ['Server-side error'] },
			explicitErrors: ['RangeError: unsupported coin'],
		});

		expect(view.errors).toEqual(['RangeError: unsupported coin']);
	});
});

describe('execution views', () => {
	it('uses the session-wallet view when a session wallet result is available', () => {
		expect(
			resolveAppView({
				sessionWallet: {
					address,
					balances: [
						{
							coinType: '0x2::sui::SUI',
							balanceDisplay: '1',
							symbol: 'SUI',
						},
					],
					funding: { fundingUrl: 'https://example.test/fund' },
				},
			}),
		).toMatchObject({ title: 'Session Wallet' });
	});

	it('uses the status view for direct session-wallet execution', () => {
		expect(
			resolveAppView({
				summary: { game: 'coinflip' },
				execution: {
					wallet: 'session',
					address,
					status: 'success',
					digest: 'digest',
				},
			}),
		).toMatchObject({ title: 'Transaction Status' });
	});

	it('routes read-only game plans to the transaction view and live parameters to game metadata', () => {
		const plan = {
			mode: 'read-only',
			game: 'coinflip',
			plan: { target: `${packageId}::coinflip::play`, requiredInputs: ['owner', 'stake'] },
		};
		const metadata = {
			supportedGames: [{ id: 'coinflip', label: 'Coinflip' }],
			game: { id: 'coinflip', label: 'Coinflip', parameters: { enabled: true } },
		};

		expect(resolveAppView(plan).View).toBe(TransactionView);
		expect(resolveAppView(metadata).View).toBe(GameMetadataView);
	});

	it('uses the transaction inspector for SweetHouse and NFT plans', () => {
		expect(resolveAppView({ sweethouse: {}, plan: {} })).toMatchObject({
			title: 'SweetHouse Transaction',
		});
		expect(resolveAppView({ nft: {}, plan: {} })).toMatchObject({ title: 'NFT Transaction' });
	});
});
