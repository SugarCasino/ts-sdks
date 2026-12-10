// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { openPlaySessionInputSchema } from '../../../src/tools/schemas/play-session.js';

describe('open_play_session input schema', () => {
	// Audit H3: play_session refuses an allowance expiring more than 30 days ahead.
	it('accepts at most 30 days', () => {
		const coins = [{ stakeLimit: 1 }];

		expect(openPlaySessionInputSchema.parse({ coins, durationHours: 720 }).durationHours).toBe(720);
		expect(openPlaySessionInputSchema.safeParse({ coins, durationHours: 721 }).success).toBe(false);
	});
});
