// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

const MAX_COIN_SYMBOL_LENGTH = 16;

/**
 * On-chain text for tool results: control and format characters become spaces, and the length is
 * bounded.
 */
export function onChainText({ value, maxLength }: { value: string; maxLength: number }): string {
	const text = value.replaceAll(/[\p{Cc}\p{Cf}]+/gu, ' ').trim();
	return text.length > maxLength ? `${text.slice(0, maxLength)}…` : text;
}

/** Anyone can publish coin metadata, so keep only a short single-line symbol for tool results. */
export function onChainSymbol(symbol: string): string {
	return symbol.replaceAll(/[\p{Cc}\p{Cf}\s]+/gu, '').slice(0, MAX_COIN_SYMBOL_LENGTH);
}
