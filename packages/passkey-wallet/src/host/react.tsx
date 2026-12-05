// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { bcs } from '@mysten/sui/bcs';
import type { Transaction } from '@mysten/sui/transactions';
import { fromBase64, toBase64 } from '@mysten/sui/utils';
import { createContext, Fragment, type ReactNode, use, useEffect, useRef, useState } from 'react';
import { ICON } from '../icon.js';
import {
	createPasskeyWalletHost,
	type PasskeyWalletHost as Host,
	type PasskeyWalletHostOptions,
	type PasskeyWalletHostRequest,
} from './host.js';
import type { BalanceChangePreview, ObjectChangePreview, TransactionPreview } from './preview.js';

type State = { host: Host } | { error: string } | null;

export type PasskeyWalletHostProps = PasskeyWalletHostOptions & {
	/** Logo of the wallet at the top of every screen, as a URL or data URL. Defaults to a passkey. */
	icon?: string;
};

type TransactionData = ReturnType<Transaction['getData']>;

type Names = Record<string, string>;

const TITLES: Record<PasskeyWalletHostRequest['kind'], string> = {
	connect: 'Connection request',
	create: 'Create your wallet',
	transaction: 'Transaction request',
	'personal-message': 'Signature request',
};

const APPROVE_LABELS: Record<PasskeyWalletHostRequest['kind'], string> = {
	connect: 'Approve',
	create: 'Create',
	transaction: 'Approve',
	'personal-message': 'Sign',
};

const SUI_DECIMALS = 9;

const OBJECT_CHANGE_LABELS: Record<ObjectChangePreview['change'], string> = {
	created: 'Created',
	updated: 'Updated',
	deleted: 'Deleted',
	transferred: 'Sent',
	received: 'Received',
};

const NO_NAMES: Names = {};

/** SuiNS names found by the simulation, shown next to the addresses they name. */
const NamesContext = createContext<Names>(NO_NAMES);

/**
 * Wallet page for the dApps listed in `allowedOrigins`: approval screens in popups, nothing in the
 * hidden frame. Render it alone on a dedicated origin with a strict Content Security Policy, and
 * import `@sugarcasino/passkey-wallet/host/style.css`. Options are read once, at mount.
 */
export function PasskeyWalletHost(props: PasskeyWalletHostProps) {
	const options = useRef(props);
	const [state, setState] = useState<State>(null);
	const brand = { walletName: props.webauthn.rpName, icon: props.icon ?? ICON };

	useEffect(() => {
		let stop: (() => void) | undefined;
		createPasskeyWalletHost(options.current).then(
			(host) => {
				if (host.mode === 'frame') {
					({ stop } = host);
				}

				setState({ host });
			},
			(error: unknown) => {
				setState({ error: error instanceof Error ? error.message : String(error) });
			},
		);
		return () => stop?.();
	}, []);

	if (state == null) {
		return null;
	}

	if ('error' in state) {
		return (
			<Card {...brand}>
				<h1 className="pkw-title">Wallet unavailable</h1>
				<p className="pkw-error" role="alert">
					{state.error}
				</p>
			</Card>
		);
	}

	const { host } = state;
	switch (host.mode) {
		case 'idle': {
			return (
				<Card {...brand}>
					<Welcome walletName={brand.walletName} address={host.address} />
				</Card>
			);
		}

		case 'invalid': {
			return (
				<Card {...brand}>
					<h1 className="pkw-title">Request refused</h1>
					<p className="pkw-error" role="alert">
						{host.reason}
					</p>
				</Card>
			);
		}

		case 'frame': {
			return null;
		}

		default: {
			return (
				<Approval
					brand={brand}
					request={host.request}
					approve={host.approve}
					reject={host.reject}
				/>
			);
		}
	}
}

