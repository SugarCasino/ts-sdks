// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Keypair } from '@mysten/sui/cryptography';
import { SUI_DECIMALS, SUI_TYPE_ARG } from '@mysten/sui/utils';
import type { FoundPlaySession, PlaySessionAllowance } from '@sugarcasino/sdk/games';
import { optionalOptions } from '@sugarcasino/sdk/utils';
import type { SugarClientBundle } from '../../runtime/client.js';
import { coinMetadataForAmount, resolveCoinMetadata } from '../../runtime/coins.js';
import { createSugarClient, executeSessionTransaction } from '../../runtime/index.js';
import { formatCoinBalance, toBaseUnits } from '../../utils/index.js';
import { createPlaySessionSigner, loadPlaySessionSigners } from '../../wallet/play-session-keys.js';
import {
	findLocalPlaySession,
	isAllowanceOf,
	playSessionStatus,
	resolvePlaySessionOwner,
} from '../../wallet/play-session.js';
import { TOOL_NAMES } from '../names.js';
import type {
	ClosePlaySessionInput,
	OpenPlaySessionInput,
	PlaySessionControlInput,
	ReadConfigInput,
} from '../schemas/index.js';
import {
	DEFAULT_PLAY_SESSION_GAS_FLOAT,
	DEFAULT_PLAY_SESSION_HOURS,
	MAX_PLAY_SESSION_GAS_FLOAT,
} from '../schemas/play-session.js';
import type { ToolTextResult } from '../types.js';
import {
	assertTrustedExecutionConfig,
	asTextResponse,
	finishTransaction,
	getConfigInput,
} from './shared.js';

const MS_PER_HOUR = 3_600_000;
/** Gas budget of `playSession.end`: a key holding no more has nothing it can send back. */
const END_GAS_BUDGET_MIST = 20_000_000n;

function gasFloatMist(value: string | number): bigint {
	return toBaseUnits({ value, fieldName: 'gasFloat', decimals: SUI_DECIMALS });
}

/** SUI a local key holds beyond what sending it back costs, in MIST. */
async function refundableGas({
	bundle,
	address,
}: {
	bundle: SugarClientBundle;
	address: string;
}): Promise<bigint> {
	const { balance } = await bundle.client.core.getBalance({
		owner: address,
		coinType: SUI_TYPE_ARG,
	});
	const refundable = BigInt(balance.balance) - END_GAS_BUDGET_MIST;
	return refundable > 0n ? refundable : 0n;
}

/** The session of this device, or an error naming the network. */
async function requireLocalPlaySession({
	bundle,
	owner,
}: {
	bundle: SugarClientBundle;
	owner: string;
}) {
	const { local } = await findLocalPlaySession({ bundle, owner });
	if (local == null) {
		throw new Error(
			`No play session is open for the paired wallet on ${bundle.config.network} with a key of this device. Call "${TOOL_NAMES.getPlaySession}" to see its other sessions.`,
		);
	}
	return local;
}

function describeAllowance({
	config,
	allowance: { coinType, allowanceId, status, stakeLimit, spent, expiresAtMs },
}: {
	config: SugarClientBundle['config'];
	allowance: PlaySessionAllowance;
}) {
	const { decimals } = resolveCoinMetadata({ config, coinType });
	return {
		coinType,
		allowanceId,
		status,
		stakeLimit: stakeLimit?.toString() ?? null,
		stakeLimitDisplay:
			stakeLimit == null
				? 'no limit'
				: formatCoinBalance({ value: stakeLimit.toString(), decimals }),
		spent: spent.toString(),
		spentDisplay: formatCoinBalance({ value: spent.toString(), decimals }),
		expiresAt: expiresAtMs == null ? null : new Date(expiresAtMs).toISOString(),
	};
}

/** The wallet's sessions but the one of this device, grouped by opening. */
function describeOtherSessions({
	config,
	allowances,
	currentOpening,
}: {
	config: SugarClientBundle['config'];
	allowances: ReadonlyArray<PlaySessionAllowance>;
	currentOpening: string | undefined;
}) {
	const openings = new Set(allowances.map(({ openingDigest }) => openingDigest));
	return [...openings]
		.filter((openingDigest) => openingDigest !== currentOpening)
		.map((openingDigest) => {
			const own = allowances.filter((allowance) => allowance.openingDigest === openingDigest);
			return {
				openingDigest,
				status: playSessionStatus(own),
				allowances: own.map((allowance) => describeAllowance({ config, allowance })),
			};
		});
}

