// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-105 — the plan's grid axes (`docs/design/P5_step3_linear_member_design.md` §7 grid axes option a,
 * §0 M10): each `scene.grids` line across the plan's curve extent with a name bubble at both ends, on
 * `seedFrameHouse`'s floor plan projected on real OCCT. Every assertion reads world coordinates mapped
 * back from the drawing's 2D frame, so none restates `planGrids`'s own transform.
 *
 * Revert-verify: placing a `geometry` grid by `axis`+`offset` (dropping the `geometry?.kind === 'line'`
 * branch of `planGrids.ts`) turns the geometry test red.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CORE_COMMANDS, DocumentContext, createRegistries } from '@bunyan/document';
import type { Grid, ViewResult } from '@bunyan/document';
import { SECTION_LIBRARY, linearMemberType } from '@bunyan/types';
import { occtGateway } from '../../../../tests/harness/occtGateway';
import { seedFrameHouse } from '../scaffold/seed';
import { GRID_BUBBLE_MM, planGrids } from './planGrids';
import type { PlanGrid } from './planGrids';

type Point = readonly [number, number];

describe('T-105 — planGrids: every grid line and its name on the plan, redrawn on every committed edit', () => {
  let occt: Awaited<ReturnType<typeof occtGateway>>;
  beforeAll(async () => {
    occt = await occtGateway();
  });
  afterAll(() => {
    occt.dispose();
  });

  const seeded = async () => {
    const registries = createRegistries();
    registries.types.register(linearMemberType);
    for (const command of CORE_COMMANDS) registries.commands.register(command);
    for (const section of SECTION_LIBRARY) registries.sections.register(section);
    const doc = new DocumentContext({ registries, geometry: occt.geometry });
    const house = await seedFrameHouse(doc);
    /** What the app draws after a committed edit: a fresh projection, the scene's grids over it. */
    const overlay = async (extra: readonly Grid[] = []) => {
      const view = doc.scene.views![house.floorPlanId]!;
      const result = await doc.projectView(view);
      expect(result.unprojected).toEqual([]);
      const grids = planGrids(result, view, [...Object.values(doc.scene.grids), ...extra]);
      return { result, grids: Object.fromEntries(grids.map((g) => [g.name, g])) };
    };
    return { doc, overlay };
  };

  it("draws A, B, 1, 2 at their offsets across the floor plan's curve extent, a bubble past each end", async () => {
    const { overlay } = await seeded();
    const { result, grids } = await overlay();
    expect(Object.keys(grids).sort()).toEqual(['1', '2', 'A', 'B']);
    // The four HEA200 columns (b 200 across x, h 190 along y) are the floor plan's only curves.
    const [minX, maxX, minY, maxY] = [GRID.A - 100, GRID.B + 100, GRID['1'] - 95, GRID['2'] + 95];
    for (const name of ['A', 'B'] as const) {
      expect(ends(result, grids[name]!), name).toEqual([
        [GRID[name], minY],
        [GRID[name], maxY],
      ]);
      expect(bubbles(result, grids[name]!), name).toEqual([
        [GRID[name], minY - GRID_BUBBLE_MM],
        [GRID[name], maxY + GRID_BUBBLE_MM],
      ]);
    }
    for (const name of ['1', '2'] as const) {
      expect(ends(result, grids[name]!), name).toEqual([
        [minX, GRID[name]],
        [maxX, GRID[name]],
      ]);
      expect(bubbles(result, grids[name]!), name).toEqual([
        [minX - GRID_BUBBLE_MM, GRID[name]],
        [maxX + GRID_BUBBLE_MM, GRID[name]],
      ]);
    }
  }, 180000);

  it('moves A by 2000 after core.updateGrid and draws a grid core.createGrid adds, on the next projection', async () => {
    const { doc, overlay } = await seeded();
    const before = await overlay();
    await doc.execute('core.updateGrid', { id: 'A', offset: GRID.A + 2000 });
    const moved = await overlay();
    // The 2D frame is a rigid map of the plan, so A's drawn line moved 2000 mm in it too.
    const shift = (g: PlanGrid, r: ViewResult) => ends(r, g).map(([x]) => x);
    expect(shift(moved.grids['A']!, moved.result)).toEqual([GRID.A + 2000, GRID.A + 2000]);
    expect(shift(before.grids['A']!, before.result)).toEqual([GRID.A, GRID.A]);
    const [a0, a1] = before.grids['A']!.points;
    const [b0, b1] = moved.grids['A']!.points;
    expect(Math.hypot(b0![0] - a0![0], b0![1] - a0![1])).toBeCloseTo(2000, 6);
    expect(Math.hypot(b1![0] - a1![0], b1![1] - a1![1])).toBeCloseTo(2000, 6);

    expect(moved.grids['C']).toBeUndefined();
    await doc.execute('core.createGrid', { id: 'C', name: 'C', axis: 'y', offset: 13000 });
    const added = await overlay();
    expect(ends(added.result, added.grids['C']!)).toEqual([
      [13000, GRID['1'] - 95],
      [13000, GRID['2'] + 95],
    ]);
  }, 180000);

  it('draws a geometry grid from its geometry, never from its nominal axis + offset', async () => {
    const { overlay } = await seeded();
    // Nominally A's twin; its geometry is a diagonal through (11000, 9000) and (15000, 17000).
    const diagonal: Grid = {
      id: 'D',
      name: 'D',
      axis: 'y',
      offset: GRID.A,
      geometry: { kind: 'line', start: [11000, 9000], end: [15000, 17000] },
    };
    const { result, grids } = await overlay([diagonal]);
    const drawn = ends(result, grids['D']!);
    expect(drawn).toHaveLength(2);
    // On the line y = 2x - 13000, at both ends, and spanning the extent along it.
    for (const [x, y] of drawn) expect(round(y - (2 * x - 13000))).toBe(0);
    expect(drawn[0]![0]).not.toBe(drawn[1]![0]);
  }, 180000);
});

/** The seeded grids: A and B run along y at x = offset; 1 and 2 run along x at y = offset. */
const GRID = { A: 10000, B: 16000, '1': 10000, '2': 15000 } as const;

const round = (n: number): number => Math.round(n * 1000) / 1000;

/** A 2D-frame point mapped back to world plan (x, y), rounded to the micrometre. */
const world = (result: ViewResult, [u, v]: Point): Point => {
  const { origin, normal: n, xAxis: x } = result.plane;
  const y = [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]];
  return [round(origin[0] + u * x[0] + v * y[0]!), round(origin[1] + u * x[1] + v * y[1]!)];
};

/** Sorted so the frame's orientation does not decide which end comes first. */
const sorted = (points: Point[]): Point[] => points.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
const ends = (result: ViewResult, grid: PlanGrid): Point[] =>
  sorted([grid.points[0]!, grid.points[grid.points.length - 1]!].map((p) => world(result, p)));
const bubbles = (result: ViewResult, grid: PlanGrid): Point[] =>
  sorted(grid.bubbles.map((p) => world(result, p)));
