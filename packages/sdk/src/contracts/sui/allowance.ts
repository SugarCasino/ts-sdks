/**************************************************************
 * THIS FILE IS GENERATED AND SHOULD NOT BE MANUALLY MODIFIED *
 **************************************************************/
import {
	MoveEnum,
	MoveStruct,
	normalizeMoveArguments,
	type RawTransactionArgument,
} from '../utils/index.js';
import { bcs } from '@mysten/sui/bcs';
import { type Transaction, type TransactionArgument } from '@mysten/sui/transactions';
import * as type_name from './deps/0x0000000000000000000000000000000000000000000000000000000000000001/type_name.js';
const $moduleName = '0x2::allowance';
export const Window = new MoveEnum({
	name: `${$moduleName}::Window`,
	fields: {
		PeriodicMs: bcs.u64(),
		CalendarMonths: bcs.u8(),
	},
});
export const RateLimit = new MoveEnum({
	name: `${$moduleName}::RateLimit`,
	fields: {
		Windowed: new MoveStruct({
			name: `RateLimit.Windowed`,
			fields: {
				limit: bcs.u256(),
				spent: bcs.u256(),
				anchor_ms: bcs.option(bcs.u64()),
				index: bcs.u64(),
				window: Window,
			},
		}),
	},
});
export const Settings = new MoveStruct({
	name: `${$moduleName}::Settings`,
	fields: {
		funder: bcs.Address,
		spender: bcs.option(bcs.Address),
		app: bcs.option(type_name.TypeName),
		lifetime_cap: bcs.option(bcs.u256()),
		start_timestamp_ms: bcs.option(bcs.u64()),
		expiration_timestamp_ms: bcs.option(bcs.u64()),
		rate_limit: bcs.option(RateLimit),
		name: bcs.string(),
	},
});
export const Allowance = new MoveStruct({
	name: `${$moduleName}::Allowance<phantom T0>`,
	fields: {
		id: bcs.Address,
		settings: Settings,
		current_spend: bcs.u256(),
	},
});
export const AllowanceCap = new MoveStruct({
	name: `${$moduleName}::AllowanceCap<phantom T0>`,
	fields: {
		id: bcs.Address,
		allowance: bcs.Address,
	},
});
export interface ProposeForAppOptions {
	package?: string;
	arguments: [
		RawTransactionArgument<string>,
		RawTransactionArgument<string>,
		RawTransactionArgument<number | bigint | null>,
		RawTransactionArgument<number | bigint | null>,
		RawTransactionArgument<number | bigint | null>,
		TransactionArgument,
	];
	typeArguments: [string, string];
}
export function proposeForApp(options: ProposeForAppOptions) {
	const packageAddress =
		options.package ?? '0x0000000000000000000000000000000000000000000000000000000000000002';
	const argumentsTypes = [
		'0x1::string::String',
		'address',
		'0x1::option::Option<u256>',
		'0x1::option::Option<u64>',
		'0x1::option::Option<u64>',
		null,
	] satisfies Array<string | null>;
	return (tx: Transaction) =>
		tx.moveCall({
			package: packageAddress,
			module: 'allowance',
			function: 'propose_for_app',
			arguments: normalizeMoveArguments(options.arguments, argumentsTypes),
			typeArguments: options.typeArguments,
		});
}
export interface RevokeOptions {
	package?: string;
	arguments: [RawTransactionArgument<string>, RawTransactionArgument<string>];
	typeArguments: [string];
}
export function revoke(options: RevokeOptions) {
	const packageAddress =
		options.package ?? '0x0000000000000000000000000000000000000000000000000000000000000002';
	const argumentsTypes = [null, null] satisfies Array<string | null>;
	return (tx: Transaction) =>
		tx.moveCall({
			package: packageAddress,
			module: 'allowance',
			function: 'revoke',
			arguments: normalizeMoveArguments(options.arguments, argumentsTypes),
			typeArguments: options.typeArguments,
		});
}
