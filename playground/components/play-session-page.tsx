'use client';

import { useCurrentAccount, useCurrentClient, useDAppKit } from '@mysten/dapp-kit-react';
import type { Signer } from '@mysten/sui/cryptography';
import { parseToMist } from '@mysten/sui/utils';
import { CheckCircle2, LogOut, RefreshCw, ShieldX, Timer } from 'lucide-react';
import * as React from 'react';
import { SUGAR_COINS, type SugarClient } from '@sugarcasino/sdk';
import type { PlaySessionAllowance } from '@sugarcasino/sdk/games';
import { AppHeader } from '@/components/app-header';
import { CoinIcon } from '@/components/coins';
import { formatBalance, resolveCoinKeyForType } from '@/components/integration-shell/helpers/coin';
import { getErrorMessage } from '@/components/integration-shell/helpers/errors';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, FieldCode, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from '@/components/ui/table';
import {
	buildOpenPlaySessionOptions,
	DEFAULT_PLAY_SESSION_FORM,
	type PlaySessionCoinForm,
	type PlaySessionForm,
} from '@/lib/play-session-form';
import { usePlaySessionStore } from '@/lib/play-session-store';
import { createSessionKey, deleteSessionKey, loadSessionSigner } from '@/lib/session-key-store';

type Execution = Awaited<ReturnType<Signer['signAndExecuteTransaction']>>;

type Status = { title: string; digest: string };

/** Gas budget of the closing transaction: the rest of the session key's SUI goes back to the owner. */
const END_GAS_BUDGET = parseToMist('0.02');

const timeFormatter = new Intl.DateTimeFormat('en-US', {
	day: 'numeric',
	month: 'short',
	hour: '2-digit',
	minute: '2-digit',
	timeZone: 'UTC',
	timeZoneName: 'short',
});

function subscribe() {
	return () => {};
}

function getDigest(execution: Execution) {
	if (execution.$kind === 'FailedTransaction') {
		throw new Error(
			`Transaction execution failed: ${execution.FailedTransaction.status.error?.message ?? 'No details provided.'}`,
		);
	}
	return execution.Transaction.digest;
}

function PlaySessionAlerts({
	isConfigured,
	status,
	error,
}: {
	isConfigured: boolean;
	status: Status | null;
	error: string | null;
}) {
	return (
		<>
			{isConfigured ? null : (
				<Alert>
					<ShieldX />
					<AlertTitle>Play sessions are not configured</AlertTitle>
					<AlertDescription>
						Set <FieldCode>NEXT_PUBLIC_SUGAR_PLAY_SESSION_PACKAGE_ID</FieldCode> and{' '}
						<FieldCode>NEXT_PUBLIC_SUGAR_PLAY_SESSION_REGISTRY_ID</FieldCode>, then restart the
						playground. See the playground README.
					</AlertDescription>
				</Alert>
			)}
			{status == null ? null : (
				<Alert variant="success">
					<CheckCircle2 />
					<AlertTitle>{status.title}</AlertTitle>
					<AlertDescription className="font-mono text-xs break-all">
						{status.digest}
					</AlertDescription>
				</Alert>
			)}
			{error == null ? null : (
				<Alert variant="destructive">
					<ShieldX />
					<AlertTitle>Action failed</AlertTitle>
					<AlertDescription className="break-all">{error}</AlertDescription>
				</Alert>
			)}
		</>
	);
}

type AllowanceReads = {
	owner: string;
	allowances: Array<PlaySessionAllowance>;
	error: string | null;
};

/** The owner's play session allowances, live or ended, reloaded with `refresh`. */
function useAllowances(
	client: { sugar: SugarClient },
	isConfigured: boolean,
	owner: string | null,
) {
	const [reads, setReads] = React.useState<AllowanceReads | null>(null);

	const load = React.useCallback(
		async (address: string): Promise<AllowanceReads> => {
			try {
				return {
					owner: address,
					allowances: await client.sugar.getPlaySessionAllowances({ owner: address }),
					error: null,
				};
			} catch (loadError) {
				return { owner: address, allowances: [], error: getErrorMessage(loadError) };
			}
		},
		[client],
	);

	React.useEffect(() => {
		if (!isConfigured || owner == null) {
			return;
		}
		let cancelled = false;
		void load(owner).then((result) => {
			if (!cancelled) {
				setReads(result);
			}
		});
		return () => {
			cancelled = true;
		};
	}, [load, isConfigured, owner]);

	async function refresh() {
		if (isConfigured && owner != null) {
			setReads(await load(owner));
		}
	}

	// Reads of another wallet are stale.
	return { reads: reads?.owner === owner ? reads : null, refresh };
}

