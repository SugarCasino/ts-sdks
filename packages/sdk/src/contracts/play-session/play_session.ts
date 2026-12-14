/**************************************************************
 * THIS FILE IS GENERATED AND SHOULD NOT BE MANUALLY MODIFIED *
 **************************************************************/
import { MoveStruct, normalizeMoveArguments, type RawTransactionArgument } from '../utils/index.js';
import { bcs } from '@mysten/sui/bcs';
import { type Transaction, type TransactionArgument } from '@mysten/sui/transactions';
import * as vec_set from './deps/0x0000000000000000000000000000000000000000000000000000000000000002/vec_set.js';
import * as type_name from './deps/0x0000000000000000000000000000000000000000000000000000000000000001/type_name.js';
const $moduleName =
	'0x999803555a52789fc4b94768119ec3c6e127b0622d33f2532213af4770db239d::play_session';
export const SugarPlay = new MoveStruct({
	name: `${$moduleName}::SugarPlay`,
	fields: {
		dummy_field: bcs.bool(),
	},
});
export const SessionTerms = new MoveStruct({
	name: `${$moduleName}::SessionTerms`,
	fields: {
		id: bcs.Address,
		registry: bcs.Address,
		owner: bcs.Address,
		session: bcs.Address,
		pinned_keys: bcs.vector(bcs.string()),
		pinned_values: bcs.vector(bcs.vector(bcs.u8())),
		allowance_name: bcs.string(),
		coins: vec_set.VecSet(type_name.TypeName),
	},
});
export interface OpenSessionOptions {
	package?: string;
	arguments: [
		RawTransactionArgument<string>,
		RawTransactionArgument<string>,
		RawTransactionArgument<string>,
		RawTransactionArgument<Array<string>>,
		RawTransactionArgument<Array<Array<number>>>,
	];
}
export function openSession(options: OpenSessionOptions) {
	const packageAddress =
		options.package ?? '0x999803555a52789fc4b94768119ec3c6e127b0622d33f2532213af4770db239d';
	const argumentsTypes = [
		null,
		'address',
		'0x1::string::String',
		'vector<0x1::string::String>',
		'vector<vector<u8>>',
	] satisfies Array<string | null>;
	return (tx: Transaction) =>
		tx.moveCall({
			package: packageAddress,
			module: 'play_session',
			function: 'open_session',
			arguments: normalizeMoveArguments(options.arguments, argumentsTypes),
		});
}
export interface AuthorizeCoinOptions {
	package?: string;
	arguments: [RawTransactionArgument<string>, RawTransactionArgument<string>, TransactionArgument];
	typeArguments: [string];
}
export function authorizeCoin(options: AuthorizeCoinOptions) {
	const packageAddress =
		options.package ?? '0x999803555a52789fc4b94768119ec3c6e127b0622d33f2532213af4770db239d';
	const argumentsTypes = [null, null, null, '0x2::clock::Clock'] satisfies Array<string | null>;
	return (tx: Transaction) =>
		tx.moveCall({
			package: packageAddress,
			module: 'play_session',
			function: 'authorize_coin',
			arguments: normalizeMoveArguments(options.arguments, argumentsTypes),
			typeArguments: options.typeArguments,
		});
}
export interface SealSessionOptions {
	package?: string;
	arguments: [RawTransactionArgument<string>];
}
export function sealSession(options: SealSessionOptions) {
	const packageAddress =
		options.package ?? '0x999803555a52789fc4b94768119ec3c6e127b0622d33f2532213af4770db239d';
	const argumentsTypes = [null] satisfies Array<string | null>;
	return (tx: Transaction) =>
		tx.moveCall({
			package: packageAddress,
			module: 'play_session',
			function: 'seal_session',
			arguments: normalizeMoveArguments(options.arguments, argumentsTypes),
		});
}
export interface EndSessionOptions {
	package?: string;
	arguments: [RawTransactionArgument<string>, RawTransactionArgument<string>];
	typeArguments: [string];
}
export function endSession(options: EndSessionOptions) {
	const packageAddress =
		options.package ?? '0x999803555a52789fc4b94768119ec3c6e127b0622d33f2532213af4770db239d';
	const argumentsTypes = [null, null] satisfies Array<string | null>;
	return (tx: Transaction) =>
		tx.moveCall({
			package: packageAddress,
			module: 'play_session',
			function: 'end_session',
			arguments: normalizeMoveArguments(options.arguments, argumentsTypes),
			typeArguments: options.typeArguments,
		});
}
export interface PauseSessionOptions {
	package?: string;
	arguments: [RawTransactionArgument<string>, RawTransactionArgument<string>];
	typeArguments: [string];
}
export function pauseSession(options: PauseSessionOptions) {
	const packageAddress =
		options.package ?? '0x999803555a52789fc4b94768119ec3c6e127b0622d33f2532213af4770db239d';
	const argumentsTypes = [null, null] satisfies Array<string | null>;
	return (tx: Transaction) =>
		tx.moveCall({
			package: packageAddress,
			module: 'play_session',
			function: 'pause_session',
			arguments: normalizeMoveArguments(options.arguments, argumentsTypes),
			typeArguments: options.typeArguments,
		});
}
export interface ResumeSessionOptions {
	package?: string;
	arguments: [
		RawTransactionArgument<string>,
		RawTransactionArgument<string>,
		RawTransactionArgument<string>,
	];
	typeArguments: [string];
}
export function resumeSession(options: ResumeSessionOptions) {
	const packageAddress =
		options.package ?? '0x999803555a52789fc4b94768119ec3c6e127b0622d33f2532213af4770db239d';
	const argumentsTypes = [null, null, null, '0x2::clock::Clock'] satisfies Array<string | null>;
	return (tx: Transaction) =>
		tx.moveCall({
			package: packageAddress,
			module: 'play_session',
			function: 'resume_session',
			arguments: normalizeMoveArguments(options.arguments, argumentsTypes),
			typeArguments: options.typeArguments,
		});
}
export interface StakeOptions {
	package?: string;
	arguments: [
		RawTransactionArgument<string>,
		RawTransactionArgument<string>,
		RawTransactionArgument<string>,
		TransactionArgument,
	];
	typeArguments: [string];
}
export function stake(options: StakeOptions) {
	const packageAddress =
		options.package ?? '0x999803555a52789fc4b94768119ec3c6e127b0622d33f2532213af4770db239d';
	const argumentsTypes = [null, null, null, null, '0x2::clock::Clock'] satisfies Array<
		string | null
	>;
	return (tx: Transaction) =>
		tx.moveCall({
			package: packageAddress,
			module: 'play_session',
			function: 'stake',
			arguments: normalizeMoveArguments(options.arguments, argumentsTypes),
			typeArguments: options.typeArguments,
		});
}
export interface StakeNoneOptions {
	package?: string;
	arguments: [
		RawTransactionArgument<string>,
		RawTransactionArgument<string>,
		RawTransactionArgument<string>,
	];
	typeArguments: [string];
}
export function stakeNone(options: StakeNoneOptions) {
	const packageAddress =
		options.package ?? '0x999803555a52789fc4b94768119ec3c6e127b0622d33f2532213af4770db239d';
	const argumentsTypes = [null, null, null, '0x2::clock::Clock'] satisfies Array<string | null>;
	return (tx: Transaction) =>
		tx.moveCall({
			package: packageAddress,
			module: 'play_session',
			function: 'stake_none',
			arguments: normalizeMoveArguments(options.arguments, argumentsTypes),
			typeArguments: options.typeArguments,
		});
}
