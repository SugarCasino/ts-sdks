'use client';

import { useCurrentAccount, useCurrentClient, useDAppKit } from '@mysten/dapp-kit-react';
import type { GrpcTransactionResult } from '@mysten/sui/grpc';
import { BookOpenText, Cog, Gamepad2, Swords } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import * as React from 'react';
import type { SugarClient } from '@sugarcasino/sdk';
import type { PlaySessionBetOptions } from '@sugarcasino/sdk/games';
import { DEFAULT_RANGE_SCALE } from '@sugarcasino/sdk/utils';
import { AppHeader } from '@/components/app-header';
import { EventsTable } from '@/components/events-table';
import { CoinflipForm } from '@/components/forms/games/coinflip-form';
import { KenoForm } from '@/components/forms/games/keno-form';
import { LimboForm } from '@/components/forms/games/limbo-form';
import { PlinkoForm } from '@/components/forms/games/plinko-form';
import { PvPCoinflipCancelForm } from '@/components/forms/games/pvp-coinflip-cancel-form';
import { PvPCoinflipCreateForm } from '@/components/forms/games/pvp-coinflip-create-form';
import { PvPCoinflipJoinForm } from '@/components/forms/games/pvp-coinflip-join-form';
import { RangeForm } from '@/components/forms/games/range-form';
import { SoccerForm } from '@/components/forms/games/soccer-form';
import { WheelForm } from '@/components/forms/games/wheel-form';
import { StandardGameBetCountProvider } from '@/components/forms/shared-game-fields';
import { SwitchField } from '@/components/forms/switch-field';
import {
	CodeSample,
	CodeSampleSkeleton,
} from '@/components/integration-shell/components/code-sample';
import { ExecuteTransactionCard } from '@/components/integration-shell/components/execute-transaction-card';
import { GameSettingsDialog } from '@/components/integration-shell/components/game-settings-dialog';
import { IntegrationShellLayout } from '@/components/integration-shell/components/integration-shell-layout';
import { PvPLobbyPicker } from '@/components/integration-shell/components/pvp-lobby-picker';
import { SectionShell } from '@/components/integration-shell/components/section-shell';
import {
	PvPStakeDescription,
	StakeDescription,
} from '@/components/integration-shell/components/stake-descriptions';
import { resolveCoinKeyForType } from '@/components/integration-shell/helpers/coin';
import { parseError } from '@/components/integration-shell/helpers/errors';
import { stringifyGameParameters } from '@/components/integration-shell/helpers/game-settings';
import {
	getPvPGameLabel,
	getStandardGameLabel,
} from '@/components/integration-shell/helpers/games';
import { clampNumber, formatInputNumber } from '@/components/integration-shell/helpers/numbers';
import {
	getPvPActionFromParams,
	getPvPGameFromParams,
	getStandardGameFromParams,
} from '@/components/integration-shell/helpers/params';
import {
	PVP_ACTION_OPTIONS,
	PVP_GAME_OPTIONS,
	STANDARD_GAME_OPTIONS,
} from '@/components/integration-shell/options';
import { Button } from '@/components/ui/button';
import { FieldCode, FieldDescription } from '@/components/ui/field';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useEventLog } from '@/hooks/use-event-log';
import { createPersistentForms } from '@/hooks/use-persistent-forms';
import { useWalletBalances } from '@/hooks/use-wallet-balances';
import { parseSugarEvents } from '@/lib/event-parsing';
import {
	findGameConfigOption,
	summarizePvPGameParameters,
	summarizeStandardGameParameters,
} from '@/lib/on-chain-parameters';
import { getContinuationCursor } from '@/lib/pagination';
import { findSessionBet, usePlaySession } from '@/lib/play-session-store';
import { loadSessionSigner } from '@/lib/session-key-store';
import {
	clampStakeValue,
	DEFAULT_PVP_FORMS,
	DEFAULT_STANDARD_FORMS,
	getRangePointMax,
	parseOptionalNumber,
	resolveGameScale,
} from '@/lib/sugar-app';
import type {
	GameConfigOption,
	PvPAction,
	PvPCoinflipForms,
	PvPCoinflipLobbyGame,
	PvPGameId,
	PvPGameParametersSummary,
	StakeRangeSummary,
	StandardForms,
	StandardGameId,
	StandardGameParametersSummary,
	SupportedCoinKey,
} from '@/lib/sugar-types';
import {
	buildPvPPreviewFallback,
	buildPvPTransaction,
	buildStandardTransaction,
	getReviewedLobbyStake,
	PREVIEW_PLAYER_ADDRESS,
	type ReviewedPvPLobby,
} from '@/lib/transaction-builders';
import { cn } from '@/lib/utils';
import { NON_NEGATIVE_INTEGER_PATTERN } from '@/lib/validation';

const initialUiState: UiState = {
	selectedCoin: 'sui',
	status: null,
	error: null,
	isExecuting: false,
	showPrivateJoinLobbies: false,
	isGameSettingsDialogOpen: false,
};

const initialLobbyState: LobbyState = {
	cancelSelection: null,
	hasMore: false,
	client: null,
	games: [],
	error: null,
	isLoading: false,
};

const initialGameParametersState: GameParametersState<never, never> = {
	source: null,
	summary: null,
	payload: null,
	error: null,
	isLoading: false,
};

type Mode = 'standard' | 'pvp';

type UiState = {
	selectedCoin: SupportedCoinKey;
	status: string | null;
	error: string | null;
	isExecuting: boolean;
	showPrivateJoinLobbies: boolean;
	isGameSettingsDialogOpen: boolean;
};

function clampBetCount(value: string, max: bigint): string {
	if (max === 1n) {
		return '1';
	}
	const count = value.trim();
	return NON_NEGATIVE_INTEGER_PATTERN.test(count) && BigInt(count) > max ? max.toString() : value;
}

function normalizeKenoPickValues(value: unknown): Array<string> {
	const rawValues = Array.isArray(value)
		? value
		: typeof value === 'string'
			? value.split(',')
			: DEFAULT_STANDARD_FORMS.keno.picks;
	const picks = new Set<string>();

	for (const rawValue of rawValues) {
		const pick = String(rawValue).trim();
		if (pick) {
			picks.add(pick);
		}
	}

	return [...picks].toSorted((left, right) => Number(left) - Number(right));
}

function clampKenoPicks(picks: Array<string>, configOption: GameConfigOption | null) {
	const kenoConfig = configOption?.keno;
	if (!kenoConfig) {
		return picks;
	}

	return picks
		.filter((pick) => {
			const numericPick = Number(pick);
			return (
				Number.isSafeInteger(numericPick) && numericPick >= 1 && numericPick <= kenoConfig.boardSize
			);
		})
		.slice(0, kenoConfig.maxPicks);
}

type LobbyState = {
	cancelSelection: Pick<PvPCoinflipLobbyGame, 'id' | 'coin_type'> | null;
	hasMore: boolean;
	client: ReturnType<typeof useCurrentClient> | null;
	games: Array<PvPCoinflipLobbyGame>;
	error: string | null;
	isLoading: boolean;
};

type GameParametersState<Game, Summary> = {
	source: {
		client: ReturnType<typeof useCurrentClient>;
		game: Game;
		coinType: string;
	} | null;
	summary: Summary | null;
	payload: unknown;
	error: string | null;
	isLoading: boolean;
};

type StandardParametersState = GameParametersState<StandardGameId, StandardGameParametersSummary>;
type PvPParametersState = GameParametersState<PvPGameId, PvPGameParametersSummary>;

type UiAction =
	| { type: 'set-selected-coin'; value: SupportedCoinKey }
	| { type: 'set-status'; value: string | null }
	| { type: 'set-error'; value: string | null }
	| { type: 'set-is-executing'; value: boolean }
	| { type: 'set-show-private-join-lobbies'; value: boolean }
	| { type: 'set-is-game-settings-dialog-open'; value: boolean }
	| { type: 'clear-feedback' };

type LobbyAction =
	| { type: 'select-cancel'; game: PvPCoinflipLobbyGame }
	| { type: 'loading'; client: ReturnType<typeof useCurrentClient> }
	| { type: 'loaded'; games: Array<PvPCoinflipLobbyGame>; append: boolean; hasMore: boolean }
	| { type: 'error'; error: string; append: boolean }
	| { type: 'invalid-continuation' };

type GameParametersAction<Game, Summary> =
	| { type: 'loading'; preservePrevious?: boolean | undefined }
	| {
			type: 'loaded';
			payload: unknown;
			summary: Summary;
			source: NonNullable<GameParametersState<Game, Summary>['source']>;
	  }
	| { type: 'error'; error: string };

function uiReducer(state: UiState, action: UiAction): UiState {
	switch (action.type) {
		case 'set-selected-coin':
			return { ...state, selectedCoin: action.value };
		case 'set-status':
			return { ...state, status: action.value };
		case 'set-error':
			return { ...state, error: action.value };
		case 'set-is-executing':
			return { ...state, isExecuting: action.value };
		case 'set-show-private-join-lobbies':
			return { ...state, showPrivateJoinLobbies: action.value };
		case 'set-is-game-settings-dialog-open':
			return { ...state, isGameSettingsDialogOpen: action.value };
		case 'clear-feedback':
			return { ...state, status: null, error: null };
		default:
			throw new Error('Unable to update the game controls. Refresh the page and try again.', {
				cause: action satisfies never,
			});
	}
}

