import { describe, expect, it } from 'vitest';
import { summarizeStandardGameParameters } from '@/lib/on-chain-parameters';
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

describe('on-chain stake ranges', () => {
	const limits = { id: '0x1', min_stake: '1', max_stake: '9007199254740993' };
	const config = { min_stake: '10', max_stake: '999', is_playable: true };
	const cases = [
		[
			'plinko',
			{
				...limits,
				max_number_of_balls: '2',
				configs: { contents: [{ key: 0, value: { ...config, num_rows: 2, multipliers: [] } }] },
			},
		],
		[
			'wheel',
			{
				...limits,
				max_number_of_spins: '2',
				configs: { contents: [{ key: 0, value: { ...config, num_cases: 2, multipliers: [] } }] },
			},
		],
		[
			'soccer',
			{
				...limits,
				max_number_of_shots: '2',
				countries: { contents: [] },
				configs: {
					contents: [
						{
							key: 0,
							value: {
								...config,
								shot_zone_ids: [],
								shot_zone_win_weights: [],
								shot_zone_multipliers: [],
								shot_zone_goal_outcome_codes: [],
								shot_zone_miss_outcome_codes: [],
							},
						},
					],
				},
			},
		],
	] satisfies Array<
		[
			Parameters<typeof summarizeStandardGameParameters>[0]['game'],
			Parameters<typeof summarizeStandardGameParameters>[0]['parameters'],
		]
	>;

	it.each(cases)(
		'formats game and configuration bounds independently for %s',
		(game, parameters) => {
			const summary = summarizeStandardGameParameters({ game, parameters, decimals: 3 });
			expect(summary.stakeRange).toEqual({ kind: 'range', min: '0.001', max: '9007199254740.993' });
			expect(summary.configOptions?.[0]?.stakeRange).toEqual({
				kind: 'range',
				min: '0.01',
				max: '0.999',
			});
		},
	);
});
