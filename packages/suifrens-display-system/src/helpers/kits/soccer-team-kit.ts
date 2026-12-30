// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { HEX_COLOR_PATTERN, TEAM_CODE_PATTERN } from '../../constants/patterns.js';
import { SOCCER_TEAM_KITS } from '../../constants/soccer-team-kit.js';
import { SOCCER_TEAM_PATTERNS, SOCCER_TEAM_SIDES } from '../../constants/soccer-team-options.js';
import type { SoccerTeamCountryCode } from '../../types/soccer-country.type.js';
import type { SoccerTeamKit, SoccerTeamSide } from '../../types/soccer-kit.type.js';

type SoccerTeamSelection = { team?: unknown; side?: unknown };

function isSoccerCountryCode(value: string): value is SoccerTeamCountryCode {
	return Object.hasOwn(SOCCER_TEAM_KITS, value);
}

function isSoccerTeamKit(value: unknown): value is SoccerTeamKit {
	if (
		value == null ||
		typeof value !== 'object' ||
		!('code' in value) ||
		!('primary' in value) ||
		!('secondary' in value) ||
		!('accent' in value) ||
		!('pattern' in value)
	) {
		return false;
	}

	return (
		typeof value.code === 'string' &&
		(value.code === SOCCER_TEAM_KITS.GLOBAL.code || TEAM_CODE_PATTERN.test(value.code)) &&
		[value.primary, value.secondary, value.accent].every(
			(color) => typeof color === 'string' && HEX_COLOR_PATTERN.test(color),
		) &&
		SOCCER_TEAM_PATTERNS.some((pattern) => pattern === value.pattern)
	);
}

export function resolveSoccerCountryCode(country?: unknown): SoccerTeamCountryCode {
	const normalized = typeof country === 'string' ? country.trim().toUpperCase() : 'US';
	return isSoccerCountryCode(normalized) ? normalized : 'US';
}

function resolveSoccerTeamSide(side?: unknown): SoccerTeamSide {
	return SOCCER_TEAM_SIDES.find((candidate) => candidate === side) ?? 'home';
}

export function resolveSoccerTeamKit({ team, side }: SoccerTeamSelection): SoccerTeamKit {
	const kit = isSoccerTeamKit(team) ? team : SOCCER_TEAM_KITS[resolveSoccerCountryCode(team)];
	const away = resolveSoccerTeamSide(side) === 'away';
	return {
		code: kit.code,
		primary: away ? kit.secondary : kit.primary,
		secondary: away ? kit.primary : kit.secondary,
		accent: kit.accent,
		pattern: kit.pattern,
	};
}
