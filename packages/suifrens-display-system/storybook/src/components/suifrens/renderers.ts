// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { SuiFrenImage } from '@sugarcasino/suifrens-display-system';
import { SuiFrenImage as EmbeddedSuiFrenImage } from '@sugarcasino/suifrens-display-system/embed';

export const RENDERERS = [
	{ label: 'Embedded accessories', Renderer: EmbeddedSuiFrenImage },
	{ label: 'External accessories', Renderer: SuiFrenImage },
] as const;
