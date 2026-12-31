'use client';

import type { useCurrentClient } from '@mysten/dapp-kit-react';
import * as React from 'react';
import type { SugarClient } from '@sugarcasino/sdk';
import type { Game, GameParameters } from '@sugarcasino/sdk/games';
import { parseError } from '@/components/integration-shell/helpers/errors';

type Client = ReturnType<typeof useCurrentClient> & { sugar: SugarClient };

type GameParametersState<Summary> = {
	source: { client: Client; game: Game; coinType: string } | null;
	summary: Summary | null;
	payload: unknown;
	error: string | null;
	isLoading: boolean;
};

type GameParametersAction<Summary> =
	| { type: 'loading'; preservePrevious: boolean }
	| {
			type: 'loaded';
			payload: unknown;
			summary: Summary;
			source: NonNullable<GameParametersState<Summary>['source']>;
	  }
	| { type: 'error'; error: string };

const INITIAL_STATE: GameParametersState<never> = {
	source: null,
	summary: null,
	payload: null,
	error: null,
	isLoading: false,
};

function gameParametersReducer<Summary>(
	state: GameParametersState<Summary>,
	action: GameParametersAction<Summary>,
): GameParametersState<Summary> {
	switch (action.type) {
		case 'loading':
			return action.preservePrevious
				? { ...state, error: null, isLoading: true }
				: { ...INITIAL_STATE, isLoading: true };
		case 'loaded':
			return {
				source: action.source,
				summary: action.summary,
				payload: action.payload,
				error: null,
				isLoading: false,
			};
		case 'error':
			return { ...INITIAL_STATE, error: action.error };
		default:
			throw new Error('Unable to update the game settings. Refresh the page and try again.', {
				cause: action satisfies never,
			});
	}
}

/**
 * Loads the on-chain settings of `game` while `enabled`. `summary` and `payload` are `null` until
 * they match the current client, game and coin.
 */
export function useGameParameters<TGame extends Game, Summary>({
	client,
	game,
	coinType,
	coinDecimal,
	enabled,
	summarize,
}: {
	client: Client;
	game: TGame;
	coinType: string;
	coinDecimal: number;
	enabled: boolean;
	/** Must keep the same identity between renders. */
	summarize: (options: {
		game: TGame;
		parameters: GameParameters<Game>;
		decimals: number;
	}) => Summary;
}) {
	const [{ source, summary, payload, error, isLoading }, dispatch] = React.useReducer(
		gameParametersReducer<Summary>,
		INITIAL_STATE,
	);
	const latestRequest = React.useRef<symbol | null>(null);
	const refresh = React.useCallback(
		async (ignoreCache = false) => {
			if (!enabled) {
				return;
			}

			const request = Symbol('game parameters');
			latestRequest.current = request;
			dispatch({ type: 'loading', preservePrevious: ignoreCache });

			try {
				const parameters = await client.sugar.getGameParameters<Game>({
					game,
					coinType,
					ignoreCache,
				});

				if (request !== latestRequest.current) {
					return;
				}
				dispatch({
					type: 'loaded',
					payload: parameters,
					source: { client, game, coinType },
					summary: summarize({ game, parameters, decimals: coinDecimal }),
				});
			} catch (parametersError) {
				if (request !== latestRequest.current) {
					return;
				}
				dispatch({ type: 'error', error: parseError(parametersError) });
			}
		},
		[client, coinDecimal, coinType, enabled, game, summarize],
	);

	React.useEffect(() => {
		void refresh();
		return () => {
			latestRequest.current = null;
		};
	}, [refresh]);

	const isCurrent =
		source?.client === client && source.game === game && source.coinType === coinType;
	return {
		summary: isCurrent ? summary : null,
		payload: isCurrent ? payload : null,
		error,
		isLoading,
		refresh,
	};
}
