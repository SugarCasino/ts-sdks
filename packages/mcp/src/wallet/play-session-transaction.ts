// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { Transaction } from '@mysten/sui/transactions';
import { fromBase64, normalizeStructTag, normalizeSuiAddress } from '@mysten/sui/utils';
import type { Game } from '@sugarcasino/sdk/games';
import { DEFAULT_GAS_BUDGET_MIST } from '@sugarcasino/sdk/utils';
import type { SugarClientBundle } from '../runtime/client.js';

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
	return { bytes, gasBudget: BigInt(gasData.budget ?? 0), inputs, commands };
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
	game: Game;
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
		throw new Error('Session transaction contains an unexpected action or recipient.');
	}
	return bytes;
}
