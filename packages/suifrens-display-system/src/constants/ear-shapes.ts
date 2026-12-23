// Adapted by Sugar from the SuiFrens Display System by Mysten Labs.
// Copyright (c) Sugar (modifications)
// SPDX-License-Identifier: Apache-2.0

import type { CapyEarShape } from '../types/capy.type.js';

export const CAPY_EAR_SHAPES = ['default', 'quiet', 'wild', 'mischievous'] as const;

export const EAR_GENE_TO_EAR_SHAPE: Record<string, CapyEarShape> = {
	ear1: 'default',
	ear2: 'wild',
	ear3: 'quiet',
	ear4: 'mischievous',
};
