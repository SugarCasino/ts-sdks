// Adapted by Sugar from the SuiFrens Display System by Mysten Labs.
// Copyright (c) Sugar (modifications)
// SPDX-License-Identifier: Apache-2.0

import {
	type CapyAttributes,
	EAR_GENE_TO_EAR_SHAPE,
} from '@sugarcasino/suifrens-display-system/attributes';
import preview from '../../../.storybook/preview.js';
import { DEFAULT_CAPY_ATTRIBUTES } from '../../utils/default-attributes.js';
import { SuiLogo } from '../logos/SuiLogo.js';
import { characterControls } from './character-controls.js';
import {
	type CharacterArgs,
	CharacterPreview,
	ExpressionGallery,
	ExpressionTransitionPreview,
} from './ExpressionCard.js';

type Args = CharacterArgs<CapyAttributes>;

const meta = preview.type<{ args: Args }>().meta({
	title: 'Suifrens/Characters/Capy',
	render: (args) => <CharacterPreview {...args} />,
	argTypes: {
		...characterControls,
		earShape: { control: 'select', options: Object.values(EAR_GENE_TO_EAR_SHAPE) },
	},
	tags: ['0.0.1'],
});

export const Basic = meta.story({
	argTypes: { expression: { table: { disable: true } } },
	render: (props) => <CharacterPreview {...props} preview={ExpressionGallery} />,
	args: DEFAULT_CAPY_ATTRIBUTES,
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
		earShape: 'quiet',
	},
});

export const Fox = meta.story({
	...Basic.input,
	args: {
		mainColor: 'da8e2f',
		secondaryColor: 'fccd31',
		skin: 'fox',
		earShape: 'wild',
	},
});

export const Panda = meta.story({
	...Basic.input,
	args: {
		mainColor: '707070',
		secondaryColor: 'fccd31',
		skin: 'panda',
		earShape: 'mischievous',
	},
});

export const Stripes = meta.story({
	...Basic.input,
	args: {
		mainColor: 'fff1d6',
		secondaryColor: '707070',
		skin: 'stripes',
		earShape: 'default',
	},
});

export const Dalmation = meta.story({
	...Basic.input,
	args: {
		mainColor: 'fff1d6',
		secondaryColor: '4e494e',
		skin: 'dalmation',
		earShape: 'default',
	},
});

export const Lizard = meta.story({
	...Basic.input,
	args: {
		mainColor: '43426f',
		secondaryColor: '3f97ff',
		skin: 'lizard',
		earShape: 'default',
	},
});

export const Snake = meta.story({
	...Basic.input,
	args: {
		mainColor: 'a17e52',
		secondaryColor: 'a87c4c',
		skin: 'snake',
		earShape: 'default',
	},
});

export const WithShadow = meta.story({
	args: {
		...DEFAULT_CAPY_ATTRIBUTES,
		earShape: 'wild',
		expression: 'bigSmile',
		shadow: true,
	},
});

export const WithLogo = meta.story({
	...WithShadow.input,
	args: {
		...DEFAULT_CAPY_ATTRIBUTES,
		earShape: 'wild',
		expression: 'bigSmile',
		logo: <SuiLogo />,
	},
});

export const Incognito = meta.story({
	...WithShadow.input,
	args: {
		...DEFAULT_CAPY_ATTRIBUTES,
		mainColor: 'ffffff',
		secondaryColor: 'ffffff',
		earShape: 'wild',
		incognito: true,
	},
});

export const ThumbsUp = meta.story({
	...WithShadow.input,
	args: { ...WithShadow.input.args, gesture: 'thumbs_up' },
});

export const ThumbsDown = meta.story({
	...WithShadow.input,
	args: { ...WithShadow.input.args, gesture: 'thumbs_down' },
});

export const Point = meta.story({
	...WithShadow.input,
	args: { ...WithShadow.input.args, gesture: 'point' },
});