function lobbyReducer(state: LobbyState, action: LobbyAction): LobbyState {
	switch (action.type) {
		case 'select-cancel':
			return { ...state, cancelSelection: action.game };
		case 'loading':
			return {
				...(state.client === action.client ? state : initialLobbyState),
				client: action.client,
				isLoading: true,
				error: null,
			};
		case 'loaded': {
			const games = action.append
				? [...new Map([...state.games, ...action.games].map((game) => [game.id, game])).values()]
				: action.games;
			return { ...state, games, hasMore: action.hasMore, error: null, isLoading: false };
		}
		case 'invalid-continuation':
			return {
				...state,
				hasMore: false,
				isLoading: false,
				error:
					'The lobby provider returned a missing or repeated continuation cursor. Refresh to reload the lobbies.',
			};
		case 'error':
			return {
				...(action.append ? state : initialLobbyState),
				client: state.client,
				error: action.error,
				isLoading: false,
			};
		default:
			throw new Error('Unable to update the game lobbies. Refresh the page and try again.', {
				cause: action satisfies never,
			});
	}
}

function gameParametersReducer<Game, Summary>(
	state: GameParametersState<Game, Summary>,
	action: GameParametersAction<Game, Summary>,
	invalidActionMessage: string,
): GameParametersState<Game, Summary> {
	switch (action.type) {
		case 'loading':
			if (action.preservePrevious === true) {
				return { ...state, error: null, isLoading: true };
			}
			return { ...initialGameParametersState, isLoading: true };
		case 'loaded':
			return {
				source: action.source,
				summary: action.summary,
				payload: action.payload,
				error: null,
				isLoading: false,
			};
		case 'error':
			return { ...initialGameParametersState, error: action.error };
		default:
			throw new Error(invalidActionMessage, { cause: action satisfies never });
	}
}

function standardParametersReducer(
	state: StandardParametersState,
	action: GameParametersAction<StandardGameId, StandardGameParametersSummary>,
): StandardParametersState {
	return gameParametersReducer(
		state,
		action,
		'Unable to update the game settings. Refresh the page and try again.',
	);
}

function pvpParametersReducer(
	state: PvPParametersState,
	action: GameParametersAction<PvPGameId, PvPGameParametersSummary> | { type: 'reset' },
): PvPParametersState {
	if (action.type === 'reset') {
		return initialGameParametersState;
	}
	return gameParametersReducer(
		state,
		action,
		'Unable to update the PvP game settings. Refresh the page and try again.',
	);
}

function resolvePlayableConfigId(
	currentConfigId: string,
	configOptions?: StandardGameParametersSummary['configOptions'],
) {
	if (!configOptions || configOptions.length === 0) {
		return currentConfigId;
	}

	const nextConfig =
		configOptions.find((option) => option.id === currentConfigId && option.isPlayable) ??
		configOptions.find((option) => option.isPlayable) ??
		configOptions[0];

	return nextConfig?.id ?? currentConfigId;
}

const floatingActionNode = (
	<div className="fixed right-4 bottom-4 z-50 md:right-6 md:bottom-6">
		<Button asChild className="h-12 rounded-full px-4 shadow-lg md:h-14 md:px-5">
			<a
				href="https://sugar.win/docs/sdk"
				target="_blank"
				rel="noreferrer"
				aria-label="Open SDK Docs in a new tab"
				title="SDK Docs"
			>
				<BookOpenText className="size-5 md:size-6" />
				SDK Docs
			</a>
		</Button>
	</div>
);

const eventsNode = <EventsTable />;

function subscribe() {
	return () => {};
}

function IntegrationHero({
	mode,
	standardGame,
	pvpGame,
	pvpAction,
	onStandardGameChange,
	onPvPGameChange,
	onPvPActionChange,
}: {
	mode: Mode;
	standardGame: StandardGameId;
	pvpGame: PvPGameId;
	pvpAction: PvPAction;
	onStandardGameChange: (value: StandardGameId) => void;
	onPvPGameChange: (value: PvPGameId) => void;
	onPvPActionChange: (value: PvPAction) => void;
}) {
	return (
		<section className="border-border/70 bg-card/80 relative overflow-hidden rounded-3xl border px-4 py-4 shadow-[0_28px_80px_-48px_rgba(8,47,91,0.42)] backdrop-blur-xl md:rounded-4xl md:px-5 md:py-5 dark:shadow-[0_28px_80px_-48px_rgba(0,0,0,0.6)]">
			<div className="relative flex flex-col gap-4">
				<div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between lg:gap-6">
					<div className="space-y-2">
						<h1 className="text-foreground text-2xl leading-none md:text-4xl xl:text-5xl">
							Sugar Game Playground
						</h1>
						<p className="text-muted-foreground max-w-2xl text-sm leading-6 md:text-base">
							Build standard and PvP transactions, inspect the exact builder call, execute it, and
							keep a shared decoded event log.
						</p>
					</div>

					<div className="flex flex-col gap-3 lg:min-w-[360px] lg:items-end">
						<div className="flex flex-wrap items-center gap-2 lg:justify-end">
							<Button
								asChild
								variant={mode === 'standard' ? 'control-active' : 'control'}
								size="sm"
								className="h-10 rounded-full px-4"
							>
								<Link href="/standard?game=coinflip" scroll={false} prefetch={false}>
									Standard
								</Link>
							</Button>
							<Button
								asChild
								variant={mode === 'pvp' ? 'control-active' : 'control'}
								size="sm"
								className="h-10 rounded-full px-4"
							>
								<Link href="/pvp?game=pvp-coinflip&action=create" scroll={false} prefetch={false}>
									PvP
								</Link>
							</Button>
						</div>

						<div className="flex flex-wrap items-center gap-2">
							{mode === 'standard' ? (
								<div className="w-full sm:w-[12rem]">
									<Select value={standardGame} onValueChange={onStandardGameChange}>
										<SelectTrigger
											aria-label="Select standard game"
											className="border-border/70 bg-background/55 h-11 rounded-full px-4"
										>
											<SelectValue />
										</SelectTrigger>
										<SelectContent>
											{STANDARD_GAME_OPTIONS.map((game) => (
												<SelectItem key={game.value} value={game.value}>
													{game.label}
												</SelectItem>
											))}
										</SelectContent>
									</Select>
								</div>
							) : (
								<div className="flex flex-wrap items-center gap-2">
									<div className="w-full sm:w-[13rem]">
										<Select value={pvpGame} onValueChange={onPvPGameChange}>
											<SelectTrigger
												aria-label="Select PvP game"
												className="border-border/70 bg-background/55 h-11 rounded-full px-4"
											>
												<SelectValue />
											</SelectTrigger>
											<SelectContent>
												{PVP_GAME_OPTIONS.map((game) => (
													<SelectItem key={game.value} value={game.value}>
														{game.label}
													</SelectItem>
												))}
											</SelectContent>
										</Select>
									</div>
									<div className="flex flex-wrap gap-2">
										{PVP_ACTION_OPTIONS.map((action) => (
											<Button
												key={action.value}
												type="button"
												size="sm"
												variant={pvpAction === action.value ? 'control-active' : 'control'}
												onClick={() => {
													onPvPActionChange(action.value);
												}}
												className={cn(
													'h-10 justify-start rounded-full px-4',
													pvpAction === action.value && 'shadow-none',
												)}
											>
												<action.icon className="size-4" />
												{action.label}
											</Button>
										))}
									</div>
								</div>
							)}
						</div>
					</div>
				</div>

				<div className="border-border/70 bg-background/35 text-muted-foreground rounded-2xl border px-4 py-3 text-sm">
					Stake inputs use human values like <span className="text-foreground font-medium">1</span>{' '}
					or <span className="text-foreground font-medium">2.5</span> and are converted to atomic
					units in the generated transaction.
				</div>
			</div>
		</section>
	);
}

function IntegrationSidebar({
	currentCode,
	executeDescription,
	executionBlockedReason,
	handleExecute,
	isExecuting,
	status,
	error,
}: {
	currentCode: string;
	executeDescription: string | undefined;
	executionBlockedReason: string | null;
	handleExecute: () => Promise<void>;
	isExecuting: boolean;
	status: string | null;
	error: string | null;
}) {
	return (
		<div className="flex flex-col gap-6">
			<CodeSample code={currentCode} />
			<ExecuteTransactionCard
				description={executeDescription}
				onExecute={() => {
					void handleExecute();
				}}
				executionBlockedReason={executionBlockedReason}
				isExecuting={isExecuting}
				status={status}
				error={error}
			/>
		</div>
	);
}

type PvPLobbyControlsProps = {
	games: Array<PvPCoinflipLobbyGame>;
	selectedGameId: string;
	isLoading: boolean;
	error: string | null;
	coinTypes: Record<SupportedCoinKey, string>;
	coinDecimals: Record<SupportedCoinKey, number>;
	onRefresh: () => void;
	onLoadMore: (() => void) | undefined;
	onSelectGame: (game: PvPCoinflipLobbyGame) => void;
};

