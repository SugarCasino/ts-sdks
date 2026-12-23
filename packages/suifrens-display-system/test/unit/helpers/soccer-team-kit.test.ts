// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { resolveSoccerTeamKit } from '../../../src/helpers/kits/soccer-team-kit.js';

describe('Soccer team kit resolution', () => {
	it('reuses resolved GLOBAL kits with either side’s colors', () => {
		const home = resolveSoccerTeamKit({ team: 'GLOBAL' });
		const away = resolveSoccerTeamKit({ team: 'GLOBAL', side: 'away' });

		expect(home.code).toBe('GLOBAL');
		expect(resolveSoccerTeamKit({ team: home })).toEqual(home);
		expect(resolveSoccerTeamKit({ team: away })).toEqual(away);
		expect(resolveSoccerTeamKit({ team: home, side: 'away' })).toEqual(away);
	});

	it('still validates custom codes, colors and patterns when resolving kit objects', () => {
		const globalKit = resolveSoccerTeamKit({ team: 'GLOBAL' });
		const fallback = resolveSoccerTeamKit({ team: 'US' });
		const customKit = { ...globalKit, code: 'AB12' };

		expect(resolveSoccerTeamKit({ team: customKit })).toEqual(customKit);
		expect(resolveSoccerTeamKit({ team: { ...customKit, code: 'ABC12' } })).toEqual(fallback);
		expect(resolveSoccerTeamKit({ team: { ...globalKit, primary: 'invalid' } })).toEqual(fallback);
		expect(resolveSoccerTeamKit({ team: { ...globalKit, pattern: 'invalid' } })).toEqual(fallback);
	});
});
