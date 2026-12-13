'use client';

import { useCurrentAccount, useCurrentClient, useDAppKit } from '@mysten/dapp-kit-react';
import type { Signer } from '@mysten/sui/cryptography';
import {
	CheckCircle2,
	FileCode2,
	LogOut,
	MonitorSmartphone,
	Pause,
	Play,
	RefreshCw,
	ShieldX,
	Timer,
} from 'lucide-react';
import * as React from 'react';
import { SUGAR_COINS, type SugarClient } from '@sugarcasino/sdk';
import type { PlaySessionAllowance } from '@sugarcasino/sdk/games';
import { AppHeader } from '@/components/app-header';
import { CodeBlock } from '@/components/code-block';
import { CoinIcon } from '@/components/coins';
import { formatBalance, resolveCoinKeyForType } from '@/components/integration-shell/helpers/coin';
import { getErrorMessage } from '@/components/integration-shell/helpers/errors';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from '@/components/ui/dialog';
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
	allowancesToRevoke,
	buildOpenPlaySessionOptions,
	buildPlaySessionCode,
	DEFAULT_PLAY_SESSION_FORM,
	otherLiveSessions,
	type OtherPlaySession,
	type PlaySessionCoinForm,
	type PlaySessionForm,
} from '@/lib/play-session-form';
import { type LivePlaySession, usePlaySession } from '@/lib/play-session-store';
import {
	createSessionKey,
	deleteEndedSessionKey,
	loadSessionSigner,
} from '@/lib/session-key-store';

type Execution = Awaited<ReturnType<Signer['signAndExecuteTransaction']>>;

type Status = { title: string; digest: string };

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
	/** When the allowances were read, to tell expired ones. */
	readAtMs: number;
};

