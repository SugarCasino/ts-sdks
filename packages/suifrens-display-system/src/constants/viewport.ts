// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

export const SUIFREN_CANVAS_SIZE = 3000;
export const SUIFREN_CANVAS_VIEW_BOX = `0 0 ${SUIFREN_CANVAS_SIZE} ${SUIFREN_CANVAS_SIZE}`;
/** Space kept above the canvas so tall head accessories are not cut off. */
export const SUIFREN_IMAGE_HEADROOM = 200;
export const SUIFREN_IMAGE_VIEW_BOX = `0 ${-SUIFREN_IMAGE_HEADROOM} ${SUIFREN_CANVAS_SIZE} ${SUIFREN_CANVAS_SIZE}`;

export const DEFAULT_VIEWPORT = {
	x: 0,
	y: 0,
	width: SUIFREN_CANVAS_SIZE,
	height: SUIFREN_CANVAS_SIZE,
};
