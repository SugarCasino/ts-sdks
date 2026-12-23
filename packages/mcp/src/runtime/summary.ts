// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Transaction } from '@mysten/sui/transactions';
import { normalizeStructTag, SUI_DECIMALS } from '@mysten/sui/utils';
import { formatBaseUnitAmount } from '../utils/index.js';
import type {
	TransactionSummary,
	TransactionSummaryContext,
	TransactionSummaryDetails,
} from './types.js';

function summaryDetails(context: TransactionSummaryContext): TransactionSummaryDetails {
	return {
		...(context.game ? { game: context.game } : {}),
		...(context.action ? { action: context.action } : {}),
		...(context.coinType != null && context.coinType !== ''
			? { coinType: normalizeStructTag(context.coinType) }
			: {}),
		...(context.cashStake == null
			? {}
			: { cashStake: context.cashStake, cashStakeDisplay: context.cashStakeDisplay }),
		...(context.betCount == null ? {} : { betCount: context.betCount }),
		...(context.stake == null ? {} : { stake: String(context.stake) }),
		...(context.stakeDisplay != null && context.stakeDisplay !== ''
			? { stakeDisplay: context.stakeDisplay }
			: {}),
		...(context.coinDecimals == null ? {} : { coinDecimals: context.coinDecimals }),
		...(context.gameInputs ? { gameInputs: context.gameInputs } : {}),
		...(context.playSession ? { playSession: context.playSession } : {}),
	};
}

export function summarizeDryRunTransaction({
	transaction,
	context = {},
}: {
	transaction: Transaction;
	context?: TransactionSummaryContext | undefined;
}): TransactionSummary {
	let data: ReturnType<Transaction['getData']>;
	try {
		data = transaction.getData();
	} catch {
		const gasBudget = context.gasBudget == null ? null : String(context.gasBudget);
		return {
			sender: null,
			gasBudget,
			gasBudgetDisplay:
				gasBudget == null
					? null
					: formatBaseUnitAmount({ value: gasBudget, decimals: SUI_DECIMALS }),
			gasPrice: null,
			commandCount: 0,
			commands: [],
			inputs: 0,
			objectInputs: [],
			...summaryDetails(context),
		};
	}

	return summarizeTransaction({ data, context });
}

export function summarizeTransaction({
	data,
	context,
}: {
	data: ReturnType<Transaction['getData']>;
	context: TransactionSummaryContext;
}): TransactionSummary {
	const commands = (data.commands ?? []).map((command) => {
		const kind = command.$kind ?? Object.keys(command)[0] ?? 'Unknown';
		const moveCall = command.MoveCall;
		const target =
			moveCall?.package != null &&
			moveCall?.package !== '' &&
			moveCall?.module &&
			moveCall?.function
				? `${moveCall.package}::${moveCall.module}::${moveCall.function}`
				: undefined;
		return {
			kind,
			...(target != null && target !== '' ? { target } : {}),
			...(moveCall?.typeArguments ? { typeArguments: moveCall.typeArguments } : {}),
		};
	});

	const objectInputs: Array<string> = [];
	for (const input of data.inputs ?? []) {
		const objectId =
			input.UnresolvedObject?.objectId ??
			input.Object?.ImmOrOwnedObject?.objectId ??
			input.Object?.Receiving?.objectId ??
			input.Object?.SharedObject?.objectId;
		if (objectId != null) {
			objectInputs.push(objectId);
		}
	}

	return {
		sender: data.sender ?? null,
		gasBudget: data.gasData?.budget == null ? null : String(data.gasData.budget),
		gasBudgetDisplay:
			data.gasData?.budget == null
				? null
				: formatBaseUnitAmount({ value: data.gasData.budget, decimals: SUI_DECIMALS }),
		gasPrice: data.gasData?.price == null ? null : String(data.gasData.price),
		commandCount: commands.length,
		commands,
		inputs: data.inputs?.length ?? 0,
		objectInputs,
		...summaryDetails(context),
	};
}
