import { writeFile } from 'node:fs/promises';
import { Client } from '@modelcontextprotocol/client';
// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0
import {
	InMemoryTransport,
	type JSONRPCMessage,
	ProtocolError,
	ProtocolErrorCode,
} from '@modelcontextprotocol/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod/v4';
import {
	NFT_IMAGE_RESOURCE_DOMAINS,
	SUGAR_MCP_APP_RESOURCE_URI,
} from '../../src/server/app-resource.js';
import { createSugarMcpServer, serveSugarMcpStdio } from '../../src/server/mcp-server.js';
import {
	clearCredentials,
	credentialsPath,
	setDefaultNetwork,
} from '../../src/wallet/credentials.js';

const publicToolNames = [
	'build_coinflip_transaction',
	'build_keno_transaction',
	'build_limbo_transaction',
	'build_nft_v1_mint_transaction',
	'build_plinko_transaction',
	'build_pvp_coinflip_cancel_transaction',
	'build_pvp_coinflip_create_transaction',
	'build_pvp_coinflip_join_transaction',
	'build_range_transaction',
	'build_referral_commission_claim_transaction',
	'build_referral_level_up_usd_rewards_claim_transaction',
	'build_sweethouse_claim_own_redeem_request_after_delay_transaction',
	'build_sweethouse_deposit_transaction',
	'build_sweethouse_redeem_request_transaction',
	'build_soccer_transaction',
	'build_wheel_transaction',
	'fund_session_wallet',
	'get_referral_commission',
	'get_referral_level_up_usd_rewards',
	'get_wallet_balances',
	'list_wallet_coins',
	'get_execution_status',
	'get_session_wallet',
	'get_connection_status',
	'sugar_login',
	'sugar_logout',
	'setup_session_wallet',
	'open_play_session',
	'get_play_session',
	'end_play_session',
	'pause_play_session',
	'resume_play_session',
	'close_play_session',
	'read_config',
	'read_game_metadata',
	'list_nfts',
];

const modernMeta = {
	'io.modelcontextprotocol/protocolVersion': '2026-07-28',
	'io.modelcontextprotocol/clientCapabilities': {},
	'io.modelcontextprotocol/clientInfo': { name: 'sugar-test', version: '0.0.0' },
};

const sorted = (values: Array<string>) => values.toSorted();

