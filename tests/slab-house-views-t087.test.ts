// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-087 — the slab fixture house and its three stored views (`docs/design/P5_step3_slab_design.md` §6,
 * ruled A on D-20261209-01; D81 cut-only), projected on real OCCT.
 *
 * Revert-verify: giving `seedSlabHouse`'s slab plan `cutHeight: 1200` turns the slab-plan assertion red
 * (0 slab curves, §0 M1).
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KernelHost } from '@bunyan/kernel-core';
import { InProcessTransport, KernelClient } from '@bunyan/kernel-client';
import { createOcctKernel } from '@bunyan/kernel-occt';
import type { OcctKernel } from '@bunyan/kernel-occt';
import { CORE_COMMANDS, DocumentContext, createRegistries } from '@bunyan/document';
import type { ViewCurve, ViewResult } from '@bunyan/document';
import { slabOpeningType, slabType, wallType } from '@bunyan/types';
import { seedSlabHouse } from '../apps/web/src/scaffold/seed.js';
import type { SlabHouse } from '../apps/web/src/scaffold/seed.js';

describe('T-087 — the slab house: a floor plan, a slab plan and an elevation, redrawn on edit', () => {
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

  const seeded = async (): Promise<{ doc: DocumentContext; house: SlabHouse }> => {
    const registries = createRegistries();
    for (const t of [wallType, slabType, slabOpeningType]) registries.types.register(t);
    for (const command of CORE_COMMANDS) registries.commands.register(command);
    const doc = new DocumentContext({ registries, geometry: client });
    return { doc, house: await seedSlabHouse(doc) };
  };

  const project = async (doc: DocumentContext, viewId: string): Promise<ViewResult> => {
    const result = await doc.projectView(doc.scene.views![viewId]!);
    expect(result.unprojected).toEqual([]);
    return result;
  };

  /** The world-plan bbox [minX, minY, maxX, maxY] of `curves`, mapped back from the drawing's 2D frame. */
  const planBox = (result: ViewResult, curves: readonly ViewCurve[]): number[] => {
    const { origin, normal: n, xAxis: x } = result.plane;
    const y = [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]];
    const xs: number[] = [];
    const ys: number[] = [];
    for (const { curve } of curves) {
      for (let i = 0; i + 1 < curve.points.length; i += 2) {
        const [u, v] = [curve.points[i]!, curve.points[i + 1]!];
        xs.push(origin[0] + u * x[0] + v * y[0]!);
        ys.push(origin[1] + u * x[1] + v * y[1]!);
      }
    }
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(round);
  };

  /** The slab plan split into the void's hole curves and the slab's outline curves. */
  const slabPlan = async (doc: DocumentContext, house: SlabHouse) => {
    const result = await project(doc, house.slabPlanId);
    const isHole = (c: ViewCurve): boolean => c.curve.ref?.nodeId === house.opening;
    const hole = result.curves.filter(isHole);
    const outline = result.curves.filter((c) => !isHole(c));
    return {
      result,
      hole: hole.length === 0 ? undefined : planBox(result, hole),
      outline: planBox(result, outline),
    };
  };

  it('each stored view draws what §6 A rules: walls in the floor plan, slab and void in the slab plan, both layers in the elevation', async () => {
    const { doc, house } = await seeded();
    expect(doc.geometryOf(house.slab)?.state).not.toBe('failed');
    expect(doc.brokenRefs()).toHaveLength(0);

    const floor = await project(doc, house.floorPlanId);
    expect(floor.curves.filter((c) => c.elementId === house.slab)).toHaveLength(0);
    for (const wall of house.walls) {
      expect(
        floor.curves.filter((c) => c.elementId === wall).length,
        `wall ${wall}`,
      ).toBeGreaterThan(0);
    }

    const { result, hole, outline } = await slabPlan(doc, house);
    const slabCurves = result.curves.filter((c) => c.elementId === house.slab);
    expect(slabCurves.length).toBeGreaterThan(0);
    for (const c of result.curves) expect([house.slab, house.opening]).toContain(c.elementId);
    for (const wall of house.walls) {
      expect(result.curves.filter((c) => c.elementId === wall)).toHaveLength(0);
    }
    expect(outline).toEqual([10000, 10000, 20000, 18000]);
    expect(hole).toEqual(STAIR_HOLE);

    const elevation = await project(doc, house.elevationId);
    for (const layer of ['structure', 'finish.floor']) {
      expect(
        elevation.curves.filter(
          (c) => c.elementId === house.slab && c.curve.ref?.nodeId === `${house.slab}.${layer}`,
        ).length,
        layer,
      ).toBeGreaterThan(0);
    }
  }, 180000);

  it('the slab plan follows a void move and a boundary vertex move with no view re-authored', async () => {
    const { doc, house } = await seeded();
    const views = structuredClone(doc.scene.views);

    // Move the void 500 mm east and 300 mm north: its hole moves by the same offset.
    await doc.execute('core.setParams', {
      elementId: house.opening,
      params: { at: [STAIR_AT[0] + 500, STAIR_AT[1] + 300] },
    });
    const moved = await slabPlan(doc, house);
    expect(moved.hole).toEqual([
      STAIR_HOLE[0]! + 500,
      STAIR_HOLE[1]! + 300,
      STAIR_HOLE[2]! + 500,
      STAIR_HOLE[3]! + 300,
    ]);
    expect(moved.outline).toEqual([10000, 10000, 20000, 18000]);
    expect(doc.scene.views).toEqual(views);

    // Move the north-east boundary vertex out: the outline follows, the hole stays put.
    await doc.execute('core.setParams', {
      elementId: house.slab,
      params: {
        boundary: [
          [10000, 10000],
          [20000, 10000],
          [21000, 19000],
          [10000, 18000],
        ],
      },
    });
    expect(doc.brokenRefs()).toHaveLength(0);
    const grown = await slabPlan(doc, house);
    expect(grown.outline).toEqual([10000, 10000, 21000, 19000]);
    expect(grown.hole).toEqual(moved.hole);
    expect(doc.scene.views).toEqual(views);
  }, 180000);
});

/** The seeded stair void: 1000 × 2600 centred at (17000, 14500). */
const STAIR_AT = [17000, 14500] as const;
const STAIR_HOLE = [16500, 13200, 17500, 15800];

const round = (n: number): number => Math.round(n * 1000) / 1000;
