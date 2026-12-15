// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-090 — a Space's seed point (`location`, D55) is authored through `core.createContainer` and
 * `core.updateContainer`, so `roomMetrics` measures a room built only through `execute`. Before this,
 * no command could write `location`, and a Space authored through the command layer was never enclosed.
 * Real OCCT: the walls go through `core.createElement` like a user's.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KernelHost } from '@bunyan/kernel-core';
import { InProcessTransport, KernelClient } from '@bunyan/kernel-client';
import { createOcctKernel } from '@bunyan/kernel-occt';
import type { OcctKernel } from '@bunyan/kernel-occt';
import { CORE_COMMANDS, CommandFailure, DocumentContext, createRegistries } from '@bunyan/document';
import { wallType } from '@bunyan/types';

/** A 5000×4000 centerline room of 200-thick walls: inner finish face 4800×3800. */
const INNER_AREA = 4800 * 3800;

describe('T-090 — a Space seeded through execute is measured by roomMetrics', () => {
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

  const roomDoc = async (): Promise<DocumentContext> => {
    const registries = createRegistries();
    registries.types.register(wallType);
    for (const command of CORE_COMMANDS) registries.commands.register(command);
    const doc = new DocumentContext({ registries, geometry: client });
    await doc.execute('core.createContainer', { id: 'B', kind: 'building', name: 'B' });
    await doc.execute('core.createContainer', {
      id: 'L0',
      kind: 'level',
      name: 'L0',
      parentId: 'B',
      elevation: 0,
    });
    const corners: [number, number][] = [
      [0, 0],
      [5000, 0],
      [5000, 4000],
      [0, 4000],
    ];
    for (let i = 0; i < 4; i++) {
      await doc.execute('core.createElement', {
        typeId: 'core.wall',
        containerId: 'L0',
        params: { start: corners[i]!, end: corners[(i + 1) % 4]!, thickness: 200, height: 2400 },
      });
    }
    return doc;
  };

  it('core.createContainer {location} gives the inner-finish-face area', async () => {
    const doc = await roomDoc();
    await doc.execute('core.createContainer', {
      id: 'S1',
      kind: 'space',
      name: 'Living',
      number: '101',
      parentId: 'L0',
      location: [2500, 2000],
    });
    const metrics = doc.roomMetrics('S1');
    expect(metrics.enclosed && metrics.area).toBeCloseTo(INNER_AREA, 3);
    expect(doc.scene.containers['S1']!.location).toEqual([2500, 2000]);
  });

  it('core.updateContainer {location} outside the walls is not enclosed; undo restores it', async () => {
    const doc = await roomDoc();
    await doc.execute('core.createContainer', {
      id: 'S1',
      kind: 'space',
      name: 'Living',
      parentId: 'L0',
      location: [2500, 2000],
    });
    await doc.execute('core.updateContainer', { id: 'S1', location: [9000, 2000] });
    expect(doc.scene.containers['S1']!.location).toEqual([9000, 2000]);
    expect(doc.roomMetrics('S1')).toEqual({ enclosed: false });

    await doc.undo();
    expect(doc.scene.containers['S1']!.location).toEqual([2500, 2000]);
    const metrics = doc.roomMetrics('S1');
    expect(metrics.enclosed && metrics.area).toBeCloseTo(INNER_AREA, 3);
  });

  it.each([
    ['one number', [2500]],
    ['three numbers', [2500, 2000, 0]],
    ['a non-finite number', [2500, Number.NaN]],
    ['a string', ['2500', 2000]],
    ['not an array', 2500],
  ])('a location that is %s is refused before any edit', async (_label, location) => {
    const doc = await roomDoc();
    const before = doc.scene;
    await expect(
      doc.execute('core.createContainer', {
        id: 'S1',
        kind: 'space',
        name: 'Living',
        parentId: 'L0',
        location,
      }),
    ).rejects.toMatchObject({ code: 'INVALID_ARGS' });
    expect(doc.scene).toBe(before);

    await doc.execute('core.createContainer', {
      id: 'S2',
      kind: 'space',
      name: 'Hall',
      parentId: 'L0',
      location: [2500, 2000],
    });
    const seeded = doc.scene;
    await expect(
      doc.execute('core.updateContainer', { id: 'S2', location }),
    ).rejects.toBeInstanceOf(CommandFailure);
    expect(doc.scene).toBe(seeded);
  });
});
