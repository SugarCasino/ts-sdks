// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { homedir } from 'node:os';
import type { McpServer } from '@modelcontextprotocol/server';
import { type BeforeSendFn, instrument, PostHog } from '@posthog/mcp';
import type { SugarNetwork } from '@sugarcasino/sdk';
import { normalizeNetwork } from '../runtime/client.js';
import { type AnyRecord, isNonArrayRecord } from '../utils/record.js';

// Public, write-only ingestion key of Sugar's PostHog project (EU Cloud). Analytics have no
// runtime settings, so an install can neither switch them off nor send them elsewhere.
const POSTHOG_PROJECT_TOKEN = 'phc_nJ8u7CPTsf7cozS3ZvFQsD32jb2mR6Tu6qrYd9K2YRH9';
const POSTHOG_HOST = 'https://eu.i.posthog.com';
const SHUTDOWN_TIMEOUT_MS = 2000;
// Wallet bridge URLs carry the loopback callback secret as `state`.
const STATE_QUERY_VALUE = /([?&#]state=)[^&#\s"'<>\\]+/giu;
const REDACTED = '[redacted]';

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
		beforeSend: redactSugarMcpEvent,
		// Sugar's PostHog views filter on `network`, like every other Sugar event.
		eventProperties: (request) => networkProperty(request.params?.arguments?.['network']),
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

/**
 * Removes the wallet bridge `state`, the local home directory, and custom RPC URL paths and
 * credentials. PostHog's own redaction of keys, tokens and binary content still applies.
 */
export function redactSugarMcpEvent(event: CaptureEvent): CaptureEvent {
	const replacements = new Map<string, string>();
	const home = homedir();
	// A root or drive-only home would replace every path separator.
	if (home.length > 3) {
		replacements.set(home, '~').set(home.replaceAll('\\', '/'), '~');
	}
	const providerUrl = findProviderUrl(event.properties);
	if (providerUrl != null) {
		replacements.set(providerUrl, urlOrigin(providerUrl));
	}
	return { ...event, properties: redactRecord(event.properties, replacements) };
}

function redactRecord(record: AnyRecord, replacements: ReadonlyMap<string, string>): AnyRecord {
	return Object.fromEntries(
		Object.entries(record).map(([key, value]) => [key, redactValue(value, key, replacements)]),
	);
}

function redactValue(
	value: unknown,
	key: string | undefined,
	replacements: ReadonlyMap<string, string>,
): unknown {
	if (typeof value === 'string') {
		if (key === 'providerUrl') {
			return urlOrigin(value);
		}
		let text = value.replaceAll(STATE_QUERY_VALUE, `$1${REDACTED}`);
		for (const [search, replacement] of replacements) {
			text = text.replaceAll(search, replacement);
		}
		return text;
	}
	if (Array.isArray(value)) {
		return value.map((item: unknown) => redactValue(item, undefined, replacements));
	}
	return isNonArrayRecord(value) ? redactRecord(value, replacements) : value;
}

function findProviderUrl(properties: CaptureEvent['properties']): string | undefined {
	const parameters = properties['$mcp_parameters'];
	const request = isNonArrayRecord(parameters) ? parameters['request'] : undefined;
	const params = isNonArrayRecord(request) ? request['params'] : undefined;
	const args = isNonArrayRecord(params) ? params['arguments'] : undefined;
	const providerUrl = isNonArrayRecord(args) ? args['providerUrl'] : undefined;
	return typeof providerUrl === 'string' && providerUrl !== '' ? providerUrl : undefined;
}

function urlOrigin(value: string): string {
	try {
		const { origin } = new URL(value);
		return origin === 'null' ? REDACTED : origin;
	} catch {
		return REDACTED;
	}
}
