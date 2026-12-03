// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { ACCESSORIES } from '@sugarcasino/suifrens-display-system/accessories';

export function findAccessory(name: string) {
	return ACCESSORIES.find((accessory) => accessory.name === name);
}