function PvPJoinControls({
	showPrivateJoinLobbies,
	setShowPrivateJoinLobbies,
	formValue,
	...lobbyProps
}: PvPLobbyControlsProps & {
	showPrivateJoinLobbies: boolean;
	setShowPrivateJoinLobbies: (value: boolean) => void;
	formValue: PvPCoinflipForms['join'];
}) {
	return (
		<>
			<SwitchField
				id="join-private-lobbies"
				label="Show private lobbies"
				description="Public unresolved lobbies stay visible even when the wallet is disconnected"
				checked={showPrivateJoinLobbies}
				onCheckedChange={setShowPrivateJoinLobbies}
			/>
			<PvPLobbyPicker
				title="Open lobbies to join"
				description="Unresolved PvP lobbies are shown here. Select a lobby to review its stake and currency. The selected coin switches to the lobby currency."
				emptyMessage="No matching unresolved PvP lobbies were found."
				action="join"
				{...lobbyProps}
			/>
			<PvPCoinflipJoinForm value={formValue} />
		</>
	);
}

function PvPCancelControls({
	currentAccount,
	formValue,
	...lobbyProps
}: PvPLobbyControlsProps & {
	currentAccount: ReturnType<typeof useCurrentAccount>;
	formValue: PvPCoinflipForms['cancel'];
}) {
	return (
		<>
			<PvPLobbyPicker
				title="Your unresolved lobbies"
				description="Only PvP games created by the connected wallet are shown here. Selecting one fills the cancel form and keeps execution tied to that on-chain game."
				emptyMessage={
					currentAccount
						? 'No matching unresolved PvP lobbies were found.'
						: 'Connect a wallet to load the unresolved PvP lobbies you can cancel.'
				}
				action="cancel"
				{...lobbyProps}
			/>
			<PvPCoinflipCancelForm value={formValue} />
		</>
	);
}

function IntegrationControls({
	betCountLimit,
	playSessionToggle,
	mode,
	standardGame,
	pvpAction,
	currentAccount,
	effectiveStandardForms,
	effectivePvpForms,
	standardGameParameters,
	isStandardGameParametersLoading,
	standardGameParametersError,
	stakeDescription,
	limboTargetMultiplierDescription,
	rangeBoundsDescription,
	pvpStakeDescription,
	showPrivateJoinLobbies,
	setShowPrivateJoinLobbies,
	joinLobbyGames,
	cancelLobbyGames,
	pvpLobbyError,
	isPvPLobbyLoading,
	needsLobbyReview,
	coinTypes,
	coinDecimals,
	onLoadMoreLobbies,
	onRefreshPvPLobbies,
	onSelectPvPLobby,
	onStandardStakeBlur,
	onPvPCreateStakeBlur,
	updateStandardForm,
	updatePvPForm,
	openSettings,
}: {
	betCountLimit: StandardGameParametersSummary['betCountLimit'];
	playSessionToggle: React.ReactNode;
	mode: Mode;
	standardGame: StandardGameId;
	pvpAction: PvPAction;
	currentAccount: ReturnType<typeof useCurrentAccount>;
	effectiveStandardForms: StandardForms;
	effectivePvpForms: PvPCoinflipForms;
	standardGameParameters: StandardGameParametersSummary | null;
	isStandardGameParametersLoading: boolean;
	standardGameParametersError: string | null;
	stakeDescription: React.ReactNode;
	limboTargetMultiplierDescription: React.ReactNode;
	rangeBoundsDescription: React.ReactNode;
	pvpStakeDescription: React.ReactNode;
	showPrivateJoinLobbies: boolean;
	setShowPrivateJoinLobbies: (value: boolean) => void;
	joinLobbyGames: Array<PvPCoinflipLobbyGame>;
	cancelLobbyGames: Array<PvPCoinflipLobbyGame>;
	pvpLobbyError: string | null;
	isPvPLobbyLoading: boolean;
	needsLobbyReview: boolean;
	coinTypes: Record<SupportedCoinKey, string>;
	coinDecimals: Record<SupportedCoinKey, number>;
	onLoadMoreLobbies: (() => void) | undefined;
	onRefreshPvPLobbies: () => void;
	onSelectPvPLobby: (action: 'join' | 'cancel', game: PvPCoinflipLobbyGame) => void;
	onStandardStakeBlur: (game: StandardGameId) => void;
	onPvPCreateStakeBlur: () => void;
	updateStandardForm: <K extends StandardGameId>(game: K, patch: Partial<StandardForms[K]>) => void;
	updatePvPForm: <K extends PvPAction>(action: K, patch: Partial<PvPCoinflipForms[K]>) => void;
	openSettings: () => void;
}) {
	const controlsIcon =
		mode === 'standard' ? (
			<Gamepad2 className="text-secondary dark:text-primary size-5" />
		) : (
			<Swords className="text-secondary dark:text-primary size-5" />
		);
	const standardGameForms: Record<StandardGameId, React.ReactNode> = {
		coinflip: (
			<CoinflipForm
				value={effectiveStandardForms.coinflip}
				onChange={(patch) => {
					updateStandardForm('coinflip', patch);
				}}
				onStakeBlur={() => {
					onStandardStakeBlur('coinflip');
				}}
				stakeDescription={stakeDescription}
			/>
		),
		limbo: (
			<LimboForm
				value={effectiveStandardForms.limbo}
				onChange={(patch) => {
					updateStandardForm('limbo', patch);
				}}
				onStakeBlur={() => {
					onStandardStakeBlur('limbo');
				}}
				stakeDescription={stakeDescription}
				targetMultiplierDescription={limboTargetMultiplierDescription}
			/>
		),
		keno: (
			<KenoForm
				value={effectiveStandardForms.keno}
				onChange={(patch) => {
					updateStandardForm('keno', patch);
				}}
				onStakeBlur={() => {
					onStandardStakeBlur('keno');
				}}
				configOptions={standardGameParameters?.configOptions}
				isConfigLoading={isStandardGameParametersLoading}
				configError={standardGameParametersError}
				stakeDescription={stakeDescription}
			/>
		),
		plinko: (
			<PlinkoForm
				value={effectiveStandardForms.plinko}
				onChange={(patch) => {
					updateStandardForm('plinko', patch);
				}}
				onStakeBlur={() => {
					onStandardStakeBlur('plinko');
				}}
				configOptions={standardGameParameters?.configOptions}
				isConfigLoading={isStandardGameParametersLoading}
				configError={standardGameParametersError}
				stakeDescription={stakeDescription}
			/>
		),
		range: (
			<RangeForm
				value={effectiveStandardForms.range}
				onChange={(patch) => {
					updateStandardForm('range', patch);
				}}
				onStakeBlur={() => {
					onStandardStakeBlur('range');
				}}
				stakeDescription={stakeDescription}
				rangeBoundsDescription={rangeBoundsDescription}
			/>
		),
		soccer: (
			<SoccerForm
				value={effectiveStandardForms.soccer}
				onChange={(patch) => {
					updateStandardForm('soccer', patch);
				}}
				onStakeBlur={() => {
					onStandardStakeBlur('soccer');
				}}
				configOptions={standardGameParameters?.configOptions}
				countryOptions={standardGameParameters?.countryOptions}
				isConfigLoading={isStandardGameParametersLoading}
				configError={standardGameParametersError}
				stakeDescription={stakeDescription}
			/>
		),
		wheel: (
			<WheelForm
				value={effectiveStandardForms.wheel}
				onChange={(patch) => {
					updateStandardForm('wheel', patch);
				}}
				onStakeBlur={() => {
					onStandardStakeBlur('wheel');
				}}
				configOptions={standardGameParameters?.configOptions}
				isConfigLoading={isStandardGameParametersLoading}
				configError={standardGameParametersError}
				stakeDescription={stakeDescription}
			/>
		),
	};
	const pvpActionControls: Record<PvPAction, React.ReactNode> = {
		create: (
			<PvPCoinflipCreateForm
				value={effectivePvpForms.create}
				onChange={(patch) => {
					updatePvPForm('create', patch);
				}}
				onStakeBlur={onPvPCreateStakeBlur}
				stakeDescription={pvpStakeDescription}
			/>
		),
		join: (
			<PvPJoinControls
				showPrivateJoinLobbies={showPrivateJoinLobbies}
				setShowPrivateJoinLobbies={setShowPrivateJoinLobbies}
				games={joinLobbyGames}
				selectedGameId={needsLobbyReview ? '' : effectivePvpForms.join.gameId}
				isLoading={isPvPLobbyLoading}
				error={pvpLobbyError}
				coinTypes={coinTypes}
				coinDecimals={coinDecimals}
				onRefresh={onRefreshPvPLobbies}
				onLoadMore={onLoadMoreLobbies}
				onSelectGame={(game) => {
					onSelectPvPLobby('join', game);
				}}
				formValue={effectivePvpForms.join}
			/>
		),
		cancel: (
			<PvPCancelControls
				currentAccount={currentAccount}
				games={cancelLobbyGames}
				selectedGameId={effectivePvpForms.cancel.gameId}
				isLoading={isPvPLobbyLoading}
				error={pvpLobbyError}
				coinTypes={coinTypes}
				coinDecimals={coinDecimals}
				onRefresh={onRefreshPvPLobbies}
				onLoadMore={onLoadMoreLobbies}
				onSelectGame={(game) => {
					onSelectPvPLobby('cancel', game);
				}}
				formValue={effectivePvpForms.cancel}
			/>
		),
	};

	return (
		<>
			<h2 className="sr-only">
				{mode === 'standard'
					? `${getStandardGameLabel(standardGame)} playground controls`
					: 'PvP Coinflip playground controls'}
			</h2>
			<SectionShell
				title={
					mode === 'standard'
						? `${getStandardGameLabel(standardGame)} controls`
						: 'PvP Coinflip controls'
				}
				icon={controlsIcon}
				description={
					mode === 'standard'
						? 'Adjust the active game inputs on the left while the transaction builder stays in sync on the right.'
						: 'Create, join, or cancel PvP Coinflip games while keeping the exact transaction builder visible.'
				}
				action={
					<Button
						type="button"
						variant="ghost"
						size="sm"
						onClick={openSettings}
						className="border-border/70 bg-background/45 text-muted-foreground hover:bg-accent hover:text-foreground h-10 rounded-full border px-4"
					>
						<Cog className="size-4" />
						Settings
					</Button>
				}
			>
				<div className="space-y-6">
					{mode === 'standard' ? playSessionToggle : null}
					{mode === 'standard' ? (
						<StandardGameBetCountProvider
							value={effectiveStandardForms[standardGame].betCount}
							onChange={(betCount) => {
								updateStandardForm(standardGame, { betCount });
							}}
							betCountLimit={betCountLimit}
							isLoading={isStandardGameParametersLoading}
						>
							{standardGameForms[standardGame]}
						</StandardGameBetCountProvider>
					) : (
						pvpActionControls[pvpAction]
					)}
				</div>
			</SectionShell>
		</>
	);
}

