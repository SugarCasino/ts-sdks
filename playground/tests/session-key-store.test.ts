import { describe, expect, it, vi } from 'vitest';
import type { SugarClient } from '@sugarcasino/sdk';
import { deleteEndedSessionKey, listSessionKeys, SESSION_IDLE_MS } from '@/lib/session-key-store';

const stores = vi.hoisted(() => new Map<string, Map<string, unknown>>());
const idb = vi.hoisted(() => ({ store: (name: string) => stores.get(name) ?? new Map() }));

vi.mock('idb-keyval', () => ({
	createStore: (name: string) => {
		stores.set(name, new Map());
		return name;
	},
	del: (key: string, store: string) => {
		stores.get(store)?.delete(key);
		return Promise.resolve();
	},
	keys: (store: string) => Promise.resolve([...(stores.get(store)?.keys() ?? [])]),
	getMany: (list: Array<string>, store: string) =>
		Promise.resolve(list.map((key) => stores.get(store)?.get(key))),
}));

const KEYS = 'sugar-playground:session-keys';
const ACTIVITY = 'sugar-playground:session-activity';

const owner = `0x${'1'.repeat(64)}`;
const address = `0x${'2'.repeat(64)}`;

function clientFinding(found: unknown) {
	const getPlaySession = vi.fn<() => Promise<unknown>>(() =>
		found instanceof Error ? Promise.reject(found) : Promise.resolve(found),
	);
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only getPlaySession is read.
	return { sugar: { getPlaySession } } as unknown as { sugar: SugarClient };
}

// Audit L5: a failed or unknown opening never loses the key of a live allowance.
describe('deleteEndedSessionKey', () => {
	it('keeps the key while a session still names it', async () => {
		idb.store(KEYS).set(address, 'key');
		await deleteEndedSessionKey({ client: clientFinding({ termsId: '0x3' }), owner, address });
		expect(idb.store(KEYS).has(address)).toBe(true);
	});

	it('keeps the key when the chain cannot be read', async () => {
		idb.store(KEYS).set(address, 'key');
		await expect(
			deleteEndedSessionKey({ client: clientFinding(new Error('offline')), owner, address }),
		).rejects.toThrow('offline');
		expect(idb.store(KEYS).has(address)).toBe(true);
	});

	it('deletes the key once no session names it', async () => {
		idb.store(KEYS).set(address, 'key');
		await deleteEndedSessionKey({ client: clientFinding(null), owner, address });
		expect(idb.store(KEYS).has(address)).toBe(false);
	});
});

// Audit M4: a reload re-arms only a key this browser used within the idle limit.
describe('listSessionKeys', () => {
	it('leaves out a key idle for the idle limit or never marked active', async () => {
		const now = 10 * SESSION_IDLE_MS;
		const idle = `0x${'3'.repeat(64)}`;
		const unmarked = `0x${'4'.repeat(64)}`;
		for (const key of [address, idle, unmarked]) {
			idb.store(KEYS).set(key, 'key');
		}
		idb.store(ACTIVITY).set(address, now - SESSION_IDLE_MS + 1);
		idb.store(ACTIVITY).set(idle, now - SESSION_IDLE_MS);

		expect(await listSessionKeys(now)).toStrictEqual([address]);
	});
});
