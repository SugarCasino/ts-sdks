'use client';

import type * as React from 'react';
import {
	ConfigIdField,
	type ConfigIdFieldText,
	StandardGameFields,
} from '@/components/forms/shared-game-fields';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import type { GameConfigOption, GameSelectionOption, SoccerFormValues } from '@/lib/sugar-types';

const SOCCER_CONFIG_FIELD: ConfigIdFieldText = {
	id: 'soccerConfigId',
	label: 'Soccer config ID',
	selectLabel: 'Select Soccer config',
	gameLabel: 'Soccer',
	manualHint: 'Enter a Soccer config id manually if on-chain configs are unavailable',
};

export function SoccerForm({
	value,
	onChange,
	onStakeBlur,
	configOptions,
	countryOptions,
	isConfigLoading,
	configError,
	stakeDescription,
}: {
	value: SoccerFormValues;
	onChange: (patch: Partial<SoccerFormValues>) => void;
	onStakeBlur?: (() => void) | undefined;
	configOptions?: Array<GameConfigOption> | undefined;
	countryOptions?: Array<GameSelectionOption> | undefined;
	isConfigLoading?: boolean | undefined;
	configError?: string | null | undefined;
	stakeDescription?: React.ReactNode | undefined;
}) {
	const selectedConfig = configOptions?.find((option) => option.id === value.configId) ?? null;
	const shotZoneOptions = selectedConfig?.multiplierValues ?? [];

	return (
		<div className="space-y-6">
			<ConfigIdField
				text={SOCCER_CONFIG_FIELD}
				value={value.configId}
				onChange={(configId) => {
					onChange({ configId });
				}}
				configOptions={configOptions}
				isConfigLoading={isConfigLoading}
				configError={configError}
				min="0"
				max="255"
			/>

			<div className="grid gap-6 sm:grid-cols-2">
				<Field>
					<FieldLabel htmlFor="soccerCountryId">Country ID</FieldLabel>
					{countryOptions && countryOptions.length > 0 ? (
						<Select
							value={value.countryId}
							onValueChange={(countryId: string) => {
								onChange({ countryId });
							}}
						>
							<SelectTrigger
								id="soccerCountryId"
								aria-label="Select Soccer country"
								className="bg-background/55 h-11 rounded-2xl px-4"
							>
								<SelectValue />
							</SelectTrigger>
							<SelectContent className="max-h-[min(22rem,calc(100vh-6rem))]">
								{countryOptions.map((option) => (
									<SelectItem key={option.id} value={option.id}>
										{option.label}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					) : (
						<Input
							id="soccerCountryId"
							type="number"
							min="0"
							max="65535"
							step="1"
							className="bg-background/55 h-11 rounded-2xl px-4"
							value={value.countryId}
							onChange={(event) => {
								onChange({ countryId: event.target.value });
							}}
						/>
					)}
					<FieldDescription size="sm">
						Choose an available country from the game settings
					</FieldDescription>
				</Field>
				<Field>
					<FieldLabel htmlFor="soccerShotZoneId">Shot zone ID</FieldLabel>
					{shotZoneOptions.length > 0 ? (
						<Select
							value={value.shotZoneId}
							onValueChange={(shotZoneId: string) => {
								onChange({ shotZoneId });
							}}
						>
							<SelectTrigger
								id="soccerShotZoneId"
								aria-label="Select Soccer shot zone"
								className="bg-background/55 h-11 rounded-2xl px-4"
							>
								<SelectValue />
							</SelectTrigger>
							<SelectContent className="max-h-[min(22rem,calc(100vh-6rem))]">
								{shotZoneOptions.map((option) => (
									<SelectItem key={option.id} value={option.id}>
										Zone {option.id} (x{option.value})
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					) : (
						<Input
							id="soccerShotZoneId"
							type="number"
							min="0"
							max="255"
							step="1"
							className="bg-background/55 h-11 rounded-2xl px-4"
							value={value.shotZoneId}
							onChange={(event) => {
								onChange({ shotZoneId: event.target.value });
							}}
						/>
					)}
					<FieldDescription size="sm">
						Use a shot zone available in the selected config
					</FieldDescription>
				</Field>
			</div>

			<StandardGameFields
				value={value}
				onChange={onChange}
				onStakeBlur={onStakeBlur}
				description={stakeDescription}
			/>
		</div>
	);
}
