import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { normalizeStructTag, SUI_TYPE_ARG } from '@mysten/sui/utils';
import { act, type ComponentType, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SugarClient } from '@sugarcasino/sdk';
import { AppHeader } from '@/components/app-header';
import { PvPIntegrationPage, StandardIntegrationPage } from '@/components/integration-shell';
import { NftPage } from '@/components/nft-page';
import { PlaySessionPage } from '@/components/play-session-page';
import { ReferralPage } from '@/components/referral-page';

const wallet = vi.hoisted(() => ({
	account: { address: '' },
	client: null as ReturnType<typeof mockClient> | null,
	sign: vi.fn<
		(options: { transaction: { kind: string } }) => Promise<
			| {
					$kind: 'FailedTransaction';
					FailedTransaction: { status: { error: { message: string } } };
			  }
			| { $kind: 'Transaction'; Transaction: { digest: string } }
		>
	>(),
}));

vi.mock('@mysten/dapp-kit-react', () => ({
	useCurrentAccount: () => wallet.account,
	useCurrentClient: () => wallet.client,
	useDAppKit: () => ({ signAndExecuteTransaction: wallet.sign }),
}));

const sessionSigner = vi.hoisted(() => ({
	signAndExecuteTransaction: vi.fn<(options: unknown) => Promise<unknown>>(),
}));

// The session key lives in IndexedDB, which happy-dom lacks: stand in for its store.
const sessionKeys = vi.hoisted(() => ({ addresses: [] as Array<string> }));

vi.mock('@/lib/session-key-store', () => ({
	loadSessionSigner: vi.fn<() => Promise<typeof sessionSigner>>().mockResolvedValue(sessionSigner),
	listSessionKeys: vi.fn<() => Promise<Array<string>>>(() =>
		Promise.resolve(sessionKeys.addresses),
	),
}));

vi.mock('@/lib/dapp-kit', () => ({ dAppKit: { signAndExecuteTransaction: wallet.sign } }));

vi.mock('next/dynamic', () => ({ default: () => () => null }));

vi.mock('next/navigation', () => ({
	usePathname: () => window.location.pathname,
	useRouter: () => ({ replace: vi.fn<(url: string) => void>() }),
}));

vi.mock('@/hooks/use-event-log', () => ({
	useEventLog: () => ({ addRows: vi.fn<() => void>(), rows: [] }),
}));

const accountA = `0x${'1'.repeat(64)}`;
const accountB = `0x${'2'.repeat(64)}`;
const accountC = `0x${'3'.repeat(64)}`;

const coins = {
	sui: { coinType: SUI_TYPE_ARG, decimals: 9 },
	usdc: { coinType: normalizeStructTag('0x5::usdc::USDC'), decimals: 6 },
};

const lobby = {
	id: `0x${'4'.repeat(64)}`,
	creator: accountB,
	coin_type: '0x5::usdc::USDC',
	stake_per_player: '9007199254740993',
	creator_is_tails: true,
	is_private: false,
};

function lobbyPage(games: Array<typeof lobby>, cursor: string | null = null) {
	return { games, cursor, hasNextPage: cursor != null };
}

type BalanceResponse = { balance: { balance: string } };

type NftPageResponse = {
	objects: Array<{ content: Uint8Array }>;
	hasNextPage: boolean;
	cursor: string | null;
};

function mockClient() {
	return {
		core: {
			getObject: vi
				.fn<() => Promise<{ object: { content: Uint8Array } }>>()
				.mockResolvedValue({ object: { content: new Uint8Array() } }),
			listOwnedObjects: vi.fn<(options: { cursor: string | null }) => Promise<NftPageResponse>>(),
		},
		waitForTransaction: vi.fn<() => Promise<unknown>>().mockResolvedValue({}),
		getBalance: vi
			.fn<(request: { owner: string; coinType: string }) => Promise<BalanceResponse>>()
			.mockResolvedValue({ balance: { balance: '0' } }),
		sugar: {
			getConfig: () => ({
				coins,
				objectIds: { nftV1Factory: accountB },
				packageIds: { nftV1: accountC },
			}),
			bcs: {
				NftV1Factory: {
					parse: () => ({
						specs: {
							contents: [{ value: { id: accountB, name: 'Factory spec', url: { url: '' } } }],
						},
					}),
				},
				NftV1: {
					typeTag: () => '0x6::nft::NFT',
					parse: () => ({ spec_id: accountB, name: 'Owned spec', image_url: { url: '' } }),
				},
			},
			getGameParameters: vi
				.fn<() => Promise<{ min_stake: string; max_stake: string; house_edge_bps?: number }>>()
				.mockResolvedValue({ min_stake: '1', max_stake: '10', house_edge_bps: 0 }),
			view: {
				referral: {
					getCommission: vi.fn<() => Promise<bigint>>().mockResolvedValue(5n),
					getLevelUpUsdRewards: vi.fn<() => Promise<bigint>>().mockResolvedValue(0n),
				},
			},
			getPlaySession: vi.fn<() => Promise<unknown>>().mockResolvedValue(null),
			getPvPCoinflipGamesPage: vi
				.fn<
					(
						...options: Parameters<SugarClient['getPvPCoinflipGamesPage']>
					) => Promise<ReturnType<typeof lobbyPage>>
				>()
				.mockResolvedValue(lobbyPage([lobby])),
			tx: {
				referral: { claimCommission: vi.fn<() => { kind: string }>() },
				createGameBet:
					vi.fn<(options: Parameters<SugarClient['tx']['createGameBet']>[0]) => unknown>(),
				pvpCoinflip: {
					cancelGame: vi
						.fn<
							(options: Parameters<SugarClient['tx']['pvpCoinflip']['cancelGame']>[0]) => {
								kind: string;
							}
						>()
						.mockReturnValue({ kind: 'unsigned cancel' }),
					joinGame: vi
						.fn<
							(options: Parameters<SugarClient['tx']['pvpCoinflip']['joinGame']>[0]) => {
								kind: string;
							}
						>()
						.mockReturnValue({ kind: 'unsigned join' }),
				},
			},
		},
	};
}

