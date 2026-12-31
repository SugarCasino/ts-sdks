// Copyright (c) Sugar (modifications)
// SPDX-License-Identifier: Apache-2.0
// Original character renderer by Mysten Labs. Sugar adapted it and added gesture support.

import { AnimatedAccessory } from '../../animation/AnimatedAccessory.js';
import { getAccessoryLayers, hasLongCuff } from '../../helpers/accessories/accessory-layers.js';
import { getCapyTheme } from '../../helpers/appearance/skin-theme.js';
import type { CapyAttributes } from '../../types/capy.type.js';
import type { SpeciesImageProps } from '../../types/suifren.type.js';
import { EMPTY_ACCESSORY_SLOTS } from '../../utils/accessories.js';
import { AccessorySlot } from '../accessories/AccessorySlot.js';
import { GestureArm } from '../shared/arms/left/GestureArm.js';
import { LeftArm } from './arms/left/LeftArm.js';
import { LeftArmPattern } from './arms/left/LeftArmPattern.js';
import { RightArm } from './arms/right/RightArm.js';
import { RightArmPattern } from './arms/right/RightArmPattern.js';
import { Body } from './body/Body.js';
import { BodyPattern } from './body/BodyPattern.js';
import { LeftEar } from './ears/LeftEar.js';
import { RightEar } from './ears/RightEar.js';
import { Expression } from './Expression.js';
import { Head } from './head/Head.js';
import { HeadPattern } from './head/HeadPattern.js';
import { LeftLeg } from './legs/left/LeftLeg.js';
import { LeftLegPattern } from './legs/left/LeftLegPattern.js';
import { RightLeg } from './legs/right/RightLeg.js';
import { RightLegPattern } from './legs/right/RightLegPattern.js';
import { Nostrils } from './Nostrils.js';

type CapyImageProps = SpeciesImageProps<CapyAttributes>;

function CapyHead({
	attributes,
	accessoriesByType = EMPTY_ACCESSORY_SLOTS,
	incognito = false,
	colorTheme,
}: Pick<CapyImageProps, 'attributes' | 'accessoriesByType' | 'incognito'> & {
	colorTheme: ReturnType<typeof getCapyTheme>;
}) {
	const { skin, earShape, expression } = attributes;
	const headAccessory = accessoriesByType['head'];
	const runnerHeadband = headAccessory?.name === 'runner headband';
	const showEars = !headAccessory || headAccessory.renderOptions.showEars;

	const rightEar = showEars === true && (
		<RightEar
			earShape={earShape}
			outerEarProps={{ fill: colorTheme.outerEars }}
			innerEarProps={{ fill: colorTheme.innerEars }}
			fill={colorTheme.outerEars}
		/>
	);

	return (
		<>
			{!runnerHeadband && rightEar}

			<Head fill={colorTheme.head} />
			<HeadPattern
				skin={incognito ? 'basic' : skin}
				fill={colorTheme.patterns}
				noseProps={{ fill: colorTheme.nose }}
			/>
			{!incognito && <Nostrils />}

			{runnerHeadband && rightEar}

			{showEars === true && (
				<LeftEar
					earShape={earShape}
					outerEarProps={{ fill: colorTheme.outerEars }}
					innerEarProps={{ fill: colorTheme.innerEars }}
					fill={colorTheme.outerEars}
				/>
			)}

			{runnerHeadband && <AccessorySlot accessory={headAccessory} species="capy" />}

			{!incognito && <Expression expression={expression} />}
			{accessoriesByType['head'] && !runnerHeadband && (
				<AccessorySlot accessory={accessoriesByType['head']} species="capy" />
			)}
			<AccessorySlot accessory={accessoriesByType['eyes']} species="capy" />
		</>
	);
}

