// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { createSugarClient, type ToolTextResult } from '../../runtime/index.js';
import { createQrCodeDataUrl, formatBaseUnitAmount, runSugarCommand } from '../../utils/index.js';
import { optionalOptions } from '../../utils/options.js';
import {
	createSessionWalletSetup,
	listSessionWallets,
	loadCredentials,
	loadSessionWallet,
	refreshExecutionStatus,
	resolveWebOrigin,
} from '../../wallet/index.js';
import { selectSessionWallet } from '../../wallet/session-storage.js';
import { TOOL_NAMES } from '../names.js';
import type {
	ConnectionInput,
	GetExecutionStatusInput,
	GetWalletBalancesInput,
	ListWalletCoinsInput,
	SessionWalletInput,
} from '../schemas/index.js';
import { DEFAULT_WALLET_COIN_PAGE_SIZE } from '../schemas/wallet.js';
import {
	asTextResponse,
	getConfigInput,
	resolveCoinDisplayMetadata,
	resolveWalletOwner,
} from './shared.js';

function connectionBridgeArgs(input: ConnectionInput): Array<string> {
	const args: Array<string> = [];
	if (input.timeoutMs != null) {
		args.push('--timeout-ms', String(input.timeoutMs));
	}
	if (input.maxBodyBytes != null) {
		args.push('--max-body-bytes', String(input.maxBodyBytes));
	}
	if (input.noOpen === true || input.open === false) {
		args.push('--no-open');
	}
	return args;
}

export async function getWalletBalancesTool(
	input: GetWalletBalancesInput,
): Promise<ToolTextResult> {
	const bundle = createSugarClient(getConfigInput(input));
	const owner = await resolveWalletOwner({ input, bundle });
	const balances = [];
	let cursor: string | null = null;
	let hasNextPage = false;
	do {
		// oxlint-disable-next-line no-await-in-loop -- Each page needs the cursor returned by the previous page.
		const result = await bundle.client.core.listBalances({ owner, cursor });
		balances.push(...result.balances);
		cursor = result.cursor;
		hasNextPage = result.hasNextPage;
	} while (hasNextPage && cursor != null && cursor !== '');

	const metadata = new Map(
		await Promise.all(
			balances.map(
				async (balance) =>
					[
						balance.coinType,
						await resolveCoinDisplayMetadata({ coinType: balance.coinType, bundle }),
					] as const,
			),
		),
	);
	return asTextResponse({
		network: bundle.config.network,
		config: bundle.config,
		wallet: {
			owner,
			balances: balances.map((balance) => {
				const coin = metadata.get(balance.coinType)!;
				return {
					...balance,
					balanceDisplay: formatBaseUnitAmount({ value: balance.balance, decimals: coin.decimals }),
					symbol: coin.symbol,
				};
			}),
		},
	});
}

export async function listWalletCoinsTool(input: ListWalletCoinsInput): Promise<ToolTextResult> {
	const bundle = createSugarClient(getConfigInput(input));
	const owner = await resolveWalletOwner({ input, bundle });

	const result = await bundle.client.core.listCoins({
		owner,
		...optionalOptions({ coinType: input.coinType, cursor: input.cursor }),
		limit: input.limit ?? DEFAULT_WALLET_COIN_PAGE_SIZE,
	});
	const metadata = await resolveCoinDisplayMetadata({
		coinType: input.coinType ?? bundle.config.sdk.coins.sui.coinType,
		bundle,
	});
	return asTextResponse({
		network: bundle.config.network,
		config: bundle.config,
		wallet: {
			owner,
			coins: result.objects.map((coin) => {
				return {
					...coin,
					balanceDisplay: formatBaseUnitAmount({
						value: coin.balance,
						decimals: metadata.decimals,
					}),
					symbol: metadata.symbol,
				};
			}),
			nextCursor: result.cursor,
			hasNextPage: result.hasNextPage,
		},
	});
}

export async function getExecutionStatusTool(
	input: GetExecutionStatusInput,
): Promise<ToolTextResult> {
	const execution = await refreshExecutionStatus(input.requestId);
	if (!execution) {
		throw new Error('Unknown execution request. It may have expired or this MCP server restarted.');
	}
	const { network } = execution;
	const { config } = createSugarClient({ ...getConfigInput(input), network });
	return asTextResponse({ network, config, execution });
}

export async function getConnectionStatusTool(input: ConnectionInput): Promise<ToolTextResult> {
	const { config } = createSugarClient(getConfigInput(input));
	const {
		profiles: { [config.network]: profile },
	} = await loadCredentials();
	return asTextResponse({
		network: config.network,
		config,
		connection: profile
			? {
					connected: true,
					address: profile.address,
					walletType: profile.walletType,
					status: 'connected',
				}
			: { connected: false, status: 'logged-out' },
	});
}

export function sugarLoginTool(input: ConnectionInput): Promise<ToolTextResult> {
	return Promise.try(() => {
		const { config } = createSugarClient(getConfigInput(input));
		const command = runSugarCommand(
			'login',
			'--network',
			config.network,
			...connectionBridgeArgs(input),
		);
		return asTextResponse({
			network: config.network,
			config,
			connection: {
				connected: false,
				status: 'pending',
				...command,
				note: 'Started the local Sugar MCP CLI login flow. It opens the correct network in the default browser and writes the paired wallet credentials locally.',
			},
		});
	});
}