const useStandardForms = createPersistentForms<StandardForms>(
	'sugar-playground:standard-game:forms',
	DEFAULT_STANDARD_FORMS,
);

const usePvPForms = createPersistentForms<PvPCoinflipForms>(
	'sugar-playground:pvp-game:forms',
	DEFAULT_PVP_FORMS,
);

const projectCoinMetadata = (
	coinMetadata: Record<SupportedCoinKey, { coinType: string; decimals: number }>,
) => ({
	coinTypes: { sui: coinMetadata.sui.coinType, usdc: coinMetadata.usdc.coinType },
	coinDecimals: { sui: coinMetadata.sui.decimals, usdc: coinMetadata.usdc.decimals },
});

async function executeIntegrationTransaction({
	executionBlockedReason,
	addRows,
	coinDecimal,
	coinType,
	currentAccount,
	currentClient,
	dAppKit,
	dispatchUi,
	effectivePvpForms,
	effectiveStandardForms,
	mode,
	pvpAction,
	refreshBalances,
	refreshPvPLobbies,
	reviewedLobby,
	sessionBet,
	setPvpForms,
	standardGame,
}: {
	executionBlockedReason: string | null;
	addRows: ReturnType<typeof useEventLog>['addRows'];
	coinDecimal: number;
	coinType: string;
	currentAccount: ReturnType<typeof useCurrentAccount>;
	currentClient: ReturnType<typeof useCurrentClient> & {
		sugar: SugarClient;
		waitForTransaction: (options: {
			digest: string;
			include: { events: boolean };
		}) => Promise<GrpcTransactionResult<{ events: boolean }>>;
	};
	dAppKit: ReturnType<typeof useDAppKit>;
	dispatchUi: React.Dispatch<UiAction>;
	effectivePvpForms: PvPCoinflipForms;
	effectiveStandardForms: StandardForms;
	mode: Mode;
	pvpAction: PvPAction;
	refreshBalances: () => Promise<void>;
	refreshPvPLobbies: () => Promise<void>;
	reviewedLobby: ReviewedPvPLobby | null;
	sessionBet: ReturnType<typeof findSessionBet>;
	setPvpForms: React.Dispatch<React.SetStateAction<PvPCoinflipForms>>;
	standardGame: StandardGameId;
}) {
	if (!currentAccount) {
		dispatchUi({ type: 'set-error', value: 'Connect a wallet before executing a transaction.' });
		return;
	}

	dispatchUi({ type: 'clear-feedback' });
	dispatchUi({ type: 'set-is-executing', value: true });
	try {
		if (executionBlockedReason != null) {
			throw new Error(executionBlockedReason);
		}

		const owner = currentAccount.address;
		const buildResult =
			mode === 'standard'
				? buildStandardTransaction(
						currentClient,
						standardGame,
						effectiveStandardForms[standardGame],
						owner,
						coinDecimal,
						coinType,
						sessionBet?.session,
					)
				: buildPvPTransaction(
						currentClient,
						pvpAction,
						effectivePvpForms[pvpAction],
						owner,
						coinDecimal,
						coinType,
						reviewedLobby,
					);
		// A session bet is signed by the session key, without a wallet prompt.
		const execution =
			sessionBet == null
				? await dAppKit.signAndExecuteTransaction({ transaction: buildResult.transaction })
				: await (
						await loadSessionSigner(sessionBet.session.address)
					).signAndExecuteTransaction({
						transaction: buildResult.transaction,
						client: currentClient,
					});
		if (execution.$kind === 'FailedTransaction') {
			throw new Error(
				`Transaction execution failed: ${execution.FailedTransaction.status.error?.message ?? 'No details provided.'}`,
			);
		}

		const digest = execution.Transaction.digest;
		dispatchUi({ type: 'set-status', value: digest });
		const finalResult = await currentClient.waitForTransaction({
			digest,
			include: { events: true },
		});
		if (finalResult.$kind === 'FailedTransaction') {
			throw new Error(
				`Transaction failed: ${finalResult.FailedTransaction.status.error?.message ?? 'No details provided.'}`,
			);
		}

		const rows = parseSugarEvents(digest, finalResult.Transaction.events);
		if (rows.length > 0) {
			addRows(rows);
		}
		if (mode === 'pvp' && (pvpAction === 'join' || pvpAction === 'cancel')) {
			setPvpForms((current) => ({ ...current, [pvpAction]: { ...DEFAULT_PVP_FORMS[pvpAction] } }));
		}
		await Promise.all([refreshBalances(), refreshPvPLobbies()]);
	} catch (executionError) {
		dispatchUi({ type: 'set-error', value: parseError(executionError) });
	} finally {
		dispatchUi({ type: 'set-is-executing', value: false });
	}
}

function deriveGameSettings({
	activeStakeRange,
	coinType,
	isPvPGameParametersLoading,
	isStandardGameParametersLoading,
	mode,
	pvpGame,
	pvpGameParameters,
	pvpGameParametersError,
	pvpGameParametersPayload,
	standardGame,
	standardGameParameters,
	standardGameParametersError,
	standardGameParametersPayload,
}: {
	activeStakeRange: StakeRangeSummary | null;
	coinType: string;
	isPvPGameParametersLoading: boolean;
	isStandardGameParametersLoading: boolean;
	mode: Mode;
	pvpGame: PvPGameId;
	pvpGameParameters: PvPGameParametersSummary | null;
	pvpGameParametersError: string | null;
	pvpGameParametersPayload: unknown;
	standardGame: StandardGameId;
	standardGameParameters: StandardGameParametersSummary | null;
	standardGameParametersError: string | null;
	standardGameParametersPayload: unknown;
}) {
	const isStandard = mode === 'standard';
	const settingsSummary = isStandard ? standardGameParameters : pvpGameParameters;
	const settingsPayload = isStandard ? standardGameParametersPayload : pvpGameParametersPayload;
	const hasSettingsPayload = Boolean(settingsPayload);
	return {
		serializedGameSettings: hasSettingsPayload ? stringifyGameParameters(settingsPayload) : null,
		settingsCallPreview: `client.sugar.getGameParameters({ game: '${isStandard ? standardGame : pvpGame}', coinType: '${coinType}' })`,
		settingsSummary,
		settingsError: isStandard ? standardGameParametersError : pvpGameParametersError,
		isSettingsLoading: isStandard ? isStandardGameParametersLoading : isPvPGameParametersLoading,
		settingsConfigOptions: isStandard ? standardGameParameters?.configOptions : undefined,
		settingsGameLabel: isStandard ? getStandardGameLabel(standardGame) : getPvPGameLabel(pvpGame),
		settingsStakeRange: isStandard
			? (settingsSummary?.stakeRange ?? activeStakeRange)
			: (settingsSummary?.stakeRange ?? null),
	};
}

function getTransactionPreview({
	mode,
	pvpAction,
	standardGame,
	effectiveStandardForms,
	effectivePvpForms,
	activeReviewedLobby,
	coinType,
	coinDecimal,
	previewOwner,
	currentClient,
	session,
}: {
	mode: Mode;
	pvpAction: PvPAction;
	standardGame: StandardGameId;
	effectiveStandardForms: StandardForms;
	effectivePvpForms: PvPCoinflipForms;
	activeReviewedLobby: ReviewedPvPLobby | null;
	coinType: string;
	coinDecimal: number;
	previewOwner: string;
	currentClient: Parameters<typeof buildStandardTransaction>[0];
	session: PlaySessionBetOptions | undefined;
}) {
	const isMissingPvPGameSelection =
		mode === 'pvp' &&
		(pvpAction === 'join' || pvpAction === 'cancel') &&
		!effectivePvpForms[pvpAction].gameId.trim();

	const needsLobbyReview =
		mode === 'pvp' &&
		pvpAction === 'join' &&
		getReviewedLobbyStake(activeReviewedLobby, effectivePvpForms.join.gameId, coinType) == null;

	let currentCode = '';
	try {
		currentCode =
			mode === 'standard'
				? buildStandardTransaction(
						currentClient,
						standardGame,
						effectiveStandardForms[standardGame],
						previewOwner,
						coinDecimal,
						coinType,
						session,
					).code
				: isMissingPvPGameSelection || needsLobbyReview
					? buildPvPPreviewFallback(pvpAction, {
							owner: previewOwner,
							coinType,
						})
					: buildPvPTransaction(
							currentClient,
							pvpAction,
							effectivePvpForms[pvpAction],
							previewOwner,
							coinDecimal,
							coinType,
							activeReviewedLobby,
						).code;
	} catch (buildError) {
		currentCode = `// Unable to build sample code yet\n// ${parseError(buildError)}`;
	}

	return { currentCode, isMissingPvPGameSelection, needsLobbyReview };
}

