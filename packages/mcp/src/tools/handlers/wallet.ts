// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { optionalOptions } from '@sugarcasino/sdk/utils';
import { resolveCoinDisplayMetadata } from '../../runtime/coins.js';
import { createSugarClient, type SugarClientBundle } from '../../runtime/index.js';
import { formatCoinBalance, runSugarCommand } from '../../utils/index.js';
import { requireNextCursor } from '../../utils/validation.js';
import { resolveBridgeOptions } from '../../wallet/bridge.js';
import { loadCredentials, refreshExecutionStatus, resolveWebOrigin } from '../../wallet/index.js';
import { resolveWalletOwner } from '../../wallet/owner.js';
import type {
	ConnectionInput,
	GetExecutionStatusInput,
	GetWalletBalancesInput,
	ListWalletCoinsInput,
} from '../schemas/index.js';
import { DEFAULT_WALLET_COIN_PAGE_SIZE } from '../schemas/wallet.js';
import type { ToolTextResult } from '../types.js';
import { asTextResponse, getConfigInput } from './shared.js';

const COIN_METADATA_BATCH_SIZE = 8;
/** Unconfigured coin types whose metadata one balance read looks up; others show their type name. */
const MAX_COIN_METADATA_LOOKUPS = 50;
/** Longest a balance read may spend on the provider, across all pages and metadata lookups. */
const BALANCE_READ_TIMEOUT_MS = 30_000;

const CONNECTION_NOTES = {
	login:
		'Started the local Sugar MCP CLI login flow. It opens the correct network in the default browser and writes the paired wallet credentials locally.',
	logout:
		'Started the local Sugar MCP CLI logout flow. It opens the correct network in the default browser and updates local wallet credentials after confirmation.',
} as const;

function connectionBridgeArgs(input: ConnectionInput): Array<string> {
	const args: Array<string> = [];
	if (input.timeoutMs != null) {
		args.push('--timeout-ms', String(input.timeoutMs));
	}
	if (input.maxBodyBytes != null) {
		args.push('--max-body-bytes', String(input.maxBodyBytes));
	}
	return args;
}

async function readWalletBalances({ bundle, owner }: { bundle: SugarClientBundle; owner: string }) {
	const signal = AbortSignal.timeout(BALANCE_READ_TIMEOUT_MS);
	const balances = [];
	const seenCursors = new Set<string>();
	let cursor: string | null = null;
	while (true) {
		// oxlint-disable-next-line no-await-in-loop -- Each page needs the cursor returned by the previous page.
		const result = await bundle.client.core.listBalances({ owner, cursor, signal });
		balances.push(...result.balances);
		if (!result.hasNextPage) {
			break;
		}
		cursor = requireNextCursor({
			cursor: result.cursor,
			seenCursors,
			errorMessage:
				'The provider returned a missing or repeated wallet balance cursor. Retry the balance read.',
		});
	}

	// Resolve metadata in small batches, since anyone can send the wallet many coin types.
	const coinTypes = [...new Set(balances.map((balance) => balance.coinType))];
	const metadata = new Map<string, Awaited<ReturnType<typeof resolveCoinDisplayMetadata>>>();
	for (let index = 0; index < coinTypes.length; index += COIN_METADATA_BATCH_SIZE) {
		const batch = coinTypes.slice(index, index + COIN_METADATA_BATCH_SIZE);
		// oxlint-disable-next-line no-await-in-loop -- Batches bound concurrent provider requests.
		const results = await Promise.all(
			batch.map((coinType, offset) =>
				resolveCoinDisplayMetadata({
					coinType,
					bundle,
					lookup: index + offset < MAX_COIN_METADATA_LOOKUPS,
					signal,
				}),
			),
		);
		for (const [offset, coinType] of batch.entries()) {
			metadata.set(coinType, results[offset]!);
		}
	}
	return balances.map((balance) => {
		const coin = metadata.get(balance.coinType)!;
		return {
			...balance,
			balanceDisplay: formatCoinBalance({ value: balance.balance, decimals: coin.decimals }),
			symbol: coin.symbol,
		};
	});
}

export async function getWalletBalancesTool(
	input: GetWalletBalancesInput,
): Promise<ToolTextResult> {
	const bundle = createSugarClient(getConfigInput(input));
	const owner = await resolveWalletOwner({ input, bundle });
	const balances = await readWalletBalances({ bundle, owner });
	return asTextResponse({
		network: bundle.config.network,
		config: bundle.config,
		wallet: { owner, balances },
	});
}

export async function listWalletCoinsTool(input: ListWalletCoinsInput): Promise<ToolTextResult> {
	const bundle = createSugarClient(getConfigInput(input));
	const owner = await resolveWalletOwner({ input, bundle });

	const coinType = input.coinType ?? bundle.config.sdk.coins.sui.coinType;
	const result = await bundle.client.core.listCoins({
		owner,
		coinType,
		...optionalOptions({ cursor: input.cursor }),
		limit: input.limit ?? DEFAULT_WALLET_COIN_PAGE_SIZE,
	});
	const metadata = await resolveCoinDisplayMetadata({
		coinType,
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
					balanceDisplay: formatCoinBalance({ value: coin.balance, decimals: metadata.decimals }),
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
	const { config } = createSugarClient({ network });
	return asTextResponse({ network, config, execution });
}

export async function getConnectionStatusTool(
	input: Pick<ConnectionInput, 'network'>,
): Promise<ToolTextResult> {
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

function startConnectionCommand({
	command,
	input,
}: {
	command: keyof typeof CONNECTION_NOTES;
	input: ConnectionInput;
}): Promise<ToolTextResult> {
	return Promise.try(() => {
		const { config } = createSugarClient(getConfigInput(input));
		// The detached command cannot report an invalid option, so check them all first.
		resolveBridgeOptions(input);
		resolveWebOrigin({ network: config.network });
		const started = runSugarCommand(
			command,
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
				...started,
				note: CONNECTION_NOTES[command],
			},
		});
	});
}

export function sugarLoginTool(input: ConnectionInput): Promise<ToolTextResult> {
	return startConnectionCommand({ command: 'login', input });
}

export function sugarLogoutTool(input: ConnectionInput): Promise<ToolTextResult> {
	return startConnectionCommand({ command: 'logout', input });
}
