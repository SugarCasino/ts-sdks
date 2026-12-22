// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { afterEach, describe, expect, it, vi } from 'vitest';
import { assertHostedApprovalSupport, resolveWebOrigin } from '../../src/wallet/origin.js';

afterEach(() => {
	vi.unstubAllEnvs();
});

describe('MCP frontend origin', () => {
	it('limits hosted approvals to games and preserves custom approval sites', () => {
		expect(() => {
			assertHostedApprovalSupport('mainnet');
		}).toThrow(
			/^The hosted approval site supports game and play session transactions only\. Use "build" or "dry-run" mode/u,
		);
		expect(() => {
			assertHostedApprovalSupport('testnet');
		}).toThrow(/supports game and play session transactions only/u);
		vi.stubEnv('SUGAR_MCP_BRIDGE_WEB_URL', 'https://mcp.sugar.win/approval');
		expect(() => {
			assertHostedApprovalSupport('testnet');
		}).toThrow(/supports game and play session transactions only/u);
		vi.stubEnv('SUGAR_MCP_BRIDGE_WEB_URL', 'https://wallet.example.test');
		expect(() => {
			assertHostedApprovalSupport('testnet');
		}).not.toThrow();
	});

	it.each(['http://mcp.sugar.win', 'https://mcp.sugar.win.', 'https://MCP.testnet.sugar.win:8443'])(
		'treats %s as the hosted approval site',
		(webUrl) => {
			vi.stubEnv('SUGAR_MCP_BRIDGE_WEB_URL', webUrl);
			expect(() => {
				assertHostedApprovalSupport('mainnet');
			}).toThrow(/supports game and play session transactions only/u);
		},
	);

	it('treats an empty SUGAR_MCP_BRIDGE_WEB_URL as unset', () => {
		vi.stubEnv('SUGAR_MCP_BRIDGE_WEB_URL', '');
		expect(resolveWebOrigin({ network: 'testnet' })).toBe('https://mcp.testnet.sugar.win');
	});
	it('uses the hosted origin for each supported network by default', () => {
		expect(resolveWebOrigin({ network: 'mainnet' })).toBe('https://mcp.sugar.win');
		expect(resolveWebOrigin({ network: 'testnet' })).toBe('https://mcp.testnet.sugar.win');
	});

	it('uses SUGAR_MCP_BRIDGE_WEB_URL when it is set', () => {
		vi.stubEnv('SUGAR_MCP_BRIDGE_WEB_URL', 'http://localhost:5173');
		expect(resolveWebOrigin({ network: 'mainnet' })).toBe('http://localhost:5173');
		expect(resolveWebOrigin({ network: 'testnet' })).toBe('http://localhost:5173');
	});

	it.each([
		'https://wallet.example.test',
		'https://wallet.example.test/',
		'https://wallet.example.test:443/approval',
	])('uses the browser origin for %s', (webUrl) => {
		expect(resolveWebOrigin({ network: 'testnet', webUrl })).toBe('https://wallet.example.test');
	});

	it.each(['file:///approval', 'https://user:pass@wallet.example.test'])(
		'rejects unsupported wallet URL %s',
		(webUrl) => {
			expect(() => resolveWebOrigin({ network: 'testnet', webUrl })).toThrow(TypeError);
		},
	);

	it('prefers an explicit web URL over env and network defaults', () => {
		vi.stubEnv('SUGAR_MCP_BRIDGE_WEB_URL', 'http://localhost:5173');
		expect(resolveWebOrigin({ network: 'mainnet', webUrl: 'http://localhost:4173' })).toBe(
			'http://localhost:4173',
		);
	});
});
