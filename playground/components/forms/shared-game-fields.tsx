'use client';

import * as React from 'react';
import { Field, FieldCode, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import type { BetCountLimitSummary, GameConfigOption, SharedFields } from '@/lib/sugar-types';

type SharedGameFieldsProps = {
	value: SharedFields;
	onChange: (patch: Partial<SharedFields>) => void;
	onStakeBlur?: (() => void) | undefined;
	description?: React.ReactNode | undefined;
};

type BetCountControl = {
	value: string;
	onChange: (value: string) => void;
	betCountLimit?: BetCountLimitSummary | undefined;
	isLoading?: boolean | undefined;
};

const BetCountControlContext = React.createContext<BetCountControl | null>(null);

export function StandardGameBetCountProvider({
	children,
	...control
}: React.PropsWithChildren<BetCountControl>) {
	return (
		<BetCountControlContext.Provider value={control}>{children}</BetCountControlContext.Provider>
	);
}

export function SharedGameFields({
	value,
	onChange,
	onStakeBlur,
	description,
}: SharedGameFieldsProps) {
	return (
		<div className="grid gap-4 md:grid-cols-2">
			<StakeField
				value={value.stake}
				onChange={(stake) => {
					onChange({ stake });
				}}
				onBlur={onStakeBlur}
				description={description}
				className="md:col-span-2"
			/>
		</div>
	);
}

type StandardGameFieldsProps = SharedGameFieldsProps;

export function StandardGameFields({
	value,
	onChange,
	onStakeBlur,
	description,
}: StandardGameFieldsProps) {
	const betCountControl = React.useContext(BetCountControlContext);

	return (
		<div className="grid gap-4 md:grid-cols-2">
			<StakeField
				value={value.stake}
				onChange={(stake) => {
					onChange({ stake });
				}}
				onBlur={onStakeBlur}
				description={description}
			/>
			{betCountControl ? <BetCountField {...betCountControl} /> : null}
		</div>
	);
}

function BetCountField({
	value,
	onChange,
	betCountLimit,
	isLoading = false,
}: {
	value: string;
	onChange: (value: string) => void;
	betCountLimit?: BetCountLimitSummary | undefined;
	isLoading?: boolean | undefined;
}) {
	const isBetCountFixed = betCountLimit?.max === BigInt(1);

	return (
		<Field>
			<FieldLabel htmlFor="betCount">Bet count</FieldLabel>
			<Input
				id="betCount"
				type="number"
				step="1"
				min="1"
				max={betCountLimit?.max.toString()}
				disabled={isBetCountFixed || isLoading}
				inputMode="numeric"
				className="bg-background/55 h-11 rounded-2xl px-4"
				value={value}
				onChange={(event) => {
					onChange(event.target.value);
				}}
				placeholder="defaults to 1"
			/>
			{isLoading ? (
				<FieldDescription size="sm">
					<span className="inline-flex items-center gap-1.5">
						<Spinner className="size-3.5" />
						Loading maximum bet count from on-chain parameters
					</span>
				</FieldDescription>
			) : betCountLimit ? (
				<FieldDescription size="sm">
					Maximum {betCountLimit.label} per transaction:{' '}
					<FieldCode>{betCountLimit.max.toString()}</FieldCode>
				</FieldDescription>
			) : (
				<FieldDescription size="sm">
					No maximum bet count is specified on-chain for this game
				</FieldDescription>
			)}
		</Field>
	);
}

function StakeField({
	value,
	onChange,
	onBlur,
	description,
	className,
}: {
	value: string;
	onChange: (value: string) => void;
	onBlur?: (() => void) | undefined;
	description?: React.ReactNode | undefined;
	className?: string | undefined;
}) {
	return (
		<Field className={className}>
			<FieldLabel htmlFor="stake">Stake</FieldLabel>
			<Input
				id="stake"
				type="number"
				step="any"
				inputMode="decimal"
				className="bg-background/55 h-11 rounded-2xl px-4"
				value={value}
				onChange={(event) => {
					onChange(event.target.value);
				}}
				onBlur={onBlur}
				placeholder="1"
			/>
			{description}
		</Field>
	);
}

export type ConfigIdFieldText = {
	id: string;
	label: string;
	selectLabel: string;
	gameLabel: string;
	manualHint: string;
};

export function ConfigIdField({
	text,
	value,
	onChange,
	configOptions,
	isConfigLoading,
	configError,
	min,
	max,
}: {
	text: ConfigIdFieldText;
	value: string;
	onChange: (configId: string) => void;
	configOptions?: Array<GameConfigOption> | undefined;
	isConfigLoading?: boolean | undefined;
	configError?: string | null | undefined;
	min?: string | undefined;
	max?: string | undefined;
}) {
	const selectedDescription = configOptions?.find((option) => option.id === value)?.description;
	const playableConfigOptions = configOptions?.filter((option) => option.isPlayable) ?? [];

	return (
		<Field>
			<FieldLabel htmlFor={text.id}>{text.label}</FieldLabel>
			{playableConfigOptions.length > 0 ? (
				<Select value={value} onValueChange={onChange}>
					<SelectTrigger
						id={text.id}
						aria-label={text.selectLabel}
						className="bg-background/55 h-11 rounded-2xl px-4"
					>
						<SelectValue />
					</SelectTrigger>
					<SelectContent className="max-h-[min(22rem,calc(100vh-6rem))]">
						{playableConfigOptions.map((option) => (
							<SelectItem key={option.id} value={option.id}>
								{option.label}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			) : (
				<Input
					id={text.id}
					type="number"
					min={min}
					max={max}
					step="1"
					className="bg-background/55 h-11 rounded-2xl px-4"
					value={value}
					onChange={(event) => {
						onChange(event.target.value);
					}}
				/>
			)}
			<FieldDescription size="sm">
				{selectedDescription != null && selectedDescription !== '' ? (
					selectedDescription
				) : isConfigLoading === true ? (
					<span className="inline-flex items-center gap-1.5">
						<Spinner className="size-3.5" />
						Loading {text.gameLabel} configs from on-chain parameters
					</span>
				) : configError != null && configError !== '' ? (
					`Unable to load on-chain ${text.gameLabel} configs: ${configError}`
				) : (
					text.manualHint
				)}
			</FieldDescription>
		</Field>
	);
}
