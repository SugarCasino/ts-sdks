// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { HEX_COLOR_PATTERN, TEAM_CODE_PATTERN } from '../../constants/patterns.js';
import { SOCCER_TEAM_KITS } from '../../constants/soccer-team-kit.js';
import { SOCCER_TEAM_PATTERNS, SOCCER_TEAM_SIDES } from '../../constants/soccer-team-options.js';
import type {
	SoccerTeamCountryCode,
	SoccerTeamKit,
	SoccerTeamSide,
} from '../../types/soccer-kit.type.js';

const DARK_STROKE = '#050916';
const LIGHT_COLOR_LUMA_THRESHOLD = 196;
const RGB_LUMA_WEIGHTS = { red: 0.2126, green: 0.7152, blue: 0.0722 };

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

export function resolveSoccerTeamSide(side?: unknown): SoccerTeamSide {
	return SOCCER_TEAM_SIDES.find((candidate) => candidate === side) ?? 'home';
}

export function resolveSoccerTeamKit(country?: unknown, side?: unknown): SoccerTeamKit {
	const kit = isSoccerTeamKit(country)
		? country
		: SOCCER_TEAM_KITS[resolveSoccerCountryCode(country)];
	const away = resolveSoccerTeamSide(side) === 'away';
	return {
		code: kit.code,
		primary: away ? kit.secondary : kit.primary,
		secondary: away ? kit.primary : kit.secondary,
		accent: kit.accent,
		pattern: kit.pattern,
	};
}

export function isLightHex(value: string): boolean {
	const hex = value.startsWith('#') ? value : `#${value}`;
	if (!HEX_COLOR_PATTERN.test(hex)) {
		return false;
	}
	const red = parseInt(hex.slice(1, 3), 16);
	const green = parseInt(hex.slice(3, 5), 16);
	const blue = parseInt(hex.slice(5, 7), 16);
	const luma =
		red * RGB_LUMA_WEIGHTS.red + green * RGB_LUMA_WEIGHTS.green + blue * RGB_LUMA_WEIGHTS.blue;
	return luma >= LIGHT_COLOR_LUMA_THRESHOLD;
}

export function contrastColor(value: string): '#ffffff' | typeof DARK_STROKE {
	return isLightHex(value) ? DARK_STROKE : '#ffffff';
}