export async function openPlaySessionTool(input: OpenPlaySessionInput): Promise<ToolTextResult> {
	const mode = input.mode ?? 'build';
	// Every mode stores a key, and another provider could report a live session's key as unused.
	if (input.config != null || input.providerUrl != null) {
		throw new TypeError(
			'A play session opens with the trusted Sugar SDK configuration and network provider. Remove config and providerUrl.',
		);
	}
	const bundle = createSugarClient(getConfigInput(input));
	const { config, client } = bundle;
	const owner = await resolvePlaySessionOwner({ bundle });
	const { network } = config;
	const coins = input.coins.map(({ coinType, stakeLimit }) => {
		const coin = coinMetadataForAmount({ config, coinType });
		return {
			coinType: coin.coinType,
			decimals: coin.decimals,
			stakeLimit: toBaseUnits({
				value: stakeLimit,
				fieldName: 'stakeLimit',
				decimals: coin.decimals,
			}),
		};
	});
	const gasFloat = gasFloatMist(input.gasFloat ?? DEFAULT_PLAY_SESSION_GAS_FLOAT);
	if (gasFloat > gasFloatMist(MAX_PLAY_SESSION_GAS_FLOAT)) {
		throw new RangeError(`gasFloat must be at most ${MAX_PLAY_SESSION_GAS_FLOAT} SUI.`);
	}
	const [allowances, signers] = await Promise.all([
		client.sugar.getPlaySessionAllowances({ owner }),
		loadPlaySessionSigners({ network, owner }),
	]);
	const own = allowances.filter((allowance) =>
		signers.some((signer) => isAllowanceOf({ allowance, address: signer.toSuiAddress() })),
	);
	// One session per wallet per device: a live or paused one is resumed or closed, not replaced.
	if (own.some(({ status }) => status === 'active' || status === 'paused')) {
		throw new Error(
			`The paired wallet already has a play session on this device. Call "${TOOL_NAMES.resumePlaySession}" to resume it, or "${TOOL_NAMES.closePlaySession}" to close it before opening another.`,
		);
	}
	const signer = await createPlaySessionSigner({
		network,
		owner,
		isUnused: async (candidate) => {
			const address = candidate.toSuiAddress();
			return (
				!own.some((allowance) => isAllowanceOf({ allowance, address })) &&
				(await refundableGas({ bundle, address })) === 0n
			);
		},
	});
	const session = signer.toSuiAddress();
	const expiresAtMs =
		Date.now() + Math.round((input.durationHours ?? DEFAULT_PLAY_SESSION_HOURS) * MS_PER_HOUR);
	const transaction = client.sugar.tx.playSession.open({
		owner,
		session,
		coins: coins.map(({ coinType, stakeLimit }) => ({ coinType, stakeLimit })),
		expiresAtMs,
		gasFloat,
		// Expired allowances and this device's used-up sessions go; other devices' sessions stay.
		revoke: allowances.filter(
			(allowance) => allowance.status === 'expired' || own.includes(allowance),
		),
		...optionalOptions({ gasBudget: input.gasBudget }),
	});
	return finishTransaction({
		mode,
		transaction,
		bundle,
		context: {
			gasBudget: input.gasBudget,
			playSession: {
				sessionAddress: session,
				coins: coins.map(({ coinType, stakeLimit, decimals }) => ({
					coinType,
					stakeLimit: stakeLimit.toString(),
					stakeLimitDisplay: formatCoinBalance({ value: stakeLimit.toString(), decimals }),
				})),
				expiresAt: new Date(expiresAtMs).toISOString(),
				gasFloat: gasFloat.toString(),
				gasFloatDisplay: formatCoinBalance({ value: gasFloat.toString(), decimals: SUI_DECIMALS }),
				partner: input.partner ?? null,
			},
		},
	});
}

export async function getPlaySessionTool(input: ReadConfigInput): Promise<ToolTextResult> {
	const bundle = createSugarClient(getConfigInput(input));
	const { config, client } = bundle;
	const owner = await resolvePlaySessionOwner({ bundle });
	const { allowances, local } = await findLocalPlaySession({ bundle, owner });
	const otherSessions = describeOtherSessions({
		config,
		allowances,
		currentOpening: local?.session.allowances[0]?.openingDigest,
	});
	if (local == null) {
		return asTextResponse({
			network: config.network,
			config,
			playSession: {
				status: 'closed',
				owner,
				otherSessions,
				note: `Call "${TOOL_NAMES.openPlaySession}" to let a local session key stake from the paired wallet within limits it approves.`,
			},
		});
	}
	const sessionAddress = local.signer.toSuiAddress();
	const { balance } = await client.core.getBalance({
		owner: sessionAddress,
		coinType: SUI_TYPE_ARG,
	});
	return asTextResponse({
		network: config.network,
		config,
		playSession: {
			status: playSessionStatus(local.session.allowances),
			owner,
			sessionAddress,
			gasBalance: balance.balance,
			gasBalanceDisplay: formatCoinBalance({ value: balance.balance, decimals: SUI_DECIMALS }),
			allowances: local.session.allowances.map((allowance) =>
				describeAllowance({ config, allowance }),
			),
			otherSessions,
		},
	});
}

