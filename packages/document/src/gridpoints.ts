// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

import type { ElementId } from './entities.js';
import { constraintsOf } from './scene.js';
import type { Scene } from './scene.js';
import type { BuildContext } from './types.js';

type GridPoints = NonNullable<BuildContext['gridPoints']>;

/**
 * Resolve an element's end-scoped `grid` constraints to one point per bound end, by `gridPointOf`'s axis
 * rule: a `y`-axis grid fixes X, an `x`-axis grid fixes Y, a missing coordinate reads 0, the last row of
 * an axis wins (linear-member design §3 b). `undefined` when no constraint names an end.
 */
export function gridPointsOf(scene: Scene, elementId: ElementId): GridPoints | undefined {
  const axes: Record<'start' | 'end', { x?: number; y?: number }> = { start: {}, end: {} };
  for (const c of constraintsOf(scene, elementId)) {
    // `loadBnn` does not validate `end`: any value but these two is skipped, never used as a key.
    if (c.kind !== 'grid' || c.target.kind !== 'grid') continue;
    if (c.end !== 'start' && c.end !== 'end') continue;
    const grid = scene.grids[c.target.id];
    if (grid === undefined) continue;
    if (grid.axis === 'y') axes[c.end].x = grid.offset;
    if (grid.axis === 'x') axes[c.end].y = grid.offset;
  }
  const point = (a: { x?: number; y?: number }): readonly [number, number] | undefined =>
    a.x === undefined && a.y === undefined ? undefined : [a.x ?? 0, a.y ?? 0];
  const start = point(axes.start);
  const end = point(axes.end);
  if (start === undefined && end === undefined) return undefined;
  return { ...(start === undefined ? {} : { start }), ...(end === undefined ? {} : { end }) };
}
