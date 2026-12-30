// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

export type GameDetailValueType =
	| 'u8'
	| 'u16'
	| 'u32'
	| 'u64'
	| 'u128'
	| 'bool'
	| 'float'
	| 'string'
	| 'address';

export type GameDetailVectorValueType = `vector<${GameDetailValueType}>`;
export type GameDetailSchemaValueType = GameDetailValueType | GameDetailVectorValueType;
export type GameDetailsSchema = Record<string, GameDetailSchemaValueType>;
