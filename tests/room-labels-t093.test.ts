// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-093 — each room's number, name and area drawn inside it on the plan (D-20261215-01): the labels are
 * the rooms panel's lines anchored at each Space's seed point in the plan's own 2D frame. Real OCCT.
 *
 * Revert-verify: anchoring S02's label at S01's seed turns the inside-its-room assertion red.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KernelHost } from '@bunyan/kernel-core';
import { InProcessTransport, KernelClient } from '@bunyan/kernel-client';
import { createOcctKernel } from '@bunyan/kernel-occt';
import type { OcctKernel } from '@bunyan/kernel-occt';
import { CORE_COMMANDS, DocumentContext, createRegistries } from '@bunyan/document';
import type { ViewResult } from '@bunyan/document';
import { openingType, wallType } from '@bunyan/types';
import { seedRoomHouse } from '../apps/web/src/scaffold/seed.js';
import type { RoomHouse } from '../apps/web/src/scaffold/seed.js';
import { planLabels, toPlanFrame } from '../apps/web/src/view/planLabels.js';
import type { PlanLabel } from '../apps/web/src/view/planLabels.js';
import { roomLine } from '../apps/web/src/view/roomList.js';

type Pt = readonly [number, number];

/** Even-odd ray cast: is `p` strictly inside the polygon `loop`? */
function inside(p: Pt, loop: readonly Pt[]): boolean {
  let hit = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const [xi, yi] = loop[i]!;
    const [xj, yj] = loop[j]!;
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

describe('T-093 — room labels drawn inside their rooms on the plan', () => {
  let kernel: OcctKernel;
  let client: KernelClient;
  beforeAll(async () => {
    kernel = await createOcctKernel();
    client = new KernelClient(new InProcessTransport(new KernelHost(kernel)));
  });
  afterAll(() => {
    client.dispose();
    kernel.dispose?.();
  });

  const seeded = async (): Promise<{ doc: DocumentContext; house: RoomHouse }> => {
    const registries = createRegistries();
    for (const t of [wallType, openingType]) registries.types.register(t);
    for (const command of CORE_COMMANDS) registries.commands.register(command);
    const doc = new DocumentContext({ registries, geometry: client });
    return { doc, house: await seedRoomHouse(doc) };
  };

  /** Project a stored view and map it to labels exactly as `App` does. */
  const labelsOf = async (
    doc: DocumentContext,
    viewId: string,
  ): Promise<{ result: ViewResult; labels: PlanLabel[] }> => {
    const view = doc.scene.views![viewId]!;
    const result = await doc.projectView(view);
    expect(result.unprojected).toEqual([]);
    const spaces = Object.values(doc.scene.containers).filter((c) => c.kind === 'space');
    const labels = planLabels(result, view, spaces, (space) =>
      roomLine(space, doc.roomMetrics(space.id)),
    );
    return { result, labels };
  };

  const text = (l: PlanLabel): string[] => [l.spaceId, l.number, l.name, l.area];

  it("gives one label per Space, each inside its own room's measured boundary, in the plan's frame", async () => {
    const { doc, house } = await seeded();
    const { result, labels } = await labelsOf(doc, house.planId);
    expect(labels.map(text)).toEqual([
      ['S01', '001', 'Living', '29.30 m²'],
      ['S02', '002', 'Bedroom', '44.71 m²'],
    ]);

    const boundaryOf = (spaceId: string): Pt[] => {
      const metrics = doc.roomMetrics(spaceId);
      if (!metrics.enclosed) throw new Error(`${spaceId} is not enclosed`);
      return metrics.boundary.map((p) => toPlanFrame(result.plane, p));
    };
    for (const label of labels)
      expect(inside(label.at, boundaryOf(label.spaceId)), `${label.spaceId} in its room`).toBe(
        true,
      );
    for (const label of labels)
      for (const other of labels.filter((l) => l !== label))
        expect(
          inside(other.at, boundaryOf(label.spaceId)),
          `${other.spaceId} in ${label.spaceId}`,
        ).toBe(false);

    // The same function puts the south wall's outer south-west corner on a vertex its cut curves carry.
    const [cu, cv] = toPlanFrame(result.plane, [-147.5, -147.5]);
    const vertices = result.curves
      .filter((c) => c.elementId === house.walls[0])
      .flatMap(({ curve }) =>
        Array.from({ length: curve.points.length / 2 }, (_, i): Pt => [
          curve.points[2 * i]!,
          curve.points[2 * i + 1]!,
        ]),
      );
    expect(vertices.length).toBeGreaterThan(0);
    expect(vertices.some(([u, v]) => Math.abs(u - cu) < 1e-6 && Math.abs(v - cv) < 1e-6)).toBe(
      true,
    );
  });

  it("re-reads 37.00 m² when the partition moves and 'not enclosed', never 0, when a wall goes", async () => {
    const { doc, house } = await seeded();
    await doc.execute('core.setParams', {
      elementId: house.partition,
      params: { start: [5000, 0], end: [5000, 8000] },
    });
    expect((await labelsOf(doc, house.planId)).labels.map((l) => l.area)).toEqual([
      '37.00 m²',
      '37.00 m²',
    ]);

    await doc.execute('core.deleteElement', { elementId: house.walls[3]! });
    const after = (await labelsOf(doc, house.planId)).labels;
    expect(after.map(text)[0]).toEqual(['S01', '001', 'Living', 'not enclosed']);
    expect(after[0]!.area).not.toMatch(/^0/);
  });

  it('labels no Space off the plan level, and none on an elevation', async () => {
    const { doc, house } = await seeded();
    await doc.execute('core.createContainer', {
      id: 'S03',
      kind: 'space',
      name: 'Attic',
      number: '101',
      parentId: 'L01',
      location: [5000, 4000],
    });
    expect((await labelsOf(doc, house.planId)).labels.map((l) => l.spaceId)).toEqual([
      'S01',
      'S02',
    ]);

    const elevationId = (
      await doc.execute('core.createView', {
        kind: 'elevation',
        name: 'South',
        scale: 100,
        direction: [0, 1, 0],
        origin: [0, 4000, 1200],
      })
    ).changes[0]!.id;
    expect((await labelsOf(doc, elevationId)).labels).toEqual([]);
  });
});
