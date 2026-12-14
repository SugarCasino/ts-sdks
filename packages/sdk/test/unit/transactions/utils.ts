// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Transaction } from '@mysten/sui/transactions';
import { SUI_FRAMEWORK_ADDRESS } from '@mysten/sui/utils';
import { afterEach, assert, vi } from 'vitest';

afterEach(() => {
	vi.resetModules();
});

export async function loadTransactionModuleWithMock<TModule extends Record<string, unknown>>(
	contractPath: string,
	mockExports: Record<string, unknown>,
	transactionModulePath: string,
) {
	vi.resetModules();
	// Every game builder also imports the session entry, which these tests do not call.
	vi.doMock(contractPath, () => ({
		playWithSession: createUnusedContractCallMock(),
		...mockExports,
	}));
	return vi.importActual<TModule>(transactionModulePath);
}

export function createZeroCoinThunk(coinType: string) {
	return (tx: Transaction) =>
		tx.moveCall({
			target: `${SUI_FRAMEWORK_ADDRESS}::coin::zero`,
			typeArguments: [coinType],
		});
}

type ContractCallMock = (options: unknown) => (tx: Transaction) => unknown;

export function createUnusedContractCallMock() {
	return vi.fn<ContractCallMock>();
}

/** Checks command presence and kind before returning its Move call arguments. */
export function getMoveCall(data: ReturnType<Transaction['getData']>, index: number) {
	const command = data.commands[index];
	assert(command?.$kind === 'MoveCall', `Expected MoveCall at command ${index}`);
	return command.MoveCall;
}