export function sugarLogoutTool(input: ConnectionInput): Promise<ToolTextResult> {
	return Promise.try(() => {
		const { config } = createSugarClient(getConfigInput(input));
		const command = runSugarCommand(
			'logout',
			'--network',
			config.network,
			...connectionBridgeArgs(input),
		);
		return asTextResponse({
			network: config.network,
			config,
			connection: {
				connected: false,
				status: 'pending',
				...command,
				note: 'Started the local Sugar MCP CLI logout flow. It opens the correct network in the default browser and updates local wallet credentials after confirmation.',
			},
		});
	});
}

export async function setupSessionWalletTool(input: SessionWalletInput): Promise<ToolTextResult> {
	const { config } = createSugarClient(getConfigInput(input));
	await createSessionWalletSetup({
		accountUrl: new URL('/account', resolveWebOrigin({ network: config.network })).toString(),
	});
	return asTextResponse({
		network: config.network,
		config,
		sessionWallet: {
			status: 'setup-pending',
			note: 'Continue in the local browser to create or recover a named session wallet shared by mainnet and testnet. The recovery phrase is intentionally never returned through MCP.',
		},
	});
}

export async function getSessionWalletTool(input: SessionWalletInput): Promise<ToolTextResult> {
	const bundle = createSugarClient(getConfigInput(input));
	const [wallets, credentials] = await Promise.all([listSessionWallets(), loadCredentials()]);
	const wallet = selectSessionWallet(wallets, input.sessionWalletId);
	if (!wallet) {
		return asTextResponse({
			network: bundle.config.network,
			config: bundle.config,
			sessionWallet: {
				status: 'setup-required',
				wallets,
				note:
					input.sessionWalletId != null && input.sessionWalletId !== ''
						? `No local session wallet exists with that ID. Create or recover a named session wallet, or call "${TOOL_NAMES.getSessionWallet}" without sessionWalletId to use the first wallet.`
						: `Call "${TOOL_NAMES.setupSessionWallet}" to create or recover a named wallet shared by mainnet and testnet.`,
			},
		});
	}

	const balances = [];
	let cursor: string | null = null;
	let hasNextPage = false;
	do {
		// oxlint-disable-next-line no-await-in-loop -- Each page needs the cursor returned by the previous page.
		const result = await bundle.client.core.listBalances({
			owner: wallet.address,
			cursor,
		});
		balances.push(...result.balances);
		cursor = result.cursor;
		hasNextPage = result.hasNextPage;
	} while (hasNextPage && cursor != null && cursor !== '');

	const metadata = new Map(
		await Promise.all(
			balances.map(
				async (balance) =>
					[
						balance.coinType,
						await resolveCoinDisplayMetadata({ coinType: balance.coinType, bundle }),
					] as const,
			),
		),
	);
	const addressQrCodeDataUrl = createQrCodeDataUrl({ text: wallet.address });
	const pairedWallet = credentials.profiles[bundle.config.network];
	const fundingUrl = pairedWallet
		? (() => {
				const url = new URL(
					'/fund-session-wallet',
					resolveWebOrigin({ network: bundle.config.network }),
				);
				url.searchParams.set('destination', wallet.address);
				url.searchParams.set('owner', pairedWallet.address);
				url.searchParams.set('network', bundle.config.network);
				return url.toString();
			})()
		: undefined;
	return asTextResponse({
		network: bundle.config.network,
		config: bundle.config,
		sessionWallet: {
			status: 'ready',
			selectedSessionWalletId: wallet.id,
			wallets,
			...wallet,
			balances: balances.map((balance) => {
				const coin = metadata.get(balance.coinType)!;
				return {
					...balance,
					balanceDisplay: formatBaseUnitAmount({ value: balance.balance, decimals: coin.decimals }),
					symbol: coin.symbol,
				};
			}),
			funding: {
				address: wallet.address,
				addressQrCodeDataUrl,
				...(fundingUrl != null && fundingUrl !== '' ? { fundingUrl } : {}),
				note:
					fundingUrl != null && fundingUrl !== ''
						? 'Open the funding URL to select a coin and amount from the paired wallet, then approve the transfer in the browser.'
						: `Pair a wallet on ${bundle.config.network} with "${TOOL_NAMES.sugarLogin}" before opening the funding flow.`,
			},
		},
	});
}

export async function fundSessionWalletTool(input: SessionWalletInput): Promise<ToolTextResult> {
	const { config } = createSugarClient(getConfigInput(input));
	const [credentials, sessionWallet] = await Promise.all([
		loadCredentials(),
		loadSessionWallet(input.sessionWalletId),
	]);
	const profile = credentials.profiles[config.network];
	if (!profile) {
		throw new Error(
			`No wallet is connected for this network. Call "${TOOL_NAMES.sugarLogin}" first.`,
		);
	}
	if (!sessionWallet) {
		throw new Error(`No session wallet exists. Call "${TOOL_NAMES.setupSessionWallet}" first.`);
	}

	const fundingUrl = new URL('/fund-session-wallet', resolveWebOrigin({ network: config.network }));
	fundingUrl.searchParams.set('destination', sessionWallet.address);
	fundingUrl.searchParams.set('owner', profile.address);
	fundingUrl.searchParams.set('network', config.network);

	return asTextResponse({
		network: config.network,
		config,
		sessionWallet: {
			id: sessionWallet.id,
			name: sessionWallet.name,
			address: sessionWallet.address,
			fundingUrl: fundingUrl.toString(),
			note: 'Open this URL to select a coin and amount from the connected wallet. The transfer is reviewed and signed in the browser.',
		},
	});
}
