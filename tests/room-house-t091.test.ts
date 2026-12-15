// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-091 — the two-room house (`seedRoomHouse`): each Space's `roomMetrics` area is its inner-finish-face
 * rectangle (design §9 Q1), a door changes neither (§7 item 3), moving the partition moves both (§7 item 6)
 * and removing an outer wall leaves its room not enclosed, never 0 (§7 item 4, D45). Real OCCT.
 *
 * Revert-verify: forcing `footprintOf` to the centreline (`half = 0`) turns the area assertion red.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KernelHost } from '@bunyan/kernel-core';
import { InProcessTransport, KernelClient } from '@bunyan/kernel-client';
import { createOcctKernel } from '@bunyan/kernel-occt';
import type { OcctKernel } from '@bunyan/kernel-occt';
import { CORE_COMMANDS, DocumentContext, createRegistries } from '@bunyan/document';
import { openingType, wallType } from '@bunyan/types';
import { seedRoomHouse } from '../apps/web/src/scaffold/seed.js';
import type { RoomHouse } from '../apps/web/src/scaffold/seed.js';

// Outer walls 295 thick on the 10000 x 8000 centreline rectangle: inner faces x 147.5..9852.5,
// y 147.5..7852.5. The 100 mm partition at x = 4000 puts its faces at 3950 and 4050.
const DEPTH = 7852.5 - 147.5; // 7705
const WEST = (3950 - 147.5) * DEPTH; // 29,298,262.5 mm²
const EAST = (9852.5 - 4050) * DEPTH; // 44,708,262.5 mm²

describe('T-091 — two rooms measured from the walls around them', () => {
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

  const areaOf = (doc: DocumentContext, spaceId: string): number | undefined => {
    const m = doc.roomMetrics(spaceId);
    return m.enclosed ? m.area : undefined;
  };

  it('each Space is its inner-finish-face area, and the door changes neither', async () => {
    const { doc, house } = await seeded();
    const [west, east] = house.spaces;
    expect(doc.scene.containers[west]).toMatchObject({ name: 'Living', number: '001' });
    expect(doc.scene.containers[east]).toMatchObject({ name: 'Bedroom', number: '002' });
    expect(areaOf(doc, west)).toBeCloseTo(WEST, 3);
    expect(areaOf(doc, east)).toBeCloseTo(EAST, 3);
    const metrics = doc.roomMetrics(west);
    expect(metrics.enclosed && metrics.height).toBe(2800);

    const withDoor = [doc.roomMetrics(west), doc.roomMetrics(east)];
    await doc.execute('core.deleteElement', { elementId: house.door });
    expect(doc.scene.elements[house.door]).toBeUndefined();
    expect([doc.roomMetrics(west), doc.roomMetrics(east)]).toEqual(withDoor);
  });

  it('moving the partition by core.setParams moves both areas by the hand-computed amount', async () => {
    const { doc, house } = await seeded();
    const [west, east] = house.spaces;
    await doc.execute('core.setParams', {
      elementId: house.partition,
      params: { start: [5000, 0], end: [5000, 8000] },
    });
    expect(areaOf(doc, west)).toBeCloseTo(WEST + 1000 * DEPTH, 3);
    expect(areaOf(doc, east)).toBeCloseTo(EAST - 1000 * DEPTH, 3);
  });

  it('deleting an outer wall leaves the room it bounded not enclosed, never area 0', async () => {
    const { doc, house } = await seeded();
    const [west, east] = house.spaces;
    await doc.execute('core.deleteElement', { elementId: house.walls[3]! });
    expect(doc.roomMetrics(west)).toEqual({ enclosed: false });
    expect(areaOf(doc, east)).toBeCloseTo(EAST, 3);
  });
});
