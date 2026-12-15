// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The rooms panel's Space-to-line mapping (T-092) — pure, so it is asserted headlessly.
 *
 * ⚠ A room that is not enclosed reads `not enclosed`, never `0.00 m²` (D45, design Q4): an unbounded seed
 * is an unknown area, not an empty one.
 */

import type { RoomMetrics, SpatialContainer } from '@bunyan/document';

export interface RoomLine {
  readonly spaceId: string;
  /** The Space's number, or `''` when it has none. */
  readonly number: string;
  readonly name: string;
  /** `'29.30 m²'`, or `'not enclosed'`. */
  readonly area: string;
  readonly enclosed: boolean;
}

/** One panel line for a Space and the `roomMetrics` measured for it. */
export function roomLine(space: SpatialContainer, metrics: RoomMetrics): RoomLine {
  return {
    spaceId: space.id,
    number: space.number ?? '',
    name: space.name,
    area: metrics.enclosed ? `${(metrics.area / 1e6).toFixed(2)} m²` : 'not enclosed',
    enclosed: metrics.enclosed,
  };
}
