// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ControlPadPlayground } from '../../../src/components/suifrens/suifren-playground.stories.js';
import type { SuiFrenActorPose } from '../../../src/utils/use-suifren-actor.js';
import { createTestRoot } from '../../helpers/react-dom.js';

const actor = vi.hoisted(() => ({
	state: {
		expression: 'happy',
		baseExpression: 'happy',
		facing: 'right',
		locomotion: 'idle',
		position: { x: 100, y: 200 },
		animation: { preset: 'idle', trigger: 0 },
	},
	poseRef: { current: { position: { x: 100, y: 200 }, facing: 'right', elevation: 0 } },
	controls: {
		setDirection: vi.fn<(x: number, y: number) => void>(),
		setRun: vi.fn<(enabled: boolean) => void>(),
		setCrouch: vi.fn<(enabled: boolean) => void>(),
		requestJump: vi.fn<() => void>(),
		triggerEmote: vi.fn<(name: string, duration: number) => void>(),
		reset: vi.fn<() => void>(),
	},
}));

const useActor = vi.hoisted(() =>
	vi.fn<({ onPose }: { onPose: (pose: SuiFrenActorPose) => void }) => typeof actor>(),
);

vi.mock('../../../src/utils/use-suifren-actor.js', () => ({ useSuiFrenActor: useActor }));

vi.mock('@sugarcasino/suifrens-display-system/embed', () => ({
	SuiFrenImage: () => <svg />,
}));

const Playground = ControlPadPlayground.Component;
let view: ReturnType<typeof createTestRoot>;

beforeEach(() => {
	view = createTestRoot();
	vi.clearAllMocks();
	useActor.mockReturnValue(actor);
});

afterEach(async () => {
	await view.unmount();
	window.history.replaceState(null, '', '/');
});

describe('SuiFren playground', () => {
	it('docs renders jump elevation from the actor and leaves global keyboard shortcuts to canvas', async () => {
		window.history.replaceState(null, '', '/?viewMode=docs');
		await view.render(<Playground />);
		view.container.querySelector<HTMLButtonElement>('button[aria-label="Jump"]')!.click();
		expect(actor.controls.requestJump).toHaveBeenCalledOnce();
		const sprite = view.container.querySelector<HTMLElement>('[style*="will-change"]')!;
		const pose = { position: { x: 480, y: 420 }, elevation: 0, facing: 'right' } as const;
		const { onPose } = useActor.mock.lastCall![0];
		onPose(pose);
		const grounded = sprite.style.transform;
		onPose({ ...pose, elevation: 80 });
		expect(sprite.style.transform).not.toBe(grounded);
		onPose(pose);
		expect(sprite.style.transform).toBe(grounded);
		window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight' }));
		expect(actor.controls.setDirection).not.toHaveBeenCalled();

		window.history.replaceState(null, '', '/?viewMode=story');
		await view.render(<Playground />);
		window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight' }));
		expect(actor.controls.setDirection).toHaveBeenLastCalledWith(1, 0);

		window.history.replaceState(null, '', '/?viewMode=docs');
		await view.render(<Playground />);
		actor.controls.setDirection.mockClear();
		window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft' }));
		expect(actor.controls.setDirection).not.toHaveBeenCalled();
	});

	it.each([
		{ facing: 'left', mirrored: 1 },
		{ facing: 'right', mirrored: 0 },
	] as const)(
		'facing $facing mirrors only the image and keeps the emote label readable',
		async ({ facing, mirrored }) => {
			useActor.mockReturnValue({
				...actor,
				state: { ...actor.state, expression: 'heartEyes', facing },
			});
			await view.render(<Playground />);
			const sprite = view.container.querySelector<HTMLElement>('[style*="will-change"]')!;
			const flipped = sprite.querySelectorAll<HTMLElement>('[style*="scaleX(-1)"]');
			const label = Array.from(sprite.querySelectorAll<HTMLDivElement>('div:not(:has(*))')).find(
				(element) => element.textContent === 'heartEyes',
			)!;
			const { onPose } = useActor.mock.lastCall![0];
			onPose({ position: { x: 480, y: 420 }, elevation: 0, facing });

			expect(flipped).toHaveLength(mirrored);
			expect(Array.from(flipped, (element) => element.contains(label))).not.toContain(true);
			expect(sprite.style.transform).toBe('translate3d(150%, 75%, 0)');
		},
	);
});
