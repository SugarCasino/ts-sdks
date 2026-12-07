'use client';

import { useCurrentAccount, useCurrentClient, useDAppKit } from '@mysten/dapp-kit-react';
import type { SuiGrpcClient } from '@mysten/sui/grpc';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import type { Transaction } from '@mysten/sui/transactions';
import { normalizeSuiAddress, SUI_DECIMALS } from '@mysten/sui/utils';
import { CheckCircle2, KeyRound, LogOut, RefreshCw, ShieldX, Timer } from 'lucide-react';
import * as React from 'react';
import { SUGAR_COINS, type SugarClient } from '@sugarcasino/sdk';
import type { PlaySessionAllowance } from '@sugarcasino/sdk/games';
import { AppHeader } from '@/components/app-header';
import { CoinIcon } from '@/components/coins';
import { SwitchField } from '@/components/forms/switch-field';
import { CodeSample } from '@/components/integration-shell/components/code-sample';
import { formatBalance, resolveCoinKeyForType } from '@/components/integration-shell/helpers/coin';
import { getErrorMessage } from '@/components/integration-shell/helpers/errors';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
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
	type StoredPlaySession,
	usePlaySessionStore,
	withoutAllowance,
} from '@/lib/play-session-store';
import { compactAddress, DEFAULT_PLAY_SESSION_FORM, toAtomicAmount } from '@/lib/sugar-app';
import type { PlaySessionForm } from '@/lib/sugar-types';
import { buildOpenPlaySessionOptions, PREVIEW_PLAYER_ADDRESS } from '@/lib/transaction-builders';

type Execution = Awaited<ReturnType<Ed25519Keypair['signAndExecuteTransaction']>>;

