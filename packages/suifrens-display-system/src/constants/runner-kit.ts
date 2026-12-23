// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { AccessoryType } from '../types/accessory.type.js';

export const RUNNER_ACCESSORY_TYPES = new Map<string, AccessoryType>([
	['runner singlet', 'torso'],
	['runner shorts', 'legs'],
	['runner headband', 'head'],
	['runner shoes', 'feet'],
]);

export const DEFAULT_RUNNER_COLOR = '#ef8fae';
export const DEFAULT_BIB_NUMBER = 1;
export const MIN_BIB_NUMBER = 1;
export const MAX_BIB_NUMBER = 99;
