// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-120 — the roof-house fixture (`docs/design/P5_step3_roof_design.md` §4 a, §5): the storey house with a
 * flat `core.roof` on L02 and a fifth stored view, `Roof Plan`, projected on real OCCT before and after L02
 * is raised to 6300 (§0 M2, M3, M5, M6, M8).
 *
 * Revert-verify: binding the L01 walls' top by `height: 3000` instead of `topLevel: 'L02'` turns the
 * meet-after-raise assertion red (the walls stay 3000..6000 under a roof at 6300).
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KernelHost } from '@bunyan/kernel-core';
import { InProcessTransport, KernelClient } from '@bunyan/kernel-client';
import { createOcctKernel } from '@bunyan/kernel-occt';
import type { OcctKernel } from '@bunyan/kernel-occt';
import { CORE_COMMANDS, DocumentContext, createRegistries } from '@bunyan/document';
import type { ViewResult } from '@bunyan/document';
import { openingType, roofType, slabOpeningType, slabType, wallType } from '@bunyan/types';
import { seedRoofHouse } from '../apps/web/src/scaffold/seed.js';
import type { RoofHouse } from '../apps/web/src/scaffold/seed.js';

describe('T-120 — the roof house: a flat roof on L02, drawn by Section A and Roof Plan, following a raised L02', () => {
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

  const seeded = async (): Promise<{ doc: DocumentContext; house: RoofHouse }> => {
    const registries = createRegistries();
    for (const t of [wallType, openingType, slabType, slabOpeningType, roofType])
      registries.types.register(t);
    for (const command of CORE_COMMANDS) registries.commands.register(command);
    const doc = new DocumentContext({ registries, geometry: client });
    return { doc, house: await seedRoofHouse(doc) };
  };

  const project = async (doc: DocumentContext, viewId: string): Promise<ViewResult> => {
    const result = await doc.projectView(doc.scene.views![viewId]!);
    expect(result.unprojected).toEqual([]);
    return result;
  };

  /** The world z-extent [min, max] of every part of `id`. */
  const zBounds = async (doc: DocumentContext, id: string): Promise<[number, number]> => {
    let [lo, hi] = [Infinity, -Infinity];
    for (const part of doc.partsOf(id)!) {
      const { bounds } = await client.request('bounds', { handle: part.handle });
      lo = Math.min(lo, bounds.min[2]);
      hi = Math.max(hi, bounds.max[2]);
    }
    return [round(lo), round(hi)];
  };

  const roofCurves = (result: ViewResult, roof: string) =>
    result.curves.filter((c) => c.elementId === roof);

  /** The world z of the lowest point of the roof's curves in `result`, mapped back from its 2D frame. */
  const minWorldZ = (result: ViewResult, roof: string): number => {
    const { origin, normal: n, xAxis: x } = result.plane;
    const y = [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]];
    const zs: number[] = [];
    for (const { curve } of roofCurves(result, roof)) {
      for (let i = 0; i + 1 < curve.points.length; i += 2) {
        zs.push(origin[2] + curve.points[i]! * x[2] + curve.points[i + 1]! * y[2]!);
      }
    }
    return round(Math.min(...zs));
  };

  it('each stored view draws the roof only where §5 says, and L02 raised to 6300 carries roof, walls and Roof Plan with it', async () => {
    const { doc, house } = await seeded();
    expect(doc.brokenRefs()).toHaveLength(0);
    expect(doc.scene.elements[house.roof]!.classification.ifcClass).toBe('IfcRoof');

    // §0 M5: none of the three storey plans draws the roof.
    for (const viewId of [house.groundPlanId, house.upperPlanId, house.slabPlanId]) {
      expect(roofCurves(await project(doc, viewId), house.roof), viewId).toHaveLength(0);
    }

    // §0 M6: Section A cuts the roof's two layers, 4 curves each.
    const sectionBefore = await project(doc, house.elevationId);
    expect(roofCurves(sectionBefore, house.roof)).toHaveLength(8);

    // §0 M8: Roof Plan at L02 + 140 draws the roof outline alone.
    const roofPlan = await project(doc, house.roofPlanId);
    expect(roofPlan.curves).toHaveLength(4);
    expect(roofCurves(roofPlan, house.roof)).toHaveLength(4);
    expect(roofPlan.plane.origin[2]).toBe(6140);

    // §0 M2, M3: the walls' tops meet the roof's underside.
    expect(await zBounds(doc, house.roof)).toEqual([6000, 6280]);
    for (const id of house.upperWalls) expect(await zBounds(doc, id), id).toEqual([3000, 6000]);

    const views = structuredClone(doc.scene.views);
    await doc.execute('core.updateContainer', { id: 'L02', elevation: 6300 });
    expect(doc.brokenRefs()).toHaveLength(0);

    expect(await zBounds(doc, house.roof)).toEqual([6300, 6580]);
    for (const id of house.upperWalls) expect(await zBounds(doc, id), id).toEqual([3000, 6300]);

    const roofPlanAfter = await project(doc, house.roofPlanId);
    expect(roofPlanAfter.plane.origin[2]).toBe(6440);
    expect(roofPlanAfter.curves).toHaveLength(4);
    expect(roofCurves(roofPlanAfter, house.roof)).toHaveLength(4);

    const sectionAfter = await project(doc, house.elevationId);
    expect(roofCurves(sectionAfter, house.roof)).toHaveLength(8);
    expect(minWorldZ(sectionAfter, house.roof) - minWorldZ(sectionBefore, house.roof)).toBe(300);

    expect(doc.scene.views).toEqual(views);
  }, 180000);
});

const round = (n: number): number => Math.round(n * 1000) / 1000;
