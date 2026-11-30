// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { expect, test } from 'vitest';
import { resolveSoccerTeamKit } from '../../../src/helpers/kits/soccer-team-kit.js';

test('reuses resolved GLOBAL kits with either side’s colors', () => {
	const home = resolveSoccerTeamKit('GLOBAL');
	const away = resolveSoccerTeamKit('GLOBAL', 'away');

	expect(home.code).toBe('GLOBAL');
	expect(resolveSoccerTeamKit(home)).toEqual(home);
	expect(resolveSoccerTeamKit(away)).toEqual(away);
	expect(resolveSoccerTeamKit(home, 'away')).toEqual(away);
});

test('still validates custom codes, colors and patterns when resolving kit objects', () => {
	const globalKit = resolveSoccerTeamKit('GLOBAL');
	const fallback = resolveSoccerTeamKit('US');
	const customKit = { ...globalKit, code: 'AB12' };

	expect(resolveSoccerTeamKit(customKit)).toEqual(customKit);
	expect(resolveSoccerTeamKit({ ...customKit, code: 'ABC12' })).toEqual(fallback);
	expect(resolveSoccerTeamKit({ ...globalKit, primary: 'invalid' })).toEqual(fallback);
	expect(resolveSoccerTeamKit({ ...globalKit, pattern: 'invalid' })).toEqual(fallback);
});
