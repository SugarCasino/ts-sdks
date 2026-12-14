// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { ACCESSORIES } from '@sugarcasino/suifrens-display-system/accessories';
import preview from '../../../.storybook/preview.js';
import { accessoryLabel } from '../../utils/accessory-label.js';
import { findAccessory } from '../../utils/find-accessory.js';
import { CatalogueDocs } from '../CatalogueDocs.js';
import { CataloguePreview } from './CataloguePreview.js';

const meta = preview.meta({
	title: 'Suifrens/Accessories/Catalogue',
	parameters: { controls: { disable: true }, docs: { page: CatalogueDocs } },
	tags: ['0.0.1'],
});

export const AllAccessories = meta.story({
	render: () => (
		<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
			{ACCESSORIES.map((accessory) => (
				<CataloguePreview
					key={accessory.name}
					title={accessoryLabel(accessory)}
					subtitle={accessory.type}
					accessories={[accessory]}
				/>
			))}
		</div>
	),
});

function accessoryStory(name: string) {
	const accessory = findAccessory(name);
	if (!accessory) {
		throw new Error(`Unknown accessory: ${name}`);
	}
	return {
		render: () => (
			<CataloguePreview
				title={accessoryLabel(accessory)}
				subtitle={accessory.type}
				accessories={[accessory]}
			/>
		),
	};
}

export const RunnerSinglet = meta.story(accessoryStory('runner singlet'));

export const RunnerShorts = meta.story(accessoryStory('runner shorts'));

export const RunnerHeadband = meta.story(accessoryStory('runner headband'));

export const RunnerShoes = meta.story(accessoryStory('runner shoes'));

export const BaseballCap = meta.story(accessoryStory('baseball cap'));
export const Beanie = meta.story(accessoryStory('beanie'));
export const Beret = meta.story(accessoryStory('beret'));
export const BowlerHat = meta.story(accessoryStory('bowler hat'));
export const CowboyHat = meta.story(accessoryStory('cowboy hat'));
export const HairBow = meta.story(accessoryStory('hair bow'));
export const Halo = meta.story(accessoryStory('halo'));
export const SantaHat = meta.story(accessoryStory('santa hat'));
export const BlondeWig = meta.story(accessoryStory('blonde wig'));
export const CurlyWig = meta.story(accessoryStory('curly wig'));
export const Mohawk = meta.story(accessoryStory('mohawk'));
export const WizardHat = meta.story(accessoryStory('wizard hat'));
export const Snorkel = meta.story(accessoryStory('snorkel'));
export const EightBitGlasses = meta.story({
	...accessoryStory('8 bit glasses'),
	name: '8 bit glasses',
});
export const SuperheroMask = meta.story(accessoryStory('superhero mask'));
export const XrGoggles = meta.story(accessoryStory('xr goggles'));
export const BugEyes = meta.story(accessoryStory('bug eyes'));
export const Apron = meta.story(accessoryStory('apron'));
export const Cardigan = meta.story(accessoryStory('cardigan'));
export const LeatherJacket = meta.story(accessoryStory('leather jacket'));
export const Vest = meta.story(accessoryStory('vest'));
export const SuperheroCape = meta.story(accessoryStory('superhero cape'));
export const WizardRobe = meta.story(accessoryStory('wizard robe'));
export const Wings = meta.story(accessoryStory('wings'));
export const WhitePants = meta.story(accessoryStory('white pants'));
export const BellBottoms = meta.story(accessoryStory('bell bottoms'));
export const BlueJeans = meta.story(accessoryStory('blue jeans'));
export const BusinessSlacks = meta.story(accessoryStory('business slacks'));
export const Cutoffs = meta.story(accessoryStory('cutoffs'));
export const SwimTrunks = meta.story(accessoryStory('swim trunks'));

export const SoccerTeamShirt = meta.story(accessoryStory('soccer team shirt'));

export const SoccerTeamSwimTrunks = meta.story(accessoryStory('soccer team swim trunks'));

