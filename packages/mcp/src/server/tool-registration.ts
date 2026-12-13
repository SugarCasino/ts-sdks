// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { registerAppTool } from '@modelcontextprotocol/ext-apps/server';
import type { McpServer, ToolAnnotations } from '@modelcontextprotocol/server';
import type { z } from 'zod/v4';
import { assertPublicProviderUrl, type ToolTextResult } from '../runtime/index.js';
import {
	buildCoinflipTransactionTool,
	buildKenoTransactionTool,
	buildLimboTransactionTool,
	buildNftV1MintTransactionInputSchema,
	buildNftV1MintTransactionTool,
	buildPlinkoTransactionTool,
	buildPvpCoinflipCancelTransactionTool,
	buildPvpCoinflipCreateTransactionTool,
	buildPvpCoinflipJoinTransactionTool,
	buildRangeTransactionTool,
	buildReferralCommissionClaimTransactionInputSchema,
	buildReferralCommissionClaimTransactionTool,
	buildReferralLevelUpUsdRewardsClaimTransactionInputSchema,
	buildReferralLevelUpUsdRewardsClaimTransactionTool,
	buildSoccerTransactionTool,
	buildSweetHouseClaimOwnRedeemRequestAfterDelayTransactionInputSchema,
	buildSweetHouseClaimOwnRedeemRequestAfterDelayTransactionTool,
	buildSweetHouseDepositTransactionInputSchema,
	buildSweetHouseDepositTransactionTool,
	buildSweetHouseRedeemRequestTransactionInputSchema,
	buildSweetHouseRedeemRequestTransactionTool,
	buildWheelTransactionTool,
	closePlaySessionInputSchema,
	closePlaySessionTool,
	coinflipInputSchema,
	configIdInputSchema,
	connectionInputSchema,
	endPlaySessionTool,
	fundSessionWalletTool,
	getConnectionStatusTool,
	getExecutionStatusInputSchema,
	getExecutionStatusTool,
	getPlaySessionTool,
	getReferralCommissionInputSchema,
	getReferralCommissionTool,
	getReferralLevelUpUsdRewardsInputSchema,
	getReferralLevelUpUsdRewardsTool,
	getSessionWalletInputSchema,
	getSessionWalletTool,
	getWalletBalancesInputSchema,
	getWalletBalancesTool,
	kenoInputSchema,
	limboInputSchema,
	listNftsInputSchema,
	listNftsTool,
	listWalletCoinsInputSchema,
	listWalletCoinsTool,
	networkInputSchema,
	openPlaySessionInputSchema,
	openPlaySessionTool,
	pausePlaySessionTool,
	playSessionControlInputSchema,
	pvpCoinflipCancelInputSchema,
	pvpCoinflipCreateInputSchema,
	pvpCoinflipJoinInputSchema,
	rangeInputSchema,
	readConfigTool,
	readGameMetadataInputSchema,
	readGameMetadataTool,
	readInputSchema,
	resumePlaySessionTool,
	sessionWalletInputSchema,
	setupSessionWalletTool,
	soccerInputSchema,
	sugarLoginTool,
	sugarLogoutTool,
	toolOutputSchema,
} from '../tools/index.js';
import { TOOL_NAMES } from '../tools/names.js';
import { isNonArrayRecord } from '../utils/record.js';

export const readOnlyToolAnnotations = {
	readOnlyHint: true,
	destructiveHint: false,
	idempotentHint: true,
	openWorldHint: false,
} satisfies ToolAnnotations;

/** Read-only tools that query the Sui network, whose results include third-party on-chain data. */
export const networkReadToolAnnotations = {
	...readOnlyToolAnnotations,
	openWorldHint: true,
} satisfies ToolAnnotations;

const transactionToolAnnotations = {
	readOnlyHint: false,
	destructiveHint: true,
	idempotentHint: false,
	openWorldHint: true,
} satisfies ToolAnnotations;

function errorText(error: unknown): string {
	if (error instanceof Error) {
		return `${error.name}: ${error.message}`;
	}
	return String(error);
}

type ToolErrorResult = {
	isError: true;
	content: [{ type: 'text'; text: string }];
	structuredContent: {
		errors: Array<string>;
	};
};

