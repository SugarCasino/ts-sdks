// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { z } from 'zod/v4';
import { type SugarCoin, SUPPORTED_SUI_NETWORKS } from '@sugarcasino/sdk';
import type { SugarConfig } from '../../runtime/types.js';

const coinMetadataSchema = z
	.object({
		coinType: z.string().min(1).optional(),
		decimals: z.number().int().min(0).max(255).optional(),
		priceInfoObjectId: z.string().min(1).optional(),
	})
	.strict();

const configOverridesSchema = z
	.object({
		packageIds: z
			.object({
				nftV1: z.string().min(1).optional(),
				referral: z.string().min(1).optional(),
				core: z.string().min(1).optional(),
				coinflip: z.string().min(1).optional(),
				keno: z.string().min(1).optional(),
				limbo: z.string().min(1).optional(),
				playSession: z.string().min(1).optional(),
				playSessionOriginal: z.string().min(1).optional(),
				plinko: z.string().min(1).optional(),
				pvpCoinflip: z.string().min(1).optional(),
				range: z.string().min(1).optional(),
				soccer: z.string().min(1).optional(),
				wheel: z.string().min(1).optional(),
			} satisfies Record<keyof SugarConfig['packageIds'], z.ZodType>)
			.strict()
			.optional(),
		objectIds: z
			.object({
				sweetHouse: z.string().min(1).optional(),
				nftV1Factory: z.string().min(1).optional(),
				playSessionRegistry: z.string().min(1).optional(),
			} satisfies Record<keyof SugarConfig['objectIds'], z.ZodType>)
			.strict()
			.optional(),
		coins: z
			.object({
				sui: coinMetadataSchema.optional(),
				usdc: coinMetadataSchema.optional(),
			} satisfies Record<SugarCoin, z.ZodType>)
			.strict()
			.optional(),
	})
	.strict();

export const configInputSchema = z
	.object({
		network: z
			.enum(SUPPORTED_SUI_NETWORKS)
			.optional()
			.describe(
				'Sui network: mainnet or testnet. Defaults to the network saved by the server --network option or the latest login, else testnet.',
			),
		providerUrl: z
			.url({ protocol: /^https$/u })
			.optional()
			.describe('Optional HTTPS Sui gRPC endpoint URL for build, dry-run and read requests.'),
		config: configOverridesSchema.optional().describe('SDK-style SugarConfigOverrides.'),
		partner: z
			.string()
			.min(1)
			.optional()
			.describe('Partner wallet address injected through the SDK extension.'),
	})
	.strict();

/**
 * Tools whose SDK calls never use the partner: reads, referral claims, NFT mints and SweetHouse
 * transactions. The SDK adds the partner only to game bets and PvP Coinflip create and join.
 */
export const readInputSchema = configInputSchema.omit({ partner: true }).strict();

/** Wallet connection, session and execution status tools only select a network. */
export const networkInputSchema = configInputSchema.pick({ network: true }).strict();

export type ReadConfigInput = z.input<typeof configInputSchema>;
