// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { createContext, type ReactNode, useContext } from 'react';
import type { AccessoryRenderer, AccessoryRendererProps } from '../../types/accessory.type.js';

type AccessorySlotProps = Omit<AccessoryRendererProps, 'accessory'> & {
	accessory: AccessoryRendererProps['accessory'] | undefined;
};

const AccessoryRendererContext = createContext<AccessoryRenderer | null>(null);

export function AccessoryRendererProvider({
	renderer,
	children,
}: {
	renderer: AccessoryRenderer | null;
	children: ReactNode;
}) {
	return (
		<AccessoryRendererContext.Provider value={renderer}>
			{children}
		</AccessoryRendererContext.Provider>
	);
}

export function AccessorySlot({ accessory, ...props }: AccessorySlotProps) {
	const renderer = useContext(AccessoryRendererContext);
	return renderer && accessory ? renderer({ ...props, accessory }) : null;
}
