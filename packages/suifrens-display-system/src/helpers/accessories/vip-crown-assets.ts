// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { CROWN_URLS } from '../../generated/accessory-assets/crown-urls.js';

export function getVipCrownAssetSrc(name: string): string | undefined {
	return Object.hasOwn(CROWN_URLS, name) ? CROWN_URLS[name] : undefined;
}