export function withToolErrors<TInput>(
	handler: (input: TInput) => Promise<ToolTextResult>,
): (input: TInput) => Promise<ToolTextResult | ToolErrorResult> {
	return async (input: TInput): Promise<ToolTextResult | ToolErrorResult> => {
		try {
			if (isNonArrayRecord(input) && typeof input['providerUrl'] === 'string') {
				await assertPublicProviderUrl(input['providerUrl']);
			}
			return await handler(input);
		} catch (error) {
			const message = errorText(error);
			const guidance = 'Check required fields, network, coin type, and SDK config overrides.';
			return {
				isError: true,
				content: [
					{
						type: 'text',
						text: `${message}\n\n${guidance}`,
					},
				],
				structuredContent: { errors: [message, guidance] },
			};
		}
	};
}

type ToolHandler<TInput> = Parameters<typeof withToolErrors<TInput>>[0];

type ToolDefinition<TInput> = {
	name: string;
	title: string;
	description: string;
	inputSchema: z.ZodType<TInput>;
	annotations: ToolAnnotations;
	handler: ToolHandler<TInput>;
	isAppTool: boolean;
};

type AppToolMeta = {
	readonly ui: {
		readonly resourceUri: string;
	};
};

/** Keep each schema paired with its handler when registering heterogeneous tools. */
function defineTool<TInput>(definition: ToolDefinition<TInput>) {
	return {
		...definition,
		register(server: McpServer, appToolMeta: AppToolMeta): void {
			const config = {
				title: definition.title,
				description: definition.description,
				inputSchema: definition.inputSchema,
				annotations: definition.annotations,
				outputSchema: toolOutputSchema,
			};
			const handler = withToolErrors(definition.handler);
			if (definition.isAppTool) {
				registerAppTool(server, definition.name, { ...config, _meta: appToolMeta }, handler);
			} else {
				server.registerTool(definition.name, config, handler);
			}
		},
	};
}

function transactionDescription(
	action: string,
	execution: 'standard-game' | 'game' | 'sweethouse' | 'paired-only' = 'game',
): string {
	const pairedApproval =
		execution === 'game' || execution === 'standard-game'
			? 'Paired execute opens browser approval for the paired wallet.'
			: 'Paired execute requires a compatible approval site. The hosted site only approves games.';
	const sessionExecution =
		execution === 'paired-only'
			? ''
			: ' In execute mode, set executionWallet to "session" to sign and submit immediately with the local session wallet.';
	const playSessionExecution =
		execution === 'standard-game'
			? ' Set it to "play-session" to sign with the local play session key, which stakes from the paired wallet within the limits approved with open_play_session.'
			: '';
	return `Prepare the ${action} transaction. Build returns unsigned bytes, dry-run simulates, and read-only describes the inputs. ${pairedApproval}${sessionExecution}${playSessionExecution}`;
}