function Approval({
	brand,
	request,
	approve,
	reject,
}: {
	brand: Brand;
	request: PasskeyWalletHostRequest;
	approve: () => Promise<void>;
	reject: () => void;
}) {
	const [pending, setPending] = useState(false);
	const [error, setError] = useState<string | null>(null);

	async function onApprove() {
		setPending(true);
		setError(null);
		try {
			await approve();
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : 'Something went wrong. Try again.');
		} finally {
			setPending(false);
		}
	}

	return (
		<Card {...brand} chain={'chain' in request ? request.chain : null}>
			<Requester
				title={TITLES[request.kind]}
				appName={request.appName}
				appIcon={request.appIcon}
				origin={request.origin}
				address={'address' in request ? request.address : null}
			/>
			<div className="pkw-body">
				<Details request={request} />
				{error != null && (
					<p className="pkw-error" role="alert">
						{error}
					</p>
				)}
			</div>
			<div className="pkw-actions">
				<button type="button" className="pkw-button pkw-cancel" disabled={pending} onClick={reject}>
					Reject
				</button>
				<button
					type="button"
					className="pkw-button pkw-primary"
					disabled={pending}
					aria-busy={pending}
					onClick={() => void onApprove()}
				>
					{pending ? (
						<>
							<span className="pkw-spinner" aria-hidden="true" />
							Waiting for your passkey
						</>
					) : (
						APPROVE_LABELS[request.kind]
					)}
				</button>
			</div>
		</Card>
	);
}

function Details({ request }: { request: PasskeyWalletHostRequest }) {
	switch (request.kind) {
		case 'connect': {
			return (
				<section className="pkw-panel">
					<h2 className="pkw-panel-head">{request.appName} will be able to:</h2>
					<ul className="pkw-permissions">
						<Permission
							title="See your wallet address"
							detail="Like your balance, it is public on Sui."
							icon={
								<>
									<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
									<circle cx="12" cy="12" r="3" />
								</>
							}
						/>
						<Permission
							title="Ask you to sign"
							detail="For transactions and messages."
							icon={<path d="M4 20h4L19 9l-4-4L4 16v4Zm9-13 4 4" />}
						/>
					</ul>
				</section>
			);
		}

		case 'create': {
			return (
				<>
					<p className="pkw-text">
						Your device saves a new passkey. It opens this wallet on every device where your
						passkeys sync.
					</p>
					<p className="pkw-notice">
						Nobody can recover this wallet if you lose the passkey, not even this app.
					</p>
				</>
			);
		}

		case 'personal-message': {
			return (
				<section className="pkw-panel">
					<h2 className="pkw-panel-head">Message</h2>
					<p className="pkw-message">{readableMessage(request.message)}</p>
				</section>
			);
		}

		default: {
			return <TransactionDetails request={request} />;
		}
	}
}

function TransactionDetails({
	request,
}: {
	request: Extract<PasskeyWalletHostRequest, { kind: 'transaction' }>;
}) {
	const [preview, setPreview] = useState<TransactionPreview | null>(null);

	useEffect(() => {
		let current = true;
		void request.preview.then((result) => {
			if (current) {
				setPreview(result);
			}
		});
		return () => {
			current = false;
		};
	}, [request.preview]);

	return (
		<NamesContext
			value={preview == null || preview.status === 'unavailable' ? NO_NAMES : preview.names}
		>
			<Simulation preview={preview} />
			<details className="pkw-panel">
				<summary className="pkw-panel-head">Transaction details</summary>
				<TransactionInspector transaction={request.transaction.getData()} />
			</details>
		</NamesContext>
	);
}

function Simulation({ preview }: { preview: TransactionPreview | null }) {
	if (preview == null) {
		return (
			<output className="pkw-skeleton" aria-label="Simulating the transaction">
				<span />
				<span />
			</output>
		);
	}

	if (preview.status === 'unavailable') {
		return (
			<p className="pkw-notice">
				This transaction could not be simulated. Approve it only if you trust the app.
			</p>
		);
	}

	const outflow = preview.balanceChanges.filter(({ amount }) => amount < 0n);
	const inflow = preview.balanceChanges.filter(({ amount }) => amount > 0n);
	const removed = preview.objectChanges.filter(({ change }) => change === 'transferred').length;
	return (
		<>
			{removed > 0 && (
				<div className="pkw-summary">
					<h2>Approve ownership transfer?</h2>
					<p className="pkw-text">
						This transaction will remove {removed} {removed === 1 ? 'object' : 'objects'} from your
						account.
					</p>
				</div>
			)}
			{preview.status === 'failure' && (
				<p className="pkw-error" role="alert">
					This transaction will fail: {preview.error}
				</p>
			)}
			<CoinPanel title="Potential coin outflow" changes={outflow} />
			<CoinPanel title="Expected coin inflow" changes={inflow} />
			{preview.objectChanges.length > 0 && (
				<section className="pkw-panel">
					<h2 className="pkw-panel-head">Object changes</h2>
					<ul className="pkw-rows">
						{preview.objectChanges.map(({ objectId, objectType, change, owner }) => (
							<Entry key={objectId} title={OBJECT_CHANGE_LABELS[change]}>
								<Fields
									entries={[
										['Object', <Address key="object" value={objectId} />],
										...typeFields(objectType),
										[
											'Owner',
											owner != null && owner.startsWith('0x') ? (
												<Address key="owner" value={owner} />
											) : (
												(owner ?? 'Unknown')
											),
										],
									]}
								/>
							</Entry>
						))}
					</ul>
				</section>
			)}
			<section className="pkw-panel">
				<h2 className="pkw-panel-head">Network fee</h2>
				<ul className="pkw-rows">
					<li>
						<span className="pkw-text">You will pay</span>
						<span className="pkw-value">
							{formatAmount(preview.networkFee, SUI_DECIMALS, false)} SUI
						</span>
					</li>
				</ul>
			</section>
		</>
	);
}

