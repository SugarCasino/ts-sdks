// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TALK_MICROPHONE_PRESET } from '../../../../src/animation/presets/core.js';
import { ACCESSORIES } from '../../../../src/constants/accessories.js';
import {
	ANIMATION_PART_ATTRIBUTE,
	GESTURE_ATTRIBUTE,
} from '../../../../src/constants/animation-attributes.js';
import { SuiFrenImage as EmbeddedSuiFrenImage } from '../../../../src/embed.js';
import { SuiFrenImage } from '../../../../src/index.js';
import type { AnimationConfig } from '../../../../src/types/animation.type.js';
import { parseMatrix } from '../../../../src/utils/matrix.js';

const shark = {
	mainColor: '6fbbee',
	secondaryColor: 'e6fbff',
	skin: 'basic',
	expression: 'happy',
	finStyle: 'classic',
} as const;

describe.each([
	['embedded', EmbeddedSuiFrenImage],
	['asset', SuiFrenImage],
] as const)('%s bullshark gestures', (_name, Image) => {
	it('draws point on the foreground arm only when free', () => {
		const markup = renderToStaticMarkup(<Image attributes={shark} gesture="point" />);
		expect(markup.indexOf(`${GESTURE_ATTRIBUTE}="point"`)).toBeGreaterThan(
			markup.indexOf(`${ANIMATION_PART_ATTRIBUTE}="head"`),
		);
		const props = {
			attributes: shark,
			accessories: [ACCESSORIES.find((item) => item.name === 'microphone')!],
		};
		expect(renderToStaticMarkup(<Image {...props} gesture="point" />)).toBe(
			renderToStaticMarkup(<Image {...props} />),
		);
	});

	it('points the thumb below the palm in the thumbs-down pose', () => {
		const markup = renderToStaticMarkup(<Image attributes={shark} gesture="thumbs_down" />);
		const transform = markup.match(
			new RegExp(`${GESTURE_ATTRIBUTE}="thumbs-down"[^>]*><g transform="([^"]+)"`, 'u'),
		);
		const matrix = parseMatrix(transform?.[1]);
		expect(matrix).not.toBeNull();
		const [, b, , d] = matrix!;
		expect(b * (97 - 35) + d * (124 - 140)).toBeGreaterThan(0);
	});
	it('replaces the resting arm with one foreground thumbs-up in the shark color', () => {
		const resting = renderToStaticMarkup(<Image attributes={shark} />);
		const raised = renderToStaticMarkup(<Image attributes={shark} gesture="thumbs_up" />);
		expect(resting).not.toContain(GESTURE_ATTRIBUTE);
		expect(resting).toContain('1002.9,1719.3');
		expect(raised).not.toContain('1002.9,1719.3');
		expect(raised.match(new RegExp(`${GESTURE_ATTRIBUTE}="thumbs-up"`, 'gu'))).toHaveLength(1);
		const gesture = raised.slice(raised.indexOf(GESTURE_ATTRIBUTE));
		expect(gesture).toContain('fill="#6fbbee"');
		expect(gesture).not.toContain('#4e4943');
		expect(raised.indexOf(GESTURE_ATTRIBUTE)).toBeGreaterThan(
			raised.indexOf(`${ANIMATION_PART_ATTRIBUTE}="head"`),
		);
	});

	it.each(['thumbs_up', 'thumbs_down', 'point'] as const)(
		'leaves head portraits unchanged with %s',
		(gesture) => {
			expect(
				renderToStaticMarkup(<Image attributes={shark} detail="head" gesture={gesture} />),
			).toBe(renderToStaticMarkup(<Image attributes={shark} detail="head" />));
		},
	);

	it.each(ACCESSORIES.filter((accessory) => accessory.type === 'object'))(
		'preserves the native grip for $name',
		(object) => {
			const props = { attributes: shark, accessories: [object] };
			expect(renderToStaticMarkup(<Image {...props} gesture="thumbs_up" />)).toBe(
				renderToStaticMarkup(<Image {...props} />),
			);
		},
	);

	it.each([null, { preset: TALK_MICROPHONE_PRESET }] satisfies Array<AnimationConfig | null>)(
		'preserves foreground held objects with animation %j',
		(animation) => {
			const microphone = ACCESSORIES.find((accessory) => accessory.name === 'microphone')!;
			const object = {
				...microphone,
				renderOptions: {
					...microphone.renderOptions,
					foreground: true,
					animationPart: 'leftArm' as const,
				},
			};
			const props = { attributes: shark, accessories: [object], animation };
			expect(renderToStaticMarkup(<Image {...props} gesture="thumbs_up" />)).toBe(
				renderToStaticMarkup(<Image {...props} />),
			);
		},
	);
});
