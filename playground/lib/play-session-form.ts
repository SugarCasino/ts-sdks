import { SUI_DECIMALS } from '@mysten/sui/utils';
import { SUGAR_COINS, type SugarClient } from '@sugarcasino/sdk';
import type {
	OpenPlaySessionOptions,
	PlaySessionAllowance,
	PlaySessionCoinOptions,
} from '@sugarcasino/sdk/games';
import { toAtomicAmount } from '@/lib/sugar-app';
import type { SupportedCoinKey } from '@/lib/sugar-types';
import { NON_NEGATIVE_INTEGER_PATTERN } from '@/lib/validation';

export type PlaySessionCoinForm = { enabled: boolean; stakeLimit: string; deposit: string };

export type PlaySessionForm = {
	coins: Record<SupportedCoinKey, PlaySessionCoinForm>;
	expiresInMinutes: string;
	gasFloat: string;
	/** `key=value` pairs separated by commas, pinned to every bet of the session. */
	metadata: string;
};

export const DEFAULT_PLAY_SESSION_FORM: PlaySessionForm = {
	coins: {
		sui: { enabled: true, stakeLimit: '', deposit: '' },
		usdc: { enabled: true, stakeLimit: '', deposit: '' },
	},
	expiresInMinutes: '60',
	gasFloat: '0.1',
	metadata: '',
};

function toOptionalAtomicAmount({
	value,
	decimals,
	label,
}: {
	value: string;
	decimals: number;
	label: string;
}) {
	return value.trim() === '' ? undefined : toAtomicAmount(value, decimals, label);
}

function parseMetadata(value: string): Record<string, string> | undefined {
	const pairs = value
		.split(',')
		.map((pair) => pair.trim())
		.filter((pair) => pair !== '');
	if (pairs.length === 0) {
		return undefined;
	}
	return Object.fromEntries(
		pairs.map((pair) => {
			const separator = pair.indexOf('=');
			const key = separator === -1 ? '' : pair.slice(0, separator).trim();
			if (key === '') {
				throw new TypeError(`Metadata "${pair}" must be written key=value.`);
			}
			return [key, pair.slice(separator + 1).trim()];
		}),
	);
}

/**
 * Options of `client.sugar.tx.playSession.open` from the session form. An empty deposit leaves the
 * SDK default: every coin object of that coin moves to the address balance, which session stakes
 * draw from.
 */
export function buildOpenPlaySessionOptions({
	client,
	form,
	nowMs,
}: {
	client: { sugar: SugarClient };
	form: PlaySessionForm;
	nowMs: number;
}): Omit<OpenPlaySessionOptions, 'owner' | 'session' | 'revoke'> {
	const config = client.sugar.getConfig().coins;
	const coins: Array<PlaySessionCoinOptions> = SUGAR_COINS.filter(
		(coin) => form.coins[coin].enabled,
	).map((coin) => {
		const { coinType, decimals } = config[coin];
		const fields = form.coins[coin];
		return {
			coinType,
			stakeLimit: toOptionalAtomicAmount({
				value: fields.stakeLimit,
				decimals,
				label: 'Stake limit',
			}),
			deposit: toOptionalAtomicAmount({
				value: fields.deposit,
				decimals,
				label: 'Address balance',
			}),
		};
	});
	if (coins.length === 0) {
		throw new TypeError('Choose at least one coin for the session.');
	}
	const expiresInMinutes = form.expiresInMinutes.trim();
	if (
		expiresInMinutes !== '' &&
		(!NON_NEGATIVE_INTEGER_PATTERN.test(expiresInMinutes) || Number(expiresInMinutes) < 1)
	) {
		throw new TypeError('Duration must be a whole number of minutes, at least 1.');
	}
	return {
		coins,
		expiresAtMs: expiresInMinutes === '' ? undefined : nowMs + Number(expiresInMinutes) * 60_000,
		gasFloat: toOptionalAtomicAmount({
			value: form.gasFloat,
			decimals: SUI_DECIMALS,
			label: 'Gas float',
		}),
		metadata: parseMetadata(form.metadata),
	};
}

function codeFields(fields: Array<string | null>): string {
	return fields.filter((field) => field != null).join(', ');
}