function useLobbyReview(
	pvpLobbyGames: Array<PvPCoinflipLobbyGame>,
	normalizedCurrentAccount: string | null | undefined,
	showPrivateJoinLobbies: boolean,
) {
	const [reviewedLobby, setReviewedLobby] = React.useState<ReviewedPvPLobby | null>(null);
	const joinLobbyGames = React.useMemo(
		() =>
			pvpLobbyGames.filter((game) => {
				if (!showPrivateJoinLobbies && game.is_private) {
					return false;
				}

				if (normalizedCurrentAccount == null || normalizedCurrentAccount === '') {
					return true;
				}

				return game.creator.toLowerCase() !== normalizedCurrentAccount;
			}),
		[pvpLobbyGames, normalizedCurrentAccount, showPrivateJoinLobbies],
	);
	const cancelLobbyGames = React.useMemo(
		() =>
			normalizedCurrentAccount != null && normalizedCurrentAccount !== ''
				? pvpLobbyGames.filter((game) => game.creator.toLowerCase() === normalizedCurrentAccount)
				: [],
		[pvpLobbyGames, normalizedCurrentAccount],
	);
	const activeReviewedLobby =
		reviewedLobby &&
		joinLobbyGames.some(
			(game) =>
				game.id === reviewedLobby.id &&
				game.coin_type === reviewedLobby.coin_type &&
				game.stake_per_player === reviewedLobby.stake_per_player,
		)
			? reviewedLobby
			: null;
	return { joinLobbyGames, cancelLobbyGames, activeReviewedLobby, setReviewedLobby };
}

function createLobbyPagination(
	currentClient: ReturnType<typeof useCurrentClient> & { sugar: SugarClient },
	dispatchLobby: React.Dispatch<LobbyAction>,
) {
	let latestRequest: symbol | null = null;
	let cursor: string | null = null;
	const seenCursors = new Set<string>();
	async function refresh(append = false) {
		if (append && (latestRequest != null || cursor == null)) {
			return;
		}
		if (!append) {
			cursor = null;
			seenCursors.clear();
		}
		const request = Symbol('PvP lobbies');
		latestRequest = request;
		dispatchLobby({ type: 'loading', client: currentClient });
		try {
			const page = await currentClient.sugar.getPvPCoinflipGamesPage(
				cursor == null ? undefined : { cursor },
			);
			if (request === latestRequest) {
				const nextCursor = page.hasNextPage
					? getContinuationCursor(page.cursor, seenCursors)
					: null;
				if (page.hasNextPage && nextCursor == null) {
					cursor = null;
					dispatchLobby({ type: 'invalid-continuation' });
					return;
				}
				cursor = nextCursor;
				if (cursor != null) {
					seenCursors.add(cursor);
				}
				dispatchLobby({ type: 'loaded', games: page.games, hasMore: cursor != null, append });
			}
		} catch (lobbyError) {
			if (request === latestRequest) {
				dispatchLobby({ type: 'error', error: parseError(lobbyError), append });
			}
		} finally {
			if (request === latestRequest) {
				latestRequest = null;
			}
		}
	}
	return {
		refresh,
		dispose: () => {
			latestRequest = null;
		},
	};
}

function useGameParameters({
	currentClient,
	standardGame,
	pvpGame,
	mode,
	isRouteReady,
	coinType,
	coinDecimal,
}: {
	currentClient: ReturnType<typeof useCurrentClient> & { sugar: SugarClient };
	standardGame: StandardGameId;
	pvpGame: PvPGameId;
	mode: Mode;
	isRouteReady: boolean;
	coinType: string;
	coinDecimal: number;
}) {
	const [standardParametersState, dispatchStandardParameters] = React.useReducer(
		standardParametersReducer,
		initialGameParametersState,
	);
	const [pvpParametersState, dispatchPvPParameters] = React.useReducer(
		pvpParametersReducer,
		initialGameParametersState,
	);
	const {
		summary: loadedStandardParameters,
		payload: loadedStandardPayload,
		error: standardGameParametersError,
		isLoading: isStandardGameParametersLoading,
	} = standardParametersState;
	const source = standardParametersState.source;
	const currentSettings =
		source?.client === currentClient &&
		source.game === standardGame &&
		source.coinType === coinType;
	const standardGameParameters = currentSettings ? loadedStandardParameters : null;
	const standardGameParametersPayload = currentSettings ? loadedStandardPayload : null;
	const standardRequest = React.useRef<symbol | null>(null);
	const {
		source: pvpSource,
		summary: loadedPvPParameters,
		payload: loadedPvPPayload,
		error: pvpGameParametersError,
		isLoading: isPvPGameParametersLoading,
	} = pvpParametersState;
	const currentPvPSettings =
		pvpSource?.client === currentClient &&
		pvpSource.game === pvpGame &&
		pvpSource.coinType === coinType;
	const pvpGameParameters = currentPvPSettings ? loadedPvPParameters : null;
	const pvpGameParametersPayload = currentPvPSettings ? loadedPvPPayload : null;
	const pvpRequest = React.useRef<symbol | null>(null);
	const refreshStandardGameParameters = React.useCallback(
		async (ignoreCache = false) => {
			if (!isRouteReady || mode !== 'standard') {
				return;
			}

			const request = Symbol('standard game parameters');
			standardRequest.current = request;
			dispatchStandardParameters({
				type: 'loading',
				preservePrevious: ignoreCache,
			});

			try {
				const parameters = await currentClient.sugar.getGameParameters({
					game: standardGame,
					coinType,
					ignoreCache,
				});

				if (request !== standardRequest.current) {
					return;
				}
				dispatchStandardParameters({
					type: 'loaded',
					payload: parameters,
					source: { client: currentClient, game: standardGame, coinType },
					summary: summarizeStandardGameParameters(standardGame, parameters, coinDecimal),
				});
			} catch (parametersError) {
				if (request !== standardRequest.current) {
					return;
				}
				dispatchStandardParameters({
					type: 'error',
					error: parseError(parametersError),
				});
			}
		},
		[coinType, coinDecimal, currentClient, isRouteReady, mode, standardGame],
	);

	React.useEffect(() => {
		void refreshStandardGameParameters();
		return () => {
			standardRequest.current = null;
		};
	}, [refreshStandardGameParameters]);

	const refreshPvPGameParameters = React.useCallback(
		async (ignoreCache = false) => {
			if (!isRouteReady) {
				return;
			}

			if (mode !== 'pvp') {
				dispatchPvPParameters({ type: 'reset' });
				return;
			}

			const request = Symbol('PvP game parameters');
			pvpRequest.current = request;
			dispatchPvPParameters({
				type: 'loading',
				preservePrevious: ignoreCache,
			});

			try {
				const parameters = await currentClient.sugar.getGameParameters({
					game: pvpGame,
					coinType,
					ignoreCache,
				});

				if (request !== pvpRequest.current) {
					return;
				}
				dispatchPvPParameters({
					type: 'loaded',
					payload: parameters,
					source: { client: currentClient, game: pvpGame, coinType },
					summary: summarizePvPGameParameters(pvpGame, parameters, coinDecimal),
				});
			} catch (parametersError) {
				if (request !== pvpRequest.current) {
					return;
				}
				dispatchPvPParameters({
					type: 'error',
					error: parseError(parametersError),
				});
			}
		},
		[coinType, coinDecimal, currentClient, isRouteReady, mode, pvpGame],
	);

	React.useEffect(() => {
		void refreshPvPGameParameters();
		return () => {
			pvpRequest.current = null;
		};
	}, [refreshPvPGameParameters]);

	return {
		standardSource: source,
		standardGameParameters,
		standardGameParametersPayload,
		standardGameParametersError,
		isStandardGameParametersLoading,
		refreshStandardGameParameters,
		pvpGameParameters,
		pvpGameParametersPayload,
		pvpGameParametersError,
		isPvPGameParametersLoading,
		refreshPvPGameParameters,
	};
}

function getExecutionBlockedReason({
	mode,
	activeConfigOption,
	standardGameParameters,
	standardGame,
	needsLobbyReview,
	isMissingPvPGameSelection,
	pvpAction,
}: {
	mode: Mode;
	activeConfigOption: GameConfigOption | null;
	standardGameParameters: StandardGameParametersSummary | null;
	standardGame: StandardGameId;
	needsLobbyReview: boolean;
	isMissingPvPGameSelection: boolean;
	pvpAction: PvPAction;
}) {
	const noPlayableConfig =
		mode === 'standard' &&
		(activeConfigOption?.isPlayable === false ||
			standardGameParameters?.configOptions?.length === 0);
	return noPlayableConfig
		? standardGame === 'keno'
			? 'No playable Keno board is available for this coin.'
			: 'No playable configuration is available for this coin.'
		: needsLobbyReview
			? 'Select a lobby card to review the stake for its currency before joining.'
			: isMissingPvPGameSelection && pvpAction === 'cancel'
				? 'Select one of your unresolved lobbies before cancelling.'
				: null;
}