const expiryFormatter = new Intl.DateTimeFormat('en-US', {
	day: 'numeric',
	hour: '2-digit',
	minute: '2-digit',
	month: 'short',
	timeZone: 'UTC',
	timeZoneName: 'short',
	year: 'numeric',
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

type Reads = {
	owner: string | null;
	session: string | null;
	allowances: Array<PlaySessionAllowance>;
	sessionBalance: bigint | null;
	error: string | null;
};

type Status = { title: string; digest: string };

async function loadReads(
	client: Pick<SuiGrpcClient, 'getBalance'> & { sugar: SugarClient },
	isConfigured: boolean,
	owner: string | null,
	session: string | null,
): Promise<Reads> {
	const [allowances, balance] = await Promise.allSettled([
		isConfigured && owner != null ? client.sugar.getPlaySessionAllowances({ owner }) : [],
		// Native SUI, which pays the session key's gas.
		session == null ? null : client.getBalance({ owner: session }),
	]);
	return {
		owner,
		session,
		allowances: allowances.status === 'fulfilled' ? allowances.value : [],
		sessionBalance:
			balance.status === 'fulfilled' && balance.value != null
				? BigInt(balance.value.balance.balance)
				: null,
		error:
			allowances.status === 'rejected'
				? getErrorMessage(allowances.reason)
				: balance.status === 'rejected'
					? getErrorMessage(balance.reason)
					: null,
	};
}

function buildPreview(
	client: Parameters<typeof buildOpenPlaySessionOptions>[0],
	form: PlaySessionForm,
	owner: string,
	session: string,
	revoke: Array<PlaySessionAllowance>,
) {
	const request = buildOpenPlaySessionOptions(client, form, owner, session, revoke);
	const refund =
		form.refund.trim() === '' ? undefined : toAtomicAmount(form.refund, SUI_DECIMALS, 'Refund');
	const code = `const sessionKeypair = Ed25519Keypair.generate(); // kept by the browser

${request.code}
const opened = await dAppKit.signAndExecuteTransaction({ transaction: tx });
const { termsId, allowances } = await client.sugar.getOpenedPlaySession({
	digest: opened.Transaction.digest,
});

// Bets: createGameBet({ ..., session: { address, termsId, allowanceId } }), signed by sessionKeypair.

// Logout: the session key stops its allowances${refund == null ? '' : ' and refunds SUI to the owner'}.
const endTx = client.sugar.tx.playSession.end({
	session: sessionKeypair.toSuiAddress(),
	termsId,
	allowances,${refund == null ? '' : `\n\trefund: { owner: '${owner}', amount: ${refund}n },`}
});
await sessionKeypair.signAndExecuteTransaction({ transaction: endTx, client });

// The wallet can revoke its allowances at any time.
const revokeTx = client.sugar.tx.playSession.revoke({
	owner: '${owner}',
	allowances: await client.sugar.getPlaySessionAllowances({ owner: '${owner}' }),
});`;
	return { request, refund, code };
}

/** The preview for the form, or the reason it cannot be built yet. */
function getPreviewState(
	client: Parameters<typeof buildOpenPlaySessionOptions>[0],
	form: PlaySessionForm,
	owner: string | null,
	session: string | null,
	revoke: Array<PlaySessionAllowance>,
) {
	try {
		const preview = buildPreview(
			client,
			form,
			owner ?? PREVIEW_PLAYER_ADDRESS,
			session ?? PREVIEW_PLAYER_ADDRESS,
			revoke,
		);
		return { preview, formError: null, code: preview.code };
	} catch (buildError) {
		const formError = getErrorMessage(buildError);
		return {
			preview: null,
			formError,
			code: `// Unable to build sample code yet\n// ${formError}`,
		};
	}
}

function usePlaySessionReads(
	client: Parameters<typeof loadReads>[0],
	isConfigured: boolean,
	owner: string | null,
	session: string | null,
) {
	const [reads, setReads] = React.useState<Reads | null>(null);

	React.useEffect(() => {
		let cancelled = false;
		void loadReads(client, isConfigured, owner, session).then((result) => {
			if (!cancelled) {
				setReads(result);
			}
		});
		return () => {
			cancelled = true;
		};
	}, [client, isConfigured, owner, session]);

	async function refresh() {
		setReads(await loadReads(client, isConfigured, owner, session));
	}

	// Reads of another owner or session key are stale.
	const currentReads = reads?.owner === owner && reads.session === session ? reads : null;
	return { reads: currentReads, refresh };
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

function PlaySessionHero({
	refreshDisabled,
	onRefresh,
}: {
	refreshDisabled: boolean;
	onRefresh: () => void;
}) {
	return (
		<section className="border-border/70 bg-card/80 mb-6 rounded-4xl border p-6 shadow-[0_28px_80px_-48px_rgba(8,47,91,0.42)] backdrop-blur-xl">
			<div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
				<div>
					<h1 className="text-2xl leading-none md:text-4xl xl:text-5xl">Sugar Play Sessions</h1>
					<p className="text-muted-foreground mt-3 max-w-2xl">
						Your wallet signs once to open a session. A session key in this browser then signs game
						bets without wallet prompts, staking from your address balance up to the limits you set.
					</p>
				</div>
				<Button variant="outline" onClick={onRefresh} disabled={refreshDisabled}>
					<RefreshCw />
					Refresh
				</Button>
			</div>
		</section>
	);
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
				<Alert className="mb-6">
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
				<Alert variant="success" className="mb-6">
					<CheckCircle2 />
					<AlertTitle>{status.title}</AlertTitle>
					<AlertDescription className="font-mono text-xs break-all">
						{status.digest}
					</AlertDescription>
				</Alert>
			)}
			{error == null ? null : (
				<Alert variant="destructive" className="mb-6">
					<ShieldX />
					<AlertTitle>Action failed</AlertTitle>
					<AlertDescription className="break-all">{error}</AlertDescription>
				</Alert>
			)}
		</>
	);
}