export const PunkSkirt = meta.story(accessoryStory('punk skirt'));
export const RockStarRuffle = meta.story(accessoryStory('rock star ruffle'));
export const SuperheroStars = meta.story(accessoryStory('superhero stars'));
export const Palette = meta.story(accessoryStory('palette'));
export const Brush = meta.story(accessoryStory('brush'));
export const Lasso = meta.story(accessoryStory('lasso'));
export const Pencil = meta.story(accessoryStory('pencil'));
export const MagicWand = meta.story(accessoryStory('magic wand'));
export const Microphone = meta.story(accessoryStory('microphone'));
export const BusinessShirt = meta.story(accessoryStory('business shirt'));
export const CowboyShirt = meta.story(accessoryStory('cowboy shirt'));
export const Swimsuit = meta.story(accessoryStory('swimsuit'));
export const HeartShirt = meta.story(accessoryStory('heart shirt'));
export const Lifeguard = meta.story(accessoryStory('lifeguard'));
export const SkullShirt = meta.story(accessoryStory('skull shirt'));
export const StripeShirt = meta.story(accessoryStory('stripe shirt'));
export const BlueSlipOns = meta.story(accessoryStory('blue slip ons'));
export const Boots = meta.story(accessoryStory('boots'));
export const CasualShoes = meta.story(accessoryStory('casual shoes'));
export const DressShoes = meta.story(accessoryStory('dress shoes'));
export const PinkSlipOns = meta.story(accessoryStory('pink slip ons'));
export const Sneakers = meta.story(accessoryStory('sneakers'));
export const GothBoots = meta.story(accessoryStory('goth boots'));

export const LeftGothBoot = meta.story(accessoryStory('left goth boot'));

export const RightGothBoot = meta.story(accessoryStory('right goth boot'));

export const RockStarBoots = meta.story(accessoryStory('rock star boots'));
export const WitchBoots = meta.story(accessoryStory('witch boots'));

export const VipBronzeI = meta.story({
	...accessoryStory('bronze-1'),
	name: 'VIP Bronze I',
});

export const VipBronzeII = meta.story({
	...accessoryStory('bronze-2'),
	name: 'VIP Bronze II',
});

export const VipBronzeIII = meta.story({
	...accessoryStory('bronze-3'),
	name: 'VIP Bronze III',
});

export const VipSilverI = meta.story({
	...accessoryStory('silver-1'),
	name: 'VIP Silver I',
});

export const VipSilverII = meta.story({
	...accessoryStory('silver-2'),
	name: 'VIP Silver II',
});

export const VipSilverIII = meta.story({
	...accessoryStory('silver-3'),
	name: 'VIP Silver III',
});

export const VipGoldI = meta.story({
	...accessoryStory('gold-1'),
	name: 'VIP Gold I',
});

export const VipGoldII = meta.story({
	...accessoryStory('gold-2'),
	name: 'VIP Gold II',
});

export const VipGoldIII = meta.story({
	...accessoryStory('gold-3'),
	name: 'VIP Gold III',
});

export const VipPlatinumI = meta.story({
	...accessoryStory('platinum-1'),
	name: 'VIP Platinum I',
});

export const VipPlatinumII = meta.story({
	...accessoryStory('platinum-2'),
	name: 'VIP Platinum II',
});

export const VipPlatinumIII = meta.story({
	...accessoryStory('platinum-3'),
	name: 'VIP Platinum III',
});

export const VipDiamondI = meta.story({
	...accessoryStory('diamond-1'),
	name: 'VIP Diamond I',
});

export const VipDiamondII = meta.story({
	...accessoryStory('diamond-2'),
	name: 'VIP Diamond II',
});

export const VipDiamondIII = meta.story({
	...accessoryStory('diamond-3'),
	name: 'VIP Diamond III',
});

export const VipMasterI = meta.story({
	...accessoryStory('master-1'),
	name: 'VIP Master I',
});

export const VipMasterII = meta.story({
	...accessoryStory('master-2'),
	name: 'VIP Master II',
});

export const VipLegend = meta.story({
	...accessoryStory('legend'),
	name: 'VIP Legend',
});
