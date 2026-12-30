// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useId, useRef, useState } from 'react';
import type { SuiFrenBattleSpriteProps } from '../../types/battle.type.js';
import { SuiFrenImageView } from '../SuiFrenImageView.js';
import { MinecraftHealthBar } from './MinecraftHealthBar.js';

const HIT_FLASH_FILTER_ID_PREFIX = 'hit-flash-red';
const HIT_FLASH_DURATION_MS = 160;
const DEFAULT_SPRITE_SIZE_PX = 220;
const MIN_SPRITE_SIZE_PX = 120;
const HEALTH_BAR_OFFSET_RATIO = 0.12;

// The sprite takes no accessories, so it skips the renderers that bundle the artwork.
function renderNoAccessory() {
	return null;
}

export function SuiFrenBattleSprite({
	attributes,
	animation = null,
	facing = 'right',
	size = DEFAULT_SPRITE_SIZE_PX,
	shadow = true,
	healthBar,
	imageStyle,
	hitFlashTrigger,
	style,
}: SuiFrenBattleSpriteProps) {
	// Each sprite owns its filter so several sprites on one page do not share a DOM id.
	const hitFlashFilterId = `${HIT_FLASH_FILTER_ID_PREFIX}${useId()}`;
	const spriteSize = Math.max(MIN_SPRITE_SIZE_PX, size);
	const healthBarOffset = spriteSize * HEALTH_BAR_OFFSET_RATIO;
	const [flash, setFlash] = useState({
		trigger: hitFlashTrigger,
		active: hitFlashTrigger != null,
	});
	// A new hit starts a fresh flash without remounting the animated SuiFren.
	if (!Object.is(flash.trigger, hitFlashTrigger)) {
		setFlash({
			trigger: hitFlashTrigger,
			active: hitFlashTrigger == null ? flash.active : true,
		});
	}
	const flashTimeoutRef = useRef<number | null>(null);
	const filter = imageStyle?.filter;
	const baseFilter = typeof filter === 'string' && filter !== 'none' ? filter : '';
	// Quoted because React's generated ids may contain characters such as ':' or '«'.
	const hitFlashFilter = `url("#${hitFlashFilterId}")`;
	const combinedFilter = flash.active
		? [baseFilter, hitFlashFilter].filter(Boolean).join(' ')
		: (filter ?? '');
	const resolvedImageStyle = {
		...imageStyle,
		...(combinedFilter ? { filter: combinedFilter } : {}),
	};

	useEffect(() => {
		if (hitFlashTrigger == null) {
			return;
		}
		if (flashTimeoutRef.current != null) {
			window.clearTimeout(flashTimeoutRef.current);
		}
		flashTimeoutRef.current = window.setTimeout(() => {
			setFlash((current) => ({ ...current, active: false }));
			flashTimeoutRef.current = null;
		}, HIT_FLASH_DURATION_MS);
	}, [hitFlashTrigger]);

	useEffect(
		() => () => {
			if (flashTimeoutRef.current != null) {
				window.clearTimeout(flashTimeoutRef.current);
				flashTimeoutRef.current = null;
			}
		},
		[],
	);

	return (
		<div
			style={{
				position: 'relative',
				width: spriteSize,
				height: spriteSize,
				...style,
			}}
		>
			<svg
				aria-hidden="true"
				focusable="false"
				style={{ position: 'absolute', width: 0, height: 0, pointerEvents: 'none' }}
			>
				<defs>
					<filter id={hitFlashFilterId} colorInterpolationFilters="sRGB">
						<feColorMatrix type="matrix" values="0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0" />
					</filter>
				</defs>
			</svg>
			{healthBar == null ? null : (
				<div
					style={{
						position: 'absolute',
						left: '50%',
						top: -healthBarOffset,
						transform: 'translateX(-50%)',
						pointerEvents: 'none',
					}}
				>
					<MinecraftHealthBar {...healthBar} />
				</div>
			)}

			<div
				style={{
					width: '100%',
					height: '100%',
					position: 'relative',
					transform: facing === 'left' ? 'scaleX(-1)' : undefined,
					transformOrigin: '50% 80%',
				}}
			>
				<div style={{ width: '100%', height: '100%', ...resolvedImageStyle }}>
					<SuiFrenImageView
						accessoryRenderer={renderNoAccessory}
						attributes={attributes}
						shadow={shadow}
						style={{ width: '100%', height: '100%' }}
						animation={animation}
					/>
				</div>
			</div>
		</div>
	);
}