function AmountField({
	id,
	label,
	value,
	placeholder,
	description,
	onChange,
}: {
	id: string;
	label: string;
	value: string;
	placeholder: string;
	description: string;
	onChange: (value: string) => void;
}) {
	return (
		<Field>
			<FieldLabel htmlFor={id}>{label}</FieldLabel>
			<Input
				id={id}
				type="number"
				step="any"
				min="0"
				inputMode="decimal"
				className="bg-background/55 h-11 rounded-2xl px-4"
				value={value}
				placeholder={placeholder}
				onChange={(event) => {
					onChange(event.target.value);
				}}
			/>
			<FieldDescription size="sm">{description}</FieldDescription>
		</Field>
	);
}

function SessionCoinFields({
	coin,
	value,
	onChange,
}: {
	coin: (typeof SUGAR_COINS)[number];
	value: PlaySessionCoinForm;
	onChange: (patch: Partial<PlaySessionCoinForm>) => void;
}) {
	return (
		<div className="border-border/70 bg-background/45 space-y-4 rounded-2xl border p-4">
			<div className="flex items-center justify-between gap-3">
				<FieldLabel htmlFor={`session-${coin}`} className="gap-2">
					<CoinIcon coinKey={coin} className="size-5" />
					{coin.toUpperCase()}
				</FieldLabel>
				<Switch
					id={`session-${coin}`}
					checked={value.enabled}
					onCheckedChange={(enabled) => {
						onChange({ enabled });
					}}
				/>
			</div>
			{value.enabled ? (
				<div className="grid gap-4 md:grid-cols-2">
					<AmountField
						id={`session-${coin}-stake-limit`}
						label="Stake limit"
						value={value.stakeLimit}
						placeholder="No limit"
						description="Most the session may stake in this coin, in total."
						onChange={(stakeLimit) => {
							onChange({ stakeLimit });
						}}
					/>
					<AmountField
						id={`session-${coin}-deposit`}
						label="Playable balance"
						value={value.deposit}
						placeholder="All"
						description="Session bets only use this balance. Empty makes all of this coin playable."
						onChange={(deposit) => {
							onChange({ deposit });
						}}
					/>
				</div>
			) : null}
		</div>
	);
}

function SessionSettings({
	form,
	setForm,
}: {
	form: PlaySessionForm;
	setForm: React.Dispatch<React.SetStateAction<PlaySessionForm>>;
}) {
	return (
		<div className="space-y-4">
			{SUGAR_COINS.map((coin) => (
				<SessionCoinFields
					key={coin}
					coin={coin}
					value={form.coins[coin]}
					onChange={(patch) => {
						setForm((current) => ({
							...current,
							coins: { ...current.coins, [coin]: { ...current.coins[coin], ...patch } },
						}));
					}}
				/>
			))}
			<div className="grid gap-4 md:grid-cols-2">
				<Field>
					<FieldLabel htmlFor="session-duration">Duration in minutes</FieldLabel>
					<Input
						id="session-duration"
						type="number"
						step="1"
						min="1"
						inputMode="numeric"
						className="bg-background/55 h-11 rounded-2xl px-4"
						value={form.expiresInMinutes}
						placeholder="1 day"
						onChange={(event) => {
							setForm((current) => ({ ...current, expiresInMinutes: event.target.value }));
						}}
					/>
					<FieldDescription size="sm">
						Empty lasts one day, the SDK default. Every session ends.
					</FieldDescription>
				</Field>
				<AmountField
					id="session-gas-float"
					label="Gas for bets (SUI)"
					value={form.gasFloat}
					placeholder="0"
					description="Sent to the session so it can pay for its bets. The rest comes back when it ends."
					onChange={(gasFloat) => {
						setForm((current) => ({ ...current, gasFloat }));
					}}
				/>
			</div>
			<Field>
				<FieldLabel htmlFor="session-metadata">Pinned bet details</FieldLabel>
				<Input
					id="session-metadata"
					className="bg-background/55 h-11 rounded-2xl px-4 font-mono text-xs"
					value={form.metadata}
					placeholder="referrer=0x..., casino=..."
					onChange={(event) => {
						setForm((current) => ({ ...current, metadata: event.target.value }));
					}}
				/>
				<FieldDescription size="sm">
					Optional key=value pairs added to every bet of the session. The session cannot change
					them.
				</FieldDescription>
			</Field>
		</div>
	);
}

