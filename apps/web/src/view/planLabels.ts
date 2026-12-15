// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The plan's room labels (T-093, D-20261215-01) — pure, so they are asserted headlessly. Drawn by the app
 * only: nothing is stored and the document is untouched.
 *
 * ⚠ An anchor is in the `ViewResult.plane` 2D frame the kernel cut in (u along `xAxis`, v along
 * `normal × xAxis`), never world x/y: a plan's `xAxis` is world −y, so a world point drawn as-is would
 * land rotated a quarter turn off its room.
 */

import type { CutPlane, SpatialContainer, ViewDescriptor, ViewResult } from '@bunyan/document';
import type { RoomLine } from './roomList';

export interface PlanLabel {
  readonly spaceId: string;
  readonly number: string;
  readonly name: string;
  /** The rooms panel's area text: `'29.30 m²'` or `'not enclosed'`. */
  readonly area: string;
  /** The Space's seed point in the plan's 2D frame, mm. */
  readonly at: readonly [number, number];
}

/** A Level-plane point (mm) in a cut plane's 2D frame, the frame `sectionCut` writes curve points in. */
export function toPlanFrame(
  plane: CutPlane,
  [x, y]: readonly [number, number],
): readonly [number, number] {
  const { origin: o, normal: n, xAxis: a } = plane;
  const b = [
    n[1] * a[2] - n[2] * a[1],
    n[2] * a[0] - n[0] * a[2],
    n[0] * a[1] - n[1] * a[0],
  ] as const;
  const d = [x - o[0], y - o[1], 0] as const; // on the plane: its normal is z, so z drops out
  return [d[0] * a[0] + d[1] * a[1], d[0] * b[0] + d[1] * b[1]];
}

/**
 * One label per Space on the plan's Level that has a seed point and a measured line, in `spaces` order.
 * A view that is not a plan, or a result that is not this view's, gets none. `lineOf` returns `null`
 * for a Space whose measuring failed.
 */
export function planLabels(
  result: ViewResult,
  view: ViewDescriptor,
  spaces: readonly SpatialContainer[],
  lineOf: (space: SpatialContainer) => RoomLine | null,
): PlanLabel[] {
  // A result still from the previously picked plan would anchor this plan's rooms in another's frame.
  if (view.kind !== 'plan' || result.kind !== 'plan' || result.viewId !== view.id) return [];
  const labels: PlanLabel[] = [];
  for (const space of spaces) {
    if (space.kind !== 'space' || space.parentId !== view.levelId || space.location === undefined)
      continue;
    const line = lineOf(space);
    if (line === null) continue;
    labels.push({
      spaceId: space.id,
      number: line.number,
      name: line.name,
      area: line.area,
      at: toPlanFrame(result.plane, space.location),
    });
  }
  return labels;
}
