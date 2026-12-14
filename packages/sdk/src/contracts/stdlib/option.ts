/**************************************************************
 * THIS FILE IS GENERATED AND SHOULD NOT BE MANUALLY MODIFIED *
 **************************************************************/
import { type Transaction } from '@mysten/sui/transactions';
export interface NoneOptions {
	package?: string;
	arguments?: [];
	typeArguments: [string];
}
export function none(options: NoneOptions) {
	const packageAddress =
		options.package ?? '0x0000000000000000000000000000000000000000000000000000000000000001';
	return (tx: Transaction) =>
		tx.moveCall({
			package: packageAddress,
			module: 'option',
			function: 'none',
			typeArguments: options.typeArguments,
		});
}
