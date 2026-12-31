// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { normalizeStructTag } from '@mysten/sui/utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import * as runtime from '../../../src/runtime/index.js';
import {
	getExecutionStatusTool,
	getWalletBalancesTool,
	listWalletCoinsTool,
	sugarLoginTool,
	sugarLogoutTool,
} from '../../../src/tools/handlers/wallet.js';
import * as utils from '../../../src/utils/index.js';
import * as wallet from '../../../src/wallet/index.js';

const testAddress = (fill: string) => `0x${fill.repeat(64)}`;
const pairedAddress = testAddress('a');
describe('wallet tools', () => {
	beforeEach(() => {
		vi.spyOn(wallet, 'loadCredentials').mockResolvedValue({
			version: 1,
			defaultNetwork: 'testnet',
			profiles: {},
		});
		vi.spyOn(utils, 'runSugarCommand').mockReturnValue({ command: '', pid: undefined });
	});

	it('uses the originating network for status and config', async () => {
		const requestId = 'a'.repeat(32);
		vi.spyOn(wallet, 'refreshExecutionStatus').mockResolvedValue({
			requestId,
			network: 'testnet',
			status: 'unconfirmed',
			digest: 'submitted-digest',
		});

		const result = await getExecutionStatusTool({ requestId });

		expect(wallet.refreshExecutionStatus).toHaveBeenCalledExactlyOnceWith(requestId);
		expect(result.structuredContent).toMatchObject({
			network: 'testnet',
			config: { network: 'testnet' },
			execution: {
				requestId,
				network: 'testnet',
				status: 'unconfirmed',
				digest: 'submitted-digest',
			},
		});
	});

	describe('sugar_login', () => {
		it('starts the CLI login flow for the selected network', async () => {
			vi.mocked(utils.runSugarCommand).mockReturnValue({
				command: 'npx -y @sugarcasino/mcp@test login --network mainnet',
				pid: 1234,
			});

			const result = await sugarLoginTool({ network: 'mainnet' });
			const content = z
				.object({
					connection: z.object({ command: z.string(), pid: z.number(), status: z.string() }),
				})
				.parse(result.structuredContent);

			expect(utils.runSugarCommand).toHaveBeenCalledWith('login', '--network', 'mainnet');
			expect(content.connection).toMatchObject({
				command: 'npx -y @sugarcasino/mcp@test login --network mainnet',
				pid: 1234,
				status: 'pending',
			});
		});

		it('passes bridge options to the CLI login flow', async () => {
			vi.mocked(utils.runSugarCommand).mockReturnValue({
				command:
					'npx -y @sugarcasino/mcp@test login --network testnet --timeout-ms 1000 --max-body-bytes 2048',
				pid: 1234,
			});

			await sugarLoginTool({
				network: 'testnet',
				timeoutMs: 1000,
				maxBodyBytes: 2048,
				open: true,
			});

			expect(utils.runSugarCommand).toHaveBeenCalledWith(
				'login',
				'--network',
				'testnet',
				'--timeout-ms',
				'1000',
				'--max-body-bytes',
				'2048',
			);
		});
	});

	it.each([sugarLoginTool, sugarLogoutTool])(
		'rejects invalid bridge options before starting the CLI',
		async (tool) => {
			await expect(tool({ maxBodyBytes: 2_000_000 })).rejects.toThrow(RangeError);
			vi.stubEnv('SUGAR_MCP_BRIDGE_WEB_URL', 'ftp://example.com');
			await expect(tool({})).rejects.toThrow('must use HTTP or HTTPS');
			vi.unstubAllEnvs();
			expect(utils.runSugarCommand).not.toHaveBeenCalled();
		},
	);

	describe('sugar_logout', () => {
		it('starts the CLI logout flow for the selected network', async () => {
			vi.mocked(utils.runSugarCommand).mockReturnValue({
				command: 'npx -y @sugarcasino/mcp@test logout --network testnet',
				pid: 5678,
			});

			const result = await sugarLogoutTool({ network: 'testnet' });
			const content = z
				.object({
					connection: z.object({ command: z.string(), pid: z.number(), status: z.string() }),
				})
				.parse(result.structuredContent);

			expect(utils.runSugarCommand).toHaveBeenCalledWith('logout', '--network', 'testnet');
			expect(content.connection).toMatchObject({
				command: 'npx -y @sugarcasino/mcp@test logout --network testnet',
				pid: 5678,
				status: 'pending',
			});
		});

		it('passes bridge options to the CLI logout flow', async () => {
			vi.mocked(utils.runSugarCommand).mockReturnValue({
				command:
					'npx -y @sugarcasino/mcp@test logout --network mainnet --timeout-ms 1000 --max-body-bytes 2048',
				pid: 5678,
			});

			await sugarLogoutTool({
				network: 'mainnet',
				timeoutMs: 1000,
				maxBodyBytes: 2048,
				open: true,
			});

			expect(utils.runSugarCommand).toHaveBeenCalledWith(
				'logout',
				'--network',
				'mainnet',
				'--timeout-ms',
				'1000',
				'--max-body-bytes',
				'2048',
			);
		});
	});

	describe('get_wallet_balances pagination', () => {
		const owner = pairedAddress;
		const read = () => getWalletBalancesTool({ network: 'testnet', owner });

		it('looks up metadata for at most 50 unknown coin types', async () => {
			const bundle = runtime.createSugarClient({ network: 'testnet' });
			vi.spyOn(runtime, 'createSugarClient').mockReturnValue(bundle);
			vi.spyOn(bundle.client.core, 'listBalances').mockResolvedValueOnce({
				balances: Array.from({ length: 60 }, (_, index) => ({
					balance: '1',
					addressBalance: '1',
					coinBalance: '0',
					coinType: `${owner}::token${index}::TOKEN`,
				})),
				cursor: null,
				hasNextPage: false,
			});
			const metadata = vi
				.spyOn(bundle.client.core, 'getCoinMetadata')
				.mockRejectedValue(new Error('Unavailable'));
			await read();
			expect(metadata).toHaveBeenCalledTimes(50);
		});

		it('preserves page order and unknown precision', async () => {
			const bundle = runtime.createSugarClient({ network: 'testnet' });
			vi.spyOn(runtime, 'createSugarClient').mockReturnValue(bundle);
			const balance = { balance: '1000000', addressBalance: '1000000', coinBalance: '0' };
			const list = vi
				.spyOn(bundle.client.core, 'listBalances')
				.mockResolvedValueOnce({
					balances: [{ ...balance, coinType: bundle.config.sdk.coins.usdc.coinType }],
					cursor: 'next',
					hasNextPage: true,
				})
				.mockResolvedValueOnce({
					balances: [{ ...balance, coinType: `${owner}::token::UNKNOWN` }],
					cursor: null,
					hasNextPage: false,
				});
			vi.spyOn(bundle.client.core, 'getCoinMetadata').mockRejectedValue(new Error('Unavailable'));
			const result = await read();
			expect(list.mock.calls.map(([request]) => [request.owner, request.cursor])).toEqual([
				[owner, null],
				[owner, 'next'],
			]);
			expect(list.mock.calls[0]?.[0].signal).toBeInstanceOf(AbortSignal);
			expect(result.structuredContent).toMatchObject({
				wallet: {
					balances: [
						{ balanceDisplay: '1' },
						{ balanceDisplay: '1000000 base units', symbol: 'UNKNOWN' },
					],
				},
			});
		});

		it.each([null, ''])('rejects a nonterminal page with cursor %j', async (cursor) => {
			const bundle = runtime.createSugarClient({ network: 'testnet' });
			vi.spyOn(runtime, 'createSugarClient').mockReturnValue(bundle);
			const list = vi.spyOn(bundle.client.core, 'listBalances').mockResolvedValueOnce({
				balances: [],
				hasNextPage: true,
				cursor,
			});
			await expect(read()).rejects.toThrow('missing or repeated wallet balance cursor');
			expect(list).toHaveBeenCalledOnce();
			expect(list.mock.calls[0]?.[0]).toMatchObject({ owner, cursor: null });
		});

		it('rejects a repeated wallet balance cursor before requesting that page again', async () => {
			const bundle = runtime.createSugarClient({ network: 'testnet' });
			vi.spyOn(runtime, 'createSugarClient').mockReturnValue(bundle);
			const page = { balances: [], hasNextPage: true };
			const list = vi
				.spyOn(bundle.client.core, 'listBalances')
				.mockRejectedValue(new Error('Unexpected page request'))
				.mockResolvedValueOnce({ ...page, cursor: 'a' })
				.mockResolvedValueOnce({ ...page, cursor: 'b' })
				.mockResolvedValueOnce({ ...page, cursor: 'a' });

			await expect(read()).rejects.toThrow('missing or repeated wallet balance cursor');
			expect(list.mock.calls.map(([request]) => request.cursor)).toEqual([null, 'a', 'b']);
		});
	});

	it.each([
		{
			selection: 'default',
			filter: {},
			expected: `${pairedAddress}::token::CUSTOM`,
			display: '1000000',
		},
		{
			selection: 'short address',
			filter: { coinType: '0x5::token::USD' },
			expected: '0x5::token::USD',
			display: '1',
		},
		{
			selection: 'explicit',
			filter: { coinType: normalizeStructTag('0x5::token::USD') },
			expected: normalizeStructTag('0x5::token::USD'),
			display: '1',
		},
	])(
		'uses the $selection type for the coin query and its display',
		async ({ filter, expected: coinType, display }) => {
			const config = {
				coins: {
					sui: { coinType: `${pairedAddress}::token::CUSTOM`, decimals: 0 },
					usdc: { coinType: '0x5::token::USD', decimals: 6 },
				},
			};
			const bundle = runtime.createSugarClient({ network: 'testnet', config });
			vi.spyOn(runtime, 'createSugarClient').mockReturnValue(bundle);
			const metadata = vi
				.spyOn(bundle.client.core, 'getCoinMetadata')
				.mockRejectedValue(new Error('Unavailable'));
			const list = vi.spyOn(bundle.client.core, 'listCoins').mockResolvedValue({
				objects: [
					{
						objectId: testAddress('b'),
						version: '1',
						digest: 'digest',
						owner: { $kind: 'AddressOwner', AddressOwner: pairedAddress },
						type: `0x2::coin::Coin<${coinType}>`,
						balance: '1000000',
					},
				],
				cursor: null,
				hasNextPage: false,
			});
			const result = await listWalletCoinsTool({
				owner: pairedAddress,
				config,
				cursor: 'next',
				limit: 3,
				...filter,
			});
			expect(metadata).not.toHaveBeenCalled();
			expect(list).toHaveBeenCalledExactlyOnceWith({
				owner: pairedAddress,
				coinType,
				cursor: 'next',
				limit: 3,
			});
			expect(result.structuredContent).toMatchObject({
				wallet: { coins: [{ balanceDisplay: display }] },
			});
		},
	);
});
