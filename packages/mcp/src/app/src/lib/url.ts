// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

// The wallet bridge web app may be served over HTTP on loopback during local development.
const LOOPBACK_HOSTNAMES = new Set(['127.0.0.1', 'localhost', '[::1]']);

export function isHttpsUrl(value: string): boolean {
	try {
		const url = new URL(value);
		return url.protocol === 'https:';
	} catch {
		return false;
	}
}

export function isSafeActionUrl(href: string): boolean {
	const url = URL.parse(href);
	return (
		url?.protocol === 'https:' ||
		(url?.protocol === 'http:' && LOOPBACK_HOSTNAMES.has(url.hostname))
	);
}
