// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it, vi } from 'vitest';
import {
	PasskeyCancelledError,
	PasskeyWalletError,
	PasskeyWalletMismatchError,
} from '../src/errors.js';

describe('errors', () => {
	it('names each error after its class', () => {
		const error = new PasskeyCancelledError('Closed', { cause: 'cause' });

		expect(error.name).toBe('PasskeyCancelledError');
		expect(error.cause).toBe('cause');
		expect(String(error)).toBe('PasskeyCancelledError: Closed');
	});

	it('matches errors thrown by another copy of the package', async () => {
		vi.resetModules();
		const copy = await import('../src/errors.js');
		const error = new copy.PasskeyCancelledError('Closed');

		expect(copy.PasskeyCancelledError).not.toBe(PasskeyCancelledError);
		expect(error).toBeInstanceOf(PasskeyCancelledError);
		expect(error).toBeInstanceOf(PasskeyWalletError);
		expect(error).toBeInstanceOf(Error);
		expect(error).not.toBeInstanceOf(PasskeyWalletMismatchError);
	});

	it('does not match other errors', () => {
		const error = Object.assign(new Error('Closed'), { name: 'PasskeyCancelledError' });

		expect(error).not.toBeInstanceOf(PasskeyCancelledError);
		expect(error).not.toBeInstanceOf(PasskeyWalletError);
		expect(new PasskeyWalletError('Wallet')).not.toBeInstanceOf(PasskeyCancelledError);
	});
});
