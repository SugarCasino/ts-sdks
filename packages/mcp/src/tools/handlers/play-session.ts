// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { optionalOptions } from '@sugarcasino/sdk/utils';
import type { SugarClientBundle } from '../../runtime/client.js';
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
import type {
	OpenPlaySessionInput,
	PlaySessionControlInput,
	ReadConfigInput,
} from '../schemas/index.js';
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

const MS_PER_HOUR = 3_600_000;

/** The session of the local key, live or paused, or null without a key or a session. */
async function findLocalPlaySession({
	bundle,
	owner,
}: {
	bundle: SugarClientBundle;
	owner: string;
}) {
	const signer = await loadPlaySessionSigner();
	const session =
		signer && (await bundle.client.sugar.getPlaySession({ owner, session: signer.toSuiAddress() }));
	return signer && session ? { signer, session } : null;
}

/** The session of the local key, or an error naming the network. */
async function requireLocalPlaySession({
	bundle,
	owner,
}: {
	bundle: SugarClientBundle;
	owner: string;
}) {
	const found = await findLocalPlaySession({ bundle, owner });
	if (found == null) {
		throw new Error(`No play session is open for the paired wallet on ${bundle.config.network}.`);
	}
	return found;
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
	const session = (await loadOrCreatePlaySessionSigner()).toSuiAddress();
	const [allowances, existing] = await Promise.all([
		client.sugar.getPlaySessionAllowances({ owner }),
		client.sugar.getPlaySession({ owner, session }),
	]);
	// One session per wallet per device: a live or paused one is resumed or closed, not replaced.
	const own = existing?.allowances ?? [];
	if (own.some(({ status }) => status === 'active' || status === 'paused')) {
		throw new Error(
			`The paired wallet already has a play session on this device. Call "${TOOL_NAMES.resumePlaySession}" to resume it, or "${TOOL_NAMES.closePlaySession}" to close it before opening another.`,
		);
	}
	const nowMs = Date.now();
	const transaction = client.sugar.tx.playSession.open({
		owner,
		session,
		coins,
		expiresAtMs:
			nowMs + Math.round((input.durationHours ?? DEFAULT_PLAY_SESSION_HOURS) * MS_PER_HOUR),
		gasFloat: toBaseUnits({
			value: input.gasFloat ?? DEFAULT_PLAY_SESSION_GAS_FLOAT,
			fieldName: 'gasFloat',
			decimals: config.sdk.coins.sui.decimals,
		}),
		// Expired allowances and this key's used-up session go; other devices' sessions stay.
		revoke: allowances.filter(
			({ status, allowanceId }) =>
				status === 'expired' ||
				own.some((ownAllowance) => ownAllowance.allowanceId === allowanceId),
		),
		...optionalOptions({ gasBudget: input.gasBudget }),
	});
	return finishTransaction({ mode, transaction, bundle, context: { gasBudget: input.gasBudget } });
}

export async function getPlaySessionTool(input: ReadConfigInput): Promise<ToolTextResult> {
	const bundle = createSugarClient(getConfigInput(input));
	const { config, client } = bundle;
	const owner = await resolvePlaySessionOwner({ bundle });
	const found = await findLocalPlaySession({ bundle, owner });
	const sessionAddress = (found?.signer ?? (await loadPlaySessionSigner()))?.toSuiAddress();
	if (sessionAddress == null || found == null) {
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
	const { allowances } = found.session;
	const { balance } = await client.core.getBalance({
		owner: sessionAddress,
		coinType: config.sdk.coins.sui.coinType,
	});
	const statuses = new Set(allowances.map(({ status }) => status));
	return asTextResponse({
		network: config.network,
		config,
		playSession: {
			status: statuses.has('expired')
				? 'expired'
				: statuses.has('paused')
					? 'paused'
					: statuses.has('active')
						? 'open'
						: 'limit-reached',
			owner,
			sessionAddress,
			gasBalance: balance.balance,
			gasBalanceDisplay: formatCoinBalance(balance.balance, config.sdk.coins.sui.decimals),
			allowances: allowances.map(
				({ coinType, allowanceId, status, stakeLimit, spent, expiresAtMs }) => {
					const { decimals } = resolveCoinMetadata({ config, coinType });
					return {
						coinType,
						allowanceId,
						status,
						stakeLimit: stakeLimit?.toString() ?? null,
						stakeLimitDisplay:
							stakeLimit == null ? 'no limit' : formatCoinBalance(stakeLimit.toString(), decimals),
						spent: spent.toString(),
						spentDisplay: formatCoinBalance(spent.toString(), decimals),
						expiresAt: expiresAtMs == null ? null : new Date(expiresAtMs).toISOString(),
					};
				},
			),
		},
	});
}

export async function endPlaySessionTool(
	input: Pick<ReadConfigInput, 'network'>,
): Promise<ToolTextResult> {
	const bundle = createSugarClient(getConfigInput(input));
	const { config, client } = bundle;
	const owner = await resolvePlaySessionOwner({ bundle });
	const { signer, session } = await requireLocalPlaySession({ bundle, owner });
	const execution = await executeSessionTransaction({
		transaction: client.sugar.tx.playSession.end({
			session: signer.toSuiAddress(),
			termsId: session.termsId,
			// `end_session` accepts only allowances the key still holds.
			allowances: session.allowances.filter(({ spender }) => spender != null),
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
			status: execution.status === 'success' ? 'paused' : 'failed',
		},
	});
}

/** Owner-signed pause, resume or close of the local key's session, through browser approval. */
async function controlPlaySession(
	input: PlaySessionControlInput,
	action: 'pause' | 'resume' | 'close',
): Promise<ToolTextResult> {
	const mode = input.mode ?? 'build';
	assertTrustedExecutionConfig({ mode, input });
	const bundle = createSugarClient(getConfigInput(input));
	const owner = await resolvePlaySessionOwner({ bundle });
	const { session } = await requireLocalPlaySession({ bundle, owner });
	const { playSession } = bundle.client.sugar.tx;
	const options = { owner, ...optionalOptions({ gasBudget: input.gasBudget }) };
	let transaction;
	if (action === 'close') {
		transaction = playSession.revoke({ ...options, allowances: session.allowances });
	} else {
		// Pause what the key holds; resume what is paused: play_session refuses expired or used-up.
		const allowances = session.allowances.filter(({ status }) =>
			action === 'pause' ? status === 'active' || status === 'limit-reached' : status === 'paused',
		);
		if (allowances.length === 0) {
			throw new Error(
				action === 'pause'
					? 'The play session is not running: nothing to pause.'
					: `The play session has nothing to resume: it is running, expired or used up. Call "${TOOL_NAMES.getPlaySession}" to check it.`,
			);
		}
		transaction = playSession[action]({ ...options, termsId: session.termsId, allowances });
	}
	return finishTransaction({ mode, transaction, bundle, context: { gasBudget: input.gasBudget } });
}

export function pausePlaySessionTool(input: PlaySessionControlInput): Promise<ToolTextResult> {
	return controlPlaySession(input, 'pause');
}

export function resumePlaySessionTool(input: PlaySessionControlInput): Promise<ToolTextResult> {
	return controlPlaySession(input, 'resume');
}

export function closePlaySessionTool(input: PlaySessionControlInput): Promise<ToolTextResult> {
	return controlPlaySession(input, 'close');
}