function SessionKeyCard({
	sessionKey,
	sessionBalance,
	disabled,
	onCreate,
}: {
	sessionKey: StoredPlaySession['key'];
	sessionBalance: bigint | null | undefined;
	disabled: boolean;
	onCreate: () => void;
}) {
	return (
		<Card>
			<CardHeader>
				<CardTitle className="flex items-center gap-2">
					<KeyRound className="text-secondary dark:text-primary size-5" />
					Session key
				</CardTitle>
				<CardDescription>
					Demo key store: the Ed25519 secret key is kept unencrypted in this browser&apos;s
					localStorage. Replacing the key forgets the open session, so end it first to get its SUI
					back.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4">
				{sessionKey == null ? (
					<p className="text-muted-foreground text-sm">No session key yet.</p>
				) : (
					<dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
						<dt className="text-muted-foreground">Address</dt>
						<dd className="font-mono text-xs break-all">{sessionKey.address}</dd>
						<dt className="text-muted-foreground">Gas balance</dt>
						<dd>
							{sessionBalance == null ? '--' : `${formatBalance(sessionBalance, SUI_DECIMALS)} SUI`}
						</dd>
					</dl>
				)}
				<Button variant="outline" onClick={onCreate} disabled={disabled}>
					<KeyRound />
					{sessionKey == null ? 'Create session key' : 'Replace session key'}
				</Button>
			</CardContent>
		</Card>
	);
}

function SessionCoinFields({
	coin,
	value,
	onChange,
}: {
	coin: (typeof SUGAR_COINS)[number];
	value: PlaySessionForm['coins']['sui'];
	onChange: (patch: Partial<PlaySessionForm['coins']['sui']>) => void;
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
						placeholder="no limit"
						description="Empty for no limit"
						onChange={(stakeLimit) => {
							onChange({ stakeLimit });
						}}
					/>
					<AmountField
						id={`session-${coin}-deposit`}
						label="Deposit"
						value={value.deposit}
						placeholder="none"
						description="Minimum address balance to make sure of"
						onChange={(deposit) => {
							onChange({ deposit });
						}}
					/>
				</div>
			) : null}
		</div>
	);
}

function OpenSessionCard({
	form,
	setForm,
	allowanceCount,
	formError,
	isOpening,
	disabled,
	needsSetup,
	onOpen,
}: {
	form: PlaySessionForm;
	setForm: React.Dispatch<React.SetStateAction<PlaySessionForm>>;
	allowanceCount: number;
	formError: string | null;
	isOpening: boolean;
	disabled: boolean;
	needsSetup: boolean;
	onOpen: () => void;
}) {
	function updateCoin(
		coin: (typeof SUGAR_COINS)[number],
		patch: Partial<PlaySessionForm['coins']['sui']>,
	) {
		setForm((current) => ({
			...current,
			coins: { ...current.coins, [coin]: { ...current.coins[coin], ...patch } },
		}));
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle className="flex items-center gap-2">
					<Timer className="text-secondary dark:text-primary size-5" />
					Open a session
				</CardTitle>
				<CardDescription>
					Amounts use human values. The stake limit caps what the session may stake in total. A
					deposit moves coins into your address balance, which session stakes draw from.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-6">
				{SUGAR_COINS.map((coin) => (
					<SessionCoinFields
						key={coin}
						coin={coin}
						value={form.coins[coin]}
						onChange={(patch) => {
							updateCoin(coin, patch);
						}}
					/>
				))}
				<div className="grid gap-4 md:grid-cols-2">
					<Field>
						<FieldLabel htmlFor="session-expiry">Expiry in minutes</FieldLabel>
						<Input
							id="session-expiry"
							type="number"
							step="1"
							min="1"
							inputMode="numeric"
							className="bg-background/55 h-11 rounded-2xl px-4"
							value={form.expiresInMinutes}
							placeholder="no expiry"
							onChange={(event) => {
								setForm((current) => ({
									...current,
									expiresInMinutes: event.target.value,
								}));
							}}
						/>
						<FieldDescription size="sm">Empty for no expiry</FieldDescription>
					</Field>
					<AmountField
						id="session-gas-float"
						label="Gas float"
						value={form.gasFloat}
						placeholder="0"
						description="SUI sent to the session key for its gas"
						onChange={(gasFloat) => {
							setForm((current) => ({ ...current, gasFloat }));
						}}
					/>
				</div>
				<SwitchField
					id="session-revoke"
					label="Revoke earlier allowances"
					description={`Deletes the ${allowanceCount} allowance${allowanceCount === 1 ? '' : 's'} listed below in the same transaction`}
					checked={form.revokeEarlier}
					onCheckedChange={(revokeEarlier) => {
						setForm((current) => ({ ...current, revokeEarlier }));
					}}
				/>
				{formError == null ? null : <p className="text-destructive text-sm">{formError}</p>}
				<Button
					size="lg"
					className="h-10 w-full rounded-2xl"
					onClick={onOpen}
					disabled={disabled || needsSetup || formError != null}
				>
					<Timer />
					{isOpening ? 'Opening...' : 'Open session with wallet'}
				</Button>
				{needsSetup ? (
					<FieldDescription size="sm">
						Connect a wallet and create a session key to open a session.
					</FieldDescription>
				) : null}
			</CardContent>
		</Card>
	);
}