let client: ReturnType<typeof mockClient>;
type PvPSettings = Awaited<ReturnType<typeof client.sugar.getGameParameters>>;
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
	vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
	wallet.account = { address: accountA };
	client = mockClient();
	wallet.client = client;
	wallet.sign.mockReset().mockResolvedValue({
		$kind: 'FailedTransaction',
		FailedTransaction: { status: { error: { message: 'Mock wallet stopped execution.' } } },
	});
	container = document.createElement('div');
	document.body.append(container);
	root = createRoot(container);
});

afterEach(async () => {
	await flush(() => {
		root.unmount();
	});
	container.remove();
	localStorage.clear();
	vi.unstubAllGlobals();
});

function flush(action: () => void) {
	return act(() => {
		action();
		return Promise.resolve();
	});
}

function render(component: ComponentType) {
	return flush(() => {
		root.render(createElement(component));
	});
}

function getBalanceResponse(balances: Map<string, Promise<BalanceResponse>>, owner: string) {
	return balances.get(owner) ?? Promise.reject(new Error('Unexpected balance request.'));
}

function getInput(id: string) {
	const input = container.querySelector<HTMLInputElement>(`#${id}`);
	if (!input) {
		throw new Error(`Missing input ${id}`);
	}
	return input;
}

async function selectOption({ trigger, label }: { trigger: string; label: string }) {
	await flush(() => {
		container
			.querySelector(`#${trigger}`)
			?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
	});
	const option = [...document.querySelectorAll('[role="option"]')].find(
		(item) => item.textContent === label,
	);
	if (!option) {
		throw new Error(`Missing option ${label}`);
	}
	await flush(() => {
		option.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
	});
}

function selectKenoBoard(id: number) {
	return selectOption({ trigger: 'kenoConfigId', label: `Config ${id}` });
}

function kenoParameters() {
	const board = {
		board_size: 10,
		draw_count: 5,
		min_picks: 1,
		max_picks: 5,
		paytable: [],
		min_stake: '1',
		max_stake: '10000000000',
		max_payout: '100000000000',
		min_rtp: 0.9,
		max_rtp: 1,
		is_playable: true,
	};
	return {
		id: accountA,
		min_stake: board.min_stake,
		max_stake: board.max_stake,
		configs: {
			contents: [
				{ key: 0, value: { ...board, max_number_of_games: '9' } },
				{ key: 7, value: { ...board, board_size: 12, max_picks: 4, max_number_of_games: '3' } },
			],
		},
	} satisfies Awaited<ReturnType<SugarClient['getGameParameters']>>;
}

function display() {
	return container.querySelector('[aria-label="Select active coin"]')?.textContent;
}

function button(label: string) {
	return [...container.querySelectorAll('button')].find(
		(element) => element.textContent?.trim() === label,
	);
}

function readNoAllowances() {
	return Promise.resolve([]);
}