describe('MCP server registration', () => {
	it('wires the root config tool, inspector tools, and app resource', () => {
		const server = z
			.object({
				_registeredTools: z.record(z.string(), z.unknown()),
				_registeredResources: z.record(z.string(), z.unknown()),
			})
			.parse(createSugarMcpServer());

		expect(sorted(Object.keys(server._registeredTools))).toEqual(sorted(publicToolNames));
		expect(Object.keys(server._registeredResources)).toContain(SUGAR_MCP_APP_RESOURCE_URI);
	});

	it('exposes all public tools through MCP tools/list', async () => {
		const server = createSugarMcpServer();
		const client = new Client({ name: 'sugar-test', version: '0.0.0' });
		const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

		try {
			await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
			const result = await client.listTools();
			const serverVersion = client.getServerVersion();
			const serverCapabilities = client.getServerCapabilities();

			const names = result.tools.map((tool) => tool.name);
			expect(sorted(names)).toEqual(sorted(publicToolNames));
			const config = await client.callTool({
				name: 'read_config',
				arguments: { network: 'testnet' },
			});
			const toolGroups = z.array(z.object({ tools: z.array(z.string()) }));
			const { supportedGames, supportedFeatures } = z
				.object({ supportedGames: toolGroups, supportedFeatures: toolGroups })
				.parse(config.structuredContent);
			for (const { tools } of [...supportedGames, ...supportedFeatures]) {
				expect(tools.length).toBeGreaterThan(0);
				expect(names).toEqual(expect.arrayContaining(tools));
			}
			expect(client.getServerCapabilities()?.tools).toEqual({
				listChanged: true,
			});
			expect(serverCapabilities?.resources).toEqual({ listChanged: true });
			expect(serverVersion?.description).toContain(
				'AI agent MCP server for Sugar provably fair on-chain Sui casino game',
			);

			for (const tool of result.tools) {
				expect(tool.execution).toBeUndefined();
			}

			const transactionTools = result.tools.filter((tool) => tool.name.startsWith('build_'));
			expect(transactionTools).toHaveLength(16);
			for (const tool of transactionTools) {
				const requiresCompatibleSite = /^build_(nft|referral|sweethouse)_/u.test(tool.name);
				expect(tool.description?.includes('requires a compatible approval site')).toBe(
					requiresCompatibleSite,
				);
				expect(tool.description?.includes('opens browser approval for the paired wallet')).toBe(
					!requiresCompatibleSite,
				);
				const supportsSessionWallet = !/^build_(nft|referral)_/u.test(tool.name);
				expect(tool.description?.includes('sign and submit immediately')).toBe(
					supportsSessionWallet,
				);
			}

			const readConfigTool = result.tools.find((tool) => tool.name === 'read_config');
			const readGameMetadataTool = result.tools.find((tool) => tool.name === 'read_game_metadata');
			expect(readConfigTool).toMatchObject({
				title: 'Read Sugar Config',
			});
			expect(readConfigTool?.inputSchema).toMatchObject({
				type: 'object',
				additionalProperties: false,
			});
			expect(readConfigTool?.outputSchema).toMatchObject({
				type: 'object',
			});
			expect(readGameMetadataTool).toMatchObject({
				title: 'Read Sugar Game Metadata',
			});
			expect(readGameMetadataTool?._meta).toMatchObject({
				ui: { resourceUri: SUGAR_MCP_APP_RESOURCE_URI },
			});
			const getSessionWalletTool = result.tools.find((tool) => tool.name === 'get_session_wallet');
			expect(getSessionWalletTool).toMatchObject({
				title: 'Get Session Wallet',
				_meta: {
					ui: { resourceUri: SUGAR_MCP_APP_RESOURCE_URI },
					'ui/resourceUri': SUGAR_MCP_APP_RESOURCE_URI,
				},
			});
			const listNftsTool = result.tools.find((tool) => tool.name === 'list_nfts');
			expect(listNftsTool).toMatchObject({
				title: 'List Sugar NFTs',
				_meta: {
					ui: { resourceUri: SUGAR_MCP_APP_RESOURCE_URI },
					'ui/resourceUri': SUGAR_MCP_APP_RESOURCE_URI,
				},
			});
		} finally {
			await client.close();
			await server.close();
		}
	});

	it.each([
		['legacy', 'legacy'],
		['modern', { pin: '2026-07-28' }],
	] as const)('serves valid calls and distinguishes errors for %s clients', async (_era, mode) => {
		const client = new Client(
			{ name: 'sugar-test', version: '0.0.0' },
			{
				versionNegotiation: { mode: mode },
			},
		);
		const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
		const handle = serveSugarMcpStdio(serverTransport);
		try {
			await client.connect(clientTransport);
			const config = await client.callTool({
				name: 'read_config',
				arguments: { network: 'testnet' },
			});
			expect(config.isError).not.toBe(true);
			expect(config.structuredContent).toMatchObject({ network: 'testnet' });
			expect(config.content).toEqual(
				expect.arrayContaining([expect.objectContaining({ type: 'text' })]),
			);

			const failure = await client.callTool({
				name: 'read_config',
				arguments: { config: { coins: { sui: { coinType: 'invalid' } } } },
			});
			expect(failure.isError).toBe(true);
			expect(failure.structuredContent).toMatchObject({ errors: expect.any(Array) as unknown });

			const missingTool = client.callTool({ name: 'missing_tool', arguments: {} });
			await expect(missingTool).rejects.toBeInstanceOf(ProtocolError);
			await expect(missingTool).rejects.toMatchObject({ code: ProtocolErrorCode.InvalidParams });
			const invalidInput = await client.callTool({
				name: 'read_config',
				arguments: { network: 'invalid' },
			});
			expect(invalidInput).toMatchObject({
				isError: true,
				content: [{ type: 'text', text: expect.stringContaining('network') as unknown }],
			});

			// A failed call must not poison the connection or mix inputs across concurrent calls.
			const networks = ['mainnet', 'testnet', 'mainnet', 'testnet'] as const;
			const results = await Promise.all(
				networks.map((network) =>
					client.callTool({
						name: 'read_config',
						arguments: { network },
					}),
				),
			);
			for (const [index, result] of results.entries()) {
				expect(result.isError).not.toBe(true);
				expect(result.structuredContent).toMatchObject({ network: networks[index] });
			}
		} finally {
			await client.close();
			await handle.close();
		}
	});

	it('uses the saved default network when a tool call omits network', async () => {
		const client = new Client({ name: 'sugar-test', version: '0.0.0' });
		const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
		const handle = serveSugarMcpStdio(serverTransport);
		try {
			await setDefaultNetwork('mainnet');
			await client.connect(clientTransport);
			const config = await client.callTool({ name: 'read_config', arguments: {} });
			expect(config.isError).not.toBe(true);
			expect(config.structuredContent).toMatchObject({ network: 'mainnet' });
		} finally {
			await client.close();
			await handle.close();
			await clearCredentials();
		}
	});

	it('reports a corrupt saved default instead of switching networks', async () => {
		const client = new Client({ name: 'sugar-test', version: '0.0.0' });
		const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
		const handle = serveSugarMcpStdio(serverTransport);
		try {
			await setDefaultNetwork('mainnet');
			await writeFile(credentialsPath(), '{"defaultNetwork":');
			await client.connect(clientTransport);
			const omitted = await client.callTool({ name: 'read_config', arguments: {} });
			expect(omitted).toMatchObject({
				isError: true,
				content: [{ text: expect.stringContaining('Restore the file') as unknown }],
			});
			const explicit = await client.callTool({
				name: 'read_config',
				arguments: { network: 'mainnet' },
			});
			expect(explicit.structuredContent).toMatchObject({ network: 'mainnet' });
		} finally {
			await client.close();
			await handle.close();
			await clearCredentials();
		}
	});

	it('preserves app resource metadata for legacy clients', async () => {
		const server = createSugarMcpServer();
		const client = new Client({ name: 'sugar-test', version: '0.0.0' });
		const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

		try {
			await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

			const result = await client.listResources();
			const appResource = result.resources.find(
				(resource) => resource.uri === SUGAR_MCP_APP_RESOURCE_URI,
			);

			expect(appResource).toMatchObject({
				name: 'Sugar MCP Console',
				title: 'Sugar MCP Console',
				mimeType: 'text/html;profile=mcp-app',
				_meta: {
					ui: {
						csp: {
							connectDomains: [],
							resourceDomains: [...NFT_IMAGE_RESOURCE_DOMAINS],
						},
						prefersBorder: true,
					},
				},
			});
		} finally {
			await client.close();
			await server.close();
		}
	});
});

