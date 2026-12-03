// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { parseStructTag } from '@mysten/sui/utils';

/** Struct name of a Move type tag such as `0x2::sui::SUI`, or `undefined` when it cannot be parsed. */
export function parseStructName(type: string): string | undefined {
	try {
		return parseStructTag(type).name;
	} catch {
		return undefined;
	}
}
