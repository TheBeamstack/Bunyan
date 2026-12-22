// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The plan's grid axes (T-105, `P5_step3_linear_member_design.md` §7 grid axes option a) — pure, so they
 * are asserted headlessly. A cut draws no grid (§0 M10: a grid is not an element), so the app draws each
 * `scene.grids` line from the scene, in the `ViewResult.plane` 2D frame (`planLabels.ts`).
 *
 * ⚠ A grid carrying `geometry` is placed by its geometry alone; its `axis`+`offset` are a nominal label
 * (`entities.ts` `Grid.geometry`).
 */

import type { Grid, ViewDescriptor, ViewResult } from '@bunyan/document';
import { toPlanFrame } from './planLabels';

type Point = readonly [number, number];

/** A name bubble's radius, in model mm; each bubble sits just past its end of the line. */
export const GRID_BUBBLE_MM = 400;

export interface PlanGrid {
  readonly id: string;
  readonly name: string;
  /** The drawn line in the plan's 2D frame, mm: two points for a straight axis, a polyline for an arc. */
  readonly points: readonly Point[];
  /** The two name bubbles' centres, one past each end of `points`. */
  readonly bubbles: readonly [Point, Point];
}

/**
 * One line per grid, in `grids` order. A straight axis spans the plan's extent — its clip when it has one,
 * else the extent of its curves — and an arc is drawn as authored. A view that is not a plan, a result
 * that is not this view's, or a plan with no extent gets none.
 */
export function planGrids(
  result: ViewResult,
  view: ViewDescriptor,
  grids: readonly Grid[],
): PlanGrid[] {
  if (view.kind !== 'plan' || result.kind !== 'plan' || result.viewId !== view.id) return [];
  const box = extentOf(result, view);
  if (box === null) return [];
  const out: PlanGrid[] = [];
  for (const grid of grids) {
    const points = pointsOf(grid, result, box);
    if (points === null) continue;
    out.push({ id: grid.id, name: grid.name, points, bubbles: bubblesOf(points) });
  }
  return out;
}

/** The four corners of the plan's extent in its 2D frame. */
type Box = readonly [Point, Point, Point, Point];

function extentOf(result: ViewResult, view: ViewDescriptor): Box | null {
  if (view.clip !== undefined) {
    const [[x0, y0], [x1, y1]] = view.clip;
    return [
      toPlanFrame(result.plane, [x0, y0]),
      toPlanFrame(result.plane, [x1, y0]),
      toPlanFrame(result.plane, [x1, y1]),
      toPlanFrame(result.plane, [x0, y1]),
    ];
  }
  let [minU, minV, maxU, maxV] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { curve } of result.curves) {
    for (let i = 0; i + 1 < curve.points.length; i += 2) {
      minU = Math.min(minU, curve.points[i]!);
      maxU = Math.max(maxU, curve.points[i]!);
      minV = Math.min(minV, curve.points[i + 1]!);
      maxV = Math.max(maxV, curve.points[i + 1]!);
    }
  }
  if (minU > maxU) return null;
  return [
    [minU, minV],
    [maxU, minV],
    [maxU, maxV],
    [minU, maxV],
  ];
}

function pointsOf(grid: Grid, result: ViewResult, box: Box): Point[] | null {
  const frame = (p: Point) => toPlanFrame(result.plane, p);
  const geometry = grid.geometry;
  if (geometry?.kind === 'arc') {
    const { center, radius, startAngle, endAngle } = geometry;
    const sweep = ((((endAngle - startAngle) % 360) + 360) % 360 || 360) * (Math.PI / 180);
    const steps = Math.max(2, Math.ceil(sweep / (Math.PI / 36)));
    const a0 = startAngle * (Math.PI / 180);
    return Array.from({ length: steps + 1 }, (_, i) => {
      const a = a0 + (sweep * i) / steps;
      return frame([center[0] + radius * Math.cos(a), center[1] + radius * Math.sin(a)]);
    });
  }
  // A straight axis through `from` towards `to`, in world plan coordinates.
  const [from, to]: readonly [Point, Point] =
    geometry?.kind === 'line'
      ? [geometry.start, geometry.end]
      : grid.axis === 'y'
        ? [
            [grid.offset, 0],
            [grid.offset, 1],
          ]
        : [
            [0, grid.offset],
            [1, grid.offset],
          ];
  const p = frame(from);
  const q = frame(to);
  const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
  if (!(length > 0)) return null;
  const t: Point = [(q[0] - p[0]) / length, (q[1] - p[1]) / length];
  const along = box.map((c) => (c[0] - p[0]) * t[0] + (c[1] - p[1]) * t[1]);
  const at = (s: number): Point => [p[0] + s * t[0], p[1] + s * t[1]];
  return [at(Math.min(...along)), at(Math.max(...along))];
}

/** Each bubble one radius past its end, along the line's direction there. */
function bubblesOf(points: readonly Point[]): readonly [Point, Point] {
  const past = (end: Point, inner: Point): Point => {
    const [dx, dy] = [end[0] - inner[0], end[1] - inner[1]];
    const length = Math.hypot(dx, dy) || 1;
    return [end[0] + (dx / length) * GRID_BUBBLE_MM, end[1] + (dy / length) * GRID_BUBBLE_MM];
  };
  const n = points.length;
  return [past(points[0]!, points[1]!), past(points[n - 1]!, points[n - 2]!)];
}