function useStandardConfig(
	standardGame: StandardGameId,
	standardForms: StandardForms,
	standardGameParameters: StandardGameParametersSummary | null,
) {
	const selectedStandardForm = {
		...DEFAULT_STANDARD_FORMS[standardGame],
		...standardForms[standardGame],
	};
	const activeConfigId =
		'configId' in selectedStandardForm
			? resolvePlayableConfigId(
					selectedStandardForm.configId,
					standardGameParameters?.configOptions,
				)
			: undefined;
	const activeConfigOption = React.useMemo(
		() =>
			activeConfigId != null && activeConfigId !== ''
				? findGameConfigOption(standardGameParameters, activeConfigId)
				: null,
		[activeConfigId, standardGameParameters],
	);
	const betCountLimit = activeConfigOption?.betCountLimit ?? standardGameParameters?.betCountLimit;
	const activeStakeRange =
		activeConfigOption?.stakeRange ?? standardGameParameters?.stakeRange ?? null;
	return { activeConfigId, activeConfigOption, betCountLimit, activeStakeRange };
}

function usePlaySessionBet({
	currentClient,
	mode,
	owner,
	coinType,
}: {
	currentClient: ReturnType<typeof useCurrentClient> & { sugar: SugarClient };
	mode: Mode;
	owner: string | undefined;
	coinType: string;
}) {
	const [isSessionBetEnabled, setIsSessionBetEnabled] = React.useState(false);
	const isPlaySessionConfigured = React.useMemo(() => {
		const { packageIds, objectIds } = currentClient.sugar.getConfig();
		return packageIds.playSession != null && objectIds.playSessionRegistry != null;
	}, [currentClient]);

	const isSessionGame = mode === 'standard' && isPlaySessionConfigured;
	const { session: playSession } = usePlaySession({
		client: currentClient,
		owner: isSessionGame ? owner : undefined,
	});
	const availableSessionBet = isSessionGame
		? findSessionBet({ session: playSession, coinType })
		: null;
	const sessionBet = isSessionBetEnabled ? availableSessionBet : null;
	return {
		sessionBet,
		executeDescription:
			sessionBet == null
				? undefined
				: 'The session key signs and submits the transaction shown in the code block, without a wallet prompt.',
		playSessionToggle: isSessionGame ? (
			<SwitchField
				id="use-play-session"
				label="Bet with the play session"
				description={
					availableSessionBet == null ? (
						<>
							<Link href="/session" className="underline">
								Open a session
							</Link>{' '}
							for this wallet and coin to bet without a wallet prompt.
						</>
					) : (
						'The session key signs without a wallet prompt. The stake comes from your address balance.'
					)
				}
				checked={sessionBet != null}
				disabled={availableSessionBet == null}
				onCheckedChange={setIsSessionBetEnabled}
			/>
		) : null,
	};
}

