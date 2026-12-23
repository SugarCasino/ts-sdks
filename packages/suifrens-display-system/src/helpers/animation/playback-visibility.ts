// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

const VIEWPORT_MARGIN = 100;

export function reducedMotionQuery(): MediaQueryList | undefined {
	return window.matchMedia?.('(prefers-reduced-motion: reduce)');
}

type PlaybackVisibility = {
	root: SVGGElement | null;
	play: () => void;
	pause: () => void;
};

export function observePlaybackVisibility({ root, play, pause }: PlaybackVisibility): () => void {
	const media = reducedMotionQuery();
	let intersects = true;
	const sync = (): void => {
		if (intersects && document.visibilityState !== 'hidden' && media?.matches !== true) {
			play();
		} else {
			pause();
		}
	};
	let observer: IntersectionObserver | undefined;
	if (root && typeof IntersectionObserver !== 'undefined') {
		const rect = root.getBoundingClientRect();
		intersects =
			rect.bottom >= -VIEWPORT_MARGIN &&
			rect.right >= -VIEWPORT_MARGIN &&
			rect.top <= window.innerHeight + VIEWPORT_MARGIN &&
			rect.left <= window.innerWidth + VIEWPORT_MARGIN;
		observer = new IntersectionObserver(
			([entry]) => {
				intersects = entry?.isIntersecting ?? true;
				sync();
			},
			{ rootMargin: `${VIEWPORT_MARGIN}px` },
		);
		observer.observe(root);
	}
	document.addEventListener('visibilitychange', sync);
	media?.addEventListener?.('change', sync);
	sync();
	return () => {
		observer?.disconnect();
		document.removeEventListener('visibilitychange', sync);
		media?.removeEventListener?.('change', sync);
	};
}