describe('Playground wallet flows', () => {
	it.each([
		{
			outcome: 'success',
			finish: (pending: PromiseWithResolvers<PvPSettings>) => {
				pending.resolve({ min_stake: '17000000000', max_stake: '99000000000', house_edge_bps: 0 });
			},
		},
		{
			outcome: 'failure',
			finish: (pending: PromiseWithResolvers<PvPSettings>) => {
				pending.reject(new Error('Old client unavailable'));
			},
		},
	])('ignores a late PvP settings $outcome after changing clients', async ({ finish }) => {
		window.history.replaceState(null, '', '/pvp?game=pvp-coinflip&action=create');
		const pending = Promise.withResolvers<PvPSettings>();
		client.sugar.getGameParameters.mockReturnValue(pending.promise);
		await render(PvPIntegrationPage);

		client = mockClient();
		wallet.client = client;
		client.sugar.getGameParameters.mockResolvedValue({
			min_stake: '42000000000',
			max_stake: '99000000000',
			house_edge_bps: 0,
		});
		await render(PvPIntegrationPage);
		expect(container.textContent).toContain('On-chain stake minimum:42');
		await flush(() => {
			finish(pending);
		});
		expect(container.textContent).toContain('On-chain stake minimum:42');
	});

	it.each([
		{
			outcome: 'success',
			finish: (pending: PromiseWithResolvers<ReturnType<typeof lobbyPage>>) => {
				pending.resolve(lobbyPage([]));
			},
		},
		{
			outcome: 'failure',
			finish: (pending: PromiseWithResolvers<ReturnType<typeof lobbyPage>>) => {
				pending.reject(new Error('Previous lobby refresh failed'));
			},
		},
	])('ignores a late lobby $outcome from the previous client', async ({ finish }) => {
		window.history.replaceState(null, '', '/pvp?action=join');
		const pending = Promise.withResolvers<ReturnType<typeof lobbyPage>>();
		client.sugar.getPvPCoinflipGamesPage.mockReturnValue(pending.promise);
		await render(PvPIntegrationPage);
		client = mockClient();
		wallet.client = client;
		await render(PvPIntegrationPage);
		await flush(() => {
			finish(pending);
		});
		expect(container.textContent).toContain('9007199254.740993');
		expect(container.textContent).not.toContain('Previous lobby refresh failed');
	});

	it('continues past filtered lobbies and retries the same cursor after an error', async () => {
		window.history.replaceState(null, '', '/pvp?action=join');
		const pending = Promise.withResolvers<ReturnType<typeof lobbyPage>>();
		const read = client.sugar.getPvPCoinflipGamesPage;
		read
			.mockResolvedValueOnce(lobbyPage([{ ...lobby, id: accountC, is_private: true }], 'next'))
			.mockReturnValueOnce(pending.promise);
		await render(PvPIntegrationPage);
		expect(container.textContent).toContain('No matching unresolved');
		const more = button('Load more lobbies');
		await flush(() => {
			more?.click();
			more?.click();
		});
		expect(read).toHaveBeenCalledTimes(2);
		expect(read).toHaveBeenLastCalledWith({ cursor: 'next' });
		await flush(() => {
			pending.reject(new Error('Page unavailable'));
		});
		expect(container.textContent).toContain('Page unavailable');
		await flush(() => button('Load more lobbies')?.click());
		expect(read).toHaveBeenLastCalledWith({ cursor: 'next' });
		expect(button('Load more lobbies')).toBeUndefined();
		await flush(() => container.querySelector<HTMLButtonElement>('#join-private-lobbies')?.click());
		expect(container.querySelectorAll('button[aria-label^="Select PvP lobby"]')).toHaveLength(2);
	});

	it.each([
		{
			outcome: 'success',
			finish: (pending: PromiseWithResolvers<ReturnType<typeof lobbyPage>>) => {
				pending.resolve(lobbyPage([lobby], 'stale'));
			},
		},
		{
			outcome: 'failure',
			finish: (pending: PromiseWithResolvers<ReturnType<typeof lobbyPage>>) => {
				pending.reject(new Error('Stale page'));
			},
		},
	])('ignores a late continuation $outcome after refresh', async ({ finish }) => {
		window.history.replaceState(null, '', '/pvp?action=join');
		const pending = Promise.withResolvers<ReturnType<typeof lobbyPage>>();
		client.sugar.getPvPCoinflipGamesPage
			.mockResolvedValueOnce(lobbyPage([lobby], 'next'))
			.mockReturnValueOnce(pending.promise)
			.mockResolvedValueOnce(lobbyPage([]));
		await render(PvPIntegrationPage);
		await flush(() => button('Load more lobbies')?.click());
		await flush(() => button('Refresh')?.click());
		await flush(() => {
			finish(pending);
		});
		expect(button('Load more lobbies')).toBeUndefined();
		expect(container.textContent).toContain('No matching unresolved');
		expect(container.textContent).not.toContain('Stale page');
	});

	it.each([null, '', 'first'])(
		'preserves filtered lobbies after invalid continuation %j until Refresh',
		async (cursor) => {
			window.history.replaceState(null, '', '/pvp?action=join');
			const read = client.sugar.getPvPCoinflipGamesPage;
			read
				.mockResolvedValueOnce(lobbyPage([{ ...lobby, is_private: true }], 'first'))
				.mockResolvedValueOnce(lobbyPage([], 'second'))
				.mockResolvedValueOnce({ games: [lobby], cursor, hasNextPage: true })
				.mockResolvedValueOnce(lobbyPage([], 'first'))
				.mockResolvedValueOnce({ games: [], cursor: 'unused', hasNextPage: false });
			await render(PvPIntegrationPage);
			await flush(() => button('Load more lobbies')?.click());
			await flush(() => button('Load more lobbies')?.click());
			expect(container.textContent).toContain('missing or repeated continuation cursor');
			expect(container.textContent).not.toContain('No matching unresolved');
			expect(container.textContent).not.toContain('9007199254.740993');
			expect(button('Load more lobbies')).toBeUndefined();
			await flush(() =>
				container.querySelector<HTMLButtonElement>('#join-private-lobbies')?.click(),
			);
			expect(container.textContent).toContain('9007199254.740993');
			await flush(() => button('Refresh')?.click());
			expect(read.mock.lastCall?.[0]).toBeUndefined();
			expect(container.textContent).not.toContain('9007199254.740993');
			await flush(() => button('Load more lobbies')?.click());
			expect(read).toHaveBeenLastCalledWith({ cursor: 'first' });
			expect(container.textContent).toContain('No matching unresolved');
			expect(container.textContent).not.toContain('missing or repeated continuation cursor');
			expect(button('Load more lobbies')).toBeUndefined();
		},
	);

	it('updates a duplicate lobby on the terminal page', async () => {
		window.history.replaceState(null, '', '/pvp?action=join');
		const readConfig = vi.spyOn(client.sugar, 'getConfig');
		client.sugar.getPvPCoinflipGamesPage
			.mockResolvedValueOnce(lobbyPage([lobby], 'next'))
			.mockResolvedValueOnce(lobbyPage([{ ...lobby, stake_per_player: '7000000' }]));
		await render(PvPIntegrationPage);
		readConfig.mockClear();
		await flush(() => button('Load more lobbies')?.click());
		expect(container.querySelectorAll('button[aria-label^="Select PvP lobby"]')).toHaveLength(1);
		expect(container.textContent).not.toContain('9007199254.740993');
		expect(button('Load more lobbies')).toBeUndefined();
		expect(readConfig).not.toHaveBeenCalled();
	});

	it('shows raw units and disables joining a lobby with unknown precision', async () => {
		window.history.replaceState(null, '', '/pvp?action=join');
		client.sugar.getPvPCoinflipGamesPage.mockResolvedValue(
			lobbyPage([{ ...lobby, coin_type: '0x6::foo::FOO' }]),
		);
		await render(PvPIntegrationPage);
		expect(container.textContent).toContain('9007199254740993 base units');
		expect(container.textContent).toContain('Joining with this currency is unsupported.');
		expect(
			container.querySelector<HTMLButtonElement>('button[aria-label^="Select PvP lobby"]')
				?.disabled,
		).toBe(true);
	});
	it.each([
		['join', accountB],
		['cancel', accountA],
	])('shows a 0.001 SUI stake on the %s card', async (action, creator) => {
		window.history.replaceState(null, '', '/pvp?action=' + action);
		client.sugar.getPvPCoinflipGamesPage.mockResolvedValue(
			lobbyPage([
				{
					...lobby,
					creator,
					coin_type: coins.sui.coinType,
					stake_per_player: '1000000',
				},
			]),
		);
		await render(PvPIntegrationPage);
		const card = container.querySelector('button[aria-label^="Select PvP lobby"]')?.parentElement;
		expect(card?.textContent).toContain('0.001SUI');
	});

	describe('cancelling an owned lobby with an unconfigured currency', () => {
		const lobbyCoinType = '0x6::foo::FOO';

		beforeEach(async () => {
			window.history.replaceState(null, '', '/pvp?action=cancel');
			client.sugar.getPvPCoinflipGamesPage.mockResolvedValue(
				lobbyPage([{ ...lobby, creator: accountA, coin_type: lobbyCoinType }]),
			);
			await render(PvPIntegrationPage);
			await flush(() =>
				container
					.querySelector<HTMLButtonElement>('button[aria-label^="Select PvP lobby"]')
					?.click(),
			);
		});

		it('keeps the lobby currency after changing the header coin', async () => {
			await flush(() => {
				container
					.querySelector('[aria-label="Select active coin"]')
					?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
			});
			const option = [...document.querySelectorAll('[role="option"]')].find((item) =>
				item.textContent?.toLowerCase().includes('usdc'),
			);
			expect(option).toBeDefined();
			await flush(() => {
				option?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
			});
			expect(getInput('cancelGameId').value).toBe(lobby.id);
			expect(container.textContent).toContain(`coinType: '${lobbyCoinType}'`);
			const cancelGame = client.sugar.tx.pvpCoinflip.cancelGame;
			cancelGame.mockClear();
			await flush(() => button('Sign and execute transaction')?.click());
			expect(cancelGame).toHaveBeenCalledWith({
				owner: accountA,
				gameId: lobby.id,
				coinType: lobbyCoinType,
			});
			expect(wallet.sign).toHaveBeenCalledWith({ transaction: { kind: 'unsigned cancel' } });
		});

		it.each([
			[
				'wallet change',
				async () => {
					wallet.account = { address: accountC };
					await render(PvPIntegrationPage);
				},
			],
			[
				'client change with the same owned game',
				async () => {
					client = mockClient();
					wallet.client = client;
					client.sugar.getPvPCoinflipGamesPage.mockResolvedValue(
						lobbyPage([{ ...lobby, creator: accountA, coin_type: lobbyCoinType }]),
					);
					await render(PvPIntegrationPage);
				},
			],
			[
				'registry refresh',
				async () => {
					client.sugar.getPvPCoinflipGamesPage.mockResolvedValue(lobbyPage([]));
					await flush(() => button('Refresh')?.click());
				},
			],
		] as const)('drops an unavailable lobby after a %s', async (_label, change) => {
			await change();
			expect(getInput('cancelGameId').value).toBe('');
			expect(button('Sign and execute transaction')?.disabled).toBe(true);
			expect(container.textContent).not.toContain(`coinType: '${lobbyCoinType}'`);
		});
	});

	it('reviews the exact visible lobby stake and passes the same cap to the mocked wallet', async () => {
		window.history.replaceState(null, '', '/pvp?game=pvp-coinflip&action=join');
		await render(PvPIntegrationPage);

		expect(button('Sign and execute transaction')?.disabled).toBe(true);
		expect(container.textContent).toContain('9007199254.740993');

		await flush(() =>
			container.querySelector<HTMLButtonElement>('button[aria-label^="Select PvP lobby"]')?.click(),
		);

		expect(container.querySelector<HTMLInputElement>('#pvpGameId')?.value).toBe(lobby.id);
		expect(container.querySelector('[aria-label="Select active coin"]')?.textContent).toContain(
			'usdc',
		);
		expect(container.textContent).toContain('maxStake: 9007199254740993n');
		expect(button('Sign and execute transaction')?.disabled).toBe(false);

		await flush(() => button('Sign and execute transaction')?.click());

		expect(client.sugar.tx.pvpCoinflip.joinGame).toHaveBeenLastCalledWith({
			owner: accountA,
			gameId: lobby.id,
			coinType: coins.usdc.coinType,
			maxStake: 9_007_199_254_740_993n,
		});
		expect(wallet.sign).toHaveBeenCalledWith({ transaction: { kind: 'unsigned join' } });

		client.sugar.getPvPCoinflipGamesPage.mockResolvedValue(
			lobbyPage([{ ...lobby, stake_per_player: '9007199254740994' }]),
		);
		await flush(() => {
			button('Refresh')?.click();
		});
		expect(container.textContent).toContain('9007199254.740994');
		expect(button('Sign and execute transaction')?.disabled).toBe(true);
		expect(container.textContent).not.toContain('maxStake: 9007199254740994n');
	});

	it.each([
		['standalone header', AppHeader],
		['integration shell', StandardIntegrationPage],
	])(
		'keeps balance responses scoped to the current account in the %s',
		async (_label, component) => {
			window.history.replaceState(null, '', '/standard?game=coinflip');
			const pending = Promise.withResolvers<BalanceResponse>();
			const balances = new Map([
				[accountA, Promise.resolve({ balance: { balance: '123000000000' } })],
				[accountB, pending.promise],
				[accountC, Promise.resolve({ balance: { balance: '789000000000' } })],
			]);
			client.getBalance.mockImplementation(({ owner }) => getBalanceResponse(balances, owner));

			await render(component);
			expect(display()).toContain('123,00');

			wallet.account = { address: accountB };
			await render(component);
			expect(display()).toContain('--,--');

			wallet.account = { address: accountC };
			await render(component);
			expect(display()).toContain('789,00');

			await flush(() => {
				pending.resolve({ balance: { balance: '456000000000' } });
			});
			expect(display()).toContain('789,00');
		},
	);

	it.each([
		{
			outcome: 'success',
			finish: (pending: PromiseWithResolvers<ReturnType<typeof kenoParameters>>) => {
				pending.resolve(kenoParameters());
			},
		},
		{
			outcome: 'failure',
			finish: (pending: PromiseWithResolvers<ReturnType<typeof kenoParameters>>) => {
				pending.reject(new Error('Previous settings unavailable'));
			},
		},
	])('ignores a late Keno settings $outcome after changing clients', async ({ finish }) => {
		window.history.replaceState(null, '', '/standard?game=keno');
		const pending = Promise.withResolvers<ReturnType<typeof kenoParameters>>();
		client.sugar.getGameParameters.mockReturnValue(pending.promise);
		await render(StandardIntegrationPage);
		client = mockClient();
		wallet.client = client;
		const parameters = kenoParameters();
		parameters.configs.contents = [];
		client.sugar.getGameParameters.mockResolvedValue(parameters);
		await render(StandardIntegrationPage);
		const submit = button('Sign and execute transaction');
		expect(submit?.disabled).toBe(true);
		await flush(() => {
			finish(pending);
		});
		expect(submit?.disabled).toBe(true);
		expect(container.textContent).toContain('No playable Keno board');
	});
	it('uses the selected Keno board limit for the input and transaction preview', async () => {
		window.history.replaceState(null, '', '/standard?game=keno');
		client.sugar.getGameParameters.mockResolvedValue(kenoParameters());
		await render(StandardIntegrationPage);

		const input = getInput('betCount');
		await flush(() => {
			Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, '6');
			input.dispatchEvent(new Event('input', { bubbles: true }));
		});
		expect(input.max).toBe('9');
		expect(input.value).toBe('6');

		expect(container.textContent).toContain('Select 1-5 positions from a 10 slot board');
		await selectKenoBoard(7);
		expect(container.textContent).toContain('Select 1-4 positions from a 12 slot board');
		expect(input.max).toBe('3');
		expect(input.value).toBe('3');
		expect(client.sugar.tx.createGameBet).toHaveBeenLastCalledWith(
			expect.objectContaining({ configId: 7, betCount: 3n }),
		);
		await selectKenoBoard(0);
		expect(input.max).toBe('9');
		expect(input.value).toBe('6');
		expect(client.sugar.tx.createGameBet).toHaveBeenLastCalledWith(
			expect.objectContaining({ configId: 0, betCount: 6n }),
		);
	});

	it.each([
		{ name: 'two disabled boards', boardCount: 2 },
		{ name: 'an empty board list', boardCount: 0 },
	])(
		'blocks Keno wallet approval for $name and restores it for a playable board',
		async ({ boardCount }) => {
			window.history.replaceState(null, '', '/standard?game=keno');
			const parameters = kenoParameters();
			parameters.configs.contents = parameters.configs.contents.slice(0, boardCount);
			for (const { value } of parameters.configs.contents) {
				value.is_playable = false;
			}
			client.sugar.getGameParameters.mockResolvedValue(parameters);
			await render(StandardIntegrationPage);
			const submit = button('Sign and execute transaction');
			expect(submit?.disabled).toBe(true);
			expect(container.textContent).toContain('No playable Keno board is available for this coin.');
			await flush(() => submit?.click());
			expect(wallet.sign).not.toHaveBeenCalled();

			const refreshed = kenoParameters();
			refreshed.configs.contents[0]!.value.is_playable = false;
			client = mockClient();
			client.sugar.getGameParameters.mockResolvedValue(refreshed);
			wallet.client = client;
			await render(StandardIntegrationPage);
			expect(submit?.disabled).toBe(false);
			await flush(() => submit?.click());
			expect(client.sugar.tx.createGameBet).toHaveBeenLastCalledWith(
				expect.objectContaining({ game: 'keno', configId: 7 }),
			);
			expect(wallet.sign).toHaveBeenCalledTimes(1);
		},
	);

	it.each(['plinko', 'soccer', 'wheel'])(
		'only enables %s approval with a playable loaded config',
		async (game) => {
			window.history.replaceState(null, '', `/standard?game=${game}`);
			const value = {
				min_stake: '1',
				max_stake: '10',
				is_playable: false,
				num_rows: 1,
				num_cases: 1,
				multipliers: [1],
				shot_zone_ids: [1],
				shot_zone_multipliers: [1],
			};
			const parameters = {
				min_stake: '1',
				max_stake: '10',
				max_number_of_balls: 1,
				max_number_of_spins: 1,
				max_number_of_shots: 1,
				countries: { contents: [] },
				configs: { contents: [{ key: 1, value }] },
			};
			client.sugar.getGameParameters.mockResolvedValue(parameters);
			await render(StandardIntegrationPage);
			const submit = button('Sign and execute transaction');
			expect(submit?.disabled).toBe(true);
			expect(container.textContent).toContain('No playable configuration');
			value.is_playable = true;
			client = mockClient();
			wallet.client = client;
			client.sugar.getGameParameters.mockResolvedValue(parameters);
			await render(StandardIntegrationPage);
			expect(submit?.disabled).toBe(false);
		},
	);

	it('allows a manually entered Keno board when game parameters are unavailable', async () => {
		window.history.replaceState(null, '', '/standard?game=keno');
		client.sugar.getGameParameters.mockRejectedValue(new Error('Settings unavailable'));
		await render(StandardIntegrationPage);
		const input = getInput('kenoConfigId');
		await flush(() => {
			Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, '12');
			input.dispatchEvent(new Event('input', { bubbles: true }));
		});
		const submit = button('Sign and execute transaction');
		expect(submit?.disabled).toBe(false);
		await flush(() => submit?.click());
		expect(client.sugar.tx.createGameBet).toHaveBeenLastCalledWith(
			expect.objectContaining({ game: 'keno', configId: 12 }),
		);
		expect(wallet.sign).toHaveBeenCalledTimes(1);
	});

	it('clamps Soccer stake to the selected configuration on blur', async () => {
		window.history.replaceState(null, '', '/standard?game=soccer');
		const parameters = {
			min_stake: '1000000000',
			max_stake: '100000000000',
			max_number_of_shots: 1,
			countries: { contents: [{ key: 1, value: 'France' }] },
			configs: {
				contents: [
					{
						key: 1,
						value: {
							min_stake: '5000000000',
							max_stake: '10000000000',
							is_playable: true,
							shot_zone_ids: [1],
							shot_zone_multipliers: [1],
						},
					},
				],
			},
		};
		client.sugar.getGameParameters.mockResolvedValue(parameters);
		await render(StandardIntegrationPage);
		await selectOption({ trigger: 'soccerCountryId', label: 'France (1)' });
		await selectOption({ trigger: 'soccerShotZoneId', label: 'Zone 1 (x1)' });
		const input = getInput('stake');
		await flush(() => {
			input.focus();
			Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, '30');
			input.dispatchEvent(new Event('input', { bubbles: true }));
		});
		await flush(() => {
			input.blur();
		});
		expect(input.value).toBe('10');
		expect(client.sugar.tx.createGameBet).toHaveBeenLastCalledWith(
			expect.objectContaining({ game: 'soccer', stake: 10_000_000_000n }),
		);
	});

	it('clamps the visible stake field to the exact on-chain bound on blur', async () => {
		window.history.replaceState(null, '', '/standard?game=coinflip');
		client.sugar.getGameParameters.mockResolvedValue({
			min_stake: '9007199254740992001',
			max_stake: '9007199254740992003',
		});
		await render(StandardIntegrationPage);

		const input = getInput('stake');
		const entered = '9007199254,740992004';
		await flush(() => {
			input.focus();
			Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(
				input,
				entered,
			);
			input.dispatchEvent(new Event('input', { bubbles: true }));
		});
		expect(input.value).toBe(entered);
		expect(client.sugar.tx.createGameBet).toHaveBeenLastCalledWith(
			expect.objectContaining({ stake: 9_007_199_254_740_992_004n }),
		);

		await flush(() => {
			input.blur();
		});
		expect(input.value).toBe('9007199254.740992003');
		expect(client.sugar.tx.createGameBet).toHaveBeenLastCalledWith(
			expect.objectContaining({ stake: 9_007_199_254_740_992_003n }),
		);
	});
});

