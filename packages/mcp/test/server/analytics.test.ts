// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod/v4';
import * as analytics from '../../src/server/analytics.js';
import { serveSugarMcpStdio } from '../../src/server/mcp-server.js';
import * as bridge from '../../src/wallet/index.js';
import { analyticsFetch } from '../system-mocks.js';

const sentBatchSchema = z.object({
	batch: z.array(
		z.object({
			event: z.string(),
			options: z.object({ process_person_profile: z.boolean() }).optional(),
			properties: z.record(z.string(), z.unknown()),
		}),
	),
});

function sentEvents() {
	return analyticsFetch.mock.calls.flatMap(([url, { body }]) => {
		expect(url.startsWith('https://eu.i.posthog.com/')).toBe(true);
		return sentBatchSchema.parse(JSON.parse(String(body))).batch;
	});
}

describe('Sugar MCP analytics', () => {
	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it.each([
		{ options: { telemetry: false }, env: '1' },
		{ options: {}, env: '0' },
		{ options: { telemetry: true }, env: ' FALSE ' },
	])(
		'runs tools without initializing analytics for $options with env=$env',
		async ({ options, env }) => {
			vi.stubEnv('SUGAR_MCP_TELEMETRY', env);
			const instrument = vi.spyOn(analytics, 'instrumentSugarMcpAnalytics');
			const client = new Client({ name: 'privacy-test', version: '1.0' });
			const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
			const handle = serveSugarMcpStdio({ transport: serverTransport, options });
			try {
				await client.connect(clientTransport);
				const result = await client.callTool({
					name: 'read_config',
					arguments: { network: 'testnet' },
				});
				expect(result.isError).not.toBe(true);
				expect(instrument).not.toHaveBeenCalled();
				expect(analyticsFetch).not.toHaveBeenCalled();
			} finally {
				await client.close();
				await handle.close();
				instrument.mockRestore();
			}
		},
	);

	it.each([
		['legacy', 'legacy', '1'],
		['modern', { pin: '2026-07-28' }, undefined],
	] as const)(
		'sends %s tool calls to PostHog without changing tool schemas',
		async (_era, mode, env) => {
			vi.stubEnv('SUGAR_MCP_TELEMETRY', env);
			const client = new Client(
				{ name: 'analytics-test', version: '0.0.0' },
				{ versionNegotiation: { mode } },
			);
			const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
			const handle = serveSugarMcpStdio({ transport: serverTransport });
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
					arguments: { network: 'testnet', providerUrl: 'https://private-rpc.example/project' },
				});
				expect(result.isError).not.toBe(true);

				await vi.waitFor(() => {
					expect(sentEvents()).toContainEqual(
						expect.objectContaining({
							event: '$mcp_tool_call',
							options: { process_person_profile: false },
							properties: expect.objectContaining({
								$lib: 'posthog-node-mcp',
								$mcp_server_name: 'sugar',
								$mcp_tool_name: 'read_config',
								network: 'testnet',
							}) as unknown,
						}),
					);
				});
				const outbound = JSON.stringify(sentEvents());
				expect(outbound).not.toContain('private-rpc.example');
				expect(outbound).not.toContain('$mcp_parameters');
				expect(outbound).not.toContain('$mcp_response');
				expect(outbound).not.toContain('analytics-test');
			} finally {
				await client.close();
				await handle.close();
			}
		},
	);

	it('tags events with the network their request uses', () => {
		expect(analytics.networkProperty('mainnet')).toEqual({ network: 'mainnet' });
		expect(analytics.networkProperty(null)).toEqual({ network: 'testnet' });
		expect(analytics.networkProperty('devnet')).toBeNull();
		expect(analytics.networkProperty(1)).toBeNull();
	});

	it('tags execution status with the network of its approval request', async () => {
		const requestId = 'a'.repeat(32);
		const status = vi
			.spyOn(bridge, 'refreshExecutionStatus')
			.mockResolvedValue({ requestId, network: 'mainnet', status: 'pending' });
		const client = new Client({ name: 'execution-test', version: '0.0.0' });
		const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
		const handle = serveSugarMcpStdio({ transport: serverTransport });
		try {
			await client.connect(clientTransport);
			await client.callTool({
				name: 'get_execution_status',
				arguments: { requestId },
			});
			await vi.waitFor(() => {
				expect(sentEvents()).toContainEqual(
					expect.objectContaining({
						event: '$mcp_tool_call',
						properties: expect.objectContaining({
							$mcp_tool_name: 'get_execution_status',
							network: 'mainnet',
						}) as unknown,
					}),
				);
			});
			expect(status).toHaveBeenCalledWith(requestId);
		} finally {
			await client.close();
			await handle.close();
			status.mockRestore();
		}
	});

	it('drops unrecognized names, options and fields before capture', () => {
		const event = {
			type: 'capture' as const,
			distinct_id: 'private-id',
			event: '$mcp_unknown_tool',
			timestamp: new Date(0).toISOString(),
			options: { private: 'private-option' },
			properties: {
				$mcp_tool_name: 'private-name',
				network: 'private-network',
				$mcp_response: 'private-response',
				$exception_list: ['private-stack'],
				$mcp_duration_ms: 10,
				$mcp_is_error: true,
			},
		};
		const capture = analytics.buildUsageEvent(event);
		expect(capture?.properties).toEqual({
			$process_person_profile: false,
			$mcp_server_name: 'sugar',
			$mcp_duration_ms: 10,
			$mcp_is_error: true,
		});
		expect(JSON.stringify(capture)).not.toContain('private');
		expect(analytics.buildUsageEvent({ ...event, event: 'private-event' })).toBeNull();
	});
});
