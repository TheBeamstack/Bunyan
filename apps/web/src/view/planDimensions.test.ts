// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-098 — a plan dimension's line and number. The ends sit on the cut curves of the two anchored faces, in
 * the plan's 2D frame; the number is the live measurement in whole millimetres, halves up (D-20261216-01).
 *
 * The hand-built plan is `seedDimensionHouse`'s Level 00 cut: xAxis world −y, so frame (u, v) = (−y, x) and
 * a wall face at world x = c is the line v = c.
 *
 * Revert-verify: matching the finish layer's `lateral.1` (v = 132.5) instead of the anchor's `lateral.3`
 * puts the ends 3817.5 apart and turns the first test red.
 */

import { describe, expect, it } from 'vitest';
import { encodeSubShapeRef } from '@bunyan/protocol';
import type {
  Dimension,
  DimensionMeasurement,
  ViewCurve,
  ViewDescriptor,
  ViewResult,
} from '@bunyan/document';
import { planDimensions } from './planDimensions';

const face = (nodeId: string, role: string) => ({
  nodeId,
  kind: 'face' as const,
  role,
  occurrence: 0,
});
const WEST_FINISH_IN = face('west.finish', 'lateral.3'); // world x = 147.5
const WEST_FINISH_OUT = face('west.finish', 'lateral.1'); // world x = 132.5
const PARTITION_W = face('partition.structure', 'lateral.3'); // world x = 3950
const PARTITION_E = face('partition.structure', 'lateral.1'); // world x = 4050

/** A cut curve of `ref` along world x = `x`, over world y in each [y0, y1] span, in the plan frame. */
const wallFace = (
  elementId: string,
  ref: ReturnType<typeof face>,
  x: number,
  spans: readonly (readonly [number, number])[],
): ViewCurve[] =>
  spans.map(([y0, y1]) => ({
    elementId,
    rootId: elementId,
    curve: { kind: 'cut', ref, points: [-y0, x, -y1, x], closed: false },
  }));

const plan: ViewDescriptor = {
  id: 'plan-1',
  kind: 'plan',
  name: 'Level 00 Plan',
  scale: 100,
  levelId: 'L00',
  cutHeight: 1200,
};

const result = (partitionX = 3950, viewId = plan.id): ViewResult => ({
  viewId,
  kind: 'plan',
  plane: { origin: [0, 0, 1200], normal: [0, 0, 1], xAxis: [0, -1, 0] },
  curves: [
    ...wallFace('west', WEST_FINISH_OUT, 132.5, [[132.5, 7867.5]]),
    ...wallFace('west', WEST_FINISH_IN, 147.5, [[147.5, 7852.5]]),
    // The partition's door cuts its faces in two.
    ...wallFace('partition', PARTITION_W, partitionX, [
      [147.5, 2550],
      [3450, 7852.5],
    ]),
    ...wallFace('partition', PARTITION_E, partitionX + 100, [
      [147.5, 2550],
      [3450, 7852.5],
    ]),
  ],
  unprojected: [],
});

const dimension = (id = 'dim-1', viewId: string | null = plan.id): Dimension => ({
  id,
  kind: 'dimension',
  dimensionKind: 'linear',
  ...(viewId === null ? {} : { viewId }),
  anchors: [
    { kind: 'ref', elementId: 'west', token: encodeSubShapeRef(WEST_FINISH_IN) },
    { kind: 'ref', elementId: 'partition', token: encodeSubShapeRef(PARTITION_W) },
  ],
});

const measured = (value: number): DimensionMeasurement => ({
  measured: true,
  value,
  a: [147.5, 4000, 0],
  b: [3950, 4000, 0],
});

describe('planDimensions — a dimension line between the anchored faces, with its measured number', () => {
  it('puts the ends on the anchored cut curves, 3802.5 apart, and reads 3803; 4802.5 reads 4803', () => {
    for (const [partitionX, value, text] of [
      [3950, 3802.5, '3803'],
      [4950, 4802.5, '4803'],
    ] as const) {
      const [drawn, ...rest] = planDimensions(result(partitionX), plan, [dimension()], () =>
        measured(value),
      );
      expect(rest).toEqual([]);
      expect(drawn!.id).toBe('dim-1');
      expect(drawn!.text).toBe(text);
      const { from, to } = drawn!;
      // Measured along v (world x); the line is level along u (world −y).
      expect(from![1]).toBe(147.5);
      expect(to![1]).toBe(partitionX);
      expect(to![1] - from![1]).toBe(value);
      expect(from![0]).toBe(to![0]);
    }
  });

  it('draws nothing for a dimension on another view, a model dimension, or a result of another view', () => {
    const m = () => measured(3802.5);
    expect(planDimensions(result(), plan, [dimension('d', 'plan-2')], m)).toEqual([]);
    expect(planDimensions(result(), plan, [dimension('d', null)], m)).toEqual([]);
    expect(planDimensions(result(3950, 'plan-2'), plan, [dimension()], m)).toEqual([]);
  });

  it('draws nothing on an elevation', () => {
    const elevation = { id: plan.id, kind: 'elevation', name: 'North' } as ViewDescriptor;
    const elevationResult: ViewResult = { ...result(), kind: 'elevation' };
    expect(
      planDimensions(elevationResult, elevation, [dimension()], () => measured(3802.5)),
    ).toEqual([]);
  });

  it("reads 'unresolved' when the measurement failed, never 0 and never a previous number", () => {
    const refused: DimensionMeasurement = {
      measured: false,
      reason: 'the two faces are not parallel',
    };
    const [drawn] = planDimensions(result(), plan, [dimension()], () => refused);
    expect(drawn!.text).toBe('unresolved');
    expect(drawn!.from).not.toBeNull();
  });

  it("reads 'unresolved' with no ends when an anchored face is not on the plan", () => {
    const gone: ViewResult = {
      ...result(),
      curves: result().curves.filter((c) => c.elementId !== 'west'),
    };
    const lost: DimensionMeasurement = { measured: false, reason: 'not a face of "west"' };
    expect(planDimensions(gone, plan, [dimension()], () => lost)).toEqual([
      { id: 'dim-1', text: 'unresolved', from: null, to: null },
    ]);
  });

  it('skips a dimension not measured yet', () => {
    expect(planDimensions(result(), plan, [dimension()], () => undefined)).toEqual([]);
  });

  it('rounds a value a hair under the half up, as the half it is', () => {
    const [drawn] = planDimensions(result(), plan, [dimension()], () =>
      measured(3802.4999999999995),
    );
    expect(drawn!.text).toBe('3803');
  });
});
