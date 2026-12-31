import { SuiGrpcClient } from '@mysten/sui/grpc';
import { SUI_TYPE_ARG } from '@mysten/sui/utils';
import { describe, expect, it, vi } from 'vitest';
import { sugar } from '@sugarcasino/sdk';
import { buildPvPTransaction } from '@/lib/transaction-builders';

const owner = '0x1';
const coinType = SUI_TYPE_ARG;
const form = { gameId: ' 0x3 ' };
const review = { id: '0x3', coin_type: coinType, stake_per_player: '9007199254740993' };

const client = new SuiGrpcClient({
	network: 'testnet',
	baseUrl: 'http://localhost',
}).$extend(sugar());

describe('PvP join transaction', () => {
	it.each([
		['a saved game ID alone', undefined],
		['a different lobby ID', { ...review, id: '0x4' }],
		['a different lobby currency', { ...review, coin_type: '0x5::usdc::USDC' }],
	])('requires a matching review for %s', (_label, reviewedLobby) => {
		const joinGame = vi.spyOn(client.sugar.tx.pvpCoinflip, 'joinGame');
		expect(() =>
			buildPvPTransaction({
				client,
				action: 'join',
				form,
				owner,
				coinDecimals: 9,
				coinType,
				reviewedLobby,
			}),
		).toThrow('Select a PvP lobby card');
		expect(joinGame).not.toHaveBeenCalled();
	});

	it('preserves the game-ID-only cancel flow', () => {
		const cancelGame = vi.spyOn(client.sugar.tx.pvpCoinflip, 'cancelGame');
		buildPvPTransaction({ client, action: 'cancel', form, owner, coinDecimals: 9, coinType });
		expect(cancelGame).toHaveBeenCalledWith({ owner, coinType, gameId: '0x3' });
	});
});
