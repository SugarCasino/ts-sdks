// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { JSX } from 'react';
import { TOOL_NAMES } from '../../../tools/names.js';
import { asRecord } from '../../../utils/record.js';
import { DefinitionList, Panel } from '../components/inspector-components.js';
import { dynamicEntries } from '../lib/format.js';
import type { DefinitionEntry } from '../lib/types.js';

export function ConfigView({ payload }: { payload: unknown }): JSX.Element {
	const result = asRecord(payload);
	const config = asRecord(result['config']);
	const sdk = asRecord(config['sdk']);
	const supportedGames = Array.isArray(result['supportedGames'])
		? result['supportedGames'].map((item) => asRecord(item))
		: [];
	const supportedFeatures = Array.isArray(result['supportedFeatures'])
		? result['supportedFeatures'].map((item) => asRecord(item))
		: [];

	return (
		<section className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
			<Panel title="Context">
				<DefinitionList
					entries={[
						['Network', result['network']],
						['Provider URL', config['providerUrl']],
					]}
				/>
			</Panel>
			<Panel title="SDK configuration">
				<DefinitionList entries={dynamicEntries(sdk)} />
			</Panel>
			<Panel title="Available tools">
				<DefinitionList
					entries={[
						['Configuration', TOOL_NAMES.readConfig],
						['Game metadata', TOOL_NAMES.readGameMetadata],
						...supportedGames.map((game): DefinitionEntry => [
							String(game['label'] ?? game['id']),
							Array.isArray(game['tools']) ? game['tools'].join(', ') : null,
						]),
						...supportedFeatures.map((feature): DefinitionEntry => [
							String(feature['label'] ?? feature['id']),
							Array.isArray(feature['tools']) ? feature['tools'].join(', ') : null,
						]),
					]}
				/>
			</Panel>
		</section>
	);
}
