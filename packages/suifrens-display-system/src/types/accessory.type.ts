// Copyright (c) Sugar (modifications)
// SPDX-License-Identifier: Apache-2.0
// Adapted by Sugar from the SuiFrens Display System by Mysten Labs.

import type { JSX } from 'react';
import type { ACCESSORY_TYPES } from '../constants/accessory-types.js';
import type { SOCCER_TEAM_KITS } from '../constants/soccer-team-kit.js';
import type { AnimationPart, LegPart } from './animation.type.js';
import type { SuiFrenSpecies } from './appearance.type.js';
import type { RunnerKitOptions } from './runner-kit.type.js';
import type { SoccerTeamKit, SoccerTeamSide } from './soccer-kit.type.js';

export type AccessoryType = (typeof ACCESSORY_TYPES)[number];

export type AccessoryAssetVariant = 'default' | 'body' | 'left' | 'right' | LegPart;

export type AccessoryPlacement = {
	x?: number;
	y?: number;
	scale?: number;
	rotation?: number;
	originX?: number;
	originY?: number;
};

export type SoccerTeamCountryCode = keyof typeof SOCCER_TEAM_KITS;

export type AccessoryKit =
	| ({ type: 'runner' } & RunnerKitOptions)
	| ({ type: 'soccer'; side?: SoccerTeamSide } & (
			| { country?: SoccerTeamCountryCode; team?: never }
			| { team: SoccerTeamKit; country?: never }
	  ));

export type AccessoryViewport = { x: number; y: number; width: number; height: number };

export type AccessoryRenderOptions = {
	viewport?: AccessoryViewport;
	kit?: AccessoryKit;
	showEars?: boolean;
	showFin?: boolean;
	assetSrc?: string;
	placement?: Partial<Record<SuiFrenSpecies, AccessoryPlacement>>;
	animationPart?: AnimationPart;
	/** Draw a left-hand object and its gripping arm above the head/body. */
	foreground?: boolean;
};

export type SuiFrenAccessory = {
	type: AccessoryType;
	category: string;
	renderOptions: AccessoryRenderOptions;
	name: string;
};

export type AccessoryMetadata = SuiFrenAccessory & {
	price: number;
	quantity: number | null;
	description: string;
	collection: string;
};

/** Shoes authored for one leg use their own slot, so a pair can be worn together. */
export type AccessorySlotKey = AccessoryType | 'leftFeet' | 'rightFeet';

export type AccessorySlots<T extends SuiFrenAccessory = SuiFrenAccessory> = Partial<
	Record<AccessorySlotKey, T>
>;

type BodyAccessoryProps = {
	layer?: Extract<AccessoryAssetVariant, 'body' | 'left' | 'right'>;
};

export type AccessoryRendererProps = BodyAccessoryProps & {
	accessory: SuiFrenAccessory;
	species: SuiFrenSpecies;
};

export type AccessoryRenderer = (props: AccessoryRendererProps) => JSX.Element | null;

export type SvgAccessoryProps = {
	assetSrc: string;
	symbolId?: string | undefined;
	species: SuiFrenSpecies;
	placement?: Partial<Record<SuiFrenSpecies, AccessoryPlacement>> | undefined;
	viewport?: AccessoryViewport | undefined;
};
