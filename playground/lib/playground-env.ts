import type { sugar } from '@sugarcasino/sdk';
import { GAMES, type StandardGame } from '@sugarcasino/sdk/games';

type SugarConfigOverrides = NonNullable<NonNullable<Parameters<typeof sugar>[0]>['config']>;

/**
 * Raw `NEXT_PUBLIC_*` values. Next.js inlines only literal `process.env` reads, so callers pass
 * them in.
 */
export type PlaygroundEnv = {
	grpcUrl?: string | undefined;
	playSessionPackageId?: string | undefined;
	playSessionOriginalPackageId?: string | undefined;
	playSessionRegistryId?: string | undefined;
	gamePackageIds?: string | undefined;
};

const STANDARD_GAMES = GAMES.filter((game): game is StandardGame => !game.startsWith('pvp-'));

function optional(value: string | undefined) {
	const trimmed = value?.trim() ?? '';
	return trimmed === '' ? undefined : trimmed;
}

/** `coinflip=0x1,limbo=0x2` to package id overrides of standard games. */
function parseGamePackageIds(value: string | undefined) {
	const packageIds: Partial<Record<StandardGame, string>> = {};
	for (const pair of optional(value)?.split(',') ?? []) {
		const [game = '', packageId] = pair.split('=').map((part) => part.trim());
		const standardGame = STANDARD_GAMES.find((candidate) => candidate === game);
		if (standardGame == null || packageId == null || packageId === '') {
			throw new TypeError(
				`NEXT_PUBLIC_SUGAR_GAME_PACKAGE_IDS needs game=packageId pairs for ${STANDARD_GAMES.join(', ')}. Got "${pair}".`,
			);
		}
		packageIds[standardGame] = packageId;
	}
	return packageIds;
}

/**
 * Client settings from the optional playground env vars. Without them the playground keeps the
 * SDK's testnet defaults. The SDK validates the ids themselves when it registers.
 */
export function parsePlaygroundEnv(env: PlaygroundEnv): {
	grpcUrl: string | undefined;
	config: SugarConfigOverrides;
} {
	const playSession = optional(env.playSessionPackageId);
	const playSessionOriginal = optional(env.playSessionOriginalPackageId);
	const playSessionRegistry = optional(env.playSessionRegistryId);
	return {
		grpcUrl: optional(env.grpcUrl),
		config: {
			packageIds: {
				...parseGamePackageIds(env.gamePackageIds),
				...(playSession == null ? {} : { playSession }),
				...(playSessionOriginal == null ? {} : { playSessionOriginal }),
			},
			objectIds: playSessionRegistry == null ? {} : { playSessionRegistry },
		},
	};
}