const toolDefinitions = [
	defineTool({
		name: TOOL_NAMES.setupSessionWallet,
		title: 'Set Up Session Wallet',
		description:
			'Open a local, user-only setup page to create or recover a persistent session wallet. Recovery phrases never pass through MCP.',
		inputSchema: sessionWalletInputSchema,
		annotations: { ...transactionToolAnnotations, destructiveHint: false },
		handler: setupSessionWalletTool,
		isAppTool: false,
	}),
	defineTool({
		name: TOOL_NAMES.fundSessionWallet,
		title: 'Fund Session Wallet',
		description:
			'Open a prefilled browser transfer form to fund the local session wallet from the paired wallet.',
		inputSchema: sessionWalletInputSchema,
		annotations: transactionToolAnnotations,
		handler: fundSessionWalletTool,
		isAppTool: false,
	}),
	defineTool({
		name: TOOL_NAMES.getSessionWallet,
		title: 'Get Session Wallet',
		description:
			'Read the persistent local session wallet address, balances, and a wallet-funding QR code without exposing its private key.',
		inputSchema: getSessionWalletInputSchema,
		annotations: networkReadToolAnnotations,
		handler: getSessionWalletTool,
		isAppTool: true,
	}),
	defineTool({
		name: TOOL_NAMES.openPlaySession,
		title: 'Open Play Session',
		description:
			'Prepare the opening of a play session: the paired wallet lets the local play session key stake from its balance, up to a stake limit per coin and until an expiry, for standard game bets with executionWallet "play-session". Execute opens browser approval and the paired wallet signs once. Sign a built opening within an hour, or build a new one: its key may be dropped after that. Each opening has its own key, which holds only gas, has no recovery phrase and never receives the stakes or payouts. The paired wallet has one session on this device: while it is open or paused, opening is refused; resume or close it instead.',
		inputSchema: openPlaySessionInputSchema,
		annotations: transactionToolAnnotations,
		handler: openPlaySessionTool,
		isAppTool: false,
	}),
	defineTool({
		name: TOOL_NAMES.getPlaySession,
		title: 'Get Play Session',
		description:
			'Read the play sessions of the paired wallet: the one of this device with its status, stake limit and amount staked per coin, expiry and the gas left on its key, and otherSessions, opened from other devices or with a lost key.',
		inputSchema: readInputSchema,
		annotations: networkReadToolAnnotations,
		handler: getPlaySessionTool,
		isAppTool: false,
	}),
	defineTool({
		name: TOOL_NAMES.endPlaySession,
		title: 'End Play Session',
		description:
			'Pause the play session with the local play session key, without browser approval: its allowances stop working until resume_play_session, and the gas left on the local play session keys returns to the paired wallet, including keys whose session is closed. If the key is lost or compromised, close the session with close_play_session instead.',
		inputSchema: networkInputSchema,
		annotations: transactionToolAnnotations,
		handler: endPlaySessionTool,
		isAppTool: false,
	}),
	defineTool({
		name: TOOL_NAMES.pausePlaySession,
		title: 'Pause Play Session',
		description:
			'Prepare a pause of the play session from the paired wallet: the local play session key can no longer stake until resume_play_session. Execute opens browser approval and the paired wallet signs.',
		inputSchema: playSessionControlInputSchema,
		annotations: transactionToolAnnotations,
		handler: pausePlaySessionTool,
		isAppTool: false,
	}),
	defineTool({
		name: TOOL_NAMES.resumePlaySession,
		title: 'Resume Play Session',
		description:
			'Prepare the resumption of a paused play session: the local play session key stakes again within the same limits and expiry. Refused once the session has expired or used up its limits. Execute opens browser approval and the paired wallet signs.',
		inputSchema: playSessionControlInputSchema,
		annotations: transactionToolAnnotations,
		handler: resumePlaySessionTool,
		isAppTool: false,
	}),
	defineTool({
		name: TOOL_NAMES.closePlaySession,
		title: 'Close Play Session',
		description:
			'Prepare the closing of the play session: the paired wallet deletes its allowances for good, so open_play_session can open a new one with other limits. Pass openingDigest to close a session of another device or of a lost key. Then call end_play_session to send back the gas left on the local key. Execute opens browser approval and the paired wallet signs.',
		inputSchema: closePlaySessionInputSchema,
		annotations: transactionToolAnnotations,
		handler: closePlaySessionTool,
		isAppTool: false,
	}),
	defineTool({
		name: TOOL_NAMES.sugarLogin,
		title: 'Login to Sugar',
		description:
			'Start the local wallet pairing flow for the selected network and open it in the default browser. Returns immediately with status pending; the paired wallet credentials are saved locally only after the user approves in the browser. Call get_connection_status to confirm the pairing.',
		inputSchema: connectionInputSchema,
		annotations: { ...transactionToolAnnotations, destructiveHint: false },
		handler: sugarLoginTool,
		isAppTool: false,
	}),
	defineTool({
		name: TOOL_NAMES.sugarLogout,
		title: 'Logout of Sugar',
		description:
			'Start the local logout flow that forgets the paired wallet for the selected network, and open it in the default browser. Returns immediately with status pending; local credentials change only after the user confirms in the browser. Call get_connection_status to confirm.',
		inputSchema: connectionInputSchema,
		annotations: { ...transactionToolAnnotations, destructiveHint: true },
		handler: sugarLogoutTool,
		isAppTool: false,
	}),
	defineTool({
		name: TOOL_NAMES.getConnectionStatus,
		title: 'Get Sugar Connection Status',
		description:
			'Read the locally saved wallet pairing for the selected network without exposing secrets. Returns status connected with the paired address and wallet type, or status logged-out. Use it to confirm a pending sugar_login or sugar_logout.',
		inputSchema: connectionInputSchema,
		annotations: readOnlyToolAnnotations,
		handler: getConnectionStatusTool,
		isAppTool: false,
	}),
	defineTool({
		name: TOOL_NAMES.getExecutionStatus,
		title: 'Get Execution Status',
		description:
			'Check a paired-wallet execution request returned by a transaction tool in execute mode, and retry receipt lookup on its originating network without submitting again. Fails for an unknown request ID, for example after the request expired or this MCP server restarted.',
		inputSchema: getExecutionStatusInputSchema,
		annotations: networkReadToolAnnotations,
		handler: getExecutionStatusTool,
		isAppTool: true,
	}),
	defineTool({
		name: TOOL_NAMES.getWalletBalances,
		title: 'Get Wallet Balances',
		description: 'List aggregate balances for the connected wallet or an explicit address.',
		inputSchema: getWalletBalancesInputSchema,
		annotations: networkReadToolAnnotations,
		handler: getWalletBalancesTool,
		isAppTool: true,
	}),
	defineTool({
		name: TOOL_NAMES.listWalletCoins,
		title: 'List Wallet Coins',
		description:
			'List paginated individual coin objects for the connected wallet or an explicit address.',
		inputSchema: listWalletCoinsInputSchema,
		annotations: networkReadToolAnnotations,
		handler: listWalletCoinsTool,
		isAppTool: true,
	}),
	defineTool({
		name: TOOL_NAMES.readConfig,
		title: 'Read Sugar Config',
		description:
			'Resolve Sugar SDK config for mainnet or testnet. Defaults to the saved default network.',
		inputSchema: readInputSchema,
		annotations: readOnlyToolAnnotations,
		handler: readConfigTool,
		isAppTool: true,
	}),
	defineTool({
		name: TOOL_NAMES.readGameMetadata,
		title: 'Read Sugar Game Metadata',
		description: 'Read live on-chain parameters for one selected Sugar game and coin type.',
		inputSchema: readGameMetadataInputSchema,
		annotations: networkReadToolAnnotations,
		handler: readGameMetadataTool,
		isAppTool: true,
	}),
	defineTool({
		name: TOOL_NAMES.listNfts,
		title: 'List Sugar NFTs',
		description: 'List the Sugar NFT catalog and the matching NFTs owned by one address.',
		inputSchema: listNftsInputSchema,
		annotations: networkReadToolAnnotations,
		handler: listNftsTool,
		isAppTool: true,
	}),
	defineTool({
		name: TOOL_NAMES.getReferralCommission,
		title: 'Get Referral Commission',
		description: 'Simulate the commission a referrer can claim for one configured coin type.',
		inputSchema: getReferralCommissionInputSchema,
		annotations: networkReadToolAnnotations,
		handler: getReferralCommissionTool,
		isAppTool: true,
	}),
	defineTool({
		name: TOOL_NAMES.getReferralLevelUpUsdRewards,
		title: 'Get Referral Level-up USD Rewards',
		description: 'Simulate the USD level-up rewards a referrer can claim.',
		inputSchema: getReferralLevelUpUsdRewardsInputSchema,
		annotations: networkReadToolAnnotations,
		handler: getReferralLevelUpUsdRewardsTool,
		isAppTool: true,
	}),
	defineTool({
		name: TOOL_NAMES.buildReferralCommissionClaimTransaction,
		title: 'Build Referral Commission Claim',
		description: transactionDescription('referral commission claim', 'paired-only'),
		inputSchema: buildReferralCommissionClaimTransactionInputSchema,
		annotations: transactionToolAnnotations,
		handler: buildReferralCommissionClaimTransactionTool,
		isAppTool: true,
	}),
	defineTool({
		name: TOOL_NAMES.buildReferralLevelUpUsdRewardsClaimTransaction,
		title: 'Build Referral Level-up USD Rewards Claim',
		description: transactionDescription('referral level-up USD rewards claim', 'paired-only'),
		inputSchema: buildReferralLevelUpUsdRewardsClaimTransactionInputSchema,
		annotations: transactionToolAnnotations,
		handler: buildReferralLevelUpUsdRewardsClaimTransactionTool,
		isAppTool: true,
	}),
	defineTool({
		name: TOOL_NAMES.buildNftV1MintTransaction,
		title: 'Build NFT V1 Mint Transaction',
		description: transactionDescription('NFT V1 mint', 'paired-only'),
		inputSchema: buildNftV1MintTransactionInputSchema,
		annotations: transactionToolAnnotations,
		handler: buildNftV1MintTransactionTool,
		isAppTool: true,
	}),
	defineTool({
		name: TOOL_NAMES.buildSweetHouseDepositTransaction,
		title: 'Build SweetHouse Deposit',
		description: transactionDescription('SweetHouse public pool deposit', 'sweethouse'),
		inputSchema: buildSweetHouseDepositTransactionInputSchema,
		annotations: transactionToolAnnotations,
		handler: buildSweetHouseDepositTransactionTool,
		isAppTool: true,
	}),
	defineTool({
		name: TOOL_NAMES.buildSweetHouseRedeemRequestTransaction,
		title: 'Build SweetHouse Redeem Request',
		description: transactionDescription('SweetHouse redeem request', 'sweethouse'),
		inputSchema: buildSweetHouseRedeemRequestTransactionInputSchema,
		annotations: transactionToolAnnotations,
		handler: buildSweetHouseRedeemRequestTransactionTool,
		isAppTool: true,
	}),
	defineTool({
		name: TOOL_NAMES.buildSweetHouseClaimOwnRedeemRequestAfterDelayTransaction,
		title: 'Build SweetHouse Delayed Redeem Claim',
		description: transactionDescription(
			'SweetHouse delayed self-claim for a redeem request',
			'sweethouse',
		),
		inputSchema: buildSweetHouseClaimOwnRedeemRequestAfterDelayTransactionInputSchema,
		annotations: transactionToolAnnotations,
		handler: buildSweetHouseClaimOwnRedeemRequestAfterDelayTransactionTool,
		isAppTool: true,
	}),
	defineTool({
		name: TOOL_NAMES.buildCoinflipTransaction,
		title: 'Build Coinflip Transaction',
		description: transactionDescription('coinflip', 'standard-game'),
		inputSchema: coinflipInputSchema,
		annotations: transactionToolAnnotations,
		handler: buildCoinflipTransactionTool,
		isAppTool: true,
	}),
	defineTool({
		name: TOOL_NAMES.buildLimboTransaction,
		title: 'Build Limbo Transaction',
		description: transactionDescription('limbo', 'standard-game'),
		inputSchema: limboInputSchema,
		annotations: transactionToolAnnotations,
		handler: buildLimboTransactionTool,
		isAppTool: true,
	}),
	defineTool({
		name: TOOL_NAMES.buildKenoTransaction,
		title: 'Build Keno Transaction',
		description: transactionDescription('Keno', 'standard-game'),
		inputSchema: kenoInputSchema,
		annotations: transactionToolAnnotations,
		handler: buildKenoTransactionTool,
		isAppTool: true,
	}),
	defineTool({
		name: TOOL_NAMES.buildPlinkoTransaction,
		title: 'Build Plinko Transaction',
		description: transactionDescription('plinko', 'standard-game'),
		inputSchema: configIdInputSchema,
		annotations: transactionToolAnnotations,
		handler: buildPlinkoTransactionTool,
		isAppTool: true,
	}),
	defineTool({
		name: TOOL_NAMES.buildWheelTransaction,
		title: 'Build Wheel Transaction',
		description: transactionDescription('wheel', 'standard-game'),
		inputSchema: configIdInputSchema,
		annotations: transactionToolAnnotations,
		handler: buildWheelTransactionTool,
		isAppTool: true,
	}),
	defineTool({
		name: TOOL_NAMES.buildRangeTransaction,
		title: 'Build Range Transaction',
		description: transactionDescription('range', 'standard-game'),
		inputSchema: rangeInputSchema,
		annotations: transactionToolAnnotations,
		handler: buildRangeTransactionTool,
		isAppTool: true,
	}),
	defineTool({
		name: TOOL_NAMES.buildSoccerTransaction,
		title: 'Build Soccer Transaction',
		description: transactionDescription('Soccer', 'standard-game'),
		inputSchema: soccerInputSchema,
		annotations: transactionToolAnnotations,
		handler: buildSoccerTransactionTool,
		isAppTool: true,
	}),
	defineTool({
		name: TOOL_NAMES.buildPvpCoinflipCreateTransaction,
		title: 'Build PvP Coinflip Create',
		description: transactionDescription('PvP Coinflip lobby creation'),
		inputSchema: pvpCoinflipCreateInputSchema,
		annotations: transactionToolAnnotations,
		handler: buildPvpCoinflipCreateTransactionTool,
		isAppTool: true,
	}),
	defineTool({
		name: TOOL_NAMES.buildPvpCoinflipJoinTransaction,
		title: 'Build PvP Coinflip Join',
		description: transactionDescription('PvP Coinflip join'),
		inputSchema: pvpCoinflipJoinInputSchema,
		annotations: transactionToolAnnotations,
		handler: buildPvpCoinflipJoinTransactionTool,
		isAppTool: true,
	}),
	defineTool({
		name: TOOL_NAMES.buildPvpCoinflipCancelTransaction,
		title: 'Build PvP Coinflip Cancel',
		description: transactionDescription('PvP Coinflip cancel'),
		inputSchema: pvpCoinflipCancelInputSchema,
		annotations: transactionToolAnnotations,
		handler: buildPvpCoinflipCancelTransactionTool,
		isAppTool: true,
	}),
];

export function registerSugarTools({
	server,
	appToolMeta,
}: {
	server: McpServer;
	appToolMeta: AppToolMeta;
}): void {
	for (const tool of toolDefinitions) {
		tool.register(server, appToolMeta);
	}
}
