// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import * as runtime from '../../../src/runtime/index.js';
import * as shared from '../../../src/tools/handlers/shared.js';
import {
	fundSessionWalletTool,
	getExecutionStatusTool,
	getSessionWalletTool,
	setupSessionWalletTool,
	sugarLoginTool,
	sugarLogoutTool,
} from '../../../src/tools/handlers/wallet.js';
import { toolOutputSchema } from '../../../src/tools/schemas/output.js';
import * as utils from '../../../src/utils/index.js';
import * as wallet from '../../../src/wallet/index.js';

const testAddress = (fill: string) => `0x${fill.repeat(64)}`;
const pairedAddress = testAddress('a');
const sessionAddress = testAddress('b');
const sessionWallet = {
	id: 'wallet-1',
	name: 'Daily bets',
	address: sessionAddress,
	createdAt: '2026-01-01T00:00:00Z',
	source: 'created' as const,
};

describe('wallet tools', () => {
	beforeEach(() => {
		vi.spyOn(wallet, 'createSessionWalletSetup').mockImplementation(() => Promise.resolve());
		vi.spyOn(wallet, 'listSessionWallets').mockResolvedValue([sessionWallet]);
		vi.spyOn(wallet, 'loadCredentials').mockResolvedValue({
			version: 1,
			defaultNetwork: 'testnet',
			profiles: {},
		});
		vi.spyOn(wallet, 'loadSessionWallet').mockResolvedValue(null);
		vi.spyOn(utils, 'runSugarCommand').mockReturnValue({ command: '', pid: undefined });
	});

	it('uses the originating network for status and config with a legacy network argument', async () => {
		const requestId = 'a'.repeat(32);
		vi.spyOn(wallet, 'refreshExecutionStatus').mockResolvedValue({
			requestId,
			network: 'testnet',
			status: 'unconfirmed',
			digest: 'submitted-digest',
		});

		const result = await getExecutionStatusTool({ requestId, network: 'mainnet' });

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
					'npx -y @sugarcasino/mcp@test login --network testnet --timeout-ms 1000 --max-body-bytes 2048 --no-open',
				pid: 1234,
			});

			await sugarLoginTool({
				network: 'testnet',
				timeoutMs: 1000,
				maxBodyBytes: 2048,
				noOpen: true,
			});

			expect(utils.runSugarCommand).toHaveBeenCalledWith(
				'login',
				'--network',
				'testnet',
				'--timeout-ms',
				'1000',
				'--max-body-bytes',
				'2048',
				'--no-open',
			);
		});
	});

	describe('setup_session_wallet', () => {
		it('opens setup in the local browser for the selected network', async () => {
			const result = await setupSessionWalletTool({
				network: 'testnet',
			});

			expect(wallet.createSessionWalletSetup).toHaveBeenCalledWith({
				accountUrl: 'https://mcp.testnet.sugar.win/account',
			});
			expect(result.structuredContent).toMatchObject({
				network: 'testnet',
				sessionWallet: {
					status: 'setup-pending',
				},
			});
		});
	});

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
					'npx -y @sugarcasino/mcp@test logout --network mainnet --timeout-ms 1000 --max-body-bytes 2048 --no-open',
				pid: 5678,
			});

			await sugarLogoutTool({
				network: 'mainnet',
				timeoutMs: 1000,
				maxBodyBytes: 2048,
				open: false,
			});

			expect(utils.runSugarCommand).toHaveBeenCalledWith(
				'logout',
				'--network',
				'mainnet',
				'--timeout-ms',
				'1000',
				'--max-body-bytes',
				'2048',
				'--no-open',
			);
		});
	});

	describe('get_session_wallet', () => {
		const listBalances = vi.fn<runtime.SugarClientBundle['client']['core']['listBalances']>();
		beforeEach(() => {
			const bundle = runtime.createSugarClient({ network: 'testnet' });
			vi.spyOn(runtime, 'createSugarClient').mockReturnValue(bundle);
			vi.spyOn(bundle.client.core, 'listBalances').mockImplementation(listBalances);
			vi.spyOn(shared, 'resolveCoinDisplayMetadata').mockResolvedValue({
				symbol: 'SUI',
				decimals: 9,
			});
			listBalances.mockReset().mockResolvedValue({
				balances: [
					{
						coinType: '0x2::sui::SUI',
						balance: '1200000000',
						addressBalance: '1200000000',
						coinBalance: '0',
					},
				],
				cursor: null,
				hasNextPage: false,
			});
		});
		it('returns formatted balances and a paired-wallet funding URL', async () => {
			vi.mocked(wallet.loadCredentials).mockResolvedValue({
				version: 1,
				defaultNetwork: 'testnet',
				profiles: {
					testnet: {
						address: pairedAddress,
						walletType: 'wallet',
						frontendOrigin: 'https://mcp.testnet.sugar.win',
						connectedAt: sessionWallet.createdAt,
					},
				},
			});

			const result = await getSessionWalletTool({ network: 'testnet' });
			const content = z
				.object({
					sessionWallet: z.object({
						status: z.string(),
						selectedSessionWalletId: z.string(),
						name: z.string(),
						balances: z.array(z.object({ balanceDisplay: z.string(), symbol: z.string() })),
						funding: z.object({
							addressQrCodeDataUrl: z.string(),
							fundingUrl: z.string().optional().optional(),
						}),
					}),
				})
				.parse(result.structuredContent);
			const fundingUrl = new URL(content.sessionWallet.funding.fundingUrl!);

			expect(content.sessionWallet.status).toBe('ready');
			expect(content.sessionWallet.selectedSessionWalletId).toBe('wallet-1');
			expect(content.sessionWallet.name).toBe('Daily bets');
			expect(content.sessionWallet.balances).toEqual([
				expect.objectContaining({ balanceDisplay: '1.2', symbol: 'SUI' }),
			]);
			expect(content.sessionWallet.funding.addressQrCodeDataUrl).toBe(
				utils.createQrCodeDataUrl({ text: sessionAddress }),
			);
			expect(fundingUrl.pathname).toBe('/fund-session-wallet');
			expect(fundingUrl.searchParams.get('destination')).toBe(sessionAddress);
			expect(fundingUrl.searchParams.get('owner')).toBe(pairedAddress);
		});

		it('returns a setup view model when no wallet exists', async () => {
			vi.mocked(wallet.listSessionWallets).mockResolvedValue([]);

			const result = await getSessionWalletTool({ network: 'testnet' });
			expect(wallet.createSessionWalletSetup).not.toHaveBeenCalled();
			expect(JSON.stringify(result)).not.toContain('setupUrl');
			expect(result.structuredContent).toMatchObject({
				sessionWallet: {
					status: 'setup-required',
					wallets: [],
					note: expect.stringContaining('shared by mainnet and testnet') as unknown,
				},
			});
		});

		it('selects a specific wallet from the returned snapshot', async () => {
			const secondWallet = { ...sessionWallet, id: 'wallet-2', address: testAddress('c') };
			const wallets = [sessionWallet, secondWallet];
			vi.mocked(wallet.listSessionWallets).mockResolvedValue(wallets);

			const result = await getSessionWalletTool({
				network: 'testnet',
				sessionWalletId: secondWallet.id,
			});

			expect(wallet.listSessionWallets).toHaveBeenCalledTimes(1);
			expect(wallet.loadSessionWallet).not.toHaveBeenCalled();
			expect(result.structuredContent).toMatchObject({
				sessionWallet: { status: 'ready', selectedSessionWalletId: secondWallet.id, wallets },
			});
			expect(listBalances).toHaveBeenCalledWith({ owner: secondWallet.address, cursor: null });
		});

		it('returns setup guidance for an unknown wallet ID', async () => {
			const result = await getSessionWalletTool({ network: 'testnet', sessionWalletId: 'missing' });
			expect(result.structuredContent).toMatchObject({
				sessionWallet: { status: 'setup-required', wallets: [sessionWallet] },
			});
			expect(listBalances).not.toHaveBeenCalled();
		});

		it('loads every balance page', async () => {
			listBalances
				.mockResolvedValueOnce({
					balances: [
						{
							coinType: '0x2::sui::SUI',
							balance: '1000000000',
							addressBalance: '1000000000',
							coinBalance: '0',
						},
					],
					cursor: 'next-page',
					hasNextPage: true,
				})
				.mockResolvedValueOnce({
					balances: [
						{
							coinType: '0x3::usdc::USDC',
							balance: '2500000',
							addressBalance: '2500000',
							coinBalance: '0',
						},
					],
					cursor: null,
					hasNextPage: false,
				});

			const result = await getSessionWalletTool({ network: 'testnet' });
			const content = z
				.object({
					sessionWallet: z.object({ balances: z.array(z.object({ coinType: z.string() })) }),
				})
				.parse(result.structuredContent);

			expect(listBalances).toHaveBeenNthCalledWith(1, {
				owner: sessionAddress,
				cursor: null,
			});
			expect(listBalances).toHaveBeenNthCalledWith(2, {
				owner: sessionAddress,
				cursor: 'next-page',
			});
			expect(content.sessionWallet.balances).toHaveLength(2);
		});

		it('explains how to enable funding when no wallet is paired', async () => {
			const result = await getSessionWalletTool({ network: 'testnet' });
			const content = z
				.object({
					sessionWallet: z.object({
						funding: z.object({ fundingUrl: z.string().optional().optional(), note: z.string() }),
					}),
				})
				.parse(result.structuredContent);

			expect(content.sessionWallet.funding).not.toHaveProperty('fundingUrl');
			expect(content.sessionWallet.funding.note).toContain('sugar_login');
		});

		it('returns JSON-safe structured content when no wallet is paired', async () => {
			const result = await getSessionWalletTool({ network: 'testnet' });

			expect(toolOutputSchema.safeParse(result.structuredContent).success).toBe(true);
		});
	});

	describe('fund_session_wallet', () => {
		it('returns a prefilled funding URL only when both wallets exist', async () => {
			vi.mocked(wallet.loadCredentials).mockResolvedValue({
				version: 1,
				defaultNetwork: 'testnet',
				profiles: {
					testnet: {
						address: pairedAddress,
						walletType: 'wallet',
						frontendOrigin: 'https://mcp.testnet.sugar.win',
						connectedAt: sessionWallet.createdAt,
					},
				},
			});
			vi.mocked(wallet.loadSessionWallet).mockResolvedValue(sessionWallet);

			const result = await fundSessionWalletTool({ network: 'testnet' });
			const content = z
				.object({ sessionWallet: z.object({ fundingUrl: z.string() }) })
				.parse(result.structuredContent);
			const url = new URL(content.sessionWallet.fundingUrl);

			expect(url.pathname).toBe('/fund-session-wallet');
			expect(url.searchParams.get('destination')).toBe(sessionAddress);
			expect(url.searchParams.get('owner')).toBe(pairedAddress);
			expect(url.searchParams.get('network')).toBe('testnet');
		});

		it('requires a paired wallet', async () => {
			vi.mocked(wallet.loadSessionWallet).mockResolvedValue(sessionWallet);

			await expect(fundSessionWalletTool({ network: 'testnet' })).rejects.toThrow(
				'Call "sugar_login" first',
			);
		});
	});
});
