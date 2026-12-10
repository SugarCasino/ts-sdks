import { describe, expect, it, vi } from 'vitest';
import type { SugarClient } from '@sugarcasino/sdk';
import { deleteEndedSessionKey } from '@/lib/session-key-store';

const idb = vi.hoisted(() => new Map<string, unknown>());

vi.mock('idb-keyval', () => ({
	createStore: () => 'store',
	del: (key: string) => {
		idb.delete(key);
		return Promise.resolve();
	},
}));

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
		idb.set(address, 'key');
		await deleteEndedSessionKey({ client: clientFinding({ termsId: '0x3' }), owner, address });
		expect(idb.has(address)).toBe(true);
	});

	it('keeps the key when the chain cannot be read', async () => {
		idb.set(address, 'key');
		await expect(
			deleteEndedSessionKey({ client: clientFinding(new Error('offline')), owner, address }),
		).rejects.toThrow('offline');
		expect(idb.has(address)).toBe(true);
	});

	it('deletes the key once no session names it', async () => {
		idb.set(address, 'key');
		await deleteEndedSessionKey({ client: clientFinding(null), owner, address });
		expect(idb.has(address)).toBe(false);
	});
});
