// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { stringifyJson } from '../../src/utils/json.js';

describe('stringifyJson', () => {
	it('serializes bigint values as strings with a two-space indent', () => {
		expect(stringifyJson({ amount: 1n })).toBe('{\n  "amount": "1"\n}');
	});
});
