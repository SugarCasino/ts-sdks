import { normalizeStructTag } from '@mysten/sui/utils';
import { act, type ComponentType, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SugarClient } from '@sugarcasino/sdk';
import { AppHeader } from '@/components/app-header';
import { PvPIntegrationPage, StandardIntegrationPage } from '@/components/integration-shell';
import { NftPage } from '@/components/nft-page';

const wallet = vi.hoisted(() => ({
	account: { address: '' },
	client: null as ReturnType<typeof mockClient> | null,
	sign: vi.fn<
		(options: { transaction: { kind: string } }) => Promise<{
			$kind: 'FailedTransaction';
			FailedTransaction: { status: { error: { message: string } } };
		}>
	>(),
}));

vi.mock('@mysten/dapp-kit-react', () => ({
	useCurrentAccount: () => wallet.account,
	useCurrentClient: () => wallet.client,
	useDAppKit: () => ({ signAndExecuteTransaction: wallet.sign }),
}));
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
	sui: { coinType: normalizeStructTag('0x2::sui::SUI'), decimals: 9 },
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
			getPvPCoinflipGames: vi.fn<() => Promise<Array<typeof lobby>>>().mockResolvedValue([lobby]),
			tx: {
				createGameBet:
					vi.fn<(options: Parameters<SugarClient['tx']['createGameBet']>[0]) => void>(),
				pvpCoinflip: {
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

function getStakeInput() {
	const input = container.querySelector<HTMLInputElement>('#stake');
	if (!input) {
		throw new Error('Stake input is missing.');
	}
	return input;
}

function display() {
	return container.querySelector('[aria-label="Select active coin"]')?.textContent;
}

function button(label: string) {
	return [...container.querySelectorAll('button')].find(
		(element) => element.textContent?.trim() === label,
	);
}

describe('Playground wallet flows', () => {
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

		client.sugar.getPvPCoinflipGames.mockResolvedValue([
			{ ...lobby, stake_per_player: '9007199254740994' },
		]);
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

	it('clamps the visible stake field to the exact on-chain bound on blur', async () => {
		window.history.replaceState(null, '', '/standard?game=coinflip');
		client.sugar.getGameParameters.mockResolvedValue({
			min_stake: '9007199254740992001',
			max_stake: '9007199254740992003',
		});
		await render(StandardIntegrationPage);

		const input = getStakeInput();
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
