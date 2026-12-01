// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { Inputs, Transaction } from '@mysten/sui/transactions';
import { normalizeSuiAddress } from '@mysten/sui/utils';
import { vi } from 'vitest';
import { createSugarClient } from '../src/runtime/client.js';

export const resolvedPackage = normalizeSuiAddress('0x42');

// Exercise the SDK builders and BCS serialization with local package and object resolution.
export function mockOfflineBuild() {
	const { client } = createSugarClient({ network: 'testnet' });
	vi.spyOn(client.core.mvr, 'resolve').mockImplementation(({ packages = [], types = [] }) =>
		Promise.resolve({
			packages: Object.fromEntries(packages.map((name) => [name, { package: resolvedPackage }])),
			types: Object.fromEntries(
				types.map((name) => [name, { type: name.replaceAll('@suigar/core', resolvedPackage) }]),
			),
		}),
	);
	// oxlint-disable-next-line typescript/unbound-method -- The spy calls the original build with the transaction as its receiver.
	const build = Transaction.prototype.build;
	return vi.spyOn(Transaction.prototype, 'build').mockImplementation(function (this: Transaction) {
		this.addBuildPlugin((data, _options, next) => {
			data.gasData.budget ??= '1000000';
			data.gasData.price = '1';
			data.gasData.payment = [
				{ objectId: '0x9', version: '1', digest: '11111111111111111111111111111111' },
			];
			data.inputs = data.inputs.map((input) =>
				input.UnresolvedObject
					? Inputs.SharedObjectRef({
							objectId: input.UnresolvedObject.objectId,
							initialSharedVersion: '1',
							mutable: true,
						})
					: input,
			);
			return next();
		});
		return build.call(this, { client, assumeSufficientAddressBalances: true });
	});
}
