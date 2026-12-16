// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * A DIMENSION'S NUMBER, DERIVED FROM LIVE GEOMETRY (D58 row Ⓐ §1, §3; T-096). The input is the stored
 * definition; the output is computed on every call and never stored or cached, so a wall move changes the
 * number with nothing to invalidate.
 */

import type { FaceFrameResult } from '@bunyan/protocol';
import type { Dimension } from './documentation.js';
import type { ElementId } from './entities.js';

type Vec3 = readonly [number, number, number];

/** A measured dimension, or why there is no number. A refusal is never `0` and never a previous value (D45). */
export type DimensionMeasurement =
  | { readonly measured: true; readonly value: number; readonly a: Vec3; readonly b: Vec3 }
  | { readonly measured: false; readonly reason: string };

/** A face's frame from the live model, or the reason it cannot be read. */
export type FaceFrameReader = (
  elementId: ElementId,
  token: string,
) => Promise<FaceFrameResult | { readonly reason: string }>;

/** `|n1 × n2|` above this ⇒ the two faces are not parallel. */
const PARALLEL_TOLERANCE = 1e-6;

/**
 * A linear dimension between two parallel planar faces: `|(o2 − o1) · n1|`, the plane-to-plane distance.
 * `a` and `b` are each face's frame origin, a world point on that face.
 */
export async function measureLinearDimension(
  dimension: Dimension,
  frameOf: FaceFrameReader,
): Promise<DimensionMeasurement> {
  if (dimension.dimensionKind !== 'linear') {
    return refuse(`dimensionKind "${dimension.dimensionKind}" is not measured yet`);
  }
  if (dimension.anchors.length !== 2) {
    return refuse(`a linear dimension needs 2 anchors, not ${String(dimension.anchors.length)}`);
  }
  const frames: FaceFrameResult[] = [];
  for (const anchor of dimension.anchors) {
    if (anchor.kind !== 'ref') return refuse(`a "${anchor.kind}" anchor is not measured yet`);
    const frame = await frameOf(anchor.elementId, anchor.token);
    if ('reason' in frame) return refuse(frame.reason);
    frames.push(frame);
  }
  const [f1, f2] = frames as [FaceFrameResult, FaceFrameResult];
  const n1 = f1.normal;
  const n2 = f2.normal;
  const cross = Math.hypot(
    n1[1] * n2[2] - n1[2] * n2[1],
    n1[2] * n2[0] - n1[0] * n2[2],
    n1[0] * n2[1] - n1[1] * n2[0],
  );
  if (cross > PARALLEL_TOLERANCE) return refuse('the two faces are not parallel');
  const d: Vec3 = [
    f2.origin[0] - f1.origin[0],
    f2.origin[1] - f1.origin[1],
    f2.origin[2] - f1.origin[2],
  ];
  const value = Math.abs(d[0] * n1[0] + d[1] * n1[1] + d[2] * n1[2]);
  return { measured: true, value, a: f1.origin, b: f2.origin };
}

const refuse = (reason: string): DimensionMeasurement => ({ measured: false, reason });
