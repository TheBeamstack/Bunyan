// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The 2D plan panel (T-075, imp plan Phase 6 step 2): draws the `ViewResult` the views registry's plan
 * member returns. It holds no drawing of its own; `App` re-projects on every model change.
 */

import type { ReactNode } from 'react';
import type { ViewResult } from '@bunyan/document';
import type { PlanDimension } from '../view/planDimensions';
import { GRID_BUBBLE_MM } from '../view/planGrids';
import type { PlanGrid } from '../view/planGrids';
import type { PlanLabel } from '../view/planLabels';
import { planBounds, planPaths } from '../view/planPaths';
import type { PlanBounds } from '../view/planPaths';

/** The fit margin around the drawing, in model mm. */
const MARGIN_MM = 500;

/** A room label's line height, in model mm (T-093). */
const LABEL_MM = 300;

/** A dimension tick's half-length and its number's height, in model mm (T-098). */
const TICK_MM = 100;
const DIMENSION_TEXT_MM = 220;

export function PlanPanel({
  title = 'Plan',
  name,
  result,
  error,
  isElement,
  labels = [],
  dimensions = [],
  grids = [],
  children,
}: {
  /** The panel's heading, `Plan` or `Elevation` (T-088); any `ViewResult` draws the same way. */
  readonly title?: string;
  /** The stored view's name, or `null` when the document has none. */
  readonly name: string | null;
  readonly result: ViewResult | null;
  readonly error: string | null;
  /** Whether an id is an authored element — a void's hole edges are drawn as the void's (`planPaths`). */
  readonly isElement?: (id: string) => boolean;
  /** Room labels in the result's 2D frame (`planLabels`, T-093); drawn on top, adding no path. */
  readonly labels?: readonly PlanLabel[];
  /** Dimensions in the result's 2D frame (`planDimensions`, T-098); drawn on top, adding no path. */
  readonly dimensions?: readonly PlanDimension[];
  /** Grid axes in the result's 2D frame (`planGrids`, T-105); drawn under the paths, their bubbles fitted. */
  readonly grids?: readonly PlanGrid[];
  /** Controls under the heading — the plan picker. */
  readonly children?: ReactNode;
}) {
  const paths = result === null ? [] : planPaths(result, isElement);
  const bounds = withBubbles(planBounds(paths), grids);
  return (
    <section className="panel-section plan-panel" data-view-kind={title.toLowerCase()}>
      <h2>
        {title}
        {name === null ? '' : ` · ${name}`}
      </h2>
      {children}
      {name === null && <p className="hint">This document has no {title.toLowerCase()} view.</p>}
      {error !== null && <p className="hint plan-error">{error}</p>}
      {result !== null && result.unprojected.length > 0 && (
        <p className="hint plan-error">
          {result.unprojected.length} element(s) could not be cut:{' '}
          {result.unprojected.map((u) => u.reason).join('; ')}
        </p>
      )}
      {bounds !== undefined && (
        // The y-flip is the group's transform, so the viewBox is the flipped extent; no point is
        // rewritten (`planPaths.ts`).
        <svg
          className="plan-svg"
          role="img"
          aria-label={`${title} view`}
          viewBox={[
            bounds.minX - MARGIN_MM,
            -bounds.maxY - MARGIN_MM,
            bounds.maxX - bounds.minX + 2 * MARGIN_MM,
            bounds.maxY - bounds.minY + 2 * MARGIN_MM,
          ].join(' ')}
          preserveAspectRatio="xMidYMid meet"
        >
          <g transform="scale(1,-1)">
            {grids.map((grid) => (
              <polyline
                key={grid.id}
                className="plan-grid"
                data-grid-id={grid.id}
                points={grid.points.map((p) => p.join(',')).join(' ')}
              />
            ))}
            {paths.map((path, i) => (
              <path
                key={i}
                d={path.d}
                data-element-id={path.elementId}
                data-kind={path.kind}
                fill="none"
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </g>
          {/* Outside the flipped group so the text stands upright; its y is flipped by hand instead. */}
          {labels.map((label) => (
            <text
              key={label.spaceId}
              className="room-label"
              data-space-id={label.spaceId}
              x={label.at[0]}
              y={-label.at[1] - LABEL_MM}
              fontSize={LABEL_MM * 0.8}
              textAnchor="middle"
            >
              {[`${label.number} ${label.name}`.trim(), label.area].map((line, i) => (
                <tspan key={i} x={label.at[0]} dy={i === 0 ? 0 : LABEL_MM}>
                  {line}
                </tspan>
              ))}
            </text>
          ))}
          {dimensions.map((dimension) => (
            <DimensionLine key={dimension.id} dimension={dimension} />
          ))}
          {grids.map((grid) =>
            grid.bubbles.map(([x, y], i) => (
              <g key={`${grid.id}-${i}`} className="plan-grid" data-grid-id={grid.id}>
                <circle cx={x} cy={-y} r={GRID_BUBBLE_MM} />
                <text
                  x={x}
                  y={-y}
                  fontSize={GRID_BUBBLE_MM}
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  {grid.name}
                </text>
              </g>
            )),
          )}
        </svg>
      )}
      {dimensions
        .filter((d) => d.from === null || d.to === null)
        .map((d) => (
          // An anchored face is not on this plan: the dimension has nowhere to stand, but is never silent.
          <p key={d.id} className="hint plan-error" data-dimension-id={d.id}>
            Dimension {d.id}: {d.text}
          </p>
        ))}
    </section>
  );
}

/** The drawing's bounds grown to hold every grid bubble; a grid line itself spans the drawing already. */
function withBubbles(
  bounds: PlanBounds | undefined,
  grids: readonly PlanGrid[],
): PlanBounds | undefined {
  if (bounds === undefined) return undefined;
  let { minX, minY, maxX, maxY } = bounds;
  for (const [x, y] of grids.flatMap((g) => g.bubbles)) {
    minX = Math.min(minX, x - GRID_BUBBLE_MM);
    minY = Math.min(minY, y - GRID_BUBBLE_MM);
    maxX = Math.max(maxX, x + GRID_BUBBLE_MM);
    maxY = Math.max(maxY, y + GRID_BUBBLE_MM);
  }
  return { minX, minY, maxX, maxY };
}

/**
 * A dimension line with a 45° tick at each end and its number beside the middle. Upright like the room
 * labels: y is flipped by hand rather than by the plan group's transform.
 */
function DimensionLine({ dimension }: { readonly dimension: PlanDimension }) {
  const { from, to } = dimension;
  if (from === null || to === null) return null;
  const [x1, y1, x2, y2] = [from[0], -from[1], to[0], -to[1]];
  const length = Math.hypot(x2 - x1, y2 - y1);
  // The line's unit direction (`ux`, `uy`) and its left normal; a zero-length line ticks along x.
  const [ux, uy] = length === 0 ? [1, 0] : [(x2 - x1) / length, (y2 - y1) / length];
  const [nx, ny] = [-uy, ux];
  const tick = ([x, y]: readonly [number, number]) => (
    <line
      x1={x - (ux + nx) * TICK_MM}
      y1={y - (uy + ny) * TICK_MM}
      x2={x + (ux + nx) * TICK_MM}
      y2={y + (uy + ny) * TICK_MM}
    />
  );
  return (
    <g className="plan-dimension" data-dimension-id={dimension.id}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} />
      {tick([x1, y1])}
      {tick([x2, y2])}
      <text
        x={(x1 + x2) / 2 + nx * DIMENSION_TEXT_MM * 1.5}
        y={(y1 + y2) / 2 + ny * DIMENSION_TEXT_MM * 1.5}
        fontSize={DIMENSION_TEXT_MM}
        textAnchor="middle"
        dominantBaseline="middle"
      >
        {dimension.text}
      </text>
    </g>
  );
}
