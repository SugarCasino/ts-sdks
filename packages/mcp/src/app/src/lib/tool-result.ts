// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { CallToolResult } from '@modelcontextprotocol/server';
import { type AnyRecord, asRecord } from '../../../utils/record.js';

export function getToolResultPayload(result: unknown): AnyRecord {
	const envelope = asRecord(result);
	const direct = asRecord(envelope['structuredContent']);
	if (Object.keys(direct).length > 0) {
		return direct;
	}

	const content = envelope['content'];
	const textItem: unknown = Array.isArray(content)
		? content.find((item) => asRecord(item)['type'] === 'text')
		: undefined;
	const text = asRecord(textItem)['text'];
	if (typeof text !== 'string' || !text) {
		return {};
	}
	try {
		return asRecord(JSON.parse(text) as unknown);
	} catch {
		return { content: text };
	}
}

export function toolResultErrors(result: CallToolResult): Array<string> {
	return (
		result.content?.flatMap((item) => (item.type === 'text' && item.text ? [item.text] : [])) ?? []
	);
}

/** The builder mode, else the execution status, else `read`. */
export function toolResultStatus(payload: AnyRecord): string {
	const execution = asRecord(payload['execution']);
	return typeof payload['mode'] === 'string'
		? payload['mode']
		: typeof execution['status'] === 'string'
			? execution['status']
			: 'read';
}