function useIntegrationState({
	mode,
	routeParams,
	isRouteReady,
	setRouteSearch,
}: {
	mode: Mode;
	routeParams: URLSearchParams;
	isRouteReady: boolean;
	setRouteSearch: React.Dispatch<React.SetStateAction<string>>;
}) {
	const pathname = usePathname();
	const router = useRouter();
	const dAppKit = useDAppKit();
	const currentClient = useCurrentClient();
	const currentAccount = useCurrentAccount();
	const { addRows } = useEventLog();
	const standardGame = getStandardGameFromParams(routeParams);
	const pvpAction = getPvPActionFromParams(routeParams);
	const pvpGame = getPvPGameFromParams(routeParams);

	const [standardForms, setStandardForms] = useStandardForms();
	const [pvpForms, setPvpForms] = usePvPForms();
	const [uiState, dispatchUi] = React.useReducer(uiReducer, initialUiState);
	const [lobbyState, dispatchLobby] = React.useReducer(lobbyReducer, initialLobbyState);

	const { coinTypes, coinDecimals } = React.useMemo(
		() => projectCoinMetadata(currentClient.sugar.getConfig().coins),
		[currentClient],
	);
	const {
		selectedCoin,
		status,
		error,
		isExecuting,
		showPrivateJoinLobbies,
		isGameSettingsDialogOpen,
	} = uiState;
	const effectiveSelectedCoin = coinTypes[selectedCoin] ? selectedCoin : 'sui';
	const coinType = coinTypes[effectiveSelectedCoin];
	const coinDecimal = coinDecimals[effectiveSelectedCoin];
	const previewOwner = currentAccount?.address ?? PREVIEW_PLAYER_ADDRESS;
	const visibleStatus = currentAccount ? status : null;
	const { coinBalances, balanceOwner, refreshBalances } = useWalletBalances(isRouteReady);
	const {
		games: pvpLobbyGames,
		cancelSelection,
		hasMore: hasMoreLobbies,
		error: pvpLobbyError,
		isLoading: isPvPLobbyLoading,
	} = lobbyState.client === currentClient ? lobbyState : initialLobbyState;
	const {
		standardSource,
		standardGameParameters,
		standardGameParametersPayload,
		standardGameParametersError,
		isStandardGameParametersLoading,
		refreshStandardGameParameters,
		pvpGameParameters,
		pvpGameParametersPayload,
		pvpGameParametersError,
		isPvPGameParametersLoading,
		refreshPvPGameParameters,
	} = useGameParameters({
		currentClient,
		standardGame,
		pvpGame,
		mode,
		isRouteReady,
		coinType,
		coinDecimal,
	});

	const lobbyRefresh = React.useRef<((append?: boolean) => Promise<void>) | null>(null);
	const refreshPvPLobbies = React.useCallback(async () => {
		await lobbyRefresh.current?.();
	}, []);

	React.useEffect(() => {
		if (!isRouteReady || mode !== 'pvp') {
			return;
		}

		const pagination = createLobbyPagination(currentClient, dispatchLobby);

		lobbyRefresh.current = pagination.refresh;
		void pagination.refresh();
		return () => {
			pagination.dispose();
			lobbyRefresh.current = null;
		};
	}, [currentClient, isRouteReady, mode]);

	const normalizedCurrentAccount = currentAccount?.address.toLowerCase() ?? null;
	const { activeConfigId, activeConfigOption, betCountLimit, activeStakeRange } = useStandardConfig(
		standardGame,
		standardForms,
		standardGameParameters,
	);
	const stakeDescription = React.useMemo(
		() => (
			<StakeDescription
				stakeRange={activeStakeRange}
				isLoading={isStandardGameParametersLoading}
				error={standardGameParametersError}
				effectiveSelectedCoin={effectiveSelectedCoin}
				activeConfigDisabled={Boolean(activeConfigOption && !activeConfigOption.isPlayable)}
			/>
		),
		[
			activeConfigOption,
			activeStakeRange,
			effectiveSelectedCoin,
			isStandardGameParametersLoading,
			standardGameParametersError,
		],
	);
	const pvpStakeDescription = React.useMemo(
		() => (
			<PvPStakeDescription
				mode={mode}
				pvpAction={pvpAction}
				stakeRange={pvpGameParameters?.stakeRange}
				isLoading={isPvPGameParametersLoading}
				error={pvpGameParametersError}
				effectiveSelectedCoin={effectiveSelectedCoin}
			/>
		),
		[
			effectiveSelectedCoin,
			isPvPGameParametersLoading,
			mode,
			pvpAction,
			pvpGameParameters,
			pvpGameParametersError,
		],
	);
	const {
		isSettingsLoading,
		serializedGameSettings,
		settingsCallPreview,
		settingsConfigOptions,
		settingsError,
		settingsGameLabel,
		settingsStakeRange,
		settingsSummary,
	} = deriveGameSettings({
		activeStakeRange,
		coinType,
		isPvPGameParametersLoading,
		isStandardGameParametersLoading,
		mode,
		pvpGame,
		pvpGameParameters,
		pvpGameParametersError,
		pvpGameParametersPayload,
		standardGame,
		standardGameParameters,
		standardGameParametersError,
		standardGameParametersPayload,
	});
	const handleRefreshGameSettings = React.useCallback(() => {
		if (mode === 'standard') {
			void refreshStandardGameParameters(true);
			return;
		}

		void refreshPvPGameParameters(true);
	}, [mode, refreshPvPGameParameters, refreshStandardGameParameters]);
	const limboTargetMultiplierDescription = React.useMemo(() => {
		if (standardGame !== 'limbo' || !standardGameParameters?.targetMultiplierRange) {
			return null;
		}

		return (
			<FieldDescription size="sm">
				On-chain target multiplier range:{' '}
				<FieldCode>{formatInputNumber(standardGameParameters.targetMultiplierRange.min)}</FieldCode>{' '}
				to{' '}
				<FieldCode>{formatInputNumber(standardGameParameters.targetMultiplierRange.max)}</FieldCode>
			</FieldDescription>
		);
	}, [standardGame, standardGameParameters]);
	const effectiveScale = resolveGameScale(
		parseOptionalNumber({ ...DEFAULT_STANDARD_FORMS.range, ...standardForms.range }.scale),
		DEFAULT_RANGE_SCALE,
	);
	const rangeBoundsDescription = React.useMemo(() => {
		if (standardGame !== 'range' || !standardGameParameters?.rangeBounds) {
			return null;
		}

		return (
			<FieldDescription size="sm">
				On-chain zone size:{' '}
				<FieldCode>
					{formatInputNumber(standardGameParameters.rangeBounds.minZoneSize / effectiveScale)}
				</FieldCode>{' '}
				to{' '}
				<FieldCode>
					{formatInputNumber(standardGameParameters.rangeBounds.maxZoneSize / effectiveScale)}
				</FieldCode>{' '}
				with RTP from{' '}
				<FieldCode>{formatInputNumber(standardGameParameters.rangeBounds.minRtp)}</FieldCode> to{' '}
				<FieldCode>{formatInputNumber(standardGameParameters.rangeBounds.maxRtp)}</FieldCode>
			</FieldDescription>
		);
	}, [effectiveScale, standardGame, standardGameParameters]);
	const effectiveStandardForms = React.useMemo<StandardForms>(() => {
		const nextForms: StandardForms = {
			coinflip: {
				...DEFAULT_STANDARD_FORMS.coinflip,
				...standardForms.coinflip,
			},
			keno: { ...DEFAULT_STANDARD_FORMS.keno, ...standardForms.keno },
			limbo: { ...DEFAULT_STANDARD_FORMS.limbo, ...standardForms.limbo },
			plinko: { ...DEFAULT_STANDARD_FORMS.plinko, ...standardForms.plinko },
			range: { ...DEFAULT_STANDARD_FORMS.range, ...standardForms.range },
			soccer: { ...DEFAULT_STANDARD_FORMS.soccer, ...standardForms.soccer },
			wheel: { ...DEFAULT_STANDARD_FORMS.wheel, ...standardForms.wheel },
		};

		const form = nextForms[standardGame];
		if ('configId' in form && activeConfigId != null) {
			form.configId = activeConfigId;
		}
		if (standardGame === 'keno') {
			nextForms.keno.picks = clampKenoPicks(
				normalizeKenoPickValues(nextForms.keno.picks),
				activeConfigOption,
			);
		}
		if (betCountLimit) {
			form.betCount = clampBetCount(form.betCount, betCountLimit.max);
		}

		if (standardGameParameters?.targetMultiplierRange) {
			const targetMultiplier = parseOptionalNumber(nextForms.limbo.targetMultiplier);
			if (targetMultiplier != null) {
				const clampedTargetMultiplier = clampNumber(
					targetMultiplier,
					standardGameParameters.targetMultiplierRange.min,
					standardGameParameters.targetMultiplierRange.max,
				);
				nextForms.limbo.targetMultiplier = formatInputNumber(clampedTargetMultiplier);
			}
		}

		if (standardGameParameters?.rangeBounds) {
			const maxPoint = getRangePointMax(effectiveScale);
			const minZoneSize = standardGameParameters.rangeBounds.minZoneSize / effectiveScale;
			const maxZoneSize = standardGameParameters.rangeBounds.maxZoneSize / effectiveScale;
			const leftPoint = parseOptionalNumber(nextForms.range.leftPoint);
			const rightPoint = parseOptionalNumber(nextForms.range.rightPoint);

			if (leftPoint != null && rightPoint != null) {
				let nextLeftPoint = clampNumber(leftPoint, 0, maxPoint);
				let nextRightPoint = clampNumber(rightPoint, 0, maxPoint);

				if (nextRightPoint < nextLeftPoint) {
					[nextLeftPoint, nextRightPoint] = [nextRightPoint, nextLeftPoint];
				}

				let zoneSize = nextRightPoint - nextLeftPoint;
				if (zoneSize < minZoneSize) {
					nextRightPoint = Math.min(maxPoint, nextLeftPoint + minZoneSize);
					if (nextRightPoint - nextLeftPoint < minZoneSize) {
						nextLeftPoint = Math.max(0, nextRightPoint - minZoneSize);
					}
				}

				zoneSize = nextRightPoint - nextLeftPoint;
				if (zoneSize > maxZoneSize) {
					nextRightPoint = Math.min(maxPoint, nextLeftPoint + maxZoneSize);
				}

				nextForms.range.leftPoint = formatInputNumber(nextLeftPoint);
				nextForms.range.rightPoint = formatInputNumber(nextRightPoint);
			}
		}

		return nextForms;
	}, [
		activeConfigId,
		activeConfigOption,
		betCountLimit,
		effectiveScale,
		standardForms,
		standardGame,
		standardGameParameters,
	]);

	const { joinLobbyGames, cancelLobbyGames, activeReviewedLobby, setReviewedLobby } =
		useLobbyReview(pvpLobbyGames, normalizedCurrentAccount, showPrivateJoinLobbies);
	const selectedCancelLobby =
		cancelSelection != null && cancelSelection.id === pvpForms.cancel.gameId
			? cancelLobbyGames.find(
					(game) => game.id === cancelSelection.id && game.coin_type === cancelSelection.coin_type,
				)
			: undefined;
	const transactionCoinType =
		mode === 'pvp' && pvpAction === 'cancel' && selectedCancelLobby
			? selectedCancelLobby.coin_type
			: coinType;
	const effectivePvpForms = React.useMemo(
		() => ({
			create: { ...DEFAULT_PVP_FORMS.create, ...pvpForms.create },
			join: { ...DEFAULT_PVP_FORMS.join, ...pvpForms.join },
			cancel: {
				...DEFAULT_PVP_FORMS.cancel,
				...pvpForms.cancel,
				gameId: selectedCancelLobby?.id ?? '',
			},
		}),
		[pvpForms, selectedCancelLobby],
	);

	// Called after the memoized values above so that React Compiler keeps their memoization.
	const { sessionBet, executeDescription, playSessionToggle } = usePlaySessionBet({
		currentClient,
		mode,
		owner: currentAccount?.address,
		coinType,
	});
	const { currentCode, isMissingPvPGameSelection, needsLobbyReview } = getTransactionPreview({
		mode,
		pvpAction,
		standardGame,
		effectiveStandardForms,
		effectivePvpForms,
		activeReviewedLobby,
		coinType: transactionCoinType,
		coinDecimal,
		previewOwner,
		currentClient,
		session: sessionBet?.session,
	});

	const updateQuery = React.useCallback(
		(updates: Record<string, string>) => {
			const params = new URLSearchParams(routeParams.toString());
			for (const [key, value] of Object.entries(updates)) {
				params.set(key, value);
			}
			const nextSearch = params.toString();
			setRouteSearch(nextSearch ? `?${nextSearch}` : '');
			router.replace(`${pathname}${nextSearch ? `?${nextSearch}` : ''}`, {
				scroll: false,
			});
		},
		[pathname, routeParams, router, setRouteSearch],
	);

	function updateStandardForm<K extends StandardGameId>(game: K, patch: Partial<StandardForms[K]>) {
		dispatchUi({ type: 'clear-feedback' });
		setStandardForms((current) => ({
			...current,
			[game]: { ...DEFAULT_STANDARD_FORMS[game], ...current[game], ...patch },
		}));
	}

	function updatePvPForm<K extends PvPAction>(action: K, patch: Partial<PvPCoinflipForms[K]>) {
		dispatchUi({ type: 'clear-feedback' });
		setPvpForms((current) => ({
			...current,
			[action]: { ...current[action], ...patch },
		}));
	}

	function handleStandardStakeBlur(game: StandardGameId) {
		if (
			!activeStakeRange ||
			standardSource?.client !== currentClient ||
			standardSource.game !== game ||
			standardSource.coinType !== coinType
		) {
			return;
		}

		setStandardForms((current) => {
			const currentGameForm = { ...DEFAULT_STANDARD_FORMS[game], ...current[game] };
			const nextStake = clampStakeValue(currentGameForm.stake, activeStakeRange, coinDecimal);

			if (nextStake === currentGameForm.stake) {
				return current;
			}

			return {
				...current,
				[game]: {
					...currentGameForm,
					stake: nextStake,
				},
			};
		});
	}

	function handlePvPCreateStakeBlur() {
		if (!pvpGameParameters?.stakeRange) {
			return;
		}

		setPvpForms((current) => {
			const nextStake = clampStakeValue(
				current.create.stake,
				pvpGameParameters.stakeRange,
				coinDecimal,
			);

			if (nextStake === current.create.stake) {
				return current;
			}

			return {
				...current,
				create: {
					...current.create,
					stake: nextStake,
				},
			};
		});
	}

	function handleSelectPvPLobby(action: 'join' | 'cancel', game: PvPCoinflipLobbyGame) {
		const matchingCoinKey = resolveCoinKeyForType(game.coin_type, coinTypes);
		if (action === 'join') {
			if (!matchingCoinKey) {
				return;
			}
			setReviewedLobby({
				id: game.id,
				coin_type: game.coin_type,
				stake_per_player: game.stake_per_player,
			});
		} else {
			dispatchLobby({ type: 'select-cancel', game });
		}
		updatePvPForm(action, { gameId: game.id });
		if (matchingCoinKey) {
			dispatchUi({ type: 'set-selected-coin', value: matchingCoinKey });
		}
		dispatchUi({ type: 'clear-feedback' });
	}

	const executionBlockedReason = getExecutionBlockedReason({
		mode,
		activeConfigOption,
		standardGameParameters,
		standardGame,
		needsLobbyReview,
		isMissingPvPGameSelection,
		pvpAction,
	});

	const handleExecute = () =>
		executeIntegrationTransaction({
			executionBlockedReason,
			addRows,
			coinDecimal,
			coinType: transactionCoinType,
			currentAccount,
			currentClient,
			dAppKit,
			dispatchUi,
			effectivePvpForms,
			effectiveStandardForms,
			mode,
			pvpAction,
			refreshBalances,
			refreshPvPLobbies,
			reviewedLobby: activeReviewedLobby,
			sessionBet,
			setPvpForms,
			standardGame,
		});
	const navNode = React.useMemo(
		() => (
			<AppHeader
				selectedCoin={effectiveSelectedCoin}
				onSelectedCoinChange={(value) => {
					dispatchUi({ type: 'set-selected-coin', value });
				}}
				coinBalances={coinBalances}
				balanceOwner={balanceOwner}
			/>
		),
		[balanceOwner, coinBalances, dispatchUi, effectiveSelectedCoin],
	);

	return {
		executionBlockedReason,
		executeDescription,
		playSessionToggle,
		betCountLimit,
		navNode,
		standardGame,
		pvpGame,
		pvpAction,
		currentAccount,
		effectiveStandardForms,
		effectivePvpForms,
		standardGameParameters,
		isStandardGameParametersLoading,
		standardGameParametersError,
		stakeDescription,
		limboTargetMultiplierDescription,
		rangeBoundsDescription,
		pvpStakeDescription,
		showPrivateJoinLobbies,
		joinLobbyGames,
		cancelLobbyGames,
		pvpLobbyError,
		isPvPLobbyLoading,
		coinTypes,
		coinDecimals,
		currentCode,
		needsLobbyReview,
		handleExecute,
		handleStandardStakeBlur,
		handlePvPCreateStakeBlur,
		isExecuting,
		visibleStatus,
		error,
		activeConfigOption,
		settingsStakeRange,
		effectiveSelectedCoin,
		settingsConfigOptions,
		settingsError,
		settingsGameLabel,
		isSettingsLoading,
		isGameSettingsDialogOpen,
		serializedGameSettings,
		settingsCallPreview,
		settingsSummary,
		updateStandardForm,
		updatePvPForm,
		loadMoreLobbies: hasMoreLobbies ? () => void lobbyRefresh.current?.(true) : undefined,
		handleSelectPvPLobby,
		handleRefreshGameSettings,
		refreshPvPLobbies,
		updateQuery,
		setShowPrivateJoinLobbies: (value: boolean) => {
			dispatchUi({
				type: 'set-show-private-join-lobbies',
				value,
			});
		},
		openSettings: () => {
			dispatchUi({
				type: 'set-is-game-settings-dialog-open',
				value: true,
			});
		},
		closeSettings: () => {
			dispatchUi({
				type: 'set-is-game-settings-dialog-open',
				value: false,
			});
		},
	};
}

