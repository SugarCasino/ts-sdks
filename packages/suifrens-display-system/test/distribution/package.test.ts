// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { existsSync, readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import manifest from '../../package.json' with { type: 'json' };
import { BOOT_SIDE_ATTRIBUTE } from '../../src/constants/data-attributes.js';

const EXTERNAL_SVG_URL_PATTERN: RegExp = /file:.*\.svg/u;
const EXTERNAL_SVG_FRAGMENT_PATTERN: RegExp = /(?:href|xlink:href)="(file:[^"#]+\.svg)#([^"]+)"/giu;
const CLIP_PATH_PATTERN: RegExp = /clipPath|clip-path/u;
const PATH_ELEMENT_PATTERN: RegExp = /<path\b/gu;

const root = new URL('../../', import.meta.url);

async function assertPublishedExports(entry: string) {
	const exported: unknown = await import(`${manifest.name}${entry.slice(1)}`);
	expect.assert(
		exported != null && typeof exported === 'object',
		`${entry}: expected module exports`,
	);
	expect(
		Object.hasOwn(exported, 'SOCCER_TEAM_SIDES'),
		`${entry}: internal soccer sides leaked`,
	).toBe(false);
	expect(
		Object.hasOwn(exported, 'SOCCER_TEAM_PATTERNS'),
		`${entry}: internal soccer patterns leaked`,
	).toBe(false);
}

