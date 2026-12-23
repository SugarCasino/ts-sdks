// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type {
	AnimationConfig,
	AnimationPresetName,
} from '@sugarcasino/suifrens-display-system/animation';

export type PresetCatalogEntry = {
	label: string;
	name: AnimationPresetName;
	config: AnimationConfig;
};

export type PresetCatalogGroup = {
	title: string;
	presets: Array<PresetCatalogEntry>;
};

export const LOOP = { iterations: 'infinite' as const };

function loop(name: AnimationPresetName, label: string): PresetCatalogEntry {
	return { name, label, config: { preset: name, playback: LOOP } };
}

function once(name: AnimationPresetName, label: string): PresetCatalogEntry {
	return { name, label, config: { preset: name, holdOnComplete: true } };
}

export const PRESET_CATALOG: Array<PresetCatalogGroup> = [
	{
		title: 'Base',
		presets: [
			loop('idle', 'Idle'),
			loop('walk', 'Walk'),
			loop('goalkeeperCrab', 'Goalkeeper Crab'),
			loop('walkLite', 'Walk (Lite)'),
			once('sit', 'Sit'),
			loop('sitRelaxed', 'Sit and Stand'),
			once('stand', 'Stand'),
			loop('run', 'Run'),
			loop('sprint', 'Sprint'),
			loop('jump', 'Jump'),
			loop('walkJumpSit', 'Walk → Jump → Sit → Stand'),
		],
	},
	{
		title: 'Casino',
		presets: [
			loop('celebrate', 'Celebrate'),
			loop('jackpot', 'Jackpot'),
			loop('slotPull', 'Slot Pull'),
			loop('suspense', 'Suspense'),
			loop('talkMicrophone', 'Talk Mic'),
		],
	},
	{
		title: 'Battle Royale · Locomotion',
		presets: [loop('crouch', 'Crouch'), loop('crouchWalk', 'Crouch Walk'), once('slide', 'Slide')],
	},
	{
		title: 'Gestures',
		presets: [
			loop('wave', 'Wave'),
			loop('waveRight', 'Right Wave'),
			once('waveRightHeld', 'Right Wave (Held)'),
			loop('doubleWave', 'Double Wave'),
			once('doubleWaveHeld', 'Double Wave (Held)'),
			loop('fistPump', 'Fist Pump'),
			loop('shimmy', 'Shimmy'),
			loop('salute', 'Salute'),
			loop('bow', 'Bow'),
			loop('ourah', 'Ourah'),
			loop('showing', 'Showing'),
		],
	},
	{
		title: 'Idle Accents',
		presets: [
			loop('idleCurious', 'Curious'),
			loop('idleNod', 'Nod'),
			loop('idleFidget', 'Fidget'),
			loop('idleGreeting', 'Greeting'),
			loop('idlePeek', 'Peek'),
		],
	},
	{
		title: 'Battle Royale · Combat',
		presets: [loop('punch', 'Punch'), loop('kick', 'Kick'), loop('melee', 'Melee')],
	},
	{
		title: 'Battle Royale · Damage',
		presets: [
			loop('hit', 'Hit Reaction'),
			once('knockdown', 'Knockdown'),
			once('revive', 'Revive'),
			once('death', 'Death (Alt 1)'),
			once('death2', 'Death (Alt 2)'),
			once('death3', 'Death (Alt 3)'),
			loop('victory', 'Victory'),
			loop('floss', 'Floss (Victory Alt)'),
		],
	},
];
