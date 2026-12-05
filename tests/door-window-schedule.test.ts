// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-082 — a small house's doors and windows, counted by two stored `ifcClass`-filtered schedules
 * (`P5_step6B_schedules_design.md` §11.2 option (a), §11.3 `two-tables`; D58). Real OCCT.
 *
 * Revert-check: drop the `core.setClassification` call from `seedDoorWindowHouse` and the window
 * table counts 0 while the door table counts 6.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KernelHost } from '@bunyan/kernel-core';
import { InProcessTransport, KernelClient } from '@bunyan/kernel-client';
import { createOcctKernel } from '@bunyan/kernel-occt';
import type { OcctKernel } from '@bunyan/kernel-occt';
import { CORE_COMMANDS, DocumentContext, createRegistries } from '@bunyan/document';
import type { ScheduleId } from '@bunyan/document';
import { openingType, wallType } from '@bunyan/types';
import { OPENING_TYPE_ID, seedDoorWindowHouse } from '../apps/web/src/scaffold/seed.js';

describe('T-082: a door and a window schedule count the seeded house live (D58, two tables)', () => {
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

  /** Row ids of a stored schedule, after checking each row's `count` cell equals the table's length. */
  const rowsOf = async (doc: DocumentContext, id: ScheduleId) => {
    const result = await doc.evaluateSchedule(doc.scene.schedules![id]!);
    for (const row of result.rows) {
      expect(row.cells.find((c) => c.columnKey === 'count')!.value).toBe(result.rows.length);
    }
    return result.rows.map((r) => r.elementId);
  };

  it('two stored schedules count 2 doors and 4 windows, then recount after edits with no re-authoring', async () => {
    const r = createRegistries();
    r.types.register(wallType);
    r.types.register(openingType);
    for (const c of CORE_COMMANDS) r.commands.register(c);
    const doc = new DocumentContext({ registries: r, geometry: client });
    const house = await seedDoorWindowHouse(doc);

    const openings = doc.modelElements().filter((e) => e.typeId === OPENING_TYPE_ID);
    expect(openings).toHaveLength(6);
    for (const o of openings) expect(o.state).toBe('valid');

    const doors = await rowsOf(doc, house.doorScheduleId);
    const windows = await rowsOf(doc, house.windowScheduleId);
    expect([doors.length, windows.length]).toEqual([2, 4]);
    expect([...doors].sort()).toEqual([...house.doors].sort());
    expect([...windows].sort()).toEqual([...house.windows].sort());
    expect(doors.filter((id) => windows.includes(id))).toEqual([]);

    const schedules = structuredClone(doc.scene.schedules);
    const counts = async () => [
      (await rowsOf(doc, house.doorScheduleId)).length,
      (await rowsOf(doc, house.windowScheduleId)).length,
    ];

    // Add a window: the two-command create design §11.1 measured.
    const host = doc.scene.elements[house.walls[2]!]!;
    const hostRef = doc.partsOf(host.id)![0]!.refs.find((ref) => ref.includes('/face/lateral.1#'))!;
    const added = await doc.execute('core.createElement', {
      typeId: OPENING_TYPE_ID,
      name: 'Window 5',
      mark: 'W5',
      hostId: host.id,
      hostRef,
      params: { width: 1200, height: 1200, offsetU: 8000, offsetV: 300 },
    });
    await doc.execute('core.setClassification', {
      elementId: added.changes[0]!.id,
      ifcClass: 'IfcWindow',
    });
    expect(await counts()).toEqual([2, 5]);
    expect(doc.scene.schedules).toEqual(schedules);

    await doc.execute('core.setClassification', {
      elementId: house.doors[1]!,
      ifcClass: 'IfcWindow',
    });
    expect(await counts()).toEqual([1, 6]);
    expect(doc.scene.schedules).toEqual(schedules);

    await doc.execute('core.deleteElement', { elementId: house.windows[0]! });
    expect(await counts()).toEqual([1, 5]);
    expect(doc.scene.schedules).toEqual(schedules);
  }, 180000);
});
