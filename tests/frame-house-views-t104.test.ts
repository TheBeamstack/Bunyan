// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-104 — the frame fixture house and its three stored views (`docs/design/P5_step3_linear_member_design.md`
 * §7 A, ruled on D-20261219-01; §0 M3, M6-M8; D81 cut-only), projected on real OCCT.
 *
 * Revert-verify: giving `seedFrameHouse`'s beam plan `cutHeight: 1200` turns the beam-plan assertion red
 * (0 beam curves, §0 M6).
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KernelHost } from '@bunyan/kernel-core';
import { InProcessTransport, KernelClient } from '@bunyan/kernel-client';
import { createOcctKernel } from '@bunyan/kernel-occt';
import type { OcctKernel } from '@bunyan/kernel-occt';
import { CORE_COMMANDS, DocumentContext, createRegistries } from '@bunyan/document';
import type { ViewCurve, ViewResult } from '@bunyan/document';
import { SECTION_LIBRARY, linearMemberType } from '@bunyan/types';
import { seedFrameHouse } from '../apps/web/src/scaffold/seed.js';
import type { FrameHouse } from '../apps/web/src/scaffold/seed.js';

describe('T-104 — the frame house: a floor plan, a beam plan and an elevation on grid A, redrawn on a grid move', () => {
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

  const seeded = async (): Promise<{ doc: DocumentContext; house: FrameHouse }> => {
    const registries = createRegistries();
    registries.types.register(linearMemberType);
    for (const command of CORE_COMMANDS) registries.commands.register(command);
    for (const section of SECTION_LIBRARY) registries.sections.register(section);
    const doc = new DocumentContext({ registries, geometry: client });
    return { doc, house: await seedFrameHouse(doc) };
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

  const curvesOf = (result: ViewResult, id: string): ViewCurve[] =>
    result.curves.filter((c) => c.elementId === id);

  it('each stored view draws what §7 A rules: columns in the floor plan, beams in the beam plan, the grid-A frame in the elevation', async () => {
    const { doc, house } = await seeded();
    for (const id of [...Object.values(house.columns), ...Object.values(house.beams)]) {
      expect(doc.geometryOf(id)?.state, id).not.toBe('failed');
    }
    expect(doc.brokenRefs()).toHaveLength(0);

    // Floor plan at 1200: every column's HEA200 outline at its grid intersection, no beam (§0 M3, M6).
    const floor = await project(doc, house.floorPlanId);
    for (const [at, id] of Object.entries(house.columns)) {
      const curves = curvesOf(floor, id);
      expect(curves.length, at).toBeGreaterThan(0);
      expect(planBox(floor, curves), at).toEqual(hea200Box(COLUMN_AT[at as ColumnAt]));
    }
    for (const id of Object.values(house.beams)) expect(curvesOf(floor, id)).toHaveLength(0);

    // Beam plan at L01 - 100, inside the IPE300 depth: every beam, each curve carrying its beam's id (§0 M7).
    const beamPlan = await project(doc, house.beamPlanId);
    for (const [span, id] of Object.entries(house.beams)) {
      const curves = curvesOf(beamPlan, id);
      expect(curves.length, span).toBeGreaterThan(0);
      for (const c of curves) expect(c.curve.ref?.nodeId, span).toBe(`${id}.structure`);
    }

    // Elevation whose origin lies on grid A: the two columns on A and the beam along A are cut (§0 M8).
    const elevation = await project(doc, house.elevationId);
    expect(doc.scene.views![house.elevationId]!).toMatchObject({ origin: [GRID.A, 12500, 1500] });
    for (const id of [house.columns.A1, house.columns.A2, house.beams['A1-A2']]) {
      expect(curvesOf(elevation, id).length, id).toBeGreaterThan(0);
    }
    for (const id of [house.columns.B1, house.columns.B2, house.beams['B1-B2']]) {
      expect(curvesOf(elevation, id), id).toHaveLength(0);
    }
  }, 180000);

  it('moving grid B moves the floor plan curves of the two columns on B, not those on A, with no view re-authored', async () => {
    const { doc, house } = await seeded();
    const views = structuredClone(doc.scene.views);
    const before = await project(doc, house.floorPlanId);
    const boxes = Object.fromEntries(
      Object.entries(house.columns).map(([at, id]) => [at, planBox(before, curvesOf(before, id))]),
    );

    await doc.execute('core.updateGrid', { id: 'B', offset: GRID.B + 500 });
    expect(doc.brokenRefs()).toHaveLength(0);
    const after = await project(doc, house.floorPlanId);
    for (const [at, id] of Object.entries(house.columns)) {
      const box = boxes[at]!;
      const dx = at.startsWith('B') ? 500 : 0;
      expect(planBox(after, curvesOf(after, id)), at).toEqual([
        box[0]! + dx,
        box[1]!,
        box[2]! + dx,
        box[3]!,
      ]);
    }
    expect(doc.scene.views).toEqual(views);
  }, 180000);
});

/** The seeded grids: A and B run along y at x = offset; 1 and 2 run along x at y = offset. */
const GRID = { A: 10000, B: 16000, '1': 10000, '2': 15000 } as const;
type ColumnAt = 'A1' | 'A2' | 'B1' | 'B2';
const COLUMN_AT: Record<ColumnAt, readonly [number, number]> = {
  A1: [GRID.A, GRID['1']],
  A2: [GRID.A, GRID['2']],
  B1: [GRID.B, GRID['1']],
  B2: [GRID.B, GRID['2']],
};

/** HEA200 (b 200 across x, h 190 along y for an unrotated column) centred on `at`. */
const hea200Box = ([x, y]: readonly [number, number]): number[] => [
  x - 100,
  y - 95,
  x + 100,
  y + 95,
];

const round = (n: number): number => Math.round(n * 1000) / 1000;
