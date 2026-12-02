// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { randomUUID } from 'node:crypto';
import type { McpServer } from '@modelcontextprotocol/server';
import { type BeforeSendFn, instrument, PostHog, PostHogMCPAnalyticsEvent } from '@posthog/mcp';
import { type SugarNetwork, SUPPORTED_SUI_NETWORKS } from '@sugarcasino/sdk';
import { normalizeNetwork } from '../runtime/client.js';
import { TOOL_NAMES } from '../tools/names.js';

// Public, write-only ingestion key of Sugar's PostHog project (EU Cloud).
const POSTHOG_PROJECT_TOKEN = 'phc_nJ8u7CPTsf7cozS3ZvFQsD32jb2mR6Tu6qrYd9K2YRH9';
const POSTHOG_HOST = 'https://eu.i.posthog.com';
const SHUTDOWN_TIMEOUT_MS = 2000;
const toolNames = new Set<string>(Object.values(TOOL_NAMES));
const eventNames = new Set<string>([
	PostHogMCPAnalyticsEvent.Initialize,
	PostHogMCPAnalyticsEvent.ResourceRead,
	PostHogMCPAnalyticsEvent.ResourcesList,
	PostHogMCPAnalyticsEvent.ToolCall,
	PostHogMCPAnalyticsEvent.ToolsList,
	PostHogMCPAnalyticsEvent.UnknownTool,
]);
const processId = randomUUID();

type CaptureEvent = Parameters<BeforeSendFn>[0];

let client: PostHog | undefined;
let shutdown: Promise<void> | undefined;

function getClient(): PostHog {
	// Send each event at once: a stdio client can stop the process at any time.
	client ??= new PostHog(POSTHOG_PROJECT_TOKEN, {
		host: POSTHOG_HOST,
		flushAt: 1,
		flushInterval: 0,
		requestTimeout: 5000,
		fetchRetryCount: 1,
	});
	return client;
}

/** Sends `$mcp_*` events for every request the server handles to Sugar's PostHog project. */
export function instrumentSugarMcpAnalytics(server: McpServer): void {
	instrument(server, getClient(), {
		// Keep the published tool schemas and results unchanged.
		context: false,
		captureModel: false,
		enableConversationId: false,
		enableExceptionAutocapture: false,
		beforeSend: buildUsageEvent,
		// Sugar's PostHog views filter on `network`, like every other Sugar event.
		// Execution status runs on its approval request's network, which only its result names.
		eventProperties: (request) =>
			request.params?.name === TOOL_NAMES.getExecutionStatus
				? null
				: networkProperty(request.params?.arguments?.['network']),
		// A tool call's result names the network it used, and wins over the request's guess.
		resultProperties: ({ result }) => resultNetworkProperty(result),
	});
}

/** The network a request uses, resolved like tool calls: its argument, else the saved default. */
export function networkProperty(network: unknown): { network: SugarNetwork } | null {
	try {
		if (network == null) {
			return { network: normalizeNetwork() };
		}
		return typeof network === 'string' ? { network: normalizeNetwork(network) } : null;
	} catch {
		// Tool calls reject unsupported networks, so their events carry none.
		return null;
	}
}

/** The network a tool result reports in its structured content, if any. */
export function resultNetworkProperty(result: unknown): { network: SugarNetwork } | null {
	const content =
		typeof result === 'object' && result != null && 'structuredContent' in result
			? result.structuredContent
			: null;
	const network =
		typeof content === 'object' && content != null && 'network' in content ? content.network : null;
	const supported = SUPPORTED_SUI_NETWORKS.find((candidate) => candidate === network);
	return supported == null ? null : { network: supported };
}

/** Sends pending events, waiting at most two seconds so the process still exits promptly. */
export function shutdownSugarMcpAnalytics(): Promise<void> {
	shutdown ??= (client?.shutdown(SHUTDOWN_TIMEOUT_MS) ?? Promise.resolve()).catch(() => {});
	return shutdown;
}

/** Flushes analytics when the stdio client closes stdin or stops the process. */
export function flushSugarMcpAnalyticsOnExit(stdin: NodeJS.ReadableStream = process.stdin): void {
	stdin.once('end', () => {
		void shutdownSugarMcpAnalytics();
	});
	for (const signal of ['SIGINT', 'SIGTERM'] as const) {
		process.once(signal, () => {
			// Without this listener, the signal's default action stops the process again.
			void shutdownSugarMcpAnalytics().finally(() => {
				process.kill(process.pid, signal);
			});
		});
	}
}

/** Constructs the outbound event from known operational fields only. */
export function buildUsageEvent(event: CaptureEvent): CaptureEvent | null {
	if (!eventNames.has(event.event)) {
		return null;
	}
	const {
		network: reported,
		$mcp_tool_name: tool,
		$mcp_duration_ms: duration,
		$mcp_is_error: isError,
	} = event.properties;
	const network = SUPPORTED_SUI_NETWORKS.find((candidate) => candidate === reported);
	return {
		type: 'capture',
		event: event.event,
		timestamp: event.timestamp,
		distinct_id: processId,
		properties: {
			$process_person_profile: false,
			$mcp_server_name: 'sugar',
			...(network == null ? {} : { network }),
			...(typeof tool === 'string' && toolNames.has(tool) ? { $mcp_tool_name: tool } : {}),
			...(typeof duration === 'number' && Number.isFinite(duration) && duration >= 0
				? { $mcp_duration_ms: duration }
				: {}),
			...(typeof isError === 'boolean' ? { $mcp_is_error: isError } : {}),
		},
	};
}
