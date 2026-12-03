// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

export function wait(ms: number, signal: AbortSignal): Promise<void> {
	return new Promise<void>((resolve, reject) => {
		if (signal.aborted) {
			reject(new DOMException('Aborted', 'AbortError'));
			return;
		}

		const onAbort = (): void => {
			window.clearTimeout(timeoutId);
			reject(new DOMException('Aborted', 'AbortError'));
		};

		const timeoutId = window.setTimeout(() => {
			signal.removeEventListener('abort', onAbort);
			resolve();
		}, ms);

		signal.addEventListener('abort', onAbort, { once: true });
	});
}
