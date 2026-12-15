// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-088 — which stored views the plan and elevation panels draw. The picker offers every plan view in
 * scene order; the chosen one is drawn while it exists, the first plan once it is deleted.
 */

import { describe, expect, it } from 'vitest';
import type { ViewDescriptor } from '@bunyan/document';
import { pickViews } from './viewPick';

const plan = (id: string): ViewDescriptor => ({
  id,
  name: id,
  scale: 100,
  kind: 'plan',
  levelId: 'L00',
  cutHeight: 1200,
});
const elevation = (id: string): ViewDescriptor => ({
  id,
  name: id,
  scale: 100,
  kind: 'elevation',
  direction: [1, 0, 0],
  origin: [0, 0, 1200],
});
const scene = (...views: ViewDescriptor[]): Record<string, ViewDescriptor> =>
  Object.fromEntries(views.map((v) => [v.id, v]));

const ids = (views: readonly ViewDescriptor[]): string[] => views.map((v) => v.id);

describe('pickViews — the plan picker and the elevation panel', () => {
  const views = scene(plan('p-floor'), elevation('e-a'), plan('p-slab'), elevation('e-b'));

  it('offers every stored plan view, in scene order, and nothing else', () => {
    expect(ids(pickViews(views, null).plans)).toEqual(['p-floor', 'p-slab']);
  });

  it('draws the chosen plan when its id is present', () => {
    expect(pickViews(views, 'p-slab').plan?.id).toBe('p-slab');
  });

  it('draws the first plan when nothing is chosen, or the chosen id was deleted', () => {
    expect(pickViews(views, null).plan?.id).toBe('p-floor');
    expect(pickViews(views, 'p-deleted').plan?.id).toBe('p-floor');
  });

  it('never draws a non-plan view as the plan, even when its id is chosen', () => {
    expect(pickViews(views, 'e-a').plan?.id).toBe('p-floor');
  });

  it('draws the first stored elevation, or none', () => {
    expect(pickViews(views, null).elevation?.id).toBe('e-a');
    expect(pickViews(scene(plan('p-floor')), null).elevation).toBeNull();
  });

  it('draws nothing from a document with no views', () => {
    const none = pickViews(undefined, 'p-floor');
    expect(none.plans).toEqual([]);
    expect(none.plan).toBeNull();
    expect(none.elevation).toBeNull();
  });
});
