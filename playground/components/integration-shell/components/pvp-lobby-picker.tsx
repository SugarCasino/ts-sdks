'use client';

import { parseStructTag } from '@mysten/sui/utils';
import { RefreshCw } from 'lucide-react';
import type { PvPCoinflipLobbyGame } from '@sugarcasino/sdk/games';
import { CoinIcon } from '@/components/coins';
import { resolveCoinKeyForType } from '@/components/integration-shell/helpers/coin';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { compactAddress, formatAtomicAmount } from '@/lib/sugar-app';
import type { PvPLobbyAction, SupportedCoinKey } from '@/lib/sugar-types';
import { cn } from '@/lib/utils';

type Props = {
	title: string;
	description: string;
	games: Array<PvPCoinflipLobbyGame>;
	selectedGameId: string;
	isLoading: boolean;
	error: string | null;
	emptyMessage: string;
	coinTypes: Record<SupportedCoinKey, string>;
	action: PvPLobbyAction;
	coinDecimals: Record<SupportedCoinKey, number>;
	onRefresh: () => void;
	onLoadMore: (() => void) | undefined;
	onSelectGame: (game: PvPCoinflipLobbyGame) => void;
};

export function PvPLobbyPicker({
	title,
	description,
	games,
	selectedGameId,
	isLoading,
	error,
	emptyMessage,
	coinTypes,
	action,
	coinDecimals,
	onRefresh,
	onLoadMore,
	onSelectGame,
}: Props) {
	return (
		<Card className="bg-background/45">
			<CardHeader className="gap-3">
				<div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
					<div className="space-y-1">
						<CardTitle className="text-base">{title}</CardTitle>
						<CardDescription>{description}</CardDescription>
					</div>
					<Button
						type="button"
						variant="outline"
						size="sm"
						className="h-10 rounded-full px-4"
						onClick={onRefresh}
					>
						{isLoading ? (
							<Spinner data-icon="size-4 inline-start" />
						) : (
							<RefreshCw className="size-4" />
						)}
						Refresh
					</Button>
				</div>
			</CardHeader>
			<CardContent className="space-y-3">
				{error != null && error !== '' ? (
					<div className="border-destructive/40 bg-destructive/10 text-destructive rounded-2xl border px-4 py-3 text-sm">
						{error}
					</div>
				) : null}

				{(error == null || error === '') && games.length === 0 && !isLoading ? (
					<div className="border-border/70 bg-background/50 text-muted-foreground rounded-2xl border border-dashed px-4 py-5 text-sm">
						{emptyMessage}
					</div>
				) : null}

				{games.length > 0 ? (
					<div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
						{games.map((game) => {
							const creatorSide = game.creator_is_tails ? 'tails' : 'heads';
							const coinKey = resolveCoinKeyForType(game.coin_type, coinTypes);
							const coinLabel = coinKey?.toUpperCase() ?? parseStructTag(game.coin_type).name;
							const unsupportedJoin = action === 'join' && coinKey == null;
							const amount = coinKey
								? formatAtomicAmount(BigInt(game.stake_per_player), coinDecimals[coinKey])
								: `${game.stake_per_player} base units`;

							return (
								<div
									key={game.id}
									className={cn(
										'relative w-full px-2.5 py-2.5 text-left rounded-2xl border transition-colors',
										selectedGameId === game.id
											? 'border-secondary/60 bg-secondary/10 shadow-[0_18px_45px_-38px_rgba(8,47,91,0.5)]'
											: 'border-border/70 bg-card/75 hover:border-secondary/40 hover:bg-secondary/5',
									)}
								>
									<Button
										type="button"
										variant="ghost"
										onClick={() => {
											onSelectGame(game);
										}}
										className="focus-visible:ring-ring/50 absolute inset-0 z-0 h-auto w-auto rounded-2xl border-0 bg-transparent p-0 hover:bg-transparent focus-visible:ring-[3px] focus-visible:outline-none active:translate-y-0"
										aria-label={`Select PvP lobby ${compactAddress(game.id)}`}
										disabled={unsupportedJoin}
										aria-pressed={selectedGameId === game.id}
									/>
									<div className="pointer-events-none relative z-10 flex flex-col gap-2">
										<div className="space-y-1">
											<div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
												<p className="text-muted-foreground text-sm uppercase">Amount</p>
												<Badge
													variant={game.is_private ? 'destructive' : 'success'}
													className="mr-1 uppercase"
												>
													{game.is_private ? 'Private' : 'Public'}
												</Badge>
											</div>
											<div className="text-foreground flex flex-wrap items-center gap-x-1 text-sm font-semibold tabular-nums">
												<span className="min-w-0 wrap-anywhere">{amount}</span>
												<span className="text-muted-foreground inline-flex min-w-0 items-center gap-1 text-xs font-medium wrap-anywhere">
													{coinKey ? (
														<CoinIcon coinKey={coinKey} className="size-3.5 shrink-0" />
													) : null}
													{coinLabel}
												</span>
											</div>
										</div>

										{unsupportedJoin && (
											<p className="text-muted-foreground text-xs">
												Joining with this currency is unsupported.
											</p>
										)}
										<div className="flex items-center justify-between gap-3">
											<div className="space-y-1">
												<p className="text-muted-foreground text-xs uppercase">Creator side</p>
												<p className="text-foreground text-xs font-medium capitalize">
													{creatorSide}
												</p>
											</div>
										</div>
									</div>
								</div>
							);
						})}
					</div>
				) : null}
				{onLoadMore && (
					<Button type="button" variant="outline" onClick={onLoadMore} disabled={isLoading}>
						Load more lobbies
					</Button>
				)}
			</CardContent>
		</Card>
	);
}
