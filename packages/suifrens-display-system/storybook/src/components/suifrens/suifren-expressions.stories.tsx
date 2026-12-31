// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import preview from '../../../.storybook/preview.js';
import { CataloguePreview } from './CataloguePreview.js';
import { EXPRESSION_CONTROL } from './character-controls.js';

const meta = preview.meta({
	title: 'Suifrens/Characters/Expressions',
	component: CataloguePreview,
	argTypes: { expression: EXPRESSION_CONTROL, title: { table: { disable: true } } },
	render: (args) => <CataloguePreview {...args} title={args.expression ?? args.title} />,
	tags: ['0.0.1', '!autodocs'],
});

export const BigSmile = meta.story({
	args: { title: 'bigSmile', expression: 'bigSmile' },
});

export const Happy = meta.story({ args: { title: 'happy', expression: 'happy' } });

export const HeartEyes = meta.story({
	args: { title: 'heartEyes', expression: 'heartEyes' },
});

export const Kiss = meta.story({ args: { title: 'kiss', expression: 'kiss' } });

export const Laughing = meta.story({
	args: { title: 'laughing', expression: 'laughing' },
});

export const Relaxed = meta.story({ args: { title: 'relaxed', expression: 'relaxed' } });

export const TongueOut = meta.story({
	args: { title: 'tongueOut', expression: 'tongueOut' },
});

export const Wink = meta.story({ args: { title: 'wink', expression: 'wink' } });
export const Goofy = meta.story({ args: { title: 'goofy', expression: 'goofy' } });
export const Angry = meta.story({ args: { title: 'angry', expression: 'angry' } });
export const Annoyed = meta.story({ args: { title: 'annoyed', expression: 'annoyed' } });
export const Blush = meta.story({ args: { title: 'blush', expression: 'blush' } });
export const Cool = meta.story({ args: { title: 'cool', expression: 'cool' } });
export const Crying = meta.story({ args: { title: 'crying', expression: 'crying' } });

export const DizzyFace = meta.story({
	args: { title: 'dizzyFace', expression: 'dizzyFace' },
});

export const Grimace = meta.story({ args: { title: 'grimace', expression: 'grimace' } });

export const Mischievous = meta.story({
	args: { title: 'mischievous', expression: 'mischievous' },
});

export const Sad = meta.story({ args: { title: 'sad', expression: 'sad' } });
export const Shocked = meta.story({ args: { title: 'shocked', expression: 'shocked' } });
export const Sleepy = meta.story({ args: { title: 'sleepy', expression: 'sleepy' } });