describe('play session bets', () => {
	afterEach(() => {
		sessionKeys.addresses = [];
	});

	it('signs a standard bet with the session key instead of the wallet', async () => {
		window.history.replaceState(null, '', '/standard?game=coinflip');
		const keypair = Ed25519Keypair.generate();
		const allowances = [
			{
				coinType: coins.sui.coinType,
				allowanceId: accountC,
				capId: accountB,
				status: 'active' as const,
			},
		];
		const session = { address: keypair.toSuiAddress(), termsId: accountB, allowances };
		const objectIds = { nftV1Factory: accountB, playSessionRegistry: accountB };
		const packageIds = { nftV1: accountC, playSession: accountC };
		vi.spyOn(client.sugar, 'getConfig').mockReturnValue({ coins, objectIds, packageIds });
		const unsignedBet = { kind: 'unsigned session bet' };
		client.sugar.tx.createGameBet.mockReturnValue(unsignedBet);
		sessionSigner.signAndExecuteTransaction.mockRejectedValue(
			new Error('Mock session key stopped execution.'),
		);
		// After a reload, the session is found again from the browser's key and the chain.
		sessionKeys.addresses = [session.address];
		client.sugar.getPlaySession.mockResolvedValue({
			termsId: session.termsId,
			allowances,
			expiresAtMs: Date.now() + 60_000,
			name: 'Laptop',
		});
		await render(StandardIntegrationPage);
		expect(container.textContent).not.toContain('session: {');

		await flush(() => container.querySelector<HTMLButtonElement>('#use-play-session')?.click());
		expect(client.sugar.tx.createGameBet).toHaveBeenLastCalledWith(
			expect.objectContaining({ owner: accountA, session }),
		);
		expect(container.textContent).toContain(`termsId: '${session.termsId}',`);
		expect(container.textContent).toContain('await sessionKeypair.signAndExecuteTransaction(');

		await flush(() => button('Sign and execute transaction')?.click());
		expect(sessionSigner.signAndExecuteTransaction).toHaveBeenCalledWith(
			expect.objectContaining({ transaction: unsignedBet }),
		);
		expect(wallet.sign).not.toHaveBeenCalled();
		expect(container.textContent).toContain('Mock session key stopped execution.');
	});

	it('shows the switch disabled without a session in this browser', async () => {
		window.history.replaceState(null, '', '/standard?game=coinflip');
		const objectIds = { nftV1Factory: accountB, playSessionRegistry: accountB };
		const packageIds = { nftV1: accountC, playSession: accountC };
		vi.spyOn(client.sugar, 'getConfig').mockReturnValue({ coins, objectIds, packageIds });

		await render(StandardIntegrationPage);
		expect(container.querySelector<HTMLButtonElement>('#use-play-session')?.disabled).toBe(true);
	});
});

