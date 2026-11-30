import { describe, expect, it } from 'vitest';
import { clampStakeValue, toAtomicAmount } from '@/lib/sugar-app';

describe('stake input', () => {
	it.each(['2.5', '2,5', '  002,500  '])('preserves supported input %j within bounds', (input) => {
		expect(clampStakeValue(input, { min: '1', max: '3' }, 9)).toBe(input);
		expect(toAtomicAmount(input, 9)).toBe(2_500_000_000n);
	});

	it('clamps a single base unit outside either bound at a large stake', () => {
		const range = { min: '9007199254.740992001', max: '9007199254.740992003' };
		expect(clampStakeValue('9007199254.740992000', range, 9)).toBe(range.min);
		expect(clampStakeValue('9007199254,740992004', range, 9)).toBe(range.max);
		expect(clampStakeValue(range.min, range, 9)).toBe(range.min);
		expect(clampStakeValue(range.max, range, 9)).toBe(range.max);
	});

	it('applies only the minimum to PvP create stakes', () => {
		const range = { min: '0.000002', max: '0.000002', kind: 'minimum' as const };
		expect(clampStakeValue('0,000001', range, 6)).toBe(range.min);
		expect(clampStakeValue('0,000003', range, 6)).toBe('0,000003');
	});

	it.each([
		['', 'Stake is required.'],
		['abc', 'Stake must be a positive number.'],
		['1e3', 'Stake must be a positive number.'],
		['1.0000001', 'Stake supports up to 6 decimal places for this coin.'],
	])('leaves invalid input %j for validation', (input, message) => {
		expect(clampStakeValue(input, { min: '2', max: '3' }, 6)).toBe(input);
		expect(() => toAtomicAmount(input, 6)).toThrow(message);
	});
});