function SessionAllowancesTable({
	allowances,
	formatAmount,
}: {
	allowances: Array<PlaySessionAllowance>;
	formatAmount: (value: bigint, coinType: string) => string;
}) {
	return (
		<Table>
			<TableHeader>
				<TableRow>
					<TableHead>Coin</TableHead>
					<TableHead>Staked / limit</TableHead>
					<TableHead>Ends</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{allowances.map((allowance) => (
					<TableRow key={allowance.allowanceId}>
						<TableCell className="text-xs">{allowance.coinType.split('::').at(-1)}</TableCell>
						<TableCell className="text-xs">
							{formatAmount(allowance.spent, allowance.coinType)} /{' '}
							{allowance.stakeLimit == null
								? 'no limit'
								: formatAmount(allowance.stakeLimit, allowance.coinType)}
						</TableCell>
						<TableCell className="text-xs">
							{allowance.expiresAtMs == null
								? 'Never'
								: timeFormatter.format(allowance.expiresAtMs)}
						</TableCell>
					</TableRow>
				))}
			</TableBody>
		</Table>
	);
}

export function PlaySessionPage() {
	const client = useCurrentClient();
	const account = useCurrentAccount();
	const dAppKit = useDAppKit();
	const isMounted = React.useSyncExternalStore(
		subscribe,
		() => true,
		() => false,
	);
	const [{ key, opened }, setStored] = usePlaySessionStore();
	const [form, setForm] = React.useState(DEFAULT_PLAY_SESSION_FORM);
	const [pending, setPending] = React.useState(false);
	const [status, setStatus] = React.useState<Status | null>(null);
	const [error, setError] = React.useState<string | null>(null);

	const config = client.sugar.getConfig();
	const isConfigured =
		config.packageIds.playSession != null && config.objectIds.playSessionRegistry != null;
	const owner = account?.address ?? null;
	const { reads, refresh } = useAllowances(client, isConfigured, owner);
	const coinTypes = { sui: config.coins.sui.coinType, usdc: config.coins.usdc.coinType };
	const isOpen = key != null && opened != null && owner === opened.owner;
	const openedIds = new Set(opened?.allowances.map(({ allowanceId }) => allowanceId));
	const sessionAllowances = (reads?.allowances ?? []).filter(({ allowanceId }) =>
		openedIds.has(allowanceId),
	);

	function formatAmount(value: bigint, coinType: string) {
		const coin = resolveCoinKeyForType(coinType, coinTypes);
		return coin == null ? value.toString() : formatBalance(value, config.coins[coin].decimals);
	}

	async function run(title: string, action: () => Promise<string>) {
		setPending(true);
		setStatus(null);
		setError(null);
		try {
			const digest = await action();
			await client.waitForTransaction({ digest });
			setStatus({ title, digest });
		} catch (actionError) {
			setError(getErrorMessage(actionError));
		} finally {
			setPending(false);
			await refresh();
		}
	}

	function openSession(sessionOwner: string) {
		void run('Session opened', async () => {
			const balances = Object.fromEntries(
				await Promise.all(
					SUGAR_COINS.map(async (coin) => {
						const { balance } = await client.getBalance({
							owner: sessionOwner,
							coinType: config.coins[coin].coinType,
						});
						return [coin, BigInt(balance.balance)] as const;
					}),
				),
			);
			const options = buildOpenPlaySessionOptions(client, form, balances, Date.now());
			// The next opening deletes the earlier allowances, which an ended session leaves behind.
			const revoke = await client.sugar.getPlaySessionAllowances({ owner: sessionOwner });
			// A session opened from this browser before is revoked above: forget its key.
			if (key != null) {
				await deleteSessionKey(key.address);
			}
			const sessionKey = { address: await createSessionKey() };
			const digest = getDigest(
				await dAppKit.signAndExecuteTransaction({
					transaction: client.sugar.tx.playSession.open({
						...options,
						owner: sessionOwner,
						session: sessionKey.address,
						revoke,
					}),
				}),
			);
			const session = await client.sugar.getOpenedPlaySession({ digest });
			setStored({
				key: sessionKey,
				opened: {
					...session,
					owner: sessionOwner,
					digest,
					expiresAtMs: options.expiresAtMs == null ? null : Number(options.expiresAtMs),
				},
			});
			return digest;
		});
	}

	function endSession(session: { address: string }, live: NonNullable<typeof opened>) {
		void run('Session ended', async () => {
			const { balance } = await client.getBalance({ owner: session.address });
			const refund = BigInt(balance.balance) - END_GAS_BUDGET;
			const transaction = client.sugar.tx.playSession.end({
				session: session.address,
				termsId: live.termsId,
				allowances: live.allowances,
				refund: refund > 0n ? { owner: live.owner, amount: refund } : undefined,
				gasBudget: END_GAS_BUDGET,
			});
			const digest = getDigest(
				await (
					await loadSessionSigner(session.address)
				).signAndExecuteTransaction({
					transaction,
					client,
				}),
			);
			await deleteSessionKey(session.address);
			setStored({ key: null, opened: null });
			return digest;
		});
	}

	function renderLive(session: { address: string }, live: NonNullable<typeof opened>) {
		return (
			<div className="space-y-4">
				<p className="text-sm">
					{live.expiresAtMs == null
						? 'Open for one day.'
						: `Open until ${timeFormatter.format(live.expiresAtMs)}.`}{' '}
					Turn on <span className="font-medium">Bet with the play session</span> on the games page.
				</p>
				{reads == null ? (
					<Skeleton className="h-24 rounded-2xl" />
				) : (
					<SessionAllowancesTable allowances={sessionAllowances} formatAmount={formatAmount} />
				)}
				<div className="grid gap-3 sm:grid-cols-2">
					<Button
						variant="outline"
						disabled={pending}
						onClick={() => {
							void refresh();
						}}
					>
						<RefreshCw />
						Refresh
					</Button>
					<Button
						variant="destructive"
						disabled={pending}
						onClick={() => {
							endSession(session, live);
						}}
					>
						<LogOut />
						{pending ? 'Ending...' : 'End session'}
					</Button>
				</div>
			</div>
		);
	}

	function renderForm() {
		return (
			<div className="space-y-6">
				<SessionSettings form={form} setForm={setForm} />
				<Button
					className="w-full"
					disabled={!isConfigured || owner == null || pending}
					onClick={() => {
						if (owner != null) {
							openSession(owner);
						}
					}}
				>
					<Timer />
					{owner == null
						? 'Connect a wallet to open a session'
						: pending
							? 'Opening...'
							: 'Open session'}
				</Button>
			</div>
		);
	}

	function renderAction() {
		if (!isMounted) {
			return <Skeleton className="h-10 rounded-2xl" />;
		}
		return isOpen ? renderLive(key, opened) : renderForm();
	}

	return (
		<div className="min-h-dvh">
			<div className="fixed inset-x-0 top-0 z-40 px-3 pt-3 md:px-5 md:pt-4 lg:px-8">
				<div className="mx-auto max-w-[1500px]">
					<AppHeader />
				</div>
			</div>

			<main className="mx-auto mt-2 w-full max-w-2xl px-3 pt-20 pb-8 md:px-5 md:pt-24">
				<Card>
					<CardHeader>
						<CardTitle className="flex items-center gap-2">
							<Timer className="text-secondary dark:text-primary size-5" />
							Play session
						</CardTitle>
						<CardDescription>
							Your wallet signs once to open a session. Game bets can then use it without a wallet
							prompt: stakes come from your playable balance and winnings go to your wallet.
						</CardDescription>
					</CardHeader>
					<CardContent className="space-y-4">
						<PlaySessionAlerts isConfigured={isConfigured} status={status} error={error} />
						{reads?.error == null ? null : (
							<p className="text-destructive text-sm">{reads.error}</p>
						)}
						{renderAction()}
					</CardContent>
				</Card>
			</main>
		</div>
	);
}
