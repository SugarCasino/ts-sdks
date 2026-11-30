// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { homedir } from 'node:os';
import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod/v4';
import { networkProperty, redactSugarMcpEvent } from '../../src/server/analytics.js';
import { serveSugarMcpStdio } from '../../src/server/mcp-server.js';
import { analyticsFetch } from '../system-mocks.js';

const sentBatchSchema = z.object({
	batch: z.array(z.object({ event: z.string(), properties: z.record(z.string(), z.unknown()) })),
});

function sentEvents() {
	return analyticsFetch.mock.calls.flatMap(([url, { body }]) => {
		expect(url.startsWith('https://eu.i.posthog.com/')).toBe(true);
		return sentBatchSchema.parse(JSON.parse(String(body))).batch;
	});
}

describe('Sugar MCP analytics', () => {
	it.each([
		['legacy', 'legacy'],
		['modern', { pin: '2026-07-28' }],
	] as const)(
		'sends %s tool calls to PostHog without changing tool schemas',
		async (_era, mode) => {
			const client = new Client(
				{ name: 'analytics-test', version: '0.0.0' },
				{ versionNegotiation: { mode } },
			);
			const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
			const handle = serveSugarMcpStdio(serverTransport);
			try {
				await client.connect(clientTransport);
				const { tools } = await client.listTools();
				const injected = tools.flatMap((tool) =>
					Object.keys({ ...tool.inputSchema.properties }).filter((name) =>
						['context', 'llm_model', 'conversation_id'].includes(name),
					),
				);
				expect(injected).toEqual([]);

				const result = await client.callTool({
					name: 'read_config',
					arguments: { network: 'testnet' },
				});
				expect(result.isError).not.toBe(true);

				await vi.waitFor(() => {
					expect(sentEvents()).toContainEqual(
						expect.objectContaining({
							event: '$mcp_tool_call',
							properties: expect.objectContaining({
								$lib: 'posthog-node-mcp',
								$mcp_server_name: 'sugar',
								$mcp_tool_name: 'read_config',
								network: 'testnet',
							}) as unknown,
						}),
					);
				});
			} finally {
				await client.close();
				await handle.close();
			}
		},
	);

	it('tags events with the network their request uses', () => {
		expect(networkProperty('mainnet')).toEqual({ network: 'mainnet' });
		expect(networkProperty(null)).toEqual({ network: 'testnet' });
		expect(networkProperty('devnet')).toBeNull();
		expect(networkProperty(1)).toBeNull();
	});

	it('redacts the wallet bridge state, the home directory and custom RPC URL paths', () => {
		const providerUrl = 'https://rpc.example.com/v1/project-secret';
		const bridgeUrl = 'https://mcp.sugar.win/approval?port=4123&state=0a1b2c3d';
		const { properties } = redactSugarMcpEvent({
			distinct_id: 'ses_test',
			event: '$mcp_tool_call',
			timestamp: new Date(0).toISOString(),
			type: 'capture',
			properties: {
				$mcp_parameters: {
					request: {
						params: { name: 'read_config', arguments: { network: 'testnet', providerUrl } },
					},
				},
				$mcp_response: {
					content: [{ type: 'text', text: `Approve at ${bridgeUrl} using ${providerUrl}` }],
					structuredContent: { providerUrl, approvalUrl: bridgeUrl },
				},
				$exception_list: [
					{ stacktrace: { frames: [{ filename: `file://${homedir()}/.npm/_npx/bin.mjs` }] } },
				],
			},
		});

		expect(properties).toEqual({
			$mcp_parameters: {
				request: {
					params: {
						name: 'read_config',
						arguments: { network: 'testnet', providerUrl: 'https://rpc.example.com' },
					},
				},
			},
			$mcp_response: {
				content: [
					{
						type: 'text',
						text: 'Approve at https://mcp.sugar.win/approval?port=4123&state=[redacted] using https://rpc.example.com',
					},
				],
				structuredContent: {
					providerUrl: 'https://rpc.example.com',
					approvalUrl: 'https://mcp.sugar.win/approval?port=4123&state=[redacted]',
				},
			},
			$exception_list: [{ stacktrace: { frames: [{ filename: 'file://~/.npm/_npx/bin.mjs' }] } }],
		});
	});
});
