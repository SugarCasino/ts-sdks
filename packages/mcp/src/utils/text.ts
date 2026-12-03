// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

/**
 * On-chain text for tool results: control and format characters become spaces, and the length is
 * bounded.
 */
export function onChainText(value: string, maxLength: number): string {
	const text = value.replaceAll(/[\p{Cc}\p{Cf}]+/gu, ' ').trim();
	return text.length > maxLength ? `${text.slice(0, maxLength)}…` : text;
}
