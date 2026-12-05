// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { ClientWithCoreApi, SuiClientTypes } from '@mysten/sui/client';
import { normalizeSuiAddress } from '@mysten/sui/utils';

/** How a transaction changes the balance of one coin of the signer, in base units. */
export type BalanceChangePreview = {
	coinType: string;
	symbol: string;
	decimals: number;
	amount: bigint;
};

/** How a transaction changes one object, as the signer sees it. */
export type ObjectChangePreview = {
	objectId: string;
	/** Move type of the object, when the node returns it. */
	objectType: string | null;
	/** `transferred` leaves the signer's account, `received` joins it. */
	change: 'created' | 'updated' | 'deleted' | 'transferred' | 'received';
	/** Owner after the transaction: `you`, an address, `shared`, `immutable` or `object 0x…`. */
	owner: string | null;
};

/** What a transaction would do, simulated before the user approves it. */
export type TransactionPreview =
	| {
			status: 'success' | 'failure';
			/** Why the transaction would fail, when `status` is `failure`. */
			error: string | null;
			/** Changes of the signer's balances. Negative amounts leave the wallet. */
			balanceChanges: Array<BalanceChangePreview>;
			/** Objects the transaction creates, changes, deletes or moves, except the gas coin. */
			objectChanges: Array<ObjectChangePreview>;
			/** Gas the signer pays, in MIST, after the storage rebate. */
			networkFee: bigint;
			/** SuiNS names of the signer and of the new owners, by address, when they have one. */
			names: Record<string, string>;
	  }
	/** The simulation could not run, such as without a client for the chain or offline. */
	| { status: 'unavailable'; reason: string };

/**
 * Simulates `bytes` with the client of `chain` and keeps what `address` would gain or lose. Never
 * rejects: a simulation that cannot run gives `unavailable`.
 */
export async function previewTransaction(
	clients: ReadonlyArray<ClientWithCoreApi>,
	chain: string,
	bytes: Uint8Array,
	address: string,
): Promise<TransactionPreview> {
	const client = clients.find(({ network }) => `sui:${network}` === chain);
	if (client == null) {
		return { status: 'unavailable', reason: `This wallet has no client for ${chain}.` };
	}

	try {
		const result = await client.core.simulateTransaction({
			transaction: bytes,
			include: { balanceChanges: true, effects: true, objectTypes: true },
		});
		const transaction = result.Transaction ?? result.FailedTransaction;
		const signer = normalizeSuiAddress(address);
		const balanceChanges = await Promise.all(
			transaction.balanceChanges
				.filter((change) => normalizeSuiAddress(change.address) === signer)
				.map(async ({ coinType, amount }) => {
					const { coinMetadata } = await client.core
						.getCoinMetadata({ coinType })
						.catch(() => ({ coinMetadata: null }));
					return {
						coinType,
						symbol: coinMetadata?.symbol ?? coinType.split('::').at(-1) ?? coinType,
						decimals: coinMetadata?.decimals ?? 0,
						amount: BigInt(amount),
					};
				}),
		);
		const { gasUsed, gasObject, changedObjects } = transaction.effects;
		const { computationCost, storageCost, storageRebate } = gasUsed;
		const objectChanges = changedObjects
			.filter(
				({ objectId, outputState, idOperation }) =>
					objectId !== gasObject?.objectId &&
					(outputState === 'ObjectWrite' || idOperation === 'Deleted'),
			)
			.map((object) => ({
				objectId: object.objectId,
				objectType: transaction.objectTypes[object.objectId] ?? null,
				change: classify(object, signer),
				owner: object.outputOwner == null ? null : ownerLabel(object.outputOwner, signer),
			}));
		const addresses = new Set([
			signer,
			...objectChanges.flatMap(({ owner }) =>
				owner != null && owner.startsWith('0x') ? [owner] : [],
			),
		]);
		const names = await resolveNames(client, addresses);
		return {
			status: transaction.status.success ? 'success' : 'failure',
			error: transaction.status.success ? null : transaction.status.error.message,
			balanceChanges,
			objectChanges,
			networkFee: BigInt(computationCost) + BigInt(storageCost) - BigInt(storageRebate),
			names,
		};
	} catch (error) {
		return {
			status: 'unavailable',
			reason: error instanceof Error ? error.message : String(error),
		};
	}
}

/** Default SuiNS name of each address. An address without one, or a failed lookup, is left out. */
async function resolveNames(client: ClientWithCoreApi, addresses: Iterable<string>) {
	const entries = await Promise.all(
		[...addresses].map(async (address) => {
			try {
				const { data } = await client.core.defaultNameServiceName({ address });
				return data.name == null ? [] : [[address, data.name] as const];
			} catch {
				return [];
			}
		}),
	);
	return Object.fromEntries(entries.flat());
}

function classify(
	object: SuiClientTypes.ChangedObject,
	signer: string,
): ObjectChangePreview['change'] {
	if (object.idOperation === 'Created') {
		return 'created';
	}

	if (object.idOperation === 'Deleted') {
		return 'deleted';
	}

	const before = addressOf(object.inputOwner);
	const after = addressOf(object.outputOwner);
	if (before === signer && after !== signer) {
		return 'transferred';
	}

	if (before !== signer && after === signer) {
		return 'received';
	}

	return 'updated';
}

function addressOf(owner: SuiClientTypes.ObjectOwner | null) {
	if (owner?.AddressOwner != null) {
		return normalizeSuiAddress(owner.AddressOwner);
	}

	if (owner?.ConsensusAddressOwner != null) {
		return normalizeSuiAddress(owner.ConsensusAddressOwner.owner);
	}

	return null;
}

function ownerLabel(owner: SuiClientTypes.ObjectOwner, signer: string) {
	const address = addressOf(owner);
	if (address != null) {
		return address === signer ? 'you' : address;
	}

	if (owner.ObjectOwner != null) {
		return `object ${owner.ObjectOwner}`;
	}

	if (owner.Shared != null) {
		return 'shared';
	}

	return owner.Immutable == null ? null : 'immutable';
}
