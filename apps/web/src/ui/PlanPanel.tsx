// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The 2D plan panel (T-075, imp plan Phase 6 step 2): draws the `ViewResult` the views registry's plan
 * member returns. It holds no drawing of its own; `App` re-projects on every model change.
 */

import type { ReactNode } from 'react';
import type { ViewResult } from '@bunyan/document';
import type { PlanLabel } from '../view/planLabels';
import { planBounds, planPaths } from '../view/planPaths';

/** The fit margin around the drawing, in model mm. */
const MARGIN_MM = 500;

/** A room label's line height, in model mm (T-093). */
const LABEL_MM = 300;

export function PlanPanel({
  title = 'Plan',
  name,
  result,
  error,
  isElement,
  labels = [],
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
  /** Controls under the heading — the plan picker. */
  readonly children?: ReactNode;
}) {
  const paths = result === null ? [] : planPaths(result, isElement);
  const bounds = planBounds(paths);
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
        </svg>
      )}
    </section>
  );
}
