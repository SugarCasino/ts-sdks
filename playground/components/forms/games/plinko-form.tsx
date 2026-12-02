'use client';

import type * as React from 'react';
import {
	ConfigIdField,
	type ConfigIdFieldText,
	StandardGameFields,
} from '@/components/forms/shared-game-fields';
import type { GameConfigOption, PlinkoFormValues } from '@/lib/sugar-types';

const PLINKO_CONFIG_FIELD: ConfigIdFieldText = {
	id: 'plinkoConfigId',
	label: 'Board config ID',
	selectLabel: 'Select Plinko board config',
	gameLabel: 'Plinko',
	manualHint: 'Enter a board config id manually if on-chain configs are unavailable',
};

export type PlinkoFormProps = {
	value: PlinkoFormValues;
	onChange: (patch: Partial<PlinkoFormValues>) => void;
	onStakeBlur?: (() => void) | undefined;
	configOptions?: Array<GameConfigOption> | undefined;
	isConfigLoading?: boolean | undefined;
	configError?: string | null | undefined;
	stakeDescription?: React.ReactNode | undefined;
};

/** Also renders Wheel, whose form only differs by its config field text. */
export function PlinkoForm({
	value,
	onChange,
	onStakeBlur,
	configOptions,
	isConfigLoading,
	configError,
	stakeDescription,
	configField = PLINKO_CONFIG_FIELD,
}: PlinkoFormProps & { configField?: ConfigIdFieldText | undefined }) {
	return (
		<div className="space-y-6">
			<ConfigIdField
				text={configField}
				value={value.configId}
				onChange={(configId) => {
					onChange({ configId });
				}}
				configOptions={configOptions}
				isConfigLoading={isConfigLoading}
				configError={configError}
			/>
			<StandardGameFields
				value={value}
				onChange={onChange}
				onStakeBlur={onStakeBlur}
				description={stakeDescription}
			/>
		</div>
	);
}
