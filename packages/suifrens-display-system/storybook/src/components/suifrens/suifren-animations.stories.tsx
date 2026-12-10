// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import preview from '../../../.storybook/preview.js';
import { PRESET_CATALOG, type PresetCatalogEntry } from '../../animation/preset-catalog.js';
import { findAccessory } from '../../utils/find-accessory.js';
import { CatalogueDocs } from '../CatalogueDocs.js';
import { CataloguePreview } from './CataloguePreview.js';

const microphoneAccessory = findAccessory('microphone');

function getPreviewAccessories(presetName: string) {
	return presetName === 'talkMicrophone' && microphoneAccessory ? [microphoneAccessory] : [];
}

function PresetPreview({ preset }: { preset: PresetCatalogEntry }) {
	return (
		<CataloguePreview
			title={preset.label}
			subtitle={preset.name}
			animation={preset.config}
			accessories={getPreviewAccessories(preset.name)}
		/>
	);
}

const meta = preview.meta({
	title: 'Suifrens/Animations/Presets',
	parameters: { controls: { disable: true }, docs: { page: CatalogueDocs } },
	tags: ['0.0.1'],
});

export const Presets = meta.story({
	render: () => (
		<div className="flex flex-col gap-10">
			{PRESET_CATALOG.map((group) => (
				<section key={group.title}>
					<h2 className="story-heading mb-4">{group.title}</h2>
					<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
						{group.presets.map((preset) => (
							<PresetPreview key={preset.name} preset={preset} />
						))}
					</div>
				</section>
			))}
		</div>
	),
});

function presetStory(name: string) {
	const preset = PRESET_CATALOG.flatMap((group) => group.presets).find(
		(entry) => entry.name === name,
	);
	if (!preset) {
		throw new Error(`Unknown animation preset: ${name}`);
	}
	return { render: () => <PresetPreview preset={preset} /> };
}

export const Idle = meta.story(presetStory('idle'));
export const Walk = meta.story(presetStory('walk'));

export const GoalkeeperCrab = meta.story(presetStory('goalkeeperCrab'));

export const Sit = meta.story(presetStory('sit'));
export const Stand = meta.story(presetStory('stand'));
export const Run = meta.story(presetStory('run'));
export const Sprint = meta.story(presetStory('sprint'));
export const Jump = meta.story(presetStory('jump'));

export const WalkJumpSit = meta.story(presetStory('walkJumpSit'));

export const Celebrate = meta.story(presetStory('celebrate'));

export const Jackpot = meta.story(presetStory('jackpot'));

export const SlotPull = meta.story(presetStory('slotPull'));

export const Suspense = meta.story(presetStory('suspense'));

export const TalkMicrophone = meta.story({
	...presetStory('talkMicrophone'),
	name: 'Talk Mic · talkMicrophone',
});

export const Crouch = meta.story(presetStory('crouch'));
export const CrouchWalk = meta.story(presetStory('crouchWalk'));
export const Slide = meta.story(presetStory('slide'));
export const Ourah = meta.story(presetStory('ourah'));
export const Showing = meta.story(presetStory('showing'));
export const Punch = meta.story(presetStory('punch'));
export const Kick = meta.story(presetStory('kick'));
export const Melee = meta.story(presetStory('melee'));
export const Hit = meta.story({ ...presetStory('hit'), name: 'Hit Reaction · hit' });

export const Knockdown = meta.story({
	...presetStory('knockdown'),
	name: 'Knockdown / Get Up · knockdown',
});

export const Revive = meta.story(presetStory('revive'));
export const Death = meta.story({ ...presetStory('death'), name: 'Death (Alt 1) (Loop) · death' });
export const Death2 = meta.story({
	...presetStory('death2'),
	name: 'Death (Alt 2) (Loop) · death2',
});
export const Death3 = meta.story({
	...presetStory('death3'),
	name: 'Death (Alt 3) (Loop) · death3',
});
export const Victory = meta.story(presetStory('victory'));
export const Floss = meta.story({ ...presetStory('floss'), name: 'Floss (Victory Alt) · floss' });
