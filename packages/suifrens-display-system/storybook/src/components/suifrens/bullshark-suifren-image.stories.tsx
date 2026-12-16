// Adapted by Sugar from the SuiFrens Display System by Mysten Labs.
// Copyright (c) Sugar (modifications)
// SPDX-License-Identifier: Apache-2.0

import {
	BULLSHARK_FIN_STYLES,
	type BullsharkAttributes,
} from '@sugarcasino/suifrens-display-system/attributes';
import preview from '../../../.storybook/preview.js';
import { DEFAULT_BULLSHARK_ATTRIBUTES } from '../../utils/default-attributes.js';
import { SuiLogo } from '../logos/SuiLogo.js';
import { characterControls } from './character-controls.js';
import {
	type CharacterArgs,
	CharacterPreview,
	ExpressionGallery,
	ExpressionTransitionPreview,
} from './ExpressionCard.js';

type Args = CharacterArgs<BullsharkAttributes>;

const meta = preview.type<{ args: Args }>().meta({
	title: 'Suifrens/Characters/Bullshark',
	render: (args) => <CharacterPreview {...args} />,
	argTypes: {
		...characterControls,
		finStyle: { control: 'select', options: BULLSHARK_FIN_STYLES },
	},
	tags: ['0.0.1'],
});

export const Basic = meta.story({
	argTypes: { expression: { table: { disable: true } } },
	render: (props) => <CharacterPreview {...props} preview={ExpressionGallery} />,
	args: DEFAULT_BULLSHARK_ATTRIBUTES,
});

export const ExpressionTransition = meta.story({
	...Basic.input,
	render: (props) => <CharacterPreview {...props} preview={ExpressionTransitionPreview} />,
});

export const Cheetah = meta.story({
	...Basic.input,
	args: {
		mainColor: 'fb825c',
		secondaryColor: 'fff1d6',
		skin: 'cheetah',
		finStyle: 'classic',
	},
});

export const Fox = meta.story({
	...Basic.input,
	args: {
		mainColor: 'da8e2f',
		secondaryColor: 'fccd31',
		skin: 'fox',
		finStyle: 'classic',
	},
});

export const Panda = meta.story({
	...Basic.input,
	args: {
		mainColor: '707070',
		secondaryColor: 'fccd31',
		skin: 'panda',
		finStyle: 'classic',
	},
});

export const Stripes = meta.story({
	...Basic.input,
	args: {
		mainColor: 'fff1d6',
		secondaryColor: '707070',
		skin: 'stripes',
		finStyle: 'classic',
	},
});

export const Dalmation = meta.story({
	...Basic.input,
	args: {
		mainColor: 'fff1d6',
		secondaryColor: 'eab244',
		skin: 'dalmation',
		finStyle: 'classic',
	},
});

export const Lizard = meta.story({
	...Basic.input,
	args: {
		mainColor: 'e991ab',
		secondaryColor: 'ff5c00',
		skin: 'lizard',
		finStyle: 'classic',
	},
});

export const Snake = meta.story({
	...Basic.input,
	args: {
		mainColor: '066011',
		secondaryColor: '469dfd',
		skin: 'snake',
		finStyle: 'classic',
	},
});

export const WithShadow = meta.story({
	args: {
		...DEFAULT_BULLSHARK_ATTRIBUTES,
		expression: 'grimace',
		shadow: true,
	},
});

export const WithLogo = meta.story({
	...WithShadow.input,
	args: {
		...DEFAULT_BULLSHARK_ATTRIBUTES,
		expression: 'bigSmile',
		logo: <SuiLogo />,
	},
});

export const Incognito = meta.story({
	...WithShadow.input,
	args: {
		...DEFAULT_BULLSHARK_ATTRIBUTES,
		mainColor: 'ffffff',
		secondaryColor: 'ffffff',
		incognito: true,
	},
});

export const ThumbsUp = meta.story({
	...WithShadow.input,
	args: {
		...WithShadow.input.args,
		gesture: 'thumbs_up',
	},
});

export const ThumbsDown = meta.story({
	...WithShadow.input,
	args: { ...WithShadow.input.args, gesture: 'thumbs_down' },
});

export const Point = meta.story({
	...WithShadow.input,
	args: { ...WithShadow.input.args, gesture: 'point' },
});