const loadingNavNode = <AppHeader />;

const loadingHeroNode = (
	<section className="border-border/70 bg-card/80 relative overflow-hidden rounded-3xl border px-4 py-4 shadow-[0_28px_80px_-48px_rgba(8,47,91,0.42)] backdrop-blur-xl md:rounded-4xl md:px-5 md:py-5 dark:shadow-[0_28px_80px_-48px_rgba(0,0,0,0.6)]">
		<div className="relative flex flex-col gap-4">
			<div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between lg:gap-6">
				<div className="space-y-2">
					<Skeleton className="h-10 w-56 rounded-full md:h-12 md:w-80" />
					<Skeleton className="h-5 w-full max-w-2xl rounded-full" />
					<Skeleton className="h-5 w-5/6 max-w-xl rounded-full" />
				</div>
				<div className="flex flex-col gap-3 lg:min-w-[360px] lg:items-end">
					<div className="flex flex-wrap items-center gap-2 lg:justify-end">
						<Skeleton className="h-10 w-28 rounded-full" />
						<Skeleton className="h-10 w-20 rounded-full" />
					</div>
					<Skeleton className="h-11 w-full rounded-full sm:w-[12rem]" />
				</div>
			</div>
			<Skeleton className="h-14 rounded-2xl" />
		</div>
	</section>
);

const loadingControlsNode = (
	<SectionShell
		title="Loading controls"
		icon={<Gamepad2 className="text-secondary dark:text-primary size-5" />}
		description="Preparing the current route state and playground controls."
	>
		<div className="space-y-4">
			<Skeleton className="h-24 rounded-2xl" />
			<Skeleton className="h-24 rounded-2xl" />
			<Skeleton className="h-24 rounded-2xl" />
		</div>
	</SectionShell>
);

const loadingSidebarNode = (
	<div className="flex flex-col gap-6">
		<CodeSampleSkeleton />
		<Skeleton className="h-56 rounded-3xl" />
	</div>
);

const loadingEventsNode = <Skeleton className="h-72 rounded-3xl" />;

function IntegrationLoadingState() {
	return (
		<IntegrationShellLayout
			nav={loadingNavNode}
			hero={loadingHeroNode}
			controls={loadingControlsNode}
			sidebar={loadingSidebarNode}
			events={loadingEventsNode}
			floatingAction={floatingActionNode}
		/>
	);
}

function IntegrationContent({ mode }: { mode: Mode }) {
	const isMounted = React.useSyncExternalStore(
		subscribe,
		() => true,
		() => false,
	);
	const [routeSearch, setRouteSearch] = React.useState(() =>
		typeof window === 'undefined' ? '' : window.location.search,
	);

	React.useEffect(() => {
		if (!isMounted) {
			return;
		}

		const syncRouteSearch = () => {
			setRouteSearch(window.location.search);
		};

		window.addEventListener('popstate', syncRouteSearch);
		return () => {
			window.removeEventListener('popstate', syncRouteSearch);
		};
	}, [isMounted]);

	const routeParams = React.useMemo(() => new URLSearchParams(routeSearch), [routeSearch]);
	const integration = useIntegrationState({
		mode,
		routeParams,
		isRouteReady: isMounted,
		setRouteSearch,
	});

	if (!isMounted) {
		return <IntegrationLoadingState />;
	}

	return (
		<IntegrationShellLayout
			nav={integration.navNode}
			hero={
				<IntegrationHero
					mode={mode}
					standardGame={integration.standardGame}
					pvpGame={integration.pvpGame}
					pvpAction={integration.pvpAction}
					onStandardGameChange={(value) => {
						integration.updateQuery({ game: value });
					}}
					onPvPGameChange={(value) => {
						integration.updateQuery({ game: value });
					}}
					onPvPActionChange={(value) => {
						integration.updateQuery({
							game: integration.pvpGame,
							action: value,
						});
					}}
				/>
			}
			controls={
				<IntegrationControls
					betCountLimit={integration.betCountLimit}
					playSessionToggle={integration.playSessionToggle}
					mode={mode}
					standardGame={integration.standardGame}
					pvpAction={integration.pvpAction}
					currentAccount={integration.currentAccount}
					effectiveStandardForms={integration.effectiveStandardForms}
					effectivePvpForms={integration.effectivePvpForms}
					standardGameParameters={integration.standardGameParameters}
					isStandardGameParametersLoading={integration.isStandardGameParametersLoading}
					standardGameParametersError={integration.standardGameParametersError}
					stakeDescription={integration.stakeDescription}
					limboTargetMultiplierDescription={integration.limboTargetMultiplierDescription}
					rangeBoundsDescription={integration.rangeBoundsDescription}
					pvpStakeDescription={integration.pvpStakeDescription}
					showPrivateJoinLobbies={integration.showPrivateJoinLobbies}
					setShowPrivateJoinLobbies={integration.setShowPrivateJoinLobbies}
					joinLobbyGames={integration.joinLobbyGames}
					cancelLobbyGames={integration.cancelLobbyGames}
					pvpLobbyError={integration.pvpLobbyError}
					isPvPLobbyLoading={integration.isPvPLobbyLoading}
					needsLobbyReview={integration.needsLobbyReview}
					coinTypes={integration.coinTypes}
					coinDecimals={integration.coinDecimals}
					onLoadMoreLobbies={integration.loadMoreLobbies}
					onRefreshPvPLobbies={() => void integration.refreshPvPLobbies()}
					onSelectPvPLobby={integration.handleSelectPvPLobby}
					onStandardStakeBlur={integration.handleStandardStakeBlur}
					onPvPCreateStakeBlur={integration.handlePvPCreateStakeBlur}
					updateStandardForm={integration.updateStandardForm}
					updatePvPForm={integration.updatePvPForm}
					openSettings={integration.openSettings}
				/>
			}
			sidebar={
				<IntegrationSidebar
					currentCode={integration.currentCode}
					executeDescription={integration.executeDescription}
					executionBlockedReason={integration.executionBlockedReason}
					handleExecute={integration.handleExecute}
					isExecuting={integration.isExecuting}
					status={integration.visibleStatus}
					error={integration.error}
				/>
			}
			events={eventsNode}
			dialog={
				<GameSettingsDialog
					activeConfigOption={integration.activeConfigOption}
					activeStakeRange={integration.settingsStakeRange}
					coinKey={integration.effectiveSelectedCoin}
					coinLabel={integration.effectiveSelectedCoin.toUpperCase()}
					configOptions={integration.settingsConfigOptions}
					error={integration.settingsError}
					gameLabel={integration.settingsGameLabel}
					isLoading={integration.isSettingsLoading}
					isOpen={integration.isGameSettingsDialogOpen}
					onClose={integration.closeSettings}
					onRefresh={integration.handleRefreshGameSettings}
					serializedGameSettings={integration.serializedGameSettings}
					settingsCallPreview={integration.settingsCallPreview}
					topLevelDetails={integration.settingsSummary?.topLevelDetails}
				/>
			}
			floatingAction={floatingActionNode}
		/>
	);
}

export function StandardIntegrationPage() {
	return <IntegrationContent mode="standard" />;
}

export function PvPIntegrationPage() {
	return <IntegrationContent mode="pvp" />;
}