function LiveSessionCard({
	opened,
	refund,
	onRefundChange,
	isEnding,
	disabled,
	onEnd,
}: {
	opened: StoredPlaySession['opened'];
	refund: string;
	onRefundChange: (refund: string) => void;
	isEnding: boolean;
	disabled: boolean;
	onEnd: () => void;
}) {
	return (
		<Card>
			<CardHeader>
				<CardTitle className="flex items-center gap-2">
					<LogOut className="text-secondary dark:text-primary size-5" />
					Live session
				</CardTitle>
				<CardDescription>
					{opened == null
						? 'No session is open in this browser.'
						: `Opened by ${compactAddress(opened.owner)}. Standard games offer to bet with it for its coins.`}
				</CardDescription>
			</CardHeader>
			{opened == null ? null : (
				<CardContent className="space-y-4">
					<dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
						<dt className="text-muted-foreground">Terms</dt>
						<dd className="font-mono text-xs break-all">{opened.termsId}</dd>
						<dt className="text-muted-foreground">Opening</dt>
						<dd className="font-mono text-xs break-all">{opened.digest}</dd>
					</dl>
					<AmountField
						id="session-refund"
						label="Refund"
						value={refund}
						placeholder="0"
						description="SUI the session key sends back to the owner. Keep enough for this transaction's gas."
						onChange={onRefundChange}
					/>
					<Button variant="destructive" className="w-full" onClick={onEnd} disabled={disabled}>
						<LogOut />
						{isEnding ? 'Ending...' : 'End session with session key'}
					</Button>
				</CardContent>
			)}
		</Card>
	);
}

function AllowanceRow({
	allowance,
	isThisBrowser,
	formatAmount,
	isRevoking,
	disabled,
	onRevoke,
}: {
	allowance: PlaySessionAllowance;
	isThisBrowser: boolean;
	formatAmount: (value: bigint, coinType: string) => string;
	isRevoking: boolean;
	disabled: boolean;
	onRevoke: (allowance: PlaySessionAllowance) => void;
}) {
	return (
		<TableRow>
			<TableCell>
				<div className="flex flex-wrap items-center gap-1.5">
					<span className="font-mono text-xs">{compactAddress(allowance.allowanceId)}</span>
					{isThisBrowser ? <Badge variant="success">This browser</Badge> : null}
					{allowance.spender == null ? <Badge variant="outline">Ended</Badge> : null}
				</div>
			</TableCell>
			<TableCell className="text-xs">
				{formatAmount(allowance.spent, allowance.coinType)} /{' '}
				{allowance.stakeLimit == null
					? 'no limit'
					: formatAmount(allowance.stakeLimit, allowance.coinType)}
			</TableCell>
			<TableCell className="text-xs">
				{allowance.expiresAtMs == null ? 'never' : expiryFormatter.format(allowance.expiresAtMs)}
			</TableCell>
			<TableCell className="text-right">
				<Button
					variant="outline"
					size="sm"
					onClick={() => {
						onRevoke(allowance);
					}}
					disabled={disabled}
				>
					<ShieldX />
					{isRevoking ? 'Revoking...' : 'Revoke'}
				</Button>
			</TableCell>
		</TableRow>
	);
}