describe('NFT ownership pagination', () => {
	it('follows an empty page and reads the last page even when it carries a cursor', async () => {
		const list = client.core.listOwnedObjects;
		list
			.mockResolvedValueOnce({ objects: [], cursor: 'next', hasNextPage: true })
			.mockResolvedValueOnce({
				objects: [{ content: new Uint8Array() }],
				cursor: 'unused',
				hasNextPage: false,
			});
		await render(NftPage);
		expect(list.mock.calls.map(([request]) => request.cursor)).toEqual([null, 'next']);
		expect(container.textContent).toContain('Owned spec');
	});

	it.each([null, '', 'first'])('reports invalid continuation %j', async (cursor) => {
		const list = client.core.listOwnedObjects;
		list
			.mockResolvedValueOnce({ objects: [], cursor: 'first', hasNextPage: true })
			.mockResolvedValueOnce({ objects: [], cursor: 'second', hasNextPage: true })
			.mockResolvedValueOnce({ objects: [], cursor, hasNextPage: true });
		await render(NftPage);
		expect(list).toHaveBeenCalledTimes(3);
		expect(container.textContent).toContain('missing or repeated continuation cursor');
	});
});

describe('referral page', () => {
	it('keeps the submitted claim visible after reading the amounts again', async () => {
		wallet.sign.mockResolvedValue({
			$kind: 'Transaction',
			Transaction: { digest: 'claim-digest' },
		});
		await render(ReferralPage);
		await flush(() => button('Claim')?.click());

		expect(client.waitForTransaction).toHaveBeenCalledWith({ digest: 'claim-digest' });
		expect(client.sugar.view.referral.getCommission).toHaveBeenCalledTimes(4);
		expect(container.textContent).toContain('claim-digest');
	});

	it('ignores a claim of the previous wallet', async () => {
		const pending = Promise.withResolvers<never>();
		wallet.sign.mockReturnValue(pending.promise);
		await render(ReferralPage);
		await flush(() => button('Claim')?.click());
		wallet.account = { address: accountB };
		await render(ReferralPage);
		await flush(() => {
			pending.reject(new Error('Rejected by the previous wallet.'));
		});

		expect(container.textContent).not.toContain('Rejected by the previous wallet.');
		expect(button('Refresh')?.disabled).toBe(false);
	});
});

