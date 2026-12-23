// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-109 — the two-storey fixture house and its four stored views, projected on real OCCT: a plan per level
 * (D81 cut-only), the L01 slab plan (`P5_step3_slab_design.md` §2a, §6 A) and an elevation, and every wall
 * bound to its Levels (D52, `P5_step0b_design.md` §6) following a raised L01 (`P5_step0e_design.md` §3.1).
 *
 * Revert-verify: authoring the L00 walls with `params.height: 3000` instead of `topLevel: 'L01'` turns the
 * raise assertion red (L00 walls stay 0..3000).
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KernelHost } from '@bunyan/kernel-core';
import { InProcessTransport, KernelClient } from '@bunyan/kernel-client';
import { createOcctKernel } from '@bunyan/kernel-occt';
import type { OcctKernel } from '@bunyan/kernel-occt';
import { CORE_COMMANDS, DocumentContext, createRegistries } from '@bunyan/document';
import type { ViewCurve, ViewResult } from '@bunyan/document';
import { openingType, slabOpeningType, slabType, wallType } from '@bunyan/types';
import { seedStoreyHouse } from '../apps/web/src/scaffold/seed.js';
import type { StoreyHouse } from '../apps/web/src/scaffold/seed.js';

describe('T-109 — the two-storey house: a plan per level, a slab plan and an elevation, redrawn when L01 is raised', () => {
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

  const seeded = async (): Promise<{ doc: DocumentContext; house: StoreyHouse }> => {
    const registries = createRegistries();
    for (const t of [wallType, openingType, slabType, slabOpeningType])
      registries.types.register(t);
    for (const command of CORE_COMMANDS) registries.commands.register(command);
    const doc = new DocumentContext({ registries, geometry: client });
    return { doc, house: await seedStoreyHouse(doc) };
  };

  const project = async (doc: DocumentContext, viewId: string): Promise<ViewResult> => {
    const result = await doc.projectView(doc.scene.views![viewId]!);
    expect(result.unprojected).toEqual([]);
    return result;
  };

  const drawn = (result: ViewResult): Set<string> => new Set(result.curves.map((c) => c.elementId));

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

  it('each stored view draws its own storey: L00 plan, L01 plan, L01 slab plan with its void, and both storeys in the elevation', async () => {
    const { doc, house } = await seeded();
    expect(doc.brokenRefs()).toHaveLength(0);
    const ground = [...house.groundWalls, house.groundDoor];
    const upper = [...house.upperWalls, ...house.upperOpenings];

    const l00 = drawn(await project(doc, house.groundPlanId));
    for (const id of ground) expect(l00.has(id), id).toBe(true);
    for (const id of [...upper, house.slab, house.stairVoid]) expect(l00.has(id), id).toBe(false);

    const l01 = drawn(await project(doc, house.upperPlanId));
    for (const id of upper) expect(l01.has(id), id).toBe(true);
    for (const id of [...ground, house.slab]) expect(l01.has(id), id).toBe(false);

    // L01 - 140 also cuts the L00 walls (0..3000) rising through the slab; only the slab's curves count here.
    const slabPlan = await project(doc, house.slabPlanId);
    const ofSlab = slabPlan.curves.filter((c) =>
      [house.slab, house.stairVoid].includes(c.elementId),
    );
    const isHole = (c: ViewCurve): boolean => c.curve.ref?.nodeId === house.stairVoid;
    expect(
      planBox(
        slabPlan,
        ofSlab.filter((c) => !isHole(c)),
      ),
    ).toEqual([0, 0, 10000, 8000]);
    expect(planBox(slabPlan, ofSlab.filter(isHole))).toEqual([6500, 2700, 7500, 5300]);

    const elevation = drawn(await project(doc, house.elevationId));
    // The plane x = 5000 crosses the south and north walls of each storey and the slab.
    for (const id of [
      house.groundWalls[0]!,
      house.groundWalls[2]!,
      house.upperWalls[0]!,
      house.upperWalls[2]!,
      house.slab,
    ]) {
      expect(elevation.has(id), id).toBe(true);
    }
  }, 180000);

  it('every wall spans its two Levels with no height param, and follows L01 raised to 3300, undone by one undo', async () => {
    const { doc, house } = await seeded();
    const walls = [...house.groundWalls, ...house.upperWalls];
    for (const id of walls) expect(doc.scene.elements[id]!.params, id).not.toHaveProperty('height');
    const bounds = async () => Promise.all(walls.map((id) => zBounds(doc, id)));
    const before = await bounds();
    expect(before).toEqual([
      ...house.groundWalls.map(() => [0, 3000]),
      ...house.upperWalls.map(() => [3000, 6000]),
    ]);
    const slabBefore = await zBounds(doc, house.slab);
    expect(slabBefore[1]).toBe(3000);
    const views = structuredClone(doc.scene.views);

    await doc.execute('core.updateContainer', { id: 'L01', elevation: 3300 });
    expect(doc.brokenRefs()).toHaveLength(0);
    expect(await bounds()).toEqual([
      ...house.groundWalls.map(() => [0, 3300]),
      ...house.upperWalls.map(() => [3300, 6000]),
    ]);
    expect((await zBounds(doc, house.slab))[1]).toBe(3300);
    const l01 = drawn(await project(doc, house.upperPlanId));
    for (const id of house.upperWalls) expect(l01.has(id), id).toBe(true);
    expect(doc.scene.views).toEqual(views);

    await doc.undo();
    expect(await bounds()).toEqual(before);
    expect(await zBounds(doc, house.slab)).toEqual(slabBefore);
  }, 180000);
});

const round = (n: number): number => Math.round(n * 1000) / 1000;
