// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { bcs } from '@mysten/sui/bcs';
import type { Transaction } from '@mysten/sui/transactions';
import { fromBase64, toBase64 } from '@mysten/sui/utils';

export type TransactionData = ReturnType<Transaction['getData']>;

/** SuiNS names by address. */
export type Names = Record<string, string>;

/** One row of a details list. An `address` value shows its SuiNS name when it has one. */
export type Field = { label: string } & ({ value: string; title?: string } | { address: string });

/** One argument of a command. Names, such as a package or a function, stand out. */
export type CommandArgument = { key: string; value: string; emphasized: boolean };

/** Rows of an input: its kind, then the bytes or the object it points to. */
export function inputFields(input: TransactionData['inputs'][number]): Array<Field> {
	if (input.Pure != null) {
		return [
			{ label: 'Type', value: 'pure' },
			{ label: 'Bytes', value: truncate(input.Pure.bytes, 28), title: input.Pure.bytes },
		];
	}

	const {
		ImmOrOwnedObject: owned,
		Receiving: receiving,
		SharedObject: shared,
	} = input.Object ?? {};
	if (shared != null) {
		return [
			{ label: 'Type', value: 'shared object' },
			{ label: 'Object ID', address: shared.objectId },
			{ label: 'Initial shared version', value: String(shared.initialSharedVersion) },
			{ label: 'Mutable', value: shared.mutable ? 'true' : 'false' },
		];
	}

	const object = owned ?? receiving;
	if (object != null) {
		return [
			{ label: 'Type', value: owned == null ? 'receiving object' : 'owned object' },
			{ label: 'Object ID', address: object.objectId },
			{ label: 'Version', value: String(object.version) },
			{ label: 'Digest', value: truncate(object.digest, 16), title: object.digest },
		];
	}

	return [{ label: 'Type', value: input.$kind }];
}

/** `package::module::Type` split into rows, with long addresses shortened. */
export function typeFields(objectType: string | null): Array<Field> {
	const match = /^(0x[\da-f]+)::(\w+)::(.+)$/u.exec(objectType ?? '');
	if (match == null) {
		return objectType == null ? [] : [{ label: 'Type', value: objectType }];
	}

	const [, packageId = '', module = '', name = ''] = match;
	return [
		{ label: 'Package', address: packageId },
		{ label: 'Module', value: module },
		{ label: 'Type', value: shortenAddresses(name), title: name },
	];
}

/** Arguments of a command, such as `coin: Input(0)` and `amounts: [Input(1)]`. */
export function commandArguments(
	command: TransactionData['commands'][number],
	inputs: TransactionData['inputs'],
	names: Names,
): Array<CommandArgument> {
	const fields: object = command[command.$kind] ?? {};
	return Object.entries(fields).map(([key, value]: [string, unknown]) => ({
		key,
		value: formatValue(value, inputs, names, key),
		emphasized: typeof value === 'string',
	}));
}

function formatValue(
	value: unknown,
	inputs: TransactionData['inputs'],
	names: Names,
	key = '',
): string {
	if (Array.isArray(value)) {
		return `[${value.map((item: unknown) => formatValue(item, inputs, names)).join(', ')}]`;
	}

	if (typeof value === 'string') {
		const text = shortenAddresses(value);
		return text.length > 120 ? truncate(text) : text;
	}

	if (typeof value === 'number' || typeof value === 'bigint' || typeof value === 'boolean') {
		return String(value);
	}

	if (value == null || typeof value !== 'object') {
		return 'none';
	}

	const argument = value as {
		Input?: number;
		Result?: number;
		NestedResult?: [number, number];
		GasCoin?: true;
	};
	if (argument.Input != null) {
		const pure = inputs[argument.Input]?.Pure;
		const bytes = pure == null ? null : fromBase64(pure.bytes);
		return key === 'address' && bytes?.length === 32
			? namedAddress(bcs.Address.parse(bytes), names)
			: `Input(${argument.Input})`;
	}

	if (argument.Result != null) {
		return `Result(${argument.Result})`;
	}

	if (argument.NestedResult != null) {
		return `NestedResult(${argument.NestedResult.join(', ')})`;
	}

	return argument.GasCoin == null ? '{…}' : 'GasCoin';
}

function namedAddress(address: string, names: Names) {
	const name = names[address];
	return name == null ? shortAddress(address) : `${name} (${shortAddress(address)})`;
}

export function truncate(value: string, length = 24) {
	return value.length > length ? `${value.slice(0, length)}…` : value;
}

function shortenAddresses(text: string) {
	return text.replaceAll(/0x[\da-f]{20,}/gu, (address) => shortAddress(address));
}

export function networkName(chain: string) {
	const network = chain.replace(/^sui:/u, '');
	return network.charAt(0).toUpperCase() + network.slice(1);
}

/** Exact decimal form of base units, with a sign unless `signed` is false. */
export function formatAmount(amount: bigint, decimals: number, signed = true) {
	const absolute = amount < 0n ? -amount : amount;
	const base = 10n ** BigInt(decimals);
	const fraction = (absolute % base).toString().padStart(decimals, '0').replace(/0+$/u, '');
	const sign = signed ? (amount < 0n ? '-' : '+') : '';
	return `${sign}${(absolute / base).toLocaleString('en-US')}${fraction === '' ? '' : `.${fraction}`}`;
}

/** `0x2` for the framework addresses, `0x1234…abcd` for the others. */
export function shortAddress(address: string) {
	const compact = address.replace(/^0x0+(?=[\da-f])/u, '0x');
	return compact.length > 14 ? `${address.slice(0, 6)}…${address.slice(-4)}` : compact;
}

/** The message as text, or in base64 when it is not UTF-8. */
export function readableMessage(message: Uint8Array) {
	try {
		return new TextDecoder('utf-8', { fatal: true }).decode(message);
	} catch {
		return toBase64(message);
	}
}