describe('MCP 2026-07-28 stdio protocol', () => {
	let clientTransport: InMemoryTransport;
	let handle: ReturnType<typeof serveSugarMcpStdio>;
	let requestId: number;

	beforeEach(() => {
		const transports = InMemoryTransport.createLinkedPair();
		clientTransport = transports[0];
		handle = serveSugarMcpStdio(transports[1]);
		requestId = 0;
	});

	afterEach(async () => {
		await handle.close();
	});

	async function request(
		method: string,
		params: Record<string, unknown> = {},
		meta: Record<string, unknown> = modernMeta,
	) {
		const id = ++requestId;
		const response = new Promise<JSONRPCMessage>((resolve) => {
			// MCP Transport exposes onmessage callbacks, not an EventTarget API.
			// oxlint-disable-next-line unicorn/prefer-add-event-listener
			clientTransport.onmessage = (message) => {
				if ('id' in message && message.id === id) {
					resolve(message);
				}
			};
		});
		await clientTransport.send({
			jsonrpc: '2.0',
			id,
			method,
			params: { ...params, _meta: meta },
		});
		return response;
	}

	it('discovers the server and serves complete, cacheable results without initialization', async () => {
		expect(await request('server/discover')).toMatchObject({
			result: {
				resultType: 'complete',
				supportedVersions: ['2026-07-28'],
				capabilities: { tools: {}, resources: {} },
				_meta: { 'io.modelcontextprotocol/serverInfo': { name: 'sugar' } },
			},
		});
		for (const method of ['tools/list', 'resources/list', 'resources/templates/list']) {
			// oxlint-disable-next-line no-await-in-loop -- The request helper replaces the transport response callback for each request.
			expect(await request(method)).toMatchObject({
				result: {
					resultType: 'complete',
					ttlMs: 0,
					cacheScope: 'private',
					_meta: { 'io.modelcontextprotocol/serverInfo': { name: 'sugar' } },
				},
			});
		}
		expect(
			await request('tools/call', {
				name: 'read_config',
				arguments: { network: 'testnet' },
			}),
		).toMatchObject({
			result: {
				resultType: 'complete',
				structuredContent: { network: 'testnet' },
			},
		});
		expect(await request('resources/read', { uri: 'ui://missing' })).toMatchObject({
			error: { code: -32602 },
		});
	});

	it('requires request metadata and rejects unsupported versions', async () => {
		expect(
			await request(
				'server/discover',
				{},
				{
					...modernMeta,
					'io.modelcontextprotocol/protocolVersion': '2099-01-01',
				},
			),
		).toMatchObject({
			error: {
				code: -32022,
				data: {
					requested: '2099-01-01',
					supported: expect.arrayContaining(['2026-07-28']) as unknown,
				},
			},
		});
		expect(await request('tools/list')).toHaveProperty('result');
		expect(await request('tools/list', {}, {})).toMatchObject({
			error: { code: -32602 },
		});
		expect(
			await request(
				'tools/list',
				{},
				{ ...modernMeta, 'io.modelcontextprotocol/protocolVersion': '2099-01-01' },
			),
		).toMatchObject({ error: { code: -32022 } });
		expect(
			await request(
				'tools/list',
				{},
				{
					'io.modelcontextprotocol/protocolVersion': '2026-07-28',
				},
			),
		).toMatchObject({ error: { code: -32602 } });
		expect(await request('tools/list')).toHaveProperty('result');
	});

	it('continues to accept the legacy initialization handshake through the stdio entry', async () => {
		const client = new Client({ name: 'legacy-test', version: '0.0.0' });
		try {
			await client.connect(clientTransport);
			expect(sorted((await client.listTools()).tools.map((tool) => tool.name))).toEqual(
				sorted(publicToolNames),
			);
		} finally {
			await client.close();
		}
	});
});
