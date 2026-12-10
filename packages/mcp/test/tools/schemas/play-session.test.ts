// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { openPlaySessionInputSchema } from '../../../src/tools/schemas/play-session.js';

describe('open_play_session input schema', () => {
	// Audit H3: play_session refuses an allowance expiring more than 90 days ahead; 30 days by default.
	it('defaults to 30 days and accepts at most 90 days', () => {
		const coins = [{ stakeLimit: 1 }];

		expect(openPlaySessionInputSchema.parse({ coins }).durationHours).toBe(720);
		expect(openPlaySessionInputSchema.parse({ coins, durationHours: 2160 }).durationHours).toBe(
			2160,
		);
		expect(openPlaySessionInputSchema.safeParse({ coins, durationHours: 2161 }).success).toBe(
			false,
		);
	});
});
