// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { openPlaySessionInputSchema } from '../../../src/tools/schemas/play-session.js';

describe('open_play_session input schema', () => {
	// Audit H3: play_session refuses an allowance expiring more than a year ahead; 30 days by default.
	it('defaults to 30 days and accepts at most a year', () => {
		const coins = [{ stakeLimit: 1 }];

		expect(openPlaySessionInputSchema.parse({ coins }).durationHours).toBe(720);
		expect(openPlaySessionInputSchema.parse({ coins, durationHours: 8760 }).durationHours).toBe(
			8760,
		);
		expect(openPlaySessionInputSchema.safeParse({ coins, durationHours: 8761 }).success).toBe(
			false,
		);
	});
});
