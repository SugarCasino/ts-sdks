'use client';

import { Eraser } from 'lucide-react';
import type * as React from 'react';
import {
	ConfigIdField,
	type ConfigIdFieldText,
	StandardGameFields,
} from '@/components/forms/shared-game-fields';
import { Button } from '@/components/ui/button';
import { Field, FieldCode, FieldDescription, FieldLabel } from '@/components/ui/field';
import type { GameConfigOption, KenoFormValues } from '@/lib/sugar-types';
import { cn } from '@/lib/utils';

function toPickValues(value: KenoFormValues['picks'] | string): Array<string> {
	return Array.isArray(value)
		? value
		: value
				.split(',')
				.map((pick) => pick.trim())
				.filter(Boolean);
}

const KENO_CONFIG_FIELD: ConfigIdFieldText = {
	id: 'kenoConfigId',
	label: 'Keno config ID',
	selectLabel: 'Select Keno config',
	gameLabel: 'Keno',
	manualHint: 'Enter a Keno config id manually if on-chain configs are unavailable',
};

export function KenoForm({
	value,
	onChange,
	onStakeBlur,
	configOptions,
	isConfigLoading,
	configError,
	stakeDescription,
}: {
	value: KenoFormValues;
	onChange: (patch: Partial<KenoFormValues>) => void;
	onStakeBlur?: (() => void) | undefined;
	configOptions?: Array<GameConfigOption> | undefined;
	isConfigLoading?: boolean | undefined;
	configError?: string | null | undefined;
	stakeDescription?: React.ReactNode | undefined;
}) {
	const selectedConfig = configOptions?.find((option) => option.id === value.configId) ?? null;
	const selectedPicks = toPickValues(value.picks);
	const boardSize = selectedConfig?.keno?.boardSize ?? 40;
	const minPicks = selectedConfig?.keno?.minPicks ?? 1;
	const maxPicks = selectedConfig?.keno?.maxPicks ?? 10;
	const selectedPickSet = new Set(selectedPicks);
	const boardPositions = Array.from({ length: boardSize }, (_item, index) => String(index + 1));

	function togglePick(pick: string) {
		if (selectedPickSet.has(pick)) {
			onChange({ picks: selectedPicks.filter((item) => item !== pick) });
			return;
		}

		if (selectedPicks.length >= maxPicks) {
			return;
		}

		onChange({
			picks: [...selectedPicks, pick].toSorted((left, right) => Number(left) - Number(right)),
		});
	}

	return (
		<div className="space-y-6">
			<ConfigIdField
				text={KENO_CONFIG_FIELD}
				value={value.configId}
				onChange={(configId) => {
					onChange({ configId });
				}}
				configOptions={configOptions}
				isConfigLoading={isConfigLoading}
				configError={configError}
			/>
			<Field>
				<div className="flex items-center justify-between gap-3">
					<FieldLabel>Picks</FieldLabel>
					<div className="flex items-center gap-2">
						<Button
							type="button"
							variant="ghost"
							size="xs"
							disabled={selectedPicks.length === 0}
							onClick={() => {
								onChange({ picks: [] });
							}}
						>
							<Eraser className="size-3.5" aria-hidden />
							Clear
						</Button>
						<span className="text-muted-foreground text-xs font-medium">
							{selectedPicks.length}/{maxPicks}
						</span>
					</div>
				</div>
				<fieldset className="mx-auto grid max-w-md grid-cols-10 gap-1.5 sm:max-w-lg">
					{boardPositions.map((pick) => {
						const isSelected = selectedPickSet.has(pick);
						const isDisabled = !isSelected && selectedPicks.length >= maxPicks;

						return (
							<Button
								key={pick}
								type="button"
								variant={isSelected ? 'control-active' : 'control'}
								size="icon-sm"
								aria-pressed={isSelected}
								disabled={isDisabled}
								onClick={() => {
									togglePick(pick);
								}}
								className={cn('aspect-square h-auto min-h-8 w-full rounded-md p-0 text-xs')}
							>
								{pick}
							</Button>
						);
					})}
				</fieldset>
				{selectedConfig?.keno ? (
					<FieldDescription size="sm">
						Select{' '}
						<FieldCode>
							{minPicks}-{maxPicks}
						</FieldCode>{' '}
						positions from a <FieldCode>{boardSize}</FieldCode> slot board
					</FieldDescription>
				) : (
					<FieldDescription size="sm">
						Select {minPicks} to {maxPicks} board positions.
					</FieldDescription>
				)}
			</Field>
			<StandardGameFields
				value={value}
				onChange={onChange}
				onStakeBlur={onStakeBlur}
				description={stakeDescription}
			/>
		</div>
	);
}
