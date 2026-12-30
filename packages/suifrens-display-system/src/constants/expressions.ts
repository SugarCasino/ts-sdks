// Copyright (c) Sugar (modifications)
// SPDX-License-Identifier: Apache-2.0
// Adapted by Sugar from the SuiFrens Display System by Mysten Labs.

export const POSITIVE_EXPRESSIONS = [
	'bigSmile',
	'happy',
	'heartEyes',
	'kiss',
	'laughing',
	'relaxed',
	'tongueOut',
	'wink',
	'goofy',
] as const;

export const NEGATIVE_EXPRESSIONS = [
	'angry',
	'annoyed',
	'blush',
	'cool',
	'crying',
	'dizzyFace',
	'grimace',
	'mischievous',
	'sad',
	'shocked',
	'sleepy',
] as const;

export const ALL_EXPRESSIONS = [...POSITIVE_EXPRESSIONS, ...NEGATIVE_EXPRESSIONS] as const;