function AllowancesCard({
	owner,
	reads,
	isConfigured,
	allowances,
	openedIds,
	formatAmount,
	pending,
	disabled,
	onRevoke,
}: {
	owner: string | null;
	reads: Reads | null;
	isConfigured: boolean;
	allowances: Array<PlaySessionAllowance>;
	openedIds: Set<string>;
	formatAmount: (value: bigint, coinType: string) => string;
	pending: string | null;
	disabled: boolean;
	onRevoke: (allowance: PlaySessionAllowance) => void;
}) {
	return (
		<Card>
			<CardHeader>
				<CardTitle>Your allowances</CardTitle>
				<CardDescription>
					Play session allowances of the connected wallet, live or ended. Revoking one deletes it
					with a wallet signature and stops its session at once.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-3">
				{reads?.error == null ? null : <p className="text-destructive text-sm">{reads.error}</p>}
				{owner == null ? (
					<p className="text-muted-foreground text-sm">Connect a wallet to list its allowances.</p>
				) : reads == null && isConfigured ? (
					<Skeleton className="h-24 rounded-2xl" />
				) : allowances.length === 0 ? (
					<p className="text-muted-foreground text-sm">No play session allowances.</p>
				) : (
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Allowance</TableHead>
								<TableHead>Spent / limit</TableHead>
								<TableHead>Expiry</TableHead>
								<TableHead />
							</TableRow>
						</TableHeader>
						<TableBody>
							{allowances.map((allowance) => (
								<AllowanceRow
									key={allowance.allowanceId}
									allowance={allowance}
									isThisBrowser={openedIds.has(normalizeSuiAddress(allowance.allowanceId))}
									formatAmount={formatAmount}
									isRevoking={pending === allowance.allowanceId}
									disabled={disabled}
									onRevoke={onRevoke}
								/>
							))}
						</TableBody>
					</Table>
				)}
			</CardContent>
		</Card>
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
	const [stored, setStored] = usePlaySessionStore();
	const [form, setForm] = React.useState(DEFAULT_PLAY_SESSION_FORM);
	const [pending, setPending] = React.useState<string | null>(null);
	const [status, setStatus] = React.useState<Status | null>(null);
	const [error, setError] = React.useState<string | null>(null);

	const config = client.sugar.getConfig();
	const isConfigured =
		config.packageIds.playSession != null && config.objectIds.playSessionRegistry != null;
	const owner = account?.address ?? null;
	const { key, opened } = stored;
	const coinTypes = { sui: config.coins.sui.coinType, usdc: config.coins.usdc.coinType };

	const sessionAddress = key?.address ?? null;
	const { reads, refresh } = usePlaySessionReads(client, isConfigured, owner, sessionAddress);
	const allowances = reads?.allowances ?? [];
	const { preview, formError, code } = getPreviewState(
		client,
		form,
		owner,
		sessionAddress,
		form.revokeEarlier ? allowances : [],
	);

	async function run(name: string, title: string, action: () => Promise<string>) {
		setPending(name);
		setStatus(null);
		setError(null);
		try {
			const digest = await action();
			await client.waitForTransaction({ digest });
			setStatus({ title, digest });
		} catch (actionError) {
			setError(getErrorMessage(actionError));
		} finally {
			setPending(null);
			await refresh();
		}
	}

	async function signWithWallet(transaction: Transaction) {
		return getDigest(await dAppKit.signAndExecuteTransaction({ transaction }));
	}

	async function signWithSession(secretKey: string, transaction: Transaction) {
		const keypair = Ed25519Keypair.fromSecretKey(secretKey);
		return getDigest(await keypair.signAndExecuteTransaction({ transaction, client }));
	}

	function createKey() {
		const keypair = Ed25519Keypair.generate();
		setStored({
			key: { address: keypair.toSuiAddress(), secretKey: keypair.getSecretKey() },
			opened: null,
		});
		setStatus(null);
	}

	function openSession() {
		if (owner == null || key == null || preview == null) {
			return;
		}
		const { options, expiresInMinutes } = preview.request;
		void run('open', 'Session opened', async () => {
			const digest = await signWithWallet(
				client.sugar.tx.playSession.open({
					...options,
					expiresAtMs:
						expiresInMinutes == null ? undefined : Date.now() + expiresInMinutes * 60_000,
				}),
			);
			const session = await client.sugar.getOpenedPlaySession({ digest });
			setStored((current) => ({ ...current, opened: { ...session, owner, digest } }));
			return digest;
		});
	}

	function endSession() {
		if (key == null || opened == null || preview == null) {
			return;
		}
		const { refund } = preview;
		void run('end', 'Session ended', async () => {
			const digest = await signWithSession(
				key.secretKey,
				client.sugar.tx.playSession.end({
					session: key.address,
					termsId: opened.termsId,
					allowances: opened.allowances,
					refund: refund == null ? undefined : { owner: opened.owner, amount: refund },
				}),
			);
			setStored((current) => ({ ...current, opened: null }));
			return digest;
		});
	}

	function revokeAllowance(allowance: PlaySessionAllowance) {
		if (owner == null) {
			return;
		}
		void run(allowance.allowanceId, 'Allowance revoked', async () => {
			const digest = await signWithWallet(
				client.sugar.tx.playSession.revoke({ owner, allowances: [allowance] }),
			);
			setStored((current) => withoutAllowance(current, allowance.allowanceId));
			return digest;
		});
	}

	const isBusy = pending != null;
	const isLocked = !isConfigured || isBusy;
	const openedIds = new Set(
		opened?.allowances.map(({ allowanceId }) => normalizeSuiAddress(allowanceId)) ?? [],
	);
	const formatAmount = (value: bigint, coinType: string) => {
		const coin = resolveCoinKeyForType(coinType, coinTypes);
		return coin == null
			? `${value} base units`
			: `${formatBalance(value, config.coins[coin].decimals)} ${coin.toUpperCase()}`;
	};

	return (
		<div className="min-h-dvh">
			<div className="fixed inset-x-0 top-0 z-40 px-3 pt-3 md:px-5 md:pt-4 lg:px-8">
				<div className="mx-auto max-w-[1500px]">
					<AppHeader />
				</div>
			</div>

			<main className="mx-auto mt-2 w-full max-w-[1500px] px-3 pt-20 pb-8 md:px-5 md:pt-24 lg:px-8">
				<PlaySessionHero refreshDisabled={!isMounted || isBusy} onRefresh={() => void refresh()} />
				<PlaySessionAlerts isConfigured={isConfigured} status={status} error={error} />

				{isMounted ? (
					<div className="grid gap-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
						<div className="flex flex-col gap-6">
							<SessionKeyCard
								sessionKey={key}
								sessionBalance={reads?.sessionBalance}
								disabled={isLocked}
								onCreate={createKey}
							/>
							<OpenSessionCard
								form={form}
								setForm={setForm}
								allowanceCount={allowances.length}
								formError={formError}
								isOpening={pending === 'open'}
								disabled={isLocked}
								needsSetup={owner == null || key == null}
								onOpen={openSession}
							/>
						</div>

						<div className="flex flex-col gap-6">
							<CodeSample
								code={code}
								title="Play session code"
								description="The open call updates live from the form and matches what this page signs."
								copyTitle="Copy play session code"
							/>
							<LiveSessionCard
								opened={opened}
								refund={form.refund}
								onRefundChange={(refund) => {
									setForm((current) => ({ ...current, refund }));
								}}
								isEnding={pending === 'end'}
								disabled={isLocked || key == null || preview == null}
								onEnd={endSession}
							/>
							<AllowancesCard
								owner={owner}
								reads={reads}
								isConfigured={isConfigured}
								allowances={allowances}
								openedIds={openedIds}
								formatAmount={formatAmount}
								pending={pending}
								disabled={isLocked}
								onRevoke={revokeAllowance}
							/>
						</div>
					</div>
				) : (
					<Skeleton className="h-96 rounded-3xl" />
				)}
			</main>
		</div>
	);
}
