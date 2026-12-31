'use client';

import { useCurrentAccount, useCurrentClient } from '@mysten/dapp-kit-react';
import * as React from 'react';
import { SUGAR_COINS } from '@sugarcasino/sdk';
import { type CoinBalanceState, formatBalance } from '@/components/integration-shell/helpers/coin';
import { parseError } from '@/components/integration-shell/helpers/errors';
import type { SupportedCoinKey } from '@/lib/sugar-types';

const LOADING_BALANCE: CoinBalanceState = { balance: null, isLoading: true, error: null };
const LOADING_BALANCES = { sui: LOADING_BALANCE, usdc: LOADING_BALANCE };

export function useWalletBalances(enabled: boolean) {
	const address = useCurrentAccount()?.address;
	const client = useCurrentClient();
	const scope = React.useMemo(
		() => (enabled && address != null && address !== '' ? { address, client } : null),
		[enabled, address, client],
	);
	const [result, setResult] = React.useState<{
		scope: NonNullable<typeof scope>;
		balances: Record<SupportedCoinKey, CoinBalanceState>;
	} | null>(null);
	const refreshRef = React.useRef<(() => Promise<void>) | null>(null);

	React.useEffect(() => {
		if (!scope) {
			return;
		}

		const { address: owner, client: balanceClient } = scope;
		let latestRequest = 0;
		let active = true;
		const refresh = async () => {
			const request = ++latestRequest;
			const { coins } = balanceClient.sugar.getConfig();
			setResult({ scope, balances: LOADING_BALANCES });

			const entries = await Promise.all(
				SUGAR_COINS.map(async (coin) => {
					const { coinType, decimals } = coins[coin];
					try {
						const response = await balanceClient.getBalance({ owner, coinType });
						return [
							coin,
							{
								balance: formatBalance(BigInt(response.balance.balance), decimals),
								isLoading: false,
								error: null,
							},
						] as const;
					} catch (error) {
						return [coin, { balance: null, isLoading: false, error: parseError(error) }] as const;
					}
				}),
			);

			if (active && request === latestRequest) {
				const balances = { ...LOADING_BALANCES };
				for (const [coin, balance] of entries) {
					balances[coin] = balance;
				}
				setResult({ scope, balances });
			}
		};

		refreshRef.current = refresh;
		void refresh();
		return () => {
			active = false;
			refreshRef.current = null;
		};
	}, [scope]);

	const refreshBalances = React.useCallback(async () => {
		await refreshRef.current?.();
	}, []);

	const currentResult = result?.scope === scope ? result : null;
	return {
		coinBalances: currentResult?.balances ?? LOADING_BALANCES,
		balanceOwner: currentResult?.scope.address ?? null,
		refreshBalances,
	};
}
