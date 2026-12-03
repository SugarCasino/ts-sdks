// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { z } from 'zod/v4';
import { HEX_16_BYTE_PATTERN } from '../../utils/crypto.js';
import { networkInputSchema, readInputSchema } from './config.js';
import { coinTypeSchema, sessionWalletIdBaseSchema } from './shared.js';

export const DEFAULT_WALLET_COIN_PAGE_SIZE = 50;
const MAX_WALLET_COIN_PAGE_SIZE = 100;
/** Longest login or logout bridge lifetime a tool call may request; the CLI keeps its own limit. */
export const MAX_CONNECTION_TIMEOUT_MS = 30 * 60_000;

const walletOwnerSchema = z
	.string()
	.min(1)
	.optional()
	.describe('Optional Sui address or SuiNS name. Defaults to the connected MCP wallet.');

const sessionWalletIdSchema = sessionWalletIdBaseSchema.describe(
	'Optional ID of the named local session wallet. Defaults to the first wallet when used by a session-wallet tool.',
);

export const getWalletBalancesInputSchema = readInputSchema
	.extend({ owner: walletOwnerSchema, sessionWalletId: sessionWalletIdSchema })
	.strict();

export const listWalletCoinsInputSchema = readInputSchema
	.extend({
		owner: walletOwnerSchema,
		sessionWalletId: sessionWalletIdSchema,
		coinType: coinTypeSchema,
		cursor: z
			.string()
			.min(1)
			.nullable()
			.optional()
			.describe('nextCursor from the previous page. Omit for the first page.'),
		limit: z
			.number()
			.int()
			.min(1)
			.max(MAX_WALLET_COIN_PAGE_SIZE)
			.default(DEFAULT_WALLET_COIN_PAGE_SIZE)
			.describe('Coins per page, from 1 to 100. Defaults to 50.'),
	})
	.strict();

export const getExecutionStatusInputSchema = networkInputSchema
	.extend({
		requestId: z
			.string()
			.regex(HEX_16_BYTE_PATTERN)
			.describe('Hex request ID returned by a paired-wallet execute request.'),
	})
	.strict();

export const connectionInputSchema = networkInputSchema
	.extend({
		timeoutMs: z
			.number()
			.int()
			.positive()
			.max(MAX_CONNECTION_TIMEOUT_MS)
			.optional()
			.describe(
				'Milliseconds before the local browser bridge expires, at most 30 minutes. Mirrors the login/logout CLI --timeout-ms option.',
			),
		maxBodyBytes: z
			.number()
			.int()
			.positive()
			.optional()
			.describe(
				'Maximum JSON callback body size for the local browser bridge. Mirrors the login/logout CLI --max-body-bytes option.',
			),
		open: z
			.boolean()
			.optional()
			.refine((open) => open !== false, {
				message:
					'open: false is not supported here because the tool never returns the bridge URL. Run "sugar login --no-open" in a terminal to get the URL instead.',
			})
			.describe('The login/logout bridge page always opens in the browser. Only true is accepted.'),
	})
	.strict();

export const sessionWalletInputSchema = networkInputSchema
	.extend({
		sessionWalletId: sessionWalletIdSchema,
	})
	.strict();

/** Unlike setup and funding, reading the session wallet fetches balances from the provider. */
export const getSessionWalletInputSchema = readInputSchema
	.extend({
		sessionWalletId: sessionWalletIdSchema,
	})
	.strict();

export type GetWalletBalancesInput = z.input<typeof getWalletBalancesInputSchema>;
export type ListWalletCoinsInput = z.input<typeof listWalletCoinsInputSchema>;
export type GetExecutionStatusInput = z.input<typeof getExecutionStatusInputSchema>;
export type ConnectionInput = z.input<typeof connectionInputSchema>;
export type SessionWalletInput = z.input<typeof sessionWalletInputSchema>;
export type GetSessionWalletInput = z.input<typeof getSessionWalletInputSchema>;