function CoinPanel({ title, changes }: { title: string; changes: Array<BalanceChangePreview> }) {
	if (changes.length === 0) {
		return null;
	}

	return (
		<section className="pkw-panel">
			<h2 className="pkw-panel-head">{title}</h2>
			<ul className="pkw-rows">
				{changes.map(({ coinType, symbol, decimals, amount }) => (
					<li key={coinType}>
						<span title={coinType}>{symbol}</span>
						<strong className={amount < 0n ? 'pkw-negative' : 'pkw-positive'}>
							{formatAmount(amount, decimals)}
						</strong>
					</li>
				))}
			</ul>
		</section>
	);
}

function TransactionInspector({ transaction }: { transaction: TransactionData }) {
	const [tab, setTab] = useState<'inputs' | 'commands'>('inputs');
	const names = use(NamesContext);
	const { commands, inputs } = transaction;
	return (
		<div className="pkw-panel-body">
			<div className="pkw-tabs" role="tablist" data-tab={tab}>
				<button
					type="button"
					role="tab"
					aria-selected={tab === 'inputs'}
					onClick={() => {
						setTab('inputs');
					}}
				>
					Inputs
				</button>
				<button
					type="button"
					role="tab"
					aria-selected={tab === 'commands'}
					onClick={() => {
						setTab('commands');
					}}
				>
					Transactions
				</button>
			</div>
			<ul key={tab} className="pkw-rows" role="tabpanel">
				{tab === 'inputs'
					? inputs.map((input, index) => (
							// oxlint-disable-next-line react/no-array-index-key -- Inputs are identified by position.
							<Entry key={index} title={`Input ${index}`}>
								<Fields entries={inputFields(input)} />
							</Entry>
						))
					: commands.map((command, index) => (
							// oxlint-disable-next-line react/no-array-index-key -- Commands have no ID and never reorder.
							<Entry key={index} title={command.$kind}>
								<p className="pkw-command">{describeCommand(command, inputs, names)}</p>
							</Entry>
						))}
			</ul>
		</div>
	);
}

function Permission({ title, detail, icon }: { title: string; detail: string; icon: ReactNode }) {
	return (
		<li>
			<span className="pkw-permission-icon" aria-hidden="true">
				<svg viewBox="0 0 24 24">{icon}</svg>
			</span>
			<span>
				<strong>{title}</strong>
				<span>{detail}</span>
			</span>
		</li>
	);
}

/**
 * Arguments of a command, such as `(coin: Input(0), amounts: [Input(1)])`. Names, such as the
 * package, module and function of a call, stand out from the references.
 */
function describeCommand(
	command: TransactionData['commands'][number],
	inputs: TransactionData['inputs'],
	names: Names,
): ReactNode {
	const fields: object = command[command.$kind] ?? {};
	const args = Object.entries(fields).map(([key, value]: [string, unknown], index) => (
		<Fragment key={key}>
			{index > 0 && ', '}
			{key}:{' '}
			{typeof value === 'string' ? (
				<strong>{formatValue(value, inputs, names, key)}</strong>
			) : (
				formatValue(value, inputs, names, key)
			)}
		</Fragment>
	));
	return <>({args})</>;
}

