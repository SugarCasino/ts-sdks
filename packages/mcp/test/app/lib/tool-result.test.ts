// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import {
	getToolResultPayload,
	toolResultErrors,
	toolResultStatus,
} from '../../../src/app/src/lib/tool-result.js';

describe('getToolResultPayload', () => {
	it('uses direct structured content', () => {
		expect(
			getToolResultPayload({ content: [], structuredContent: { network: 'testnet' } }),
		).toEqual({
			network: 'testnet',
		});
	});

	it('parses JSON text content', () => {
		expect(
			getToolResultPayload({ content: [{ type: 'text', text: '{"network":"testnet"}' }] }),
		).toEqual({ network: 'testnet' });
	});
});

describe('toolResultErrors', () => {
	it('keeps non-empty text content', () => {
		expect(
			toolResultErrors({
				content: [
					{ type: 'text', text: 'Missing owner.' },
					{ type: 'text', text: '' },
				],
			}),
		).toEqual(['Missing owner.']);
	});
});

describe('toolResultStatus', () => {
	it.each([
		[{ mode: 'dry-run', execution: { status: 'pending' } }, 'dry-run'],
		[{ execution: { status: 'pending' } }, 'pending'],
		[{}, 'read'],
	])('derives the status from %j', (payload, status) => {
		expect(toolResultStatus(payload)).toBe(status);
	});
});
