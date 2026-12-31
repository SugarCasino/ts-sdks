import type { Signer } from '@mysten/sui/cryptography';
import { formatAddress, parseToUnits } from '@mysten/sui/utils';
import { RANGE_POINT_LIMIT } from '@sugarcasino/sdk/utils';
import type {
	PvPCoinflipForms,
	SharedFields,
	StakeRangeSummary,
	StandardForms,
} from '@/lib/sugar-types';
import { DECIMAL_AMOUNT_PATTERN } from '@/lib/validation';

const DEFAULT_SHARED_FIELDS: SharedFields = {
	stake: '1',
};

const DEFAULT_STANDARD_SHARED_FIELDS = {
	...DEFAULT_SHARED_FIELDS,
	betCount: '',
};

export const DEFAULT_STANDARD_FORMS: StandardForms = {
	coinflip: {
		...DEFAULT_STANDARD_SHARED_FIELDS,
		side: 'heads',
	},
	keno: {
		...DEFAULT_STANDARD_SHARED_FIELDS,
		configId: '',
		picks: ['1', '2', '3', '4', '5'],
	},
	limbo: {
		...DEFAULT_STANDARD_SHARED_FIELDS,
		targetMultiplier: '2.5',
		scale: '',
	},
	plinko: {
		...DEFAULT_STANDARD_SHARED_FIELDS,
		configId: '',
	},
	range: {
		...DEFAULT_STANDARD_SHARED_FIELDS,
		leftPoint: '25',
		rightPoint: '75',
		outOfRange: false,
		scale: '',
	},
	soccer: {
		...DEFAULT_STANDARD_SHARED_FIELDS,
		configId: '',
		countryId: '',
		shotZoneId: '',
	},
	wheel: {
		...DEFAULT_STANDARD_SHARED_FIELDS,
		configId: '',
	},
};

export const DEFAULT_PVP_FORMS: PvPCoinflipForms = {
	create: {
		...DEFAULT_SHARED_FIELDS,
		side: 'tails',
		isPrivate: false,
	},
	join: {
		gameId: '',
	},
	cancel: {
		gameId: '',
	},
};

export function parseOptionalNumber(value?: string) {
	const trimmed = value?.trim().replace(',', '.') ?? '';
	return trimmed ? Number(trimmed) : undefined;
}

/** A form number that must be filled in: `Number('')` would send 0. */
export function parseRequiredNumber({ value, label }: { value: string; label: string }) {
	const number = parseOptionalNumber(value);
	if (number == null) {
		throw new TypeError(`${label} is required.`);
	}
	return number;
}

export function resolveGameScale(scale: number | undefined, fallback: number) {
	return scale != null && Number.isFinite(scale) && scale > 0 ? scale : fallback;
}

export function getRangePointMax(scale: number) {
	return RANGE_POINT_LIMIT / scale;
}

export function toAtomicAmount(value: string | undefined, decimals: number, label = 'Stake') {
	const trimmed = value?.trim().replace(',', '.') ?? '';
	if (!trimmed) {
		throw new TypeError(`${label} is required.`);
	}

	if (!DECIMAL_AMOUNT_PATTERN.test(trimmed)) {
		throw new TypeError(`${label} must be a positive number.`);
	}

	try {
		return parseToUnits(trimmed, decimals);
	} catch (error) {
		if (error instanceof Error && error.message.startsWith('Too many decimal')) {
			throw new RangeError(`${label} supports up to ${decimals} decimal places for this coin.`, {
				cause: error,
			});
		}
		throw error;
	}
}

export function clampStakeValue(stake: string, range: StakeRangeSummary, decimals: number) {
	let atomicStake: bigint;
	try {
		atomicStake = toAtomicAmount(stake, decimals);
	} catch {
		// Keep invalid input visible so the transaction parser can explain the error.
		return stake;
	}

	if (atomicStake < toAtomicAmount(range.min, decimals)) {
		return range.min;
	}
	if (range.kind !== 'minimum' && atomicStake > toAtomicAmount(range.max, decimals)) {
		return range.max;
	}
	return stake;
}

export function formatAtomicAmount(value: bigint, decimals: number) {
	const divisor = BigInt(10) ** BigInt(decimals);
	const whole = value / divisor;
	const fraction = value % divisor;

	if (fraction === BigInt(0)) {
		return whole.toString();
	}

	const trimmedFraction = fraction.toString().padStart(decimals, '0').replace(/0+$/u, '');

	return `${whole.toString()}.${trimmedFraction}`;
}

export function compactAddress(value?: string) {
	if (value == null || value === '') {
		return 'N/A';
	}

	return formatAddress(value);
}

/** The digest of an executed transaction; throws with the reason when it failed. */
export function getDigest(execution: Awaited<ReturnType<Signer['signAndExecuteTransaction']>>) {
	if (execution.$kind === 'FailedTransaction') {
		throw new Error(
			`Transaction execution failed: ${execution.FailedTransaction.status.error?.message ?? 'No details provided.'}`,
		);
	}
	return execution.Transaction.digest;
}
