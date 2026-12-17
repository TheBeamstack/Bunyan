// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The plan's dimensions (T-098, D58 row Ⓐ §3) — pure, so they are asserted headlessly. Drawn by the app
 * only: the stored `Dimension` carries anchors, never a value or a position.
 *
 * The ends are placed on the plan's own cut curves whose `ref` is each anchor's token, in the
 * `ViewResult.plane` 2D frame (`planLabels.ts`), so the line is where the drawing shows the faces. The
 * number is the live measurement, never the drawn length.
 */

import { encodeSubShapeRef } from '@bunyan/protocol';
import type {
  Dimension,
  DimensionMeasurement,
  ModelAnchor,
  ViewDescriptor,
  ViewResult,
} from '@bunyan/document';

type Point = readonly [number, number];

export interface PlanDimension {
  readonly id: string;
  /** Whole millimetres, halves up (D-20261216-01), or `'unresolved'` when there is no number. */
  readonly text: string;
  /** The ends in the plan's 2D frame, mm; `null` when an anchored face has no cut curve on this plan. */
  readonly from: Point | null;
  readonly to: Point | null;
}

/**
 * One line per dimension stored on this plan view (`viewId`), in `dimensions` order. A view that is not a
 * plan, or a result that is not this view's, gets none. `measurementOf` returns `undefined` for a
 * dimension not measured yet, which is skipped rather than drawn with a stale or empty number.
 */
export function planDimensions(
  result: ViewResult,
  view: ViewDescriptor,
  dimensions: readonly Dimension[],
  measurementOf: (dimension: Dimension) => DimensionMeasurement | undefined,
): PlanDimension[] {
  if (view.kind !== 'plan' || result.kind !== 'plan' || result.viewId !== view.id) return [];
  const out: PlanDimension[] = [];
  for (const dimension of dimensions) {
    if (dimension.viewId !== view.id) continue;
    const measurement = measurementOf(dimension);
    if (measurement === undefined) continue;
    const ends = dimension.anchors.length === 2 ? endsOf(result, dimension.anchors) : null;
    out.push({
      id: dimension.id,
      text: measurement.measured ? wholeMm(measurement.value) : 'unresolved',
      from: ends?.[0] ?? null,
      to: ends?.[1] ?? null,
    });
  }
  return out;
}

/**
 * Whole millimetres, halves up. The value is first snapped to a micrometre-free grid so a kernel half
 * that arrives as 3802.4999999999995 still rounds as 3802.5.
 */
function wholeMm(value: number): string {
  return String(Math.round(Math.round(value * 1e6) / 1e6));
}

/** Every point of the cut curves whose `ref` is this anchor's token. */
function pointsOf(result: ViewResult, anchor: ModelAnchor): Point[] {
  if (anchor.kind === 'element') return [];
  const points: Point[] = [];
  for (const { curve } of result.curves) {
    if (curve.kind !== 'cut' || curve.ref === undefined) continue;
    if (encodeSubShapeRef(curve.ref) !== anchor.token) continue;
    for (let i = 0; i + 1 < curve.points.length; i += 2)
      points.push([curve.points[i]!, curve.points[i + 1]!]);
  }
  return points;
}

/**
 * The two ends: the line runs across the first face's trace (normal `n`), from its offset to the second
 * face's, at the middle of the span the two traces share along it (`t`) — or of both, when they share none.
 */
function endsOf(
  result: ViewResult,
  [anchorA, anchorB]: readonly ModelAnchor[],
): readonly [Point, Point] | null {
  const a = pointsOf(result, anchorA!);
  const b = pointsOf(result, anchorB!);
  const first = a.findIndex((p, i) => i > 0 && (p[0] !== a[0]![0] || p[1] !== a[0]![1]));
  if (first === -1 || b.length === 0) return null;
  const dx = a[first]![0] - a[0]![0];
  const dy = a[first]![1] - a[0]![1];
  const length = Math.hypot(dx, dy);
  const t: Point = [dx / length, dy / length];
  const n: Point = [-t[1], t[0]];
  const along = (p: Point) => p[0] * t[0] + p[1] * t[1];
  const across = (p: Point) => p[0] * n[0] + p[1] * n[1];
  const mean = (ps: readonly Point[]) => ps.reduce((s, p) => s + across(p), 0) / ps.length;
  const spanA = [Math.min(...a.map(along)), Math.max(...a.map(along))] as const;
  const spanB = [Math.min(...b.map(along)), Math.max(...b.map(along))] as const;
  let lo = Math.max(spanA[0], spanB[0]);
  let hi = Math.min(spanA[1], spanB[1]);
  if (lo > hi) [lo, hi] = [Math.min(spanA[0], spanB[0]), Math.max(spanA[1], spanB[1])];
  const s = (lo + hi) / 2;
  const at = (c: number): Point => [c * n[0] + s * t[0], c * n[1] + s * t[1]];
  return [at(mean(a)), at(mean(b))];
}
