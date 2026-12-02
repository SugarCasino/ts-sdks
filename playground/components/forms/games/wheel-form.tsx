'use client';

import { PlinkoForm, type PlinkoFormProps } from '@/components/forms/games/plinko-form';
import type { ConfigIdFieldText } from '@/components/forms/shared-game-fields';

const WHEEL_CONFIG_FIELD: ConfigIdFieldText = {
	id: 'wheelConfigId',
	label: 'Wheel config ID',
	selectLabel: 'Select Wheel config',
	gameLabel: 'Wheel',
	manualHint: 'Enter a wheel config id manually if on-chain configs are unavailable',
};

export function WheelForm(props: PlinkoFormProps) {
	return <PlinkoForm {...props} configField={WHEEL_CONFIG_FIELD} />;
}
