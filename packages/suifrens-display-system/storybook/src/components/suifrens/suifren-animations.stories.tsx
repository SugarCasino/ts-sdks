// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { useState } from 'react';
import type { AnimationPresetName } from '@sugarcasino/suifrens-display-system/animation';
import preview from '../../../.storybook/preview.js';
import { PRESET_CATALOG, type PresetCatalogEntry } from '../../animation/preset-catalog.js';
import { findAccessory } from '../../utils/find-accessory.js';
import { CatalogueDocs } from '../CatalogueDocs.js';
import { CataloguePreview } from './CataloguePreview.js';

const microphoneAccessory = findAccessory('microphone');

function getPreviewAccessories(presetName: AnimationPresetName) {
	return presetName === 'talkMicrophone' && microphoneAccessory ? [microphoneAccessory] : [];
}

function PresetPreview({ preset }: { preset: PresetCatalogEntry }) {
	const [speed, setSpeed] = useState(1);
	const [trigger, setTrigger] = useState(0);
	const { config, name } = preset;
	const sprint = name === 'sprint';
	const once = config.holdOnComplete === true;
	let animation = config;
	if (sprint) {
		animation = { ...config, playback: { ...config.playback, speed } };
	} else if (once) {
		animation = { ...config, trigger };
	}
	return (
		<CataloguePreview
			title={preset.label}
			subtitle={preset.name}
			animation={animation}
			accessories={getPreviewAccessories(preset.name)}
		>
			{sprint && (
				<label className="mt-4 flex items-center gap-3 text-sm font-medium">
					Speed
					<input
						type="range"
						min="0.25"
						max="3"
						step="0.05"
						value={speed}
						aria-label="Sprint speed"
						aria-valuetext={speed + '×'}
						onChange={(event) => {
							setSpeed(event.currentTarget.valueAsNumber);
						}}
						className="min-w-0 flex-1"
					/>
					<span className="w-12 text-right tabular-nums">{speed.toFixed(2)}×</span>
				</label>
			)}
			{once && (
				<div className="mt-4 flex items-center justify-between gap-2 text-xs">
					<span>Holds the final pose</span>
					<button
						type="button"
						className="story-button"
						aria-label={'Replay ' + preset.label}
						onClick={() => {
							setTrigger((value) => value + 1);
						}}
					>
						Replay
					</button>
				</div>
			)}
		</CataloguePreview>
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

function presetStory(name: AnimationPresetName) {
	const preset = PRESET_CATALOG.flatMap((group) => group.presets).find(
		(entry) => entry.name === name,
	);
	if (!preset) {
		throw new Error(`Unknown animation preset: ${name}`);
	}
	return { name: preset.label, render: () => <PresetPreview preset={preset} /> };
}

export const Idle = meta.story(presetStory('idle'));
export const Walk = meta.story(presetStory('walk'));
export const GoalkeeperCrab = meta.story(presetStory('goalkeeperCrab'));
export const WalkLite = meta.story(presetStory('walkLite'));
export const Sit = meta.story(presetStory('sit'));
export const SitRelaxed = meta.story(presetStory('sitRelaxed'));
export const Stand = meta.story(presetStory('stand'));
export const Run = meta.story(presetStory('run'));
export const Sprint = meta.story(presetStory('sprint'));
export const Jump = meta.story(presetStory('jump'));
export const WalkJumpSit = meta.story(presetStory('walkJumpSit'));

export const Celebrate = meta.story(presetStory('celebrate'));
export const Jackpot = meta.story(presetStory('jackpot'));
export const SlotPull = meta.story(presetStory('slotPull'));
export const Suspense = meta.story(presetStory('suspense'));
export const TalkMicrophone = meta.story(presetStory('talkMicrophone'));

export const Crouch = meta.story(presetStory('crouch'));
export const CrouchWalk = meta.story(presetStory('crouchWalk'));
export const Slide = meta.story(presetStory('slide'));

export const Wave = meta.story(presetStory('wave'));
export const WaveRight = meta.story(presetStory('waveRight'));
export const WaveRightHeld = meta.story(presetStory('waveRightHeld'));
export const DoubleWave = meta.story(presetStory('doubleWave'));
export const DoubleWaveHeld = meta.story(presetStory('doubleWaveHeld'));
export const FistPump = meta.story(presetStory('fistPump'));
export const Shimmy = meta.story(presetStory('shimmy'));
export const Salute = meta.story(presetStory('salute'));
export const Bow = meta.story(presetStory('bow'));
export const Ourah = meta.story(presetStory('ourah'));
export const Showing = meta.story(presetStory('showing'));

export const IdleCurious = meta.story(presetStory('idleCurious'));
export const IdleNod = meta.story(presetStory('idleNod'));
export const IdleFidget = meta.story(presetStory('idleFidget'));
export const IdleGreeting = meta.story(presetStory('idleGreeting'));
export const IdlePeek = meta.story(presetStory('idlePeek'));

export const Punch = meta.story(presetStory('punch'));
export const Kick = meta.story(presetStory('kick'));
export const Melee = meta.story(presetStory('melee'));

export const Hit = meta.story(presetStory('hit'));
export const Knockdown = meta.story(presetStory('knockdown'));
export const Revive = meta.story(presetStory('revive'));
export const Death = meta.story(presetStory('death'));
export const Death2 = meta.story(presetStory('death2'));
export const Death3 = meta.story(presetStory('death3'));
export const Victory = meta.story(presetStory('victory'));
export const Floss = meta.story(presetStory('floss'));
