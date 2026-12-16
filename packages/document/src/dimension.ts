// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * THE DIMENSION GRAMMAR — what `core.createDimension` refuses, in one home beside nothing else (the
 * `schedule.ts`/`view.ts` discipline: the door turns issues into a failure, the grammar lives here).
 *
 * The stored `Dimension` (`documentation.ts`) carries anchors and never a value (rule 17, D58); this
 * file checks only that the anchors and the view it names resolve in the scene it is written into.
 */
import type { Dimension } from './documentation.js';
import type { Scene } from './scene.js';

const DIMENSION_KINDS: readonly string[] = ['linear', 'angular', 'radial'];
/** `point` is absent by ruling (D97): a paper point would freeze the number against every edit. */
const MODEL_ANCHOR_KINDS: readonly string[] = ['ref', 'vertex', 'element'];

/** Every reason this dimension cannot be stored; empty ⇒ it can. Checked at runtime, not trusted to the type. */
export function dimensionIssues(dimension: Dimension, scene: Scene): readonly string[] {
  const issues: string[] = [];
  if (!DIMENSION_KINDS.includes(dimension.dimensionKind)) {
    issues.push(
      `dimensionKind "${String(dimension.dimensionKind)}" is not one of ${DIMENSION_KINDS.join(', ')}`,
    );
  }
  if (dimension.viewId !== undefined && scene.views?.[dimension.viewId] === undefined) {
    issues.push(`view "${dimension.viewId}" is not in this document`);
  }
  if (dimension.anchors.length < 2) {
    issues.push(`a dimension needs at least 2 anchors, and it has ${dimension.anchors.length}`);
  }
  dimension.anchors.forEach((anchor, i) => {
    const kind = (anchor as { readonly kind: string }).kind;
    if (!MODEL_ANCHOR_KINDS.includes(kind)) {
      issues.push(
        `anchors[${i}] is a "${kind}" anchor; a dimension anchors to the model only — ` +
          `${MODEL_ANCHOR_KINDS.join(', ')} (D97)`,
      );
      return;
    }
    if (scene.elements[anchor.elementId] === undefined) {
      issues.push(
        `anchors[${i}] names element "${anchor.elementId}", which is not in this document`,
      );
    }
    if (anchor.kind !== 'element' && (typeof anchor.token !== 'string' || anchor.token === '')) {
      issues.push(`anchors[${i}] is a "${anchor.kind}" anchor with no token`);
    }
  });
  return issues;
}