/** SDK code of the session flow for the "View code" dialog, with the form's current settings. */
export function buildPlaySessionCode({
	client,
	form,
	owner,
}: {
	client: { sugar: SugarClient };
	form: PlaySessionForm;
	owner: string | null;
}): string {
	let options: ReturnType<typeof buildOpenPlaySessionOptions> | null = null;
	try {
		options = buildOpenPlaySessionOptions({ client, form, nowMs: 0 });
	} catch {
		// An invalid form still shows the flow, without its settings.
	}
	const coins = (options?.coins ?? []).map(
		({ coinType, stakeLimit, deposit }) =>
			`    { ${codeFields([
				`coinType: '${coinType}'`,
				stakeLimit == null ? null : `stakeLimit: ${stakeLimit}n`,
				deposit == null ? null : `deposit: ${deposit}n`,
			])} },`,
	);
	const minutes = form.expiresInMinutes.trim();
	const settings = [
		minutes === '' ? null : `  expiresAtMs: Date.now() + ${minutes} * 60_000,`,
		options?.gasFloat == null ? null : `  gasFloat: ${options.gasFloat}n,`,
		options?.metadata == null ? null : `  metadata: ${JSON.stringify(options.metadata)},`,
	].filter((line) => line != null);
	const ownerLine = `const owner = '${owner ?? '<wallet address>'}';`;

	return `import { WebCryptoSigner } from '@mysten/webcrypto-signer';
import { createStore, set } from 'idb-keyval';

${ownerLine}

// A session key that cannot be exported, kept in IndexedDB.
const sessionKey = await WebCryptoSigner.generate({ extractable: false });
const session = sessionKey.toSuiAddress();
await set(session, sessionKey.export(), createStore('session-keys', 'keys'));

// Expired sessions are deleted; other devices keep theirs, paused or not.
const revoke = (await client.sugar.getPlaySessionAllowances({ owner })).filter(
  (allowance) => allowance.status === 'expired',
);

// The wallet signs once: one allowance per coin is issued to the session key.
const openTx = client.sugar.tx.playSession.open({
  owner,
  session,
  coins: [
${coins.join('\n')}
  ],
${[...settings, '  revoke,'].join('\n')}
});
const { digest } = await dAppKit.signAndExecuteTransaction({ transaction: openTx });
await client.waitForTransaction({ digest });
// Also after a reload: the session is found from the owner and the session key.
const opened = await client.sugar.getPlaySession({ owner, session });

// Bets are signed by the session key, without a wallet prompt.
const betTx = client.sugar.tx.createGameBet({
  game: 'coinflip',
  owner,
  coinType: opened.allowances[0].coinType,
  stake: 1_000_000_000n,
  side: 'heads',
  session: { address: session, ...opened },
});
await sessionKey.signAndExecuteTransaction({ transaction: betTx, client });

// Pause: the session key stops its allowances, without a wallet prompt.
const pauseTx = client.sugar.tx.playSession.end({
  session,
  termsId: opened.termsId,
  allowances: opened.allowances,
});
await sessionKey.signAndExecuteTransaction({ transaction: pauseTx, client });

// Resume: the wallet gives the same session key its allowances back.
const resumeTx = client.sugar.tx.playSession.resume({
  owner,
  termsId: opened.termsId,
  allowances: opened.allowances,
});
await dAppKit.signAndExecuteTransaction({ transaction: resumeTx });

// Close: the wallet deletes the allowances, then the session key sends its SUI back.
const closeTx = client.sugar.tx.playSession.revoke({ owner, allowances: opened.allowances });
await dAppKit.signAndExecuteTransaction({ transaction: closeTx });
const refundTx = client.sugar.tx.playSession.end({
  session,
  termsId: opened.termsId,
  allowances: [],
  refund: { owner },
});
await sessionKey.signAndExecuteTransaction({ transaction: refundTx, client });`;
}

/** Whether an allowance can no longer be spent nor resumed. */
function isExpired(allowance: PlaySessionAllowance, nowMs: number): boolean {
	return (allowance.expiresAtMs ?? Infinity) <= nowMs;
}

/**
 * Allowances an opening deletes: expired ones. Live and paused sessions of other devices stay: this
 * browser opens only once its own session is closed.
 */
export function allowancesToRevoke({
	allowances,
	nowMs,
}: {
	allowances: Array<PlaySessionAllowance>;
	nowMs: number;
}): Array<PlaySessionAllowance> {
	return allowances.filter((allowance) => isExpired(allowance, nowMs));
}

export type OtherPlaySession = {
	/** Digest of the opening, shared by the session's allowances. */
	openingDigest: string;
	name: string;
	expiresAtMs: number | null;
	paused: boolean;
	allowances: Array<PlaySessionAllowance>;
};

/** Live and paused sessions of the owner other than the one opened by `current`, one per opening. */
export function otherLiveSessions({
	allowances,
	current,
	nowMs,
}: {
	allowances: Array<PlaySessionAllowance>;
	/** Opening digest of this browser's session. */
	current: string | null;
	nowMs: number;
}): Array<OtherPlaySession> {
	const sessions = new Map<string, OtherPlaySession>();
	for (const allowance of allowances) {
		const { openingDigest } = allowance;
		if (openingDigest === current || isExpired(allowance, nowMs)) {
			continue;
		}
		const session = sessions.get(openingDigest) ?? {
			openingDigest,
			name: allowance.name,
			expiresAtMs: allowance.expiresAtMs,
			paused: true,
			allowances: [],
		};
		session.paused &&= allowance.spender == null;
		session.allowances.push(allowance);
		sessions.set(openingDigest, session);
	}
	return [...sessions.values()];
}
