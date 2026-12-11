// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { SgNode } from 'codemod/ast-grep';
import type TSX from 'codemod/ast-grep/langs/tsx';
import { codeChildren, stringValue } from '../ast.ts';

export const endpoints = new Map([
	['mainnet', 'https://fullnode.mainnet.sui.io:443'],
	['testnet', 'https://fullnode.testnet.sui.io:443'],
	['devnet', 'https://fullnode.devnet.sui.io:443'],
	['localnet', 'http://127.0.0.1:9000'],
]);

/** Returns the string literal of a `helper('mainnet')` call when it names a known network. */
export function networkArgument(call: SgNode<TSX>) {
	const args = codeChildren(call.field('arguments'));
	const [value] = args;
	return args.length === 1 && value?.kind() === 'string' && endpoints.has(stringValue(value))
		? value
		: null;
}