export function CapyImage({
	attributes,
	gesture,
	accessoriesByType = EMPTY_ACCESSORY_SLOTS,
	detail = 'full',
	incognito = false,
	renderMicrophoneArmInForeground = false,
}: CapyImageProps) {
	const { mainColor, secondaryColor, skin } = attributes;
	const colorTheme = getCapyTheme({
		skin,
		mainColor: `#${mainColor}`,
		secondaryColor: `#${secondaryColor}`,
		incognito,
	});
	const layers = getAccessoryLayers(accessoriesByType);

	// Held objects retain their native grip and take precedence over a free-hand gesture.
	const freeHandGesture = accessoriesByType['object'] ? undefined : gesture;
	const head = (
		<CapyHead
			attributes={attributes}
			accessoriesByType={accessoriesByType}
			incognito={incognito}
			colorTheme={colorTheme}
		/>
	);
	if (detail === 'head') {
		return head;
	}

	const leftArm = (
		<>
			<LeftArm fill={colorTheme.arms} handProps={{ fill: colorTheme.appendages }} />
			{!incognito && <LeftArmPattern skin={skin} fill={colorTheme.patterns} />}
		</>
	);

	const leftSleeves = (
		<>
			<AccessorySlot accessory={accessoriesByType['torso']} species="capy" layer="right" />
			<AccessorySlot accessory={accessoriesByType['body']} species="capy" layer="right" />
		</>
	);

	return (
		<>
			<AccessorySlot accessory={layers.wings} species="capy" layer="left" />

			<RightArm fill={colorTheme.arms} handProps={{ fill: colorTheme.appendages }} />
			{!incognito && <RightArmPattern skin={skin} fill={colorTheme.patterns} />}
			<AccessorySlot accessory={layers.wings} species="capy" layer="right" />
			<AccessorySlot accessory={accessoriesByType['torso']} species="capy" layer="left" />
			<AccessorySlot accessory={accessoriesByType['body']} species="capy" layer="left" />

			<RightLeg fill={colorTheme.legs} footProps={{ fill: colorTheme.appendages }} />
			{!incognito && <RightLegPattern skin={skin} fill={colorTheme.patterns} />}

			<Body fill={colorTheme.body} />
			{!incognito && skin && <BodyPattern skin={skin} fill={colorTheme.patterns} />}
			<AccessorySlot accessory={layers.back} species="capy" />
			<AccessorySlot accessory={accessoriesByType['legs']} species="capy" layer="body" />
			<AccessorySlot accessory={accessoriesByType['torso']} species="capy" layer="body" />

			<LeftLeg fill={colorTheme.legs} footProps={{ fill: colorTheme.appendages }} />
			{!incognito && <LeftLegPattern skin={skin} fill={colorTheme.patterns} />}

			<AccessorySlot accessory={accessoriesByType['rightFeet']} species="capy" />
			<AccessorySlot accessory={accessoriesByType['leftFeet']} species="capy" />
			<AccessorySlot accessory={layers.feet} species="capy" />
			<AccessorySlot accessory={accessoriesByType['legs']} species="capy" />
			<AccessorySlot accessory={accessoriesByType['body']} species="capy" layer="body" />
			{!renderMicrophoneArmInForeground && (
				<AccessorySlot accessory={accessoriesByType['object']} species="capy" />
			)}

			{!renderMicrophoneArmInForeground && !freeHandGesture && (
				<>
					{leftArm}
					{leftSleeves}
				</>
			)}

			{head}

			{freeHandGesture && (
				<GestureArm
					gesture={freeHandGesture}
					armColor={colorTheme.arms}
					handColor={colorTheme.appendages}
					sleeves={leftSleeves}
					longCuff={hasLongCuff(accessoriesByType)}
				/>
			)}

			{renderMicrophoneArmInForeground && (
				<>
					<AccessorySlot accessory={accessoriesByType['object']} species="capy" />
					<AnimatedAccessory fallbackPart="leftArm">
						<g>{leftArm}</g>
					</AnimatedAccessory>
					{leftSleeves}
				</>
			)}
		</>
	);
}