/** Pauses the session of this device with its key, and returns the gas of every local key. */
export async function endPlaySessionTool(
	input: Pick<ReadConfigInput, 'network'>,
): Promise<ToolTextResult> {
	const bundle = createSugarClient(getConfigInput(input));
	const { config, client } = bundle;
	const owner = await resolvePlaySessionOwner({ bundle });
	const { allowances, local } = await findLocalPlaySession({ bundle, owner });
	const end = ({ signer, session }: { signer: Keypair; session: FoundPlaySession | null }) =>
		executeSessionTransaction({
			transaction: client.sugar.tx.playSession.end({
				session: signer.toSuiAddress(),
				// Only the allowances need the terms: a refund alone names none.
				termsId: session?.termsId ?? '',
				// `end_session` accepts only allowances the key still holds.
				allowances: session?.allowances.filter(({ spender }) => spender != null) ?? [],
				refund: { owner },
				gasBudget: END_GAS_BUDGET_MIST,
			}),
			client,
			signer,
		});
	const localStatus = local && playSessionStatus(local.session.allowances);
	// An ended session without gas left has nothing to submit.
	const hasWork =
		local != null &&
		(local.session.allowances.some(({ spender }) => spender != null) ||
			(await refundableGas({ bundle, address: local.signer.toSuiAddress() })) > 0n);
	const execution = hasWork ? await end(local) : null;
	// Closing a session from the wallet leaves the gas on its key.
	const refunds = [];
	for (const signer of await loadPlaySessionSigners({ network: config.network, owner })) {
		const address = signer.toSuiAddress();
		if (
			address === local?.signer.toSuiAddress() ||
			allowances.some((allowance) => isAllowanceOf({ allowance, address }))
		) {
			continue;
		}
		// The session may already be paused on chain, so a refund that fails is reported beside it.
		try {
			// oxlint-disable-next-line no-await-in-loop -- A device keeps a few keys, usually one.
			if ((await refundableGas({ bundle, address })) > 0n) {
				// oxlint-disable-next-line no-await-in-loop -- Same as above.
				refunds.push(await end({ signer, session: null }));
			}
		} catch (error) {
			refunds.push({
				address,
				status: 'failed' as const,
				error: error instanceof Error ? error.message : String(error),
			});
		}
	}
	if (local == null && refunds.length === 0) {
		throw new Error(
			`No play session is open for the paired wallet on ${config.network} with a key of this device, and no local key holds gas to return.`,
		);
	}
	return asTextResponse({
		network: config.network,
		config,
		playSession: {
			owner,
			...execution,
			status:
				execution?.status === 'failed'
					? 'failed'
					: localStatus === 'active'
						? 'paused'
						: (localStatus ?? 'closed'),
			...(refunds.length === 0 ? {} : { refunds }),
		},
	});
}

/** Owner-signed pause, resume or close of the local key's session, through browser approval. */
async function controlPlaySession({
	input,
	action,
}: {
	input: ClosePlaySessionInput;
	action: 'pause' | 'resume' | 'close';
}): Promise<ToolTextResult> {
	const mode = input.mode ?? 'build';
	assertTrustedExecutionConfig({ mode, input });
	const bundle = createSugarClient(getConfigInput(input));
	const owner = await resolvePlaySessionOwner({ bundle });
	const { core, sugar } = bundle.client;
	const { playSession } = sugar.tx;
	const options = { owner, ...optionalOptions({ gasBudget: input.gasBudget }) };
	let transaction;
	if (action === 'close') {
		const { openingDigest } = input;
		const allowances =
			openingDigest == null
				? (await requireLocalPlaySession({ bundle, owner })).session.allowances
				: (await sugar.getPlaySessionAllowances({ owner })).filter(
						(allowance) => allowance.openingDigest === openingDigest,
					);
		if (allowances.length === 0) {
			throw new Error(`The paired wallet has no play session opened by ${openingDigest}.`);
		}
		transaction = playSession.revoke({ ...options, allowances });
	} else {
		const { signer, session } = await requireLocalPlaySession({ bundle, owner });
		// Pause what the key holds; resume what is paused: play_session refuses expired or used-up.
		const allowances = session.allowances.filter(({ status, spender }) =>
			action === 'pause'
				? spender != null && (status === 'active' || status === 'limit-reached')
				: status === 'paused',
		);
		if (allowances.length === 0) {
			throw new Error(
				action === 'pause'
					? 'The play session is not running: nothing to pause.'
					: `The play session has nothing to resume: it is running, expired or used up. Call "${TOOL_NAMES.getPlaySession}" to check it.`,
			);
		}
		if (
			action === 'resume' &&
			(await core.getAddressAliases({ address: signer.toSuiAddress() })).addressAliases.enabled
		) {
			throw new Error(
				`Another key may sign for this play session. Call "${TOOL_NAMES.closePlaySession}" to close it, then "${TOOL_NAMES.openPlaySession}" to open one with a new key.`,
			);
		}
		transaction = playSession[action]({ ...options, termsId: session.termsId, allowances });
	}
	return finishTransaction({ mode, transaction, bundle, context: { gasBudget: input.gasBudget } });
}

export function pausePlaySessionTool(input: PlaySessionControlInput): Promise<ToolTextResult> {
	return controlPlaySession({ input, action: 'pause' });
}

export function resumePlaySessionTool(input: PlaySessionControlInput): Promise<ToolTextResult> {
	return controlPlaySession({ input, action: 'resume' });
}

export function closePlaySessionTool(input: ClosePlaySessionInput): Promise<ToolTextResult> {
	return controlPlaySession({ input, action: 'close' });
}
