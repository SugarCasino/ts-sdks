// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { bcs } from '@mysten/sui/bcs';
import { Transaction } from '@mysten/sui/transactions';
import {
	fromBase64,
	normalizeStructTag,
	normalizeSuiAddress,
	SUI_FRAMEWORK_ADDRESS,
} from '@mysten/sui/utils';
import { DEFAULT_GAS_BUDGET_MIST } from '@sugarcasino/sdk/utils';
import type { SugarClientBundle } from '../runtime/client.js';

type Argument = NonNullable<
	ReturnType<Transaction['getData']>['commands'][number]['MoveCall']
>['arguments'][number];

function invalidSessionAction(): Error {
	return new Error('Session transaction contains an unexpected action or recipient.');
}

/** The built transaction, once its sender and gas owner are the local signer. */
function decodeSignerTransaction({
	encoded,
	sender,
}: {
	encoded: string | undefined;
	sender: string;
}) {
	if (encoded == null || encoded === '') {
		throw new Error('Missing built session transaction.');
	}
	const bytes = fromBase64(encoded);
	const { sender: builtSender, gasData, inputs, commands } = Transaction.from(bytes).getData();
	const owner = normalizeSuiAddress(sender);
	if (builtSender !== owner || gasData.owner !== owner) {
		throw new Error('Session transaction sender or gas owner does not match the signer.');
	}
	return { bytes, owner, gasBudget: BigInt(gasData.budget ?? 0), inputs, commands };
}

async function resolvePackageAddress({
	bundle,
	packageName,
}: {
	bundle: SugarClientBundle;
	packageName: string;
}): Promise<string> {
	return normalizeSuiAddress(
		packageName.startsWith('0x')
			? packageName
			: (await bundle.client.core.mvr.resolvePackage({ package: packageName })).package,
	);
}

/**
 * A play session bet is the session's stake followed by the game's `play_with_session`, and nothing
 * else: the game pays the owner itself, so the session key moves no object or coin.
 */
export async function verifiedPlaySessionBytes({
	encoded,
	bundle,
	sender,
	game,
	gamePackageName,
	coinType,
}: {
	encoded: string | undefined;
	bundle: SugarClientBundle;
	sender: string;
	game: string;
	gamePackageName: string;
	coinType: string;
}): Promise<Uint8Array> {
	const { bytes, gasBudget, inputs, commands } = decodeSignerTransaction({ encoded, sender });
	// A winning round costs more gas than a losing one: a low budget would only let losses land.
	if (gasBudget < DEFAULT_GAS_BUDGET_MIST) {
		throw new Error('Play session bets need at least the default gas budget.');
	}
	const [stake, play, ...extra] = commands.map((command) => command.MoveCall);
	const { playSession } = bundle.config.sdk.packageIds;
	const expectedCoinType = normalizeStructTag(coinType);
	const hasCoinType = ({ typeArguments }: NonNullable<typeof stake>) =>
		typeArguments.length === 1 && normalizeStructTag(typeArguments[0]!) === expectedCoinType;
	const [houseArgument, , , stakeArgument] = play?.arguments ?? [];
	const house = houseArgument?.$kind === 'Input' ? inputs[houseArgument.Input] : undefined;
	if (
		extra.length > 0 ||
		stake == null ||
		play == null ||
		playSession == null ||
		stake.package !== (await resolvePackageAddress({ bundle, packageName: playSession })) ||
		stake.module !== 'play_session' ||
		!['stake', 'stake_none'].includes(stake.function) ||
		!hasCoinType(stake) ||
		play.package !== (await resolvePackageAddress({ bundle, packageName: gamePackageName })) ||
		play.module !== game ||
		play.function !== 'play_with_session' ||
		!hasCoinType(play) ||
		house?.Object?.SharedObject?.objectId !== bundle.config.sdk.objectIds.sweetHouse ||
		!(
			(stakeArgument?.$kind === 'Result' && stakeArgument.Result === 0) ||
			(stakeArgument?.$kind === 'NestedResult' &&
				stakeArgument.NestedResult[0] === 0 &&
				stakeArgument.NestedResult[1] === 0)
		)
	) {
		throw invalidSessionAction();
	}
	return bytes;
}

export async function verifiedSessionBytes({
	encoded,
	bundle,
	sender,
	packageName,
	module,
	functionName,
	houseArgument,
	transferResult,
	coinType,
	gameId,
}: {
	encoded: string | undefined;
	bundle: SugarClientBundle;
	sender: string;
	packageName: string;
	module: string;
	functionName: string;
	houseArgument: number;
	transferResult: boolean;
	/** The coin type the action must be called with. */
	coinType: string;
	/** For a PvP join or cancel, the game the action must target as its first argument. */
	gameId?: string | undefined;
}): Promise<Uint8Array> {
	const { bytes, owner, inputs, commands } = decodeSignerTransaction({ encoded, sender });
	const pkg = await resolvePackageAddress({ bundle, packageName });
	const inputFor = (arg?: Argument) => (arg?.$kind === 'Input' ? inputs[arg.Input] : undefined);
	const isPureAddress = (arg: Argument | undefined, address: string) => {
		const pure = inputFor(arg)?.Pure;
		return pure != null && bcs.Address.parse(fromBase64(pure.bytes)) === address;
	};
	const isOwner = (arg?: Argument) => isPureAddress(arg, owner);
	const expectedCoinType = normalizeStructTag(coinType);
	let actionIndex = -1;
	let transferred = false;
	for (const [index, command] of commands.entries()) {
		if (command.$kind === 'SplitCoins' || command.$kind === 'MergeCoins') {
			continue;
		}
		if (command.$kind === 'MoveCall') {
			const call = command.MoveCall;
			if (call.package === pkg && call.module === module && call.function === functionName) {
				const house = inputFor(call.arguments[houseArgument])?.Object?.SharedObject;
				const [typeArgument, ...extraTypeArguments] = call.typeArguments;
				if (
					actionIndex !== -1 ||
					house?.objectId !== bundle.config.sdk.objectIds.sweetHouse ||
					typeArgument == null ||
					extraTypeArguments.length > 0 ||
					normalizeStructTag(typeArgument) !== expectedCoinType ||
					(gameId != null && !isPureAddress(call.arguments[0], normalizeSuiAddress(gameId)))
				) {
					throw invalidSessionAction();
				}
				actionIndex = index;
				continue;
			}
			if (
				call.package === SUI_FRAMEWORK_ADDRESS &&
				call.module === 'coin' &&
				(['redeem_funds', 'zero', 'destroy_zero'].includes(call.function) ||
					(call.function === 'send_funds' && isOwner(call.arguments[1])))
			) {
				continue;
			}
		}
		if (command.$kind === 'TransferObjects' && transferResult && !transferred && actionIndex >= 0) {
			const { objects, address } = command.TransferObjects;
			const [result] = objects;
			if (
				objects.length === 1 &&
				((result?.$kind === 'Result' && result.Result === actionIndex) ||
					(result?.$kind === 'NestedResult' &&
						result.NestedResult[0] === actionIndex &&
						result.NestedResult[1] === 0)) &&
				isOwner(address)
			) {
				transferred = true;
				continue;
			}
		}
		throw invalidSessionAction();
	}
	if (actionIndex < 0 || transferResult !== transferred) {
		throw invalidSessionAction();
	}
	return bytes;
}
