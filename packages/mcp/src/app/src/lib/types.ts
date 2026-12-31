// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

export type InspectorState = {
	status: string;
	payload: unknown;
	errors: Array<string>;
};

export type AppViewProps = {
	payload: unknown;
};

export type DefinitionEntry = [label: string, value: unknown];
