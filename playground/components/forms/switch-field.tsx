'use client';

import type * as React from 'react';
import { FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Switch } from '@/components/ui/switch';

export function SwitchField({
	id,
	label,
	description,
	checked,
	disabled,
	onCheckedChange,
}: {
	id: string;
	label: string;
	description: React.ReactNode;
	checked: boolean;
	disabled?: boolean | undefined;
	onCheckedChange: (checked: boolean) => void;
}) {
	return (
		<div className="border-border/70 bg-background/45 rounded-2xl border p-4">
			<FieldGroup className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
				<div className="min-w-0 space-y-1">
					<FieldLabel htmlFor={id}>{label}</FieldLabel>
					<FieldDescription size="sm">{description}</FieldDescription>
				</div>
				<Switch
					id={id}
					size="default"
					className="mt-0.5 self-start justify-self-end"
					checked={checked}
					disabled={disabled}
					onCheckedChange={onCheckedChange}
				/>
			</FieldGroup>
		</div>
	);
}