/** The owner's play session allowances, live or paused, reloaded with `refresh`. */
function useAllowances({
	client,
	isConfigured,
	owner,
}: {
	client: { sugar: SugarClient };
	isConfigured: boolean;
	owner: string | null;
}) {
	const [reads, setReads] = React.useState<AllowanceReads | null>(null);

	const load = React.useCallback(
		async (address: string): Promise<AllowanceReads> => {
			try {
				return {
					owner: address,
					allowances: await client.sugar.getPlaySessionAllowances({ owner: address }),
					error: null,
					readAtMs: Date.now(),
				};
			} catch (loadError) {
				return {
					owner: address,
					allowances: [],
					error: getErrorMessage(loadError),
					readAtMs: Date.now(),
				};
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
						placeholder="30 days"
						onChange={(event) => {
							setForm((current) => ({ ...current, expiresInMinutes: event.target.value }));
						}}
					/>
					<FieldDescription size="sm">
						Empty lasts 30 days. The longest allowed is 90 days.
					</FieldDescription>
				</Field>
				<AmountField
					id="session-gas-float"
					label="Gas for bets (SUI)"
					value={form.gasFloat}
					placeholder="0"
					description="Sent to the session so it can pay for its bets. The rest comes back when you close it."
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
	formatAmount: (amount: { value: bigint; coinType: string }) => string;
}) {
	return (
		<Table>
			<TableHeader>
				<TableRow>
					<TableHead>Coin</TableHead>
					<TableHead>Status</TableHead>
					<TableHead>Staked / limit</TableHead>
					<TableHead>Ends</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{allowances.map((allowance) => (
					<TableRow key={allowance.allowanceId}>
						<TableCell className="text-xs">{allowance.coinType.split('::').at(-1)}</TableCell>
						<TableCell className="text-xs capitalize">{allowance.status}</TableCell>
						<TableCell className="text-xs">
							{formatAmount({ value: allowance.spent, coinType: allowance.coinType })} /{' '}
							{allowance.stakeLimit == null
								? 'no limit'
								: formatAmount({ value: allowance.stakeLimit, coinType: allowance.coinType })}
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

function OtherSessions({
	sessions,
	pending,
	onRevoke,
}: {
	sessions: Array<OtherPlaySession>;
	pending: boolean;
	onRevoke: (session: OtherPlaySession) => void;
}) {
	return (
		<Card className="mx-auto mt-6 max-w-2xl">
			<CardHeader>
				<CardTitle className="flex items-center gap-2">
					<MonitorSmartphone className="text-secondary dark:text-primary size-5" />
					Other devices
				</CardTitle>
			</CardHeader>
			<CardContent>
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Name</TableHead>
							<TableHead>Coins</TableHead>
							<TableHead>Ends</TableHead>
							<TableHead />
						</TableRow>
					</TableHeader>
					<TableBody>
						{sessions.map((session) => (
							<TableRow key={session.openingDigest}>
								<TableCell className="text-xs">{session.name}</TableCell>
								<TableCell className="text-xs">
									{session.allowances
										.map((allowance) => allowance.coinType.split('::').at(-1))
										.join(', ')}
								</TableCell>
								<TableCell className="text-xs">
									{session.paused
										? 'Paused'
										: session.expiresAtMs == null
											? 'Never'
											: timeFormatter.format(session.expiresAtMs)}
								</TableCell>
								<TableCell className="text-right">
									<Button
										size="sm"
										variant="outline"
										disabled={pending}
										onClick={() => {
											onRevoke(session);
										}}
									>
										Revoke
									</Button>
								</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			</CardContent>
		</Card>
	);
}

function PlaySessionHeader({ code }: { code: string }) {
	return (
		<section className="border-border/70 bg-card/80 mb-6 rounded-4xl border p-6 shadow-[0_28px_80px_-48px_rgba(8,47,91,0.42)] backdrop-blur-xl">
			<div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
				<div>
					<h1 className="text-2xl leading-none md:text-4xl xl:text-5xl">Play Session</h1>
					<p className="text-muted-foreground mt-3 max-w-2xl">
						Your wallet signs once to open a session. Game bets can then use it without a wallet
						prompt: stakes come from your playable balance and winnings go to your wallet.
					</p>
				</div>
				<Dialog>
					<DialogTrigger asChild>
						<Button variant="outline">
							<FileCode2 />
							View code
						</Button>
					</DialogTrigger>
					<DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto" size="xl">
						<DialogHeader>
							<DialogTitle className="text-xl md:text-2xl">Play session code</DialogTitle>
							<DialogDescription>
								Opening with the settings below, a bet signed by the session key, then pausing,
								resuming and closing the session.
							</DialogDescription>
						</DialogHeader>
						<CodeBlock
							code={code}
							copyDescription="The play session code was copied."
							copyTitle="Copy play session code"
							copyMode="icon"
						/>
					</DialogContent>
				</Dialog>
			</div>
		</section>
	);
}

function describeSession({
	allowances,
	expiresAtMs,
}: Pick<LivePlaySession, 'allowances' | 'expiresAtMs'>) {
	const statuses = new Set(allowances.map(({ status }) => status));

	if (statuses.has('active')) {
		return expiresAtMs == null
			? 'Open with no expiry.'
			: `Open until ${timeFormatter.format(expiresAtMs)}.`;
	}
	if (statuses.has('paused')) {
		return 'Paused. Resume it to bet again with the same limits.';
	}
	if (statuses.has('limit-reached')) {
		return 'Stake limit reached. Close this session to start another.';
	}
	return 'Expired. Close it to open a new one.';
}

function LiveSessionControls({
	session,
	allowances,
	formatAmount,
	pending,
	onRefresh,
	onPause,
	onResume,
	onClose,
}: {
	session: LivePlaySession;
	allowances: React.ComponentProps<typeof SessionAllowancesTable>['allowances'] | null;
	formatAmount: React.ComponentProps<typeof SessionAllowancesTable>['formatAmount'];
	pending: boolean;
	onRefresh: () => void;
	onPause: () => void;
	onResume: () => void;
	onClose: () => void;
}) {
	const isPaused = session.allowances.some((allowance) => allowance.status === 'paused');
	const isRunning = session.allowances.some((allowance) => allowance.status === 'active');
	return (
		<div className="space-y-4">
			<p className="text-sm">
				{describeSession(session)}{' '}
				{isRunning ? (
					<>
						Turn on <span className="font-medium">Bet with the play session</span> on the games
						page.
					</>
				) : null}
			</p>
			{allowances == null ? (
				<Skeleton className="h-24 rounded-2xl" />
			) : (
				<SessionAllowancesTable allowances={allowances} formatAmount={formatAmount} />
			)}
			<div className="grid gap-3 sm:grid-cols-3">
				<Button variant="outline" disabled={pending} onClick={onRefresh}>
					<RefreshCw />
					Refresh
				</Button>
				{isRunning ? (
					<Button variant="outline" disabled={pending} onClick={onPause}>
						<Pause />
						{pending ? 'Pausing...' : 'Pause'}
					</Button>
				) : (
					<Button variant="outline" disabled={pending || !isPaused} onClick={onResume}>
						<Play />
						{pending ? 'Resuming...' : 'Resume'}
					</Button>
				)}
				<Button variant="destructive" disabled={pending} onClick={onClose}>
					<LogOut />
					{pending ? 'Closing...' : 'Close'}
				</Button>
			</div>
		</div>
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
	const [form, setForm] = React.useState(DEFAULT_PLAY_SESSION_FORM);
	const [pending, setPending] = React.useState(false);
	const [status, setStatus] = React.useState<Status | null>(null);
	const [error, setError] = React.useState<string | null>(null);

	const config = client.sugar.getConfig();
	const isConfigured =
		config.packageIds.playSession != null && config.objectIds.playSessionRegistry != null;
	const owner = account?.address ?? null;
	const { reads, refresh } = useAllowances({ client, isConfigured, owner });
	const {
		session: live,
		error: lookupError,
		isLoading,
		setSession,
	} = usePlaySession({
		client,
		owner: isConfigured ? (owner ?? undefined) : undefined,
	});
	const coinTypes = { sui: config.coins.sui.coinType, usdc: config.coins.usdc.coinType };
	const openedIds = new Set(live?.allowances.map(({ allowanceId }) => allowanceId));
	const sessionAllowances = (reads?.allowances ?? []).filter(({ allowanceId }) =>
		openedIds.has(allowanceId),
	);
	const others =
		reads == null || isLoading
			? []
			: otherLiveSessions({
					allowances: reads.allowances,
					current: live?.allowances[0]?.openingDigest ?? null,
					nowMs: reads.readAtMs,
				});

	function formatAmount({ value, coinType }: { value: bigint; coinType: string }) {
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

	/** Reads the session of `address` back the way a reload finds it: from the owner and the key. */
	async function reloadSession(sessionOwner: string, address: string) {
		const found = await client.sugar.getPlaySession({ owner: sessionOwner, session: address });
		setSession(sessionOwner, found == null ? null : { ...found, owner: sessionOwner, address });
	}

	function openSession(sessionOwner: string) {
		void run('Session opened', async () => {
			const options = buildOpenPlaySessionOptions({ client, form, nowMs: Date.now() });
			// Expired sessions go; other devices keep theirs.
			const revoke = allowancesToRevoke({
				allowances: await client.sugar.getPlaySessionAllowances({ owner: sessionOwner }),
				nowMs: Date.now(),
			});
			const session = await createSessionKey();
			const digest = getDigest(
				await dAppKit.signAndExecuteTransaction({
					transaction: client.sugar.tx.playSession.open({
						...options,
						owner: sessionOwner,
						session,
						revoke,
					}),
				}),
			);
			await client.waitForTransaction({ digest });
			await reloadSession(sessionOwner, session);
			return digest;
		});
	}

	/** The session key pauses its allowances, without a wallet prompt, and keeps its SUI. */
	function pauseSession(session: LivePlaySession) {
		void run('Session paused', async () => {
			const signer = await loadSessionSigner(session.address);
			const digest = getDigest(
				await signer.signAndExecuteTransaction({
					transaction: client.sugar.tx.playSession.end({
						session: session.address,
						termsId: session.termsId,
						allowances: session.allowances.filter(({ spender }) => spender != null),
					}),
					client,
				}),
			);
			await client.waitForTransaction({ digest });
			await reloadSession(session.owner, session.address);
			return digest;
		});
	}

	/** The wallet gives the same session key its paused allowances back. */
	function resumeSession(session: LivePlaySession) {
		void run('Session resumed', async () => {
			const { addressAliases } = await client.core.getAddressAliases({ address: session.address });
			if (addressAliases.enabled) {
				throw new Error('Another key may sign for this session. Close it and open a new one.');
			}
			const digest = getDigest(
				await dAppKit.signAndExecuteTransaction({
					transaction: client.sugar.tx.playSession.resume({
						owner: session.owner,
						termsId: session.termsId,
						allowances: session.allowances.filter((allowance) => allowance.status === 'paused'),
					}),
				}),
			);
			await client.waitForTransaction({ digest });
			await reloadSession(session.owner, session.address);
			return digest;
		});
	}

	/**
	 * The wallet deletes the session's allowances, then the key sends its SUI back. The key is
	 * forgotten only once the chain shows no session for it.
	 */
	function closeSession(session: LivePlaySession) {
		void run('Session closed', async () => {
			const digest = getDigest(
				await dAppKit.signAndExecuteTransaction({
					transaction: client.sugar.tx.playSession.revoke({
						owner: session.owner,
						allowances: session.allowances,
					}),
				}),
			);
			await client.waitForTransaction({ digest });
			try {
				const signer = await loadSessionSigner(session.address);
				const refund = getDigest(
					await signer.signAndExecuteTransaction({
						transaction: client.sugar.tx.playSession.end({
							session: session.address,
							termsId: session.termsId,
							allowances: [],
							refund: { owner: session.owner },
						}),
						client,
					}),
				);
				await client.waitForTransaction({ digest: refund });
				await deleteEndedSessionKey({ client, owner: session.owner, address: session.address });
			} catch {
				// The SUI or the key stays: the session itself is closed.
			}
			setSession(session.owner, null);
			return digest;
		});
	}

	function revokeSession(sessionOwner: string, session: OtherPlaySession) {
		void run('Session revoked', async () =>
			getDigest(
				await dAppKit.signAndExecuteTransaction({
					transaction: client.sugar.tx.playSession.revoke({
						owner: sessionOwner,
						allowances: session.allowances,
					}),
				}),
			),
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
		if (!isMounted || isLoading) {
			return <Skeleton className="h-10 rounded-2xl" />;
		}
		if (lookupError != null) {
			// Not "no session": one may be live, and opening another would leave it running.
			return (
				<p className="text-destructive text-sm">
					Your session could not be read: {lookupError} Reload the page to try again.
				</p>
			);
		}
		return live == null ? (
			renderForm()
		) : (
			<LiveSessionControls
				session={live}
				allowances={reads == null ? null : sessionAllowances}
				formatAmount={formatAmount}
				pending={pending}
				onRefresh={() => {
					void refresh();
				}}
				onPause={() => {
					pauseSession(live);
				}}
				onResume={() => {
					resumeSession(live);
				}}
				onClose={() => {
					closeSession(live);
				}}
			/>
		);
	}

	return (
		<div className="min-h-dvh">
			<div className="fixed inset-x-0 top-0 z-40 px-3 pt-3 md:px-5 md:pt-4 lg:px-8">
				<div className="mx-auto max-w-[1500px]">
					<AppHeader />
				</div>
			</div>

			<main className="mx-auto mt-2 w-full max-w-[1500px] px-3 pt-20 pb-8 md:px-5 md:pt-24 lg:px-8">
				<PlaySessionHeader code={buildPlaySessionCode({ client, form, owner })} />

				<Card className="mx-auto max-w-2xl">
					<CardHeader>
						<CardTitle className="flex items-center gap-2">
							<Timer className="text-secondary dark:text-primary size-5" />
							{isMounted && live != null ? 'Your session' : 'Session settings'}
						</CardTitle>
					</CardHeader>
					<CardContent className="space-y-4">
						<PlaySessionAlerts isConfigured={isConfigured} status={status} error={error} />
						{reads?.error == null ? null : (
							<p className="text-destructive text-sm">{reads.error}</p>
						)}
						{renderAction()}
					</CardContent>
				</Card>
				{owner == null || others.length === 0 ? null : (
					<OtherSessions
						sessions={others}
						pending={pending}
						onRevoke={(session) => {
							revokeSession(owner, session);
						}}
					/>
				)}
			</main>
		</div>
	);
}