function formatValue(
	value: unknown,
	inputs: TransactionData['inputs'],
	names: Names,
	key = '',
): string {
	if (Array.isArray(value)) {
		return `[${value.map((item: unknown) => formatValue(item, inputs, names)).join(', ')}]`;
	}

	if (typeof value === 'string') {
		const text = shortenAddresses(value);
		return text.length > 120 ? truncate(text) : text;
	}

	if (typeof value === 'number' || typeof value === 'bigint' || typeof value === 'boolean') {
		return String(value);
	}

	if (value == null || typeof value !== 'object') {
		return 'none';
	}

	const argument = value as {
		Input?: number;
		Result?: number;
		NestedResult?: [number, number];
		GasCoin?: true;
	};
	if (argument.Input != null) {
		const pure = inputs[argument.Input]?.Pure;
		const bytes = pure == null ? null : fromBase64(pure.bytes);
		return key === 'address' && bytes?.length === 32
			? namedAddress(bcs.Address.parse(bytes), names)
			: `Input(${argument.Input})`;
	}

	if (argument.Result != null) {
		return `Result(${argument.Result})`;
	}

	if (argument.NestedResult != null) {
		return `NestedResult(${argument.NestedResult.join(', ')})`;
	}

	return argument.GasCoin == null ? '{…}' : 'GasCoin';
}

function inputFields(input: TransactionData['inputs'][number]): Array<[string, ReactNode]> {
	if (input.Pure != null) {
		return [
			['Type', 'pure'],
			[
				'Bytes',
				<span key="bytes" title={input.Pure.bytes}>
					{truncate(input.Pure.bytes, 28)}
				</span>,
			],
		];
	}

	const {
		ImmOrOwnedObject: owned,
		Receiving: receiving,
		SharedObject: shared,
	} = input.Object ?? {};
	if (shared != null) {
		return [
			['Type', 'shared object'],
			['Object ID', <Address key="id" value={shared.objectId} />],
			['Initial shared version', shared.initialSharedVersion],
			['Mutable', shared.mutable ? 'true' : 'false'],
		];
	}

	const object = owned ?? receiving;
	if (object != null) {
		return [
			['Type', owned == null ? 'receiving object' : 'owned object'],
			['Object ID', <Address key="id" value={object.objectId} />],
			['Version', object.version],
			[
				'Digest',
				<span key="digest" title={object.digest}>
					{truncate(object.digest, 16)}
				</span>,
			],
		];
	}

	return [['Type', input.$kind]];
}

/** `package::module::Type` split into rows, with long addresses shortened. */
function typeFields(objectType: string | null): Array<[string, ReactNode]> {
	const match = /^(0x[\da-f]+)::(\w+)::(.+)$/u.exec(objectType ?? '');
	if (match == null) {
		return objectType == null ? [] : [['Type', objectType]];
	}

	const [, packageId = '', module = '', name = ''] = match;
	return [
		['Package', <Address key="package" value={packageId} />],
		['Module', module],
		[
			'Type',
			<span key="type" title={name}>
				{shortenAddresses(name)}
			</span>,
		],
	];
}

/** One row of a panel that folds, such as an input or a command. */
function Entry({ title, children }: { title: string; children: ReactNode }) {
	return (
		<li className="pkw-entry">
			<details open>
				<summary>{title}</summary>
				{children}
			</details>
		</li>
	);
}

function Fields({ entries }: { entries: Array<[string, ReactNode]> }) {
	return (
		<dl className="pkw-fields">
			{entries.map(([label, value]) => (
				<Fragment key={label}>
					<dt>{label}</dt>
					<dd>{value}</dd>
				</Fragment>
			))}
		</dl>
	);
}

/** An address, after its SuiNS name when it has one. */
function Address({ value }: { value: string }) {
	const name = use(NamesContext)[value];
	return (
		<span title={value}>
			{name == null ? (
				shortAddress(value)
			) : (
				<>
					{name} <span className="pkw-address">{shortAddress(value)}</span>
				</>
			)}
		</span>
	);
}

function namedAddress(address: string, names: Names) {
	const name = names[address];
	return name == null ? shortAddress(address) : `${name} (${shortAddress(address)})`;
}

