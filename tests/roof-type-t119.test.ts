// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-119 — the shipped `core.roof` (`docs/design/P5_step3_roof_design.md` §1 b, §2 a, §3 b, ruled by
 * D-20261226-02), against the real OCCT kernel.
 *
 * Revert-verify: building the roof below its Level (slab §2 a's datum) turns the flat z-span assertion red.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KernelHost } from '@bunyan/kernel-core';
import { InProcessTransport, KernelClient } from '@bunyan/kernel-client';
import { createOcctKernel } from '@bunyan/kernel-occt';
import type { OcctKernel } from '@bunyan/kernel-occt';
import { CORE_COMMANDS, DocumentContext, createRegistries } from '@bunyan/document';
import { roofType, slabType, wallType } from '@bunyan/types';

/** Design §0's outline: the storey house's 10 × 8 m baseline. */
const OUTLINE = [
  [0, 0],
  [10000, 0],
  [10000, 8000],
  [0, 8000],
] as const;

/** `SLAB-280`: structure 250 under a 30 finish (design §0 M2). */
const LAYERS = [
  { name: 'structure', materialId: 'rc', thickness: 250, discipline: 'structural' },
  { name: 'finish.floor', materialId: 'tile', thickness: 30, discipline: 'architectural' },
] as const;

const TAN5 = Math.tan((5 * Math.PI) / 180);

describe('T-119 — core.roof', () => {
  let kernel: OcctKernel;
  let client: KernelClient;

  beforeAll(async () => {
    kernel = await createOcctKernel();
    client = new KernelClient(new InProcessTransport(new KernelHost(kernel)));
  });
  afterAll(() => {
    client.dispose();
    kernel.dispose?.();
  });

  const newDoc = async (): Promise<DocumentContext> => {
    const registries = createRegistries();
    for (const t of [wallType, slabType, roofType]) registries.types.register(t);
    for (const command of CORE_COMMANDS) registries.commands.register(command);
    const doc = new DocumentContext({ registries, geometry: client });
    for (const [id, name, density] of [
      ['rc', 'Concrete', 2400],
      ['tile', 'Tile', 2300],
    ] as const) {
      await doc.execute('core.createMaterial', { id, name, category: 'other', density });
    }
    await doc.execute('core.createStyle', {
      id: 'ROOF-280',
      name: 'ROOF-280',
      typeId: 'core.roof',
      layers: LAYERS,
    });
    await doc.execute('core.createContainer', {
      id: 'L02',
      kind: 'level',
      name: 'Level 02',
      elevation: 6000,
    });
    return doc;
  };

  const makeRoof = async (
    doc: DocumentContext,
    params: Record<string, unknown> = {},
  ): Promise<string> =>
    (
      await doc.execute('core.createElement', {
        typeId: 'core.roof',
        styleId: 'ROOF-280',
        containerId: 'L02',
        params: { boundary: OUTLINE, ...params },
      })
    ).changes[0]!.id;

  /** Each part's bounds as [minX, minY, minZ, maxX, maxY, maxZ]. */
  const boundsOf = async (doc: DocumentContext, id: string): Promise<Record<string, number[]>> => {
    const out: Record<string, number[]> = {};
    for (const part of doc.partsOf(id)!) {
      const { bounds } = await client.request('bounds', { handle: part.handle });
      out[part.name] = [...bounds.min, ...bounds.max].map(round);
    }
    return out;
  };

  const zSpans = async (doc: DocumentContext, id: string): Promise<Record<string, number[]>> =>
    Object.fromEntries(
      Object.entries(await boundsOf(doc, id)).map(([name, b]) => [name, [b[2]!, b[5]!]]),
    );

  /** The world x range [min, max] of `element`'s layer `part` in a plan cut at L02 + `cutHeight`. */
  const planBand = async (
    doc: DocumentContext,
    element: string,
    part: string,
    cutHeight: number,
  ): Promise<number[] | undefined> => {
    const id = (
      await doc.execute('core.createView', {
        kind: 'plan',
        name: `cut ${cutHeight}`,
        scale: 100,
        levelId: 'L02',
        cutHeight,
      })
    ).changes[0]!.id;
    const result = await doc.projectView(doc.scene.views![id]!);
    expect(result.unprojected).toEqual([]);
    const curves = result.curves.filter(
      (c) => c.elementId === element && c.curve.ref?.nodeId === `${element}.${part}`,
    );
    if (curves.length === 0) return undefined;
    const { origin, normal: n, xAxis: x } = result.plane;
    const y = [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]];
    const xs: number[] = [];
    for (const { curve } of curves) {
      for (let i = 0; i + 1 < curve.points.length; i += 2) {
        xs.push(origin[0] + curve.points[i]! * x[0] + curve.points[i + 1]! * y[0]!);
      }
    }
    return [Math.min(...xs), Math.max(...xs)].map(round);
  };

  it('a flat roof sits on its Level (§3 b), follows it when raised, and is IfcRoof', async () => {
    const doc = await newDoc();
    const roof = await makeRoof(doc);
    expect(doc.geometryOf(roof)?.state).not.toBe('failed');
    expect(doc.partsOf(roof)!.map((p) => p.nodeId)).toEqual([
      `${roof}.structure`,
      `${roof}.finish.floor`,
    ]);
    expect(await zSpans(doc, roof)).toEqual({
      structure: [6000, 6250],
      'finish.floor': [6250, 6280],
    });

    await doc.execute('core.updateContainer', { id: 'L02', elevation: 6300 });
    expect(await zSpans(doc, roof)).toEqual({
      structure: [6300, 6550],
      'finish.floor': [6550, 6580],
    });
    expect(doc.brokenRefs()).toHaveLength(0);

    expect(doc.scene.elements[roof]!.classification.ifcClass).toBe('IfcRoof');
    // Slab §5 a: the bottom layer bills its underside, the top its top.
    expect(
      doc
        .partsOf(roof)!
        .map((p) => p.exposedRefs!.map((r) => r.slice(`${p.nodeId}/face/`.length).split('#')[0])),
    ).toEqual([['cap-start'], ['cap-end']]);
  }, 180000);

  it('a 5-degree roof rises from slopeOrigin along slopeDirection; a horizontal cut is a band (§0 M11)', async () => {
    const doc = await newDoc();
    const roof = await makeRoof(doc, { slope: 5, slopeDirection: [1, 0], slopeOrigin: [0, 0] });
    expect(doc.geometryOf(roof)?.state).not.toBe('failed');
    expect(doc.brokenRefs()).toHaveLength(0);

    // Each layer's plan outline is the boundary; the underside is 6000 at x = 0 and rises 10000·tan 5°.
    const rise = 10000 * TAN5;
    expect(await boundsOf(doc, roof)).toEqual({
      structure: [0, 0, 6000, 10000, 8000, round(6250 + rise)],
      'finish.floor': [0, 0, 6250, 10000, 8000, round(6280 + rise)],
    });

    // The structure layer crosses z = 6000 + h where 0 ≤ h − x·tan 5° ≤ 250.
    const band = (h: number): number[] => [Math.max(0, (h - 250) / TAN5), h / TAN5].map(round);
    expect(await planBand(doc, roof, 'structure', 100)).toEqual(band(100));
    expect(await planBand(doc, roof, 'structure', 400)).toEqual(band(400));
  }, 180000);

  it.each([
    ['slope 61', { slope: 61, slopeDirection: [1, 0], slopeOrigin: [0, 0] }, /invalid params/],
    [
      'a negative slope',
      { slope: -5, slopeDirection: [1, 0], slopeOrigin: [0, 0] },
      /invalid params/,
    ],
    ['slope 5 with no slopeOrigin', { slope: 5, slopeDirection: [1, 0] }, /slopeOrigin/],
    ['slope 5 with no slopeDirection', { slope: 5, slopeOrigin: [0, 0] }, /slopeDirection/],
    [
      'a zero slopeDirection',
      { slope: 5, slopeDirection: [0, 0], slopeOrigin: [0, 0] },
      /slopeDirection/,
    ],
  ])(
    'core.createElement refuses %s',
    async (_name, params, message) => {
      const doc = await newDoc();
      await expect(makeRoof(doc, params)).rejects.toThrow(message);
      expect(Object.keys(doc.scene.elements)).toHaveLength(0);
    },
    180000,
  );
});

const round = (n: number): number => Math.round(n * 1000) / 1000;
