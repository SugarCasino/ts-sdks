// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { optionalOptions } from '@sugarcasino/sdk/utils';
import { coinMetadataForAmount, resolveCoinMetadata } from '../../runtime/coins.js';
import {
	createSugarClient,
	executeSessionTransaction,
	type ToolTextResult,
} from '../../runtime/index.js';
import { formatCoinBalance, toBaseUnits } from '../../utils/index.js';
import { resolvePlaySessionOwner } from '../../wallet/play-session.js';
import {
	loadOrCreatePlaySessionSigner,
	loadPlaySessionSigner,
} from '../../wallet/session-storage.js';
import { TOOL_NAMES } from '../names.js';
import type { OpenPlaySessionInput, ReadConfigInput } from '../schemas/index.js';
import {
	DEFAULT_PLAY_SESSION_GAS_FLOAT,
	DEFAULT_PLAY_SESSION_HOURS,
} from '../schemas/play-session.js';
import {
	assertTrustedExecutionConfig,
	asTextResponse,
	finishTransaction,
	getConfigInput,
} from './shared.js';

/** Name stored in the allowances, so the owner can tell this session from those of other devices. */
const PLAY_SESSION_NAME = 'Sugar MCP';
const MS_PER_HOUR = 3_600_000;

function isExpired({ expiresAtMs }: { expiresAtMs: number | null }, nowMs: number): boolean {
	return (expiresAtMs ?? Infinity) <= nowMs;
}

export async function openPlaySessionTool(input: OpenPlaySessionInput): Promise<ToolTextResult> {
	const mode = input.mode ?? 'build';
	assertTrustedExecutionConfig({ mode, input });
	const bundle = createSugarClient(getConfigInput(input));
	const { config, client } = bundle;
	const owner = await resolvePlaySessionOwner({ bundle });
	const coins = input.coins.map(({ coinType, stakeLimit }) => {
		const coin = coinMetadataForAmount({ config, coinType });
		return {
			coinType: coin.coinType,
			stakeLimit: toBaseUnits({
				value: stakeLimit,
				fieldName: 'stakeLimit',
				decimals: coin.decimals,
			}),
		};
	});
	const allowances = await client.sugar.getPlaySessionAllowances({ owner });
	const session = (await loadOrCreatePlaySessionSigner()).toSuiAddress();
	const nowMs = Date.now();
	const transaction = client.sugar.tx.playSession.open({
		owner,
		session,
		coins,
		name: PLAY_SESSION_NAME,
		expiresAtMs:
			nowMs + Math.round((input.durationHours ?? DEFAULT_PLAY_SESSION_HOURS) * MS_PER_HOUR),
		gasFloat: toBaseUnits({
			value: input.gasFloat ?? DEFAULT_PLAY_SESSION_GAS_FLOAT,
			fieldName: 'gasFloat',
			decimals: config.sdk.coins.sui.decimals,
		}),
		// Dead allowances and this key's earlier session go; live sessions of other devices stay.
		revoke: allowances.filter(
			(allowance) =>
				allowance.spender == null || allowance.spender === session || isExpired(allowance, nowMs),
		),
		...optionalOptions({ gasBudget: input.gasBudget }),
	});
	return finishTransaction({ mode, transaction, bundle, context: { gasBudget: input.gasBudget } });
}

export async function getPlaySessionTool(input: ReadConfigInput): Promise<ToolTextResult> {
	const bundle = createSugarClient(getConfigInput(input));
	const { config, client } = bundle;
	const owner = await resolvePlaySessionOwner({ bundle });
	const sessionAddress = (await loadPlaySessionSigner())?.toSuiAddress();
	const allowances =
		sessionAddress == null
			? []
			: (await client.sugar.getPlaySessionAllowances({ owner })).filter(
					({ spender }) => spender === sessionAddress,
				);
	if (sessionAddress == null || allowances.length === 0) {
		return asTextResponse({
			network: config.network,
			config,
			playSession: {
				status: 'closed',
				owner,
				...optionalOptions({ sessionAddress }),
				note: `Call "${TOOL_NAMES.openPlaySession}" to let the local session key stake from the paired wallet within limits it approves.`,
			},
		});
	}
	const { balance } = await client.core.getBalance({
		owner: sessionAddress,
		coinType: config.sdk.coins.sui.coinType,
	});
	const nowMs = Date.now();
	return asTextResponse({
		network: config.network,
		config,
		playSession: {
			status: allowances.some((allowance) => isExpired(allowance, nowMs)) ? 'expired' : 'open',
			owner,
			sessionAddress,
			gasBalance: balance.balance,
			gasBalanceDisplay: formatCoinBalance(balance.balance, config.sdk.coins.sui.decimals),
			allowances: allowances.map(({ coinType, allowanceId, stakeLimit, spent, expiresAtMs }) => {
				const { decimals } = resolveCoinMetadata({ config, coinType });
				return {
					coinType,
					allowanceId,
					stakeLimit: stakeLimit?.toString() ?? null,
					stakeLimitDisplay:
						stakeLimit == null ? 'no limit' : formatCoinBalance(stakeLimit.toString(), decimals),
					spent: spent.toString(),
					spentDisplay: formatCoinBalance(spent.toString(), decimals),
					expiresAt: expiresAtMs == null ? null : new Date(expiresAtMs).toISOString(),
				};
			}),
		},
	});
}

export async function endPlaySessionTool(
	input: Pick<ReadConfigInput, 'network'>,
): Promise<ToolTextResult> {
	const bundle = createSugarClient(getConfigInput(input));
	const { config, client } = bundle;
	const owner = await resolvePlaySessionOwner({ bundle });
	const signer = await loadPlaySessionSigner();
	const session =
		signer && (await client.sugar.getPlaySession({ owner, session: signer.toSuiAddress() }));
	if (!signer || !session) {
		throw new Error(`No play session is open for the paired wallet on ${config.network}.`);
	}
	const execution = await executeSessionTransaction({
		transaction: client.sugar.tx.playSession.end({
			session: signer.toSuiAddress(),
			termsId: session.termsId,
			allowances: session.allowances,
			refund: { owner },
		}),
		client,
		signer,
	});
	return asTextResponse({
		network: config.network,
		config,
		playSession: {
			owner,
			...execution,
			status: execution.status === 'success' ? 'ended' : 'failed',
		},
	});
}
