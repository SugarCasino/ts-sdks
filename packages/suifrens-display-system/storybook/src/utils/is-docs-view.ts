// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

export function isDocsView() {
	return (
		typeof window !== 'undefined' &&
		new URLSearchParams(window.location.search).get('viewMode') === 'docs'
	);
}
