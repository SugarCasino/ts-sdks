// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { deriveSigner } from '../src/key.js';

describe('deriveSigner', () => {
	it('derives the same address for the same PRF output', async () => {
		const signer = await deriveSigner(new Uint8Array(32).fill(1));

		// Pinned: a different address means every existing wallet is lost.
		expect(signer.toSuiAddress()).toBe(
			'0xe36b56ef215521c6f27e8b6fcfe932249d143d4dba81d901214f980be0dfa843',
		);
	});
});
