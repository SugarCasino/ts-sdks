// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
	ANIMATION_PART_ATTRIBUTE,
	GESTURE_ATTRIBUTE,
} from '../../../../src/constants/data-attributes.js';
import { SuiFrenImage as EmbeddedSuiFrenImage } from '../../../../src/embed.js';
import { ACCESSORIES } from '../../../../src/helpers/accessories/accessory-catalogue.js';
import { ANIMATION_PART_PIVOTS } from '../../../../src/helpers/animation/parts.js';
import { SuiFrenImage } from '../../../../src/index.js';
import { parseMatrix } from '../../../../src/utils/matrix.js';

const capy = {
	mainColor: 'a87c4c',
	secondaryColor: 'd5cbb1',
	skin: 'basic',
	expression: 'bigSmile',
	earShape: 'default',
} as const;

const restingArm = '1002.9,1719.3';

describe.each([
	['embedded', EmbeddedSuiFrenImage],
	['asset', SuiFrenImage],
] as const)('%s capy gestures', (_name, Image) => {
	it('draws point on the foreground arm only when free', () => {
		const markup = renderToStaticMarkup(<Image attributes={capy} gesture="point" />);
		expect(markup.indexOf(`${GESTURE_ATTRIBUTE}="point"`)).toBeGreaterThan(
			markup.indexOf(`${ANIMATION_PART_ATTRIBUTE}="head"`),
		);
		const props = {
			attributes: capy,
			accessories: [ACCESSORIES.find((item) => item.name === 'microphone')!],
		};
		expect(renderToStaticMarkup(<Image {...props} gesture="point" />)).toBe(
			renderToStaticMarkup(<Image {...props} />),
		);
	});

	it('points the thumb below the palm in the thumbs-down pose', () => {
		const markup = renderToStaticMarkup(<Image attributes={capy} gesture="thumbs_down" />);
		const transform = markup.match(
			new RegExp(`${GESTURE_ATTRIBUTE}="thumbs_down"[^>]*><g transform="([^"]+)"`, 'u'),
		);
		const matrix = parseMatrix(transform?.[1]);
		expect(matrix).not.toBeNull();
		const [, b, , d] = matrix!;
		expect(b * (97 - 35) + d * (124 - 140)).toBeGreaterThan(0);
	});
	it('uses one foreground posed hand and leaves the resting pose unchanged by default', () => {
		const resting = renderToStaticMarkup(<Image attributes={capy} />);
		const raised = renderToStaticMarkup(<Image attributes={capy} gesture="thumbs_up" />);
		expect(resting).not.toContain(GESTURE_ATTRIBUTE);
		expect(resting).toContain(restingArm);
		expect(raised.match(new RegExp(`${GESTURE_ATTRIBUTE}="thumbs_up"`, 'gu'))).toHaveLength(1);
		expect(raised).not.toContain(restingArm);
		expect(raised).toContain('viewBox="0 -200 3000 3000"');
		expect(raised.indexOf(GESTURE_ATTRIBUTE)).toBeGreaterThan(
			raised.indexOf(`${ANIMATION_PART_ATTRIBUTE}="head"`),
		);
	});
	it('keeps the thumb up and the wrist toward the belly with the small down-left offset', () => {
		const raised = renderToStaticMarkup(<Image attributes={capy} gesture="thumbs_up" />);
		const transform = raised.match(
			new RegExp(String.raw`${GESTURE_ATTRIBUTE}="thumbs_up"[\s\S]*?<g transform="([^"]+)"`, 'u'),
		);
		expect(transform).not.toBeNull();
		const matrix = parseMatrix(transform![1])!;
		const point = (x: number, y: number) => ({
			x: matrix[0] * x + matrix[2] * y + matrix[4],
			y: matrix[1] * x + matrix[3] * y + matrix[5],
		});
		const palm = point(35, 140);
		const wrist = point(35, 108);
		const thumbTip = point(97, 124);
		expect(thumbTip.y).toBeLessThan(palm.y);
		expect(wrist.x).toBeGreaterThan(palm.x);
		expect(wrist.y).toBeGreaterThan(palm.y);
		const shoulder = point(76.45, 13.65);
		const nativeShoulder = ANIMATION_PART_PIVOTS.leftArm;
		expect(shoulder.x).toBeCloseTo(nativeShoulder.x - 35, 2);
		expect(shoulder.y).toBeCloseTo(nativeShoulder.y + 35, 2);
	});
	it.each(['thumbs_up', 'thumbs_down', 'point'] as const)(
		'extends the hand past the wizard robe cuff for %s, but not past a cardigan',
		(gesture) => {
			const hand = (name?: string) => {
				const accessories = ACCESSORIES.filter((item) => item.name === name);
				const markup = renderToStaticMarkup(
					<Image attributes={capy} accessories={accessories} gesture={gesture} />,
				);
				const transform = markup.match(
					new RegExp(`${GESTURE_ATTRIBUTE}="${gesture}"[^>]*><g transform="([^"]+)"`, 'u'),
				);
				const [a, b, c, d, x, y] = parseMatrix(transform?.[1])!;
				return { x: a * 33.7 + c * 133.5 + x, y: b * 33.7 + d * 133.5 + y };
			};
			const bare = hand();
			const robe = hand('wizard robe');
			expect(Math.hypot(robe.x - bare.x, robe.y - bare.y)).toBeGreaterThan(40);
			expect(hand('cardigan')).toEqual(bare);
		},
	);
	it('uses one continuous outline without an added thumb ellipse or a clipped wrist splice', () => {
		const raised = renderToStaticMarkup(<Image attributes={capy} gesture="thumbs_up" />);
		const gesture = raised.slice(raised.indexOf(`${GESTURE_ATTRIBUTE}="thumbs_up"`));
		expect(gesture).not.toContain('<ellipse');
		expect(gesture).not.toContain('<clipPath');
		expect(gesture.match(/stroke="#000"/gu)).toHaveLength(1);
	});
	it.each(['thumbs_up', 'thumbs_down', 'point'] as const)(
		'does not change a head portrait with %s',
		(gesture) => {
			expect(
				renderToStaticMarkup(<Image attributes={capy} detail="head" gesture={gesture} />),
			).toBe(renderToStaticMarkup(<Image attributes={capy} detail="head" />));
		},
	);
	it.each(['thumbs_up', 'thumbs_down', 'point'] as const)(
		'preserves the grip when holding an object with %s',
		(gesture) => {
			const object = ACCESSORIES.find((accessory) => accessory.name === 'microphone')!;
			const props = { attributes: capy, accessories: [object] };
			expect(renderToStaticMarkup(<Image {...props} gesture={gesture} />)).toBe(
				renderToStaticMarkup(<Image {...props} />),
			);
		},
	);
});

describe('Capy point geometry', () => {
	it('point preserves the native shoulder-to-wrist distance', () => {
		const markup = renderToStaticMarkup(<EmbeddedSuiFrenImage attributes={capy} gesture="point" />);
		const transform = markup.match(
			new RegExp(`${GESTURE_ATTRIBUTE}="[^"]+"[^>]*><g transform="([^"]+)"`, 'u'),
		);
		const matrix = parseMatrix(transform?.[1])!;
		const point = (x: number, y: number) => ({
			x: matrix[0] * x + matrix[2] * y + matrix[4],
			y: matrix[1] * x + matrix[3] * y + matrix[5],
		});
		const shoulder = ANIMATION_PART_PIVOTS.leftArm;
		const wrist = point(36.2, 109.35);
		expect(Math.hypot(wrist.x - shoulder.x, wrist.y - shoulder.y)).toBeCloseTo(
			2.9166107177734375 * Math.hypot(36.2 - 76.45, 109.35 - 13.65),
			2,
		);
	});
});
