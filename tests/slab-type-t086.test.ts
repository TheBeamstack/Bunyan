// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-086 — the shipped `core.slab` and `core.slabOpening` (`docs/design/P5_step3_slab_design.md` §1–§5,
 * ruled by D-20261209-01), against the real OCCT kernel.
 *
 * Revert-verify: building the layers over `[elevation, elevation + t]` (the fixture's placement, §2b) turns
 * §1's z-bounds assertion red.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KernelHost } from '@bunyan/kernel-core';
import { InProcessTransport, KernelClient } from '@bunyan/kernel-client';
import { createOcctKernel } from '@bunyan/kernel-occt';
import type { OcctKernel } from '@bunyan/kernel-occt';
import { CORE_COMMANDS, DocumentContext, createRegistries } from '@bunyan/document';
import type { GeometryGateway } from '@bunyan/document';
import { slabOpeningType, slabType, wallType } from '@bunyan/types';

/** The design's fixture outline: 10 × 8 m with its corner at (10000, 10000). */
const OUTLINE = [
  [10000, 10000],
  [20000, 10000],
  [20000, 18000],
  [10000, 18000],
] as const;

const LAYERS = {
  structure: { name: 'structure', materialId: 'rc', thickness: 250, discipline: 'structural' },
  screed: { name: 'screed', materialId: 'screed', thickness: 50, discipline: 'architectural' },
  finish: { name: 'finish.floor', materialId: 'tile', thickness: 30, discipline: 'architectural' },
} as const;

/** The hole: 1000 × 800, centred at (14000, 13000). */
const HOLE = { width: 1000, depth: 800, at: [14000, 13000] as const };

describe('T-086 — core.slab and core.slabOpening', () => {
  let kernel: OcctKernel;
  let client: KernelClient;
  let extrudes = 0;

  beforeAll(async () => {
    kernel = await createOcctKernel();
    client = new KernelClient(new InProcessTransport(new KernelHost(kernel)));
  });
  afterAll(() => {
    client.dispose();
    kernel.dispose?.();
  });

  /** The client, counting `extrude` requests so §4 can prove a refusal came before any. */
  const counting = (): GeometryGateway =>
    ({
      request: (op: string, payload: unknown) => {
        if (op === 'extrude') extrudes += 1;
        return (client.request as (o: string, p: unknown) => Promise<unknown>)(op, payload);
      },
    }) as GeometryGateway;

  const newDoc = async (
    layers: readonly (typeof LAYERS)[keyof typeof LAYERS][] = [LAYERS.structure, LAYERS.finish],
  ): Promise<DocumentContext> => {
    const registries = createRegistries();
    for (const t of [wallType, slabType, slabOpeningType]) registries.types.register(t);
    for (const command of CORE_COMMANDS) registries.commands.register(command);
    const doc = new DocumentContext({ registries, geometry: counting() });
    for (const [id, name, density] of [
      ['rc', 'Concrete', 2400],
      ['screed', 'Screed', 2000],
      ['tile', 'Tile', 2300],
    ] as const) {
      await doc.execute('core.createMaterial', { id, name, category: 'other', density });
    }
    await doc.execute('core.createStyle', {
      id: 'SLAB',
      name: 'SLAB',
      typeId: 'core.slab',
      layers,
    });
    await doc.execute('core.createContainer', {
      id: 'L00',
      kind: 'level',
      name: 'Level 00',
      elevation: 0,
    });
    return doc;
  };

  const makeSlab = async (
    doc: DocumentContext,
    params: Record<string, unknown> = {},
  ): Promise<string> =>
    (
      await doc.execute('core.createElement', {
        typeId: 'core.slab',
        styleId: 'SLAB',
        containerId: 'L00',
        params: { boundary: OUTLINE, ...params },
      })
    ).changes[0]!.id;

  const zBounds = async (doc: DocumentContext, id: string): Promise<Record<string, number[]>> => {
    const out: Record<string, number[]> = {};
    for (const part of doc.partsOf(id)!) {
      const { bounds } = await client.request('bounds', { handle: part.handle });
      out[part.name] = [round(bounds.min[2]), round(bounds.max[2])];
    }
    return out;
  };

  const topFace = (doc: DocumentContext, slab: string): string => {
    const top = doc.partsOf(slab)!.at(-1)!;
    return top.refs.find((r) => r.includes(`${top.nodeId}/face/cap-end`))!;
  };

  const makeOpening = async (
    doc: DocumentContext,
    slab: string,
    params: Record<string, unknown> = {},
  ): Promise<string> =>
    (
      await doc.execute('core.createElement', {
        typeId: 'core.slabOpening',
        hostId: slab,
        hostRef: topFace(doc, slab),
        containerId: 'L00',
        params: { width: HOLE.width, depth: HOLE.depth, at: HOLE.at, ...params },
      })
    ).changes[0]!.id;

  /** The plan bbox [minX, minY, maxX, maxY] of the opening's own cut curves at `cutHeight`, or undefined. */
  const holeInPlan = async (
    doc: DocumentContext,
    slab: string,
    opening: string,
    cutHeight: number,
  ): Promise<{ slabCurves: number; hole?: number[] }> => {
    const id = (
      await doc.execute('core.createView', {
        kind: 'plan',
        name: `cut ${cutHeight}`,
        scale: 100,
        levelId: 'L00',
        cutHeight,
      })
    ).changes[0]!.id;
    const result = await doc.projectView(doc.scene.views![id]!);
    expect(result.unprojected).toEqual([]);
    const curves = result.curves.filter((c) => c.elementId === slab);
    const holeCurves = curves.filter((c) => c.curve.ref?.nodeId === opening);
    if (holeCurves.length === 0) return { slabCurves: curves.length };
    // The drawing's 2D frame is (xAxis, normal × xAxis) on the cut plane; map it back to world x, y.
    const { origin, normal: n, xAxis: x } = result.plane;
    const y = [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]];
    const xs: number[] = [];
    const ys: number[] = [];
    for (const { curve } of holeCurves) {
      for (let i = 0; i + 1 < curve.points.length; i += 2) {
        const [u, v] = [curve.points[i]!, curve.points[i + 1]!];
        xs.push(origin[0] + u * x[0] + v * y[0]!);
        ys.push(origin[1] + u * x[1] + v * y[1]!);
      }
    }
    return {
      slabCurves: curves.length,
      hole: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(round),
    };
  };

  /* §1 — §2a placement, classification and discipline. */

  it('builds one part per layer hanging below its level, IfcSlab load-bearing, discipline per layer', async () => {
    const doc = await newDoc();
    const slab = await makeSlab(doc);
    expect(doc.geometryOf(slab)?.state).not.toBe('failed');

    expect(doc.partsOf(slab)!.map((p) => p.nodeId)).toEqual([
      `${slab}.structure`,
      `${slab}.finish.floor`,
    ]);
    expect(await zBounds(doc, slab)).toEqual({ structure: [-280, -30], 'finish.floor': [-30, 0] });

    expect(doc.scene.elements[slab]!.classification).toEqual({
      ifcClass: 'IfcSlab',
      loadBearing: true,
    });
    const q = await doc.quantities(slab);
    expect(q.parts.map((p) => [p.name, p.discipline])).toEqual([
      ['structure', 'structural'],
      ['finish.floor', 'architectural'],
    ]);

    await doc.execute('core.setParams', { elementId: slab, params: { heightOffset: 500 } });
    expect(await zBounds(doc, slab)).toEqual({ structure: [220, 470], 'finish.floor': [470, 500] });
  }, 180000);

  /* §2 — §5a exposedRefs. */

  it('declares exposed faces per §5a: top [cap-end], bottom [cap-start], single both, middle []', async () => {
    const roles = (doc: DocumentContext, slab: string): string[][] =>
      doc.partsOf(slab)!.map((p) => {
        expect(p.exposedRefs).toBeDefined();
        return p.exposedRefs!.map((r) => r.slice(`${p.nodeId}/face/`.length).split('#')[0]!);
      });

    const two = await newDoc();
    expect(roles(two, await makeSlab(two))).toEqual([['cap-start'], ['cap-end']]);

    const three = await newDoc([LAYERS.structure, LAYERS.screed, LAYERS.finish]);
    expect(roles(three, await makeSlab(three))).toEqual([['cap-start'], [], ['cap-end']]);

    const one = await newDoc([LAYERS.structure]);
    expect(roles(one, await makeSlab(one))).toEqual([['cap-start', 'cap-end']]);
  }, 180000);

  /* §3 — the opening: no part, IfcOpeningElement, cuts every layer, held in world plan position. */

  it('a slab opening builds no part, is IfcOpeningElement, and its hole shows in a plan cut inside each layer', async () => {
    const doc = await newDoc();
    const slab = await makeSlab(doc);
    const opening = await makeOpening(doc, slab);

    expect(doc.brokenRefs()).toHaveLength(0);
    expect(doc.partsOf(opening) ?? []).toHaveLength(0);
    expect(doc.scene.elements[opening]!.classification.ifcClass).toBe('IfcOpeningElement');

    const expected = [13500, 12600, 14500, 13400];
    for (const cutHeight of [-140, -15]) {
      const { slabCurves, hole } = await holeInPlan(doc, slab, opening, cutHeight);
      expect(slabCurves, `cut ${cutHeight}`).toBe(8);
      expect(hole, `cut ${cutHeight}`).toEqual(expected);
    }
  }, 180000);

  it('the hole holds its world position across a boundary edit, vanishes off the slab, and centered follows the face', async () => {
    const doc = await newDoc();
    const slab = await makeSlab(doc);
    const opening = await makeOpening(doc, slab);

    // The outline grows west and south: the face's bbox corner and centre move, the hole does not.
    await doc.execute('core.setParams', {
      elementId: slab,
      params: {
        boundary: [
          [8000, 9000],
          [20000, 9000],
          [20000, 18000],
          [8000, 18000],
        ],
      },
    });
    expect(doc.brokenRefs()).toHaveLength(0);
    expect((await holeInPlan(doc, slab, opening, -140)).hole).toEqual([13500, 12600, 14500, 13400]);

    // An outline that no longer covers it: no hole, and the slab still builds.
    await doc.execute('core.setParams', {
      elementId: slab,
      params: {
        boundary: [
          [16000, 10000],
          [20000, 10000],
          [20000, 18000],
          [16000, 18000],
        ],
      },
    });
    expect(doc.geometryOf(slab)?.state).not.toBe('failed');
    expect(doc.partsOf(slab)).toHaveLength(2);
    const off = await holeInPlan(doc, slab, opening, -140);
    expect(off.hole).toBeUndefined();
    expect(off.slabCurves).toBe(4);

    // centered: on the top face's centre (18000, 14000), and it follows the next edit.
    await doc.execute('core.setParams', { elementId: opening, params: { anchor: 'centered' } });
    expect((await holeInPlan(doc, slab, opening, -140)).hole).toEqual([17500, 13600, 18500, 14400]);
    await doc.execute('core.setParams', { elementId: slab, params: { boundary: OUTLINE } });
    expect((await holeInPlan(doc, slab, opening, -140)).hole).toEqual([14500, 13600, 15500, 14400]);
  }, 180000);

  /* §4 — a bad boundary is refused before any extrude. */

  it.each([
    [
      'fewer than 3 points',
      [
        [0, 0],
        [1000, 0],
      ],
      /at least 3 points/,
    ],
    [
      'a self-intersecting bow-tie',
      [
        [0, 0],
        [1000, 1000],
        [1000, 0],
        [0, 1000],
      ],
      /self-intersecting/,
    ],
    [
      'an edge that folds back on its neighbour',
      [
        [0, 0],
        [2000, 0],
        [1000, 0],
        [1000, 1000],
      ],
      /self-intersecting/,
    ],
  ])(
    'refuses %s before any extrude',
    async (_name, boundary, message) => {
      const doc = await newDoc();
      const before = extrudes;
      await expect(makeSlab(doc, { boundary })).rejects.toThrow(message);
      expect(extrudes).toBe(before);
      expect(Object.keys(doc.scene.elements)).toHaveLength(0);
    },
    180000,
  );
});

const round = (n: number): number => Math.round(n * 1000) / 1000;
