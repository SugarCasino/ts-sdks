import { describe, expect, it } from 'vitest';
import type { SugarClient } from '@sugarcasino/sdk';
import { findSessionOwner } from '@/lib/find-session-owner';

const candidates = ['0x1', '0x2', '0x3'];

function clientWith(allowances: Record<string, Array<unknown> | Error>) {
	const getPlaySessionAllowances = ({ owner }: { owner: string }) => {
		const found = allowances[owner] ?? [];
		return found instanceof Error ? Promise.reject(found) : Promise.resolve(found);
	};
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only getPlaySessionAllowances is read.
	return { sugar: { getPlaySessionAllowances } } as unknown as { sugar: SugarClient };
}

describe('findSessionOwner', () => {
	it('returns the candidate with a session, even when another lookup fails', async () => {
		const client = clientWith({ '0x1': new Error('offline'), '0x2': [{}] });
		expect(await findSessionOwner({ client, candidates })).toBe('0x2');
	});

	it('returns null when no candidate has a session', async () => {
		expect(await findSessionOwner({ client: clientWith({}), candidates })).toBeNull();
	});

	it('returns null when the chain cannot be read', async () => {
		const offline = new Error('offline');
		const client = clientWith({ '0x1': offline, '0x2': offline, '0x3': offline });
		expect(await findSessionOwner({ client, candidates })).toBeNull();
	});
});