function Welcome({ walletName, address }: { walletName: string; address: string | null }) {
	const [copied, setCopied] = useState(false);

	async function copy(value: string) {
		await navigator.clipboard.writeText(value);
		setCopied(true);
	}

	return (
		<>
			<div className="pkw-stack">
				<h1 className="pkw-title">Welcome to your wallet</h1>
				<p className="pkw-text">
					A Sui wallet that opens with Face ID, Touch ID or your device’s passkey. No extension, no
					seed phrase.
				</p>
			</div>
			{address != null && (
				<div className="pkw-account">
					<div>
						<span className="pkw-label">Wallet on this device</span>
						<code title={address}>{shortAddress(address)}</code>
					</div>
					<button
						type="button"
						className="pkw-button pkw-secondary"
						onClick={() => void copy(address)}
					>
						{copied ? 'Copied' : 'Copy'}
					</button>
				</div>
			)}
			<ul className="pkw-list pkw-features">
				<li>
					<strong>Only you hold the key</strong>
					<span>Apps ask for your approval, never for your key.</span>
				</li>
				<li>
					<strong>On all your devices</strong>
					<span>Your passkey syncs with your password manager.</span>
				</li>
				<li>
					<strong>Nothing to install</strong>
					<span>It opens in a window when an app needs it.</span>
				</li>
			</ul>
			<p className="pkw-text pkw-hint">
				Open {walletName} from an app that uses it to connect or approve a request.
			</p>
		</>
	);
}

type Brand = { walletName: string; icon: string };

function Card({
	walletName,
	icon,
	chain = null,
	children,
}: Brand & { chain?: string | null; children: ReactNode }) {
	return (
		<main className="pkw-page">
			<section className="pkw-card">
				<header className="pkw-header">
					<img src={icon} alt="" />
					<span>{walletName}</span>
					{chain != null && <span className="pkw-network">{networkName(chain)}</span>}
				</header>
				{children}
				<p className="pkw-footer">Your key stays on your device. Apps never see it.</p>
			</section>
		</main>
	);
}

function Requester({
	title,
	appName,
	appIcon,
	origin,
	address,
}: {
	title: string;
	appName: string;
	appIcon: string | null;
	origin: string;
	address: string | null;
}) {
	return (
		<div className="pkw-requester">
			{appIcon == null ? (
				<span className="pkw-avatar" aria-hidden="true">
					{(appName.trim()[0] ?? '?').toUpperCase()}
				</span>
			) : (
				<img className="pkw-avatar" src={appIcon} alt="" />
			)}
			<div>
				<h1 className="pkw-title">{title}</h1>
				<span className="pkw-origin" title={appName}>
					From <u>{new URL(origin).host}</u>
					{address != null && (
						<>
							{' '}
							for <span title={address}>{shortAddress(address)}</span>
						</>
					)}
				</span>
			</div>
		</div>
	);
}

function truncate(value: string, length = 24) {
	return value.length > length ? `${value.slice(0, length)}…` : value;
}

function shortenAddresses(text: string) {
	return text.replaceAll(/0x[\da-f]{20,}/gu, (address) => shortAddress(address));
}

function networkName(chain: string) {
	const network = chain.replace(/^sui:/u, '');
	return network.charAt(0).toUpperCase() + network.slice(1);
}

/** Exact decimal form of base units, with a sign unless `signed` is false. */
function formatAmount(amount: bigint, decimals: number, signed = true) {
	const absolute = amount < 0n ? -amount : amount;
	const base = 10n ** BigInt(decimals);
	const fraction = (absolute % base).toString().padStart(decimals, '0').replace(/0+$/u, '');
	const sign = signed ? (amount < 0n ? '-' : '+') : '';
	return `${sign}${(absolute / base).toLocaleString('en-US')}${fraction === '' ? '' : `.${fraction}`}`;
}

/** `0x2` for the framework addresses, `0x1234…abcd` for the others. */
function shortAddress(address: string) {
	const compact = address.replace(/^0x0+(?=[\da-f])/u, '0x');
	return compact.length > 14 ? `${address.slice(0, 6)}…${address.slice(-4)}` : compact;
}

function readableMessage(message: Uint8Array) {
	try {
		return new TextDecoder('utf-8', { fatal: true }).decode(message);
	} catch {
		return toBase64(message);
	}
}
