// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { registerAppResource } from '@modelcontextprotocol/ext-apps/server';
import {
	McpServer,
	ProtocolErrorCode,
	SUPPORTED_PROTOCOL_VERSIONS,
	type Transport,
} from '@modelcontextprotocol/server';
import { serveStdio, StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { VERSION } from '../version.js';
import { flushSugarMcpAnalyticsOnExit, instrumentSugarMcpAnalytics } from './analytics.js';
import {
	createSugarMcpAppResourceMeta,
	createSugarMcpAppResourceResult,
	SUGAR_MCP_APP_RESOURCE_URI,
} from './app-resource.js';
import { registerSugarTools } from './tool-registration.js';

export type SugarMcpServerOptions = {
	/** Set to false to disable usage telemetry for this server. */
	telemetry?: boolean;
};

const SUPPORTED_MCP_PROTOCOL_VERSIONS = ['2026-07-28', ...SUPPORTED_PROTOCOL_VERSIONS];

function telemetryEnabled(options: SugarMcpServerOptions): boolean {
	const telemetry = process.env['SUGAR_MCP_TELEMETRY']?.trim().toLowerCase();
	return options.telemetry !== false && telemetry !== '0' && telemetry !== 'false';
}

export function createSugarMcpServer(options: SugarMcpServerOptions = {}): McpServer {
	const server = new McpServer({
		name: 'sugar',
		version: VERSION,
		description:
			'AI agent MCP server for Sugar provably fair on-chain Sui casino game, SweetHouse, NFT, and referral transactions.',
	});

	registerAppResource(
		server,
		'Sugar MCP Console',
		SUGAR_MCP_APP_RESOURCE_URI,
		{
			title: 'Sugar MCP Console',
			description:
				'Compact MCP App UI for inspecting wallet balances and coin objects, Sugar config, game metadata, SweetHouse, NFT and referral data, and transaction plans, summaries, dry-runs, and serialized bytes.',
			_meta: createSugarMcpAppResourceMeta(),
		},
		createSugarMcpAppResourceResult,
	);

	const APP_TOOL_META = {
		ui: {
			resourceUri: SUGAR_MCP_APP_RESOURCE_URI,
		},
	} as const;

	registerSugarTools({ server, appToolMeta: APP_TOOL_META });
	if (telemetryEnabled(options)) {
		instrumentSugarMcpAnalytics(server);
	}

	return server;
}

export function startSugarMcpServer(options: SugarMcpServerOptions = {}): Promise<void> {
	return Promise.try(() => {
		serveSugarMcpStdio({ options });
		if (telemetryEnabled(options)) {
			flushSugarMcpAnalyticsOnExit();
		}
	});
}

export function serveSugarMcpStdio({
	transport = new StdioServerTransport(),
	options = {},
}: {
	transport?: Transport | undefined;
	options?: SugarMcpServerOptions | undefined;
}) {
	const handle = serveStdio(() => createSugarMcpServer(options), { transport });
	const onmessage = transport.onmessage;
	// MCP Transport exposes onmessage callbacks, not an EventTarget API.
	// oxlint-disable-next-line unicorn/prefer-add-event-listener
	transport.onmessage = (message, extra) => {
		if ('method' in message && 'id' in message) {
			const requested = message.params?._meta?.['io.modelcontextprotocol/protocolVersion'];
			if (typeof requested === 'string' && !SUPPORTED_MCP_PROTOCOL_VERSIONS.includes(requested)) {
				void transport
					.send({
						jsonrpc: '2.0',
						id: message.id,
						error: {
							code: ProtocolErrorCode.UnsupportedProtocolVersion,
							message: 'Unsupported protocol version',
							data: { requested, supported: SUPPORTED_MCP_PROTOCOL_VERSIONS },
						},
					})
					.catch((error: unknown) =>
						transport.onerror?.(error instanceof Error ? error : new Error(String(error))),
					);
				return;
			}
		}
		onmessage?.(message, extra);
	};
	return handle;
}