describe('Published SuiFrens package', () => {
	it('published entry . and its declaration file resolve', { timeout: 15_000 }, async () => {
		expect(existsSync(new URL(manifest.exports['.'].types, root)), '.: missing declarations').toBe(
			true,
		);
		await assertPublishedExports('.');
	});

	it.each(Object.entries(manifest.exports).filter(([entry]) => entry !== '.'))(
		'published entry %s and its declaration file resolve',
		async (entry, paths) => {
			expect(existsSync(new URL(paths.types, root)), `${entry}: missing declarations`).toBe(true);
			await assertPublishedExports(entry);
		},
	);

	it('built embedded and asset renderers preserve custom kits for both species and sides', async () => {
		const { ACCESSORIES: accessories } =
			await import('@sugarcasino/suifrens-display-system/accessories');
		const { resolveSoccerTeamKit } = await import('@sugarcasino/suifrens-display-system/kits');
		const kit = {
			code: 'CLUB',
			id: 'caller-supplied-marker',
			primary: '#123456',
			secondary: '#fedcba',
			accent: '#abcdef',
			pattern: 'vertical',
		} as const;
		for (const [SuiFrenImage, assertAssets] of [
			[
				(await import('@sugarcasino/suifrens-display-system/embed')).SuiFrenImage,
				assertEmbeddedAssets,
			],
			[(await import('@sugarcasino/suifrens-display-system')).SuiFrenImage, assertExternalAssets],
		] as const) {
			for (const shape of [{ earShape: 'default' }, { finStyle: 'classic' }] as const) {
				for (const side of ['home', 'away'] as const) {
					const gear = accessories
						.filter((item) =>
							['soccer team shirt', 'soccer team swim trunks', 'left goth boot'].includes(
								item.name,
							),
						)
						.map((item) => ({
							...item,
							renderOptions: { kit: { type: 'soccer' as const, team: kit, side } },
						}));
					const svg = renderToStaticMarkup(
						createElement(SuiFrenImage, {
							attributes: {
								mainColor: '6fbbee',
								secondaryColor: 'e6fbff',
								skin: 'basic',
								expression: 'happy',
								...shape,
							},
							accessories: gear,
						}),
					);
					expect(svg, 'custom team identity must survive bundling').toContain('shirt-body-CLUB');
					expect(svg).not.toContain(kit.id);
					expect(svg).toContain(kit.primary);
					expect(svg).toContain(kit.secondary);
					assertAssets(svg);
				}
			}
		}
		expect(resolveSoccerTeamKit({ team: 'FR' }).code).toBe('FR');
		expect(resolveSoccerTeamKit({ team: { code: 'BAD', primary: 'invalid' } }).code).toBe('US');
	});

	it.each(['@sugarcasino/suifrens-display-system', '@sugarcasino/suifrens-display-system/embed'])(
		'%s exposes only SuiFrenImage at runtime',
		async (entry) => {
			const library: unknown = await import(entry);
			expect.assert(library != null);
			expect.assert(typeof library === 'object');
			expect(Object.keys(library)).toStrictEqual(['SuiFrenImage']);
		},
	);

	it('built goth boot assets contain only the selected boot without clipping', async () => {
		const { ACCESSORIES: accessories } =
			await import('@sugarcasino/suifrens-display-system/accessories');
		const { SuiFrenImage } = await import('@sugarcasino/suifrens-display-system');
		for (const side of ['left', 'right']) {
			const svg = renderToStaticMarkup(
				createElement(SuiFrenImage, {
					attributes: {
						mainColor: '6fbbee',
						secondaryColor: 'e6fbff',
						skin: 'basic',
						expression: 'happy',
						earShape: 'default',
					},
					accessories: accessories.filter((item) => item.name === `${side} goth boot`),
				}),
			);
			const references = [...svg.matchAll(EXTERNAL_SVG_FRAGMENT_PATTERN)];
			expect(references.length).toBeGreaterThan(0);
			for (const [, url] of references) {
				expect.assert(typeof url === 'string');
				expect(url).not.toBe('');
				const asset = readFileSync(new URL(url), 'utf8');
				expect(asset).not.toMatch(CLIP_PATH_PATTERN);
				expect(Array.from(asset.matchAll(PATH_ELEMENT_PATTERN))).toHaveLength(20);
				expect(asset.split(`${BOOT_SIDE_ATTRIBUTE}="${side}"`).length - 1).toBe(4);
			}
		}
	});

	it('built runner kits preserve configurable bibs and native limbs in every renderer and species', async () => {
		const { buildRunnerAccessories } = await import('@sugarcasino/suifrens-display-system/kits');
		for (const SuiFrenImage of [
			(await import('@sugarcasino/suifrens-display-system/embed')).SuiFrenImage,
			(await import('@sugarcasino/suifrens-display-system')).SuiFrenImage,
		] as const) {
			for (const shape of [{ earShape: 'default' }, { finStyle: 'classic' }] as const) {
				const svg = renderToStaticMarkup(
					createElement(SuiFrenImage, {
						attributes: {
							mainColor: '6fbbee',
							secondaryColor: 'e6fbff',
							skin: 'basic',
							expression: 'happy',
							...shape,
						},
						accessories: buildRunnerAccessories({ color: '#123456', number: 9, mirrorBib: true }),
					}),
				);
				expect(svg).toContain('#123456');
				expect(svg).toContain('>9</text>');
				expect(svg).toContain('runner-singlet-near-sleeve');
				expect(svg).toContain('runner-singlet-far-sleeve');
				expect(svg).toContain('runner-shorts-frontleg');
				expect(svg).toContain('runner-shoes-backleg');
				expect(svg).toContain('runner-headband-head');
				expect(svg).toContain('translate(393 0) scale(-1 1)');
			}
		}
	});

	it('published data catalogues use uppercase export names', async () => {
		const catalogue = await import('@sugarcasino/suifrens-display-system/accessories');
		const palette = await import('@sugarcasino/suifrens-display-system/colors');
		const attributes = await import('@sugarcasino/suifrens-display-system/attributes');
		expect(catalogue.ACCESSORIES.length).toBeGreaterThan(0);
		expect(catalogue.VIP_CROWN_ACCESSORIES.length).toBeGreaterThan(0);
		expect(palette.COLORS.ffffff).toBe('White');
		expect(attributes.EAR_GENE_TO_EAR_SHAPE['ear1']).toBe('default');
		expect(attributes.CAPY_EAR_SHAPES).toContain('wild');
		expect(attributes.SUIFREN_GESTURES).toStrictEqual(['thumbs_up', 'thumbs_down', 'point']);
		expect(attributes.BULLSHARK_FIN_STYLES).toStrictEqual(['classic']);
		expect(catalogue).not.toHaveProperty('accessories');
		expect(catalogue).not.toHaveProperty('vipCrownAccessories');
		expect(palette).not.toHaveProperty('colors');
		expect(attributes).not.toHaveProperty('earGeneToEarShape');
	});

	it('animation exposes playback, timing and pivot helpers', async () => {
		const animation = await import('@sugarcasino/suifrens-display-system/animation');
		expect(animation.normalizePlayback({ iterations: 'infinite', speed: 0 })).toStrictEqual({
			iterations: Infinity,
			alternate: false,
			speed: 1,
		});
		expect(animation.clamp({ value: 5, min: 0, max: 3 })).toBe(3);
		expect(animation.nowMs()).toBeTypeOf('number');
		expect(animation.ANIMATION_PART_PIVOTS.leftArm.x).toBeCloseTo(1225.87489, 4);
		expect(animation.ANIMATION_PART_PIVOTS.leftArm.y).toBeCloseTo(1759.11174, 4);
		const wave = animation.getPresetSequence('wave');
		expect.assert(wave != null);
		expect(
			animation
				.sampleAnimationSequence({ sequence: wave, time: wave.duration * 0.5 })
				.get('leftArm')?.rotate,
		).toBeGreaterThan(50);
		expect(
			animation.sampleAnimationSequence({ sequence: wave, time: 0 }).get('leftArm')?.rotate,
		).toBe(0);
		expect(
			animation.sampleAnimationSequence({ sequence: wave, time: wave.duration + 1 }).get('leftArm')
				?.rotate,
		).toBe(0);
	});

	it('keeps sampled keyframe edits local to the returned pose', async () => {
		const { sampleAnimationSequence } =
			await import('@sugarcasino/suifrens-display-system/animation');
		const pose = { rotate: 5, translate: { x: 2, y: 3 }, scale: { x: 1, y: 1 } };
		const sequence = {
			duration: 100,
			tracks: [
				{
					part: 'head' as const,
					keyframes: [
						{ at: 0, pose },
						{ at: 100, pose },
					],
				},
			],
		};
		const sample = sampleAnimationSequence({ sequence, time: 0 }).get('head')!;
		sample.rotate = 10;
		sample.translate!.x = 40;
		sample.scale!.y = 2;
		expect(sampleAnimationSequence({ sequence, time: 100 }).get('head')).toEqual({
			rotate: 5,
			translate: { x: 2, y: 3 },
			scale: { x: 1, y: 1 },
		});
	});
});

function assertEmbeddedAssets(svg: string): void {
	expect(svg).not.toMatch(EXTERNAL_SVG_URL_PATTERN);
}

function assertExternalAssets(svg: string): void {
	const references = [...svg.matchAll(EXTERNAL_SVG_FRAGMENT_PATTERN)];
	expect(references.length, 'asset renderer must reference emitted SVGs').toBeGreaterThan(0);
	for (const [, url] of references) {
		expect.assert(typeof url === 'string');
		expect(url).not.toBe('');
		expect(existsSync(new URL(url)), `missing asset ${url}`).toBe(true);
	}
}
