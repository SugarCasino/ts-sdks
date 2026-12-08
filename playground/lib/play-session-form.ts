import { normalizeStructTag, SUI_DECIMALS, SUI_TYPE_ARG } from '@mysten/sui/utils';
import { SUGAR_COINS, type SugarClient } from '@sugarcasino/sdk';
import type { OpenPlaySessionOptions, PlaySessionCoinOptions } from '@sugarcasino/sdk/games';
import { toAtomicAmount } from '@/lib/sugar-app';
import type { SupportedCoinKey } from '@/lib/sugar-types';
import { NON_NEGATIVE_INTEGER_PATTERN } from '@/lib/validation';

const NATIVE_SUI = normalizeStructTag(SUI_TYPE_ARG);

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

function toOptionalAtomicAmount(value: string, decimals: number, label: string) {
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
 * Options of `client.sugar.tx.playSession.open` from the session form. `balances` holds the owner's
 * total per coin type: an empty deposit moves the whole balance of that coin to the address
 * balance, which session stakes draw from.
 */
export function buildOpenPlaySessionOptions(
	client: { sugar: SugarClient },
	form: PlaySessionForm,
	balances: Partial<Record<SupportedCoinKey, bigint>>,
	nowMs: number,
): Omit<OpenPlaySessionOptions, 'owner' | 'session' | 'revoke'> {
	const config = client.sugar.getConfig().coins;
	const coins: Array<PlaySessionCoinOptions> = SUGAR_COINS.filter(
		(coin) => form.coins[coin].enabled,
	).map((coin) => {
		const { coinType, decimals } = config[coin];
		const fields = form.coins[coin];
		// Never move native SUI by default: the wallet pays gas with it.
		const total = normalizeStructTag(coinType) === NATIVE_SUI ? 0n : (balances[coin] ?? 0n);
		return {
			coinType,
			stakeLimit: toOptionalAtomicAmount(fields.stakeLimit, decimals, 'Stake limit'),
			deposit:
				toOptionalAtomicAmount(fields.deposit, decimals, 'Address balance') ??
				(total > 0n ? total : undefined),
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
		gasFloat: toOptionalAtomicAmount(form.gasFloat, SUI_DECIMALS, 'Gas float'),
		metadata: parseMetadata(form.metadata),
	};
}
