// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { SuiCodegenConfig } from '@mysten/codegen';
import { MOVE_STDLIB_ADDRESS, SUI_FRAMEWORK_ADDRESS } from '@mysten/sui/utils';
import { SUGAR_PACKAGES } from './sugar-packages.ts';

const NETWORK = 'testnet';

const SUGAR_PACKAGES_CONFIGURATION: SuiCodegenConfig['packages'] = SUGAR_PACKAGES.map(
	(packageInfo) => ({
		package: packageInfo.package,
		packageName: packageInfo.packageName,
		network: NETWORK,
		generate: {
			modules: packageInfo.modules,
		},
	}),
);

const config: SuiCodegenConfig = {
	output: './src/contracts',
	includePhantomTypeParameters: false,
	packages: [
		...SUGAR_PACKAGES_CONFIGURATION,
		{
			package: MOVE_STDLIB_ADDRESS,
			packageName: 'stdlib',
			network: NETWORK,
			generate: {
				modules: {
					type_name: {
						types: ['TypeName'],
					},
					option: {
						functions: ['none'],
					},
				},
			},
		},
		{
			package: SUI_FRAMEWORK_ADDRESS,
			packageName: 'sui',
			network: NETWORK,
			generate: {
				modules: {
					allowance: {
						types: ['Allowance', 'AllowanceCap'],
						functions: ['propose_for_app', 'revoke'],
					},
					balance: {
						types: ['Balance'],
						functions: ['send_funds'],
					},
					coin: {
						types: ['Coin'],
					},
				},
			},
		},
	],
	generateSummaries: false,
};

export default config;