describe('play session page', () => {
	afterEach(() => {
		sessionKeys.addresses = [];
	});

	it('reports a refund that failed after the session closed', async () => {
		const allowance = {
			coinType: coins.sui.coinType,
			allowanceId: accountC,
			capId: accountB,
			status: 'active',
			spender: accountB,
			stakeLimit: null,
			spent: 0n,
			expiresAtMs: Date.now() + 3_600_000,
			name: 'Laptop',
			openingDigest: 'opening',
		};
		Object.assign(client.sugar, {
			getPlaySessionAllowances: () => Promise.resolve([allowance]),
		});
		Object.assign(client.sugar.tx, {
			playSession: { revoke: () => ({ kind: 'revoke' }), end: () => ({ kind: 'end' }) },
		});
		sessionKeys.addresses = [accountB];
		client.sugar.getPlaySession.mockResolvedValue({
			termsId: accountB,
			allowances: [allowance],
			expiresAtMs: allowance.expiresAtMs,
			name: allowance.name,
		});
		wallet.sign.mockResolvedValue({ $kind: 'Transaction', Transaction: { digest: 'closed' } });
		sessionSigner.signAndExecuteTransaction.mockRejectedValue(new Error('Fullnode offline.'));

		await render(PlaySessionPage);
		await flush(() => button('Close')?.click());

		await vi.waitFor(() => {
			expect(container.textContent).toContain('Session closed');
		});
		expect(container.textContent).toContain('could not be confirmed: Fullnode offline.');
	});

	it('shows a failed read instead of offering to open another session', async () => {
		const config = {
			...client.sugar.getConfig(),
			packageIds: { nftV1: accountC, playSession: accountB },
			objectIds: { nftV1Factory: accountB, playSessionRegistry: accountC },
		};
		Object.assign(client.sugar, {
			getConfig: () => config,
			getPlaySessionAllowances: readNoAllowances,
		});
		sessionKeys.addresses = [accountB];
		client.sugar.getPlaySession.mockRejectedValue(new Error('Fullnode offline.'));

		await render(PlaySessionPage);

		await vi.waitFor(() => {
			expect(container.textContent).toContain('Your session could not be read: Fullnode offline.');
		});
		expect(container.textContent).not.toContain('Open session');
	});
});
