// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-115 — `core.opening`'s optional `sillHeight` (`P5_step3_upper_storey_design.md` §4 b, D-20261223-01
 * `base-offset`): the opening's bottom edge above its host face's lowest point. On the storey house (T-109)
 * D1 and D2 carry `sillHeight` 0 and W1 1100, so raising L01 by 300 keeps every sill on its own datum
 * where the face-centre model moved them by half the wall's growth (design §0 M3, M4). Real OCCT.
 *
 * Revert-verify: making `faceBasis` ignore `sillHeight` turns the D2 after-raise assertion red.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KernelHost } from '@bunyan/kernel-core';
import { InProcessTransport, KernelClient } from '@bunyan/kernel-client';
import { createOcctKernel } from '@bunyan/kernel-occt';
import type { OcctKernel } from '@bunyan/kernel-occt';
import { CORE_COMMANDS, DocumentContext, createRegistries } from '@bunyan/document';
import { openingType, slabOpeningType, slabType, wallType } from '@bunyan/types';
import { seedStoreyHouse } from '../apps/web/src/scaffold/seed.js';
import type { StoreyHouse } from '../apps/web/src/scaffold/seed.js';

describe('T-115 — an opening authored with a sill height keeps its sill when its wall grows', () => {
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

  const seeded = async (): Promise<{ doc: DocumentContext; house: StoreyHouse }> => {
    const registries = createRegistries();
    for (const t of [wallType, openingType, slabType, slabOpeningType])
      registries.types.register(t);
    for (const command of CORE_COMMANDS) registries.commands.register(command);
    const doc = new DocumentContext({ registries, geometry: client });
    return { doc, house: await seedStoreyHouse(doc) };
  };

  /** The world z-extent of an opening's parts: its frame's outer box is the hole's rectangle. */
  const zBounds = async (doc: DocumentContext, id: string): Promise<[number, number]> => {
    let [lo, hi] = [Infinity, -Infinity];
    for (const part of doc.partsOf(id)!) {
      const { bounds } = await client.request('bounds', { handle: part.handle });
      lo = Math.min(lo, bounds.min[2]);
      hi = Math.max(hi, bounds.max[2]);
    }
    return [round(lo), round(hi)];
  };

  it('D1 0..2100, D2 3000..5100, W1 4100..5300; after L01 to 3300 D1 holds, D2 and W1 rise 300; undo restores', async () => {
    const { doc, house } = await seeded();
    const ids = [house.groundDoor, ...house.upperOpenings];
    const ranges = async () => Promise.all(ids.map((id) => zBounds(doc, id)));

    const before = await ranges();
    // Soft, so a revert reports every span it breaks, the after-raise ones included.
    expect.soft(before).toEqual([
      [0, 2100],
      [3000, 5100],
      [4100, 5300],
    ]);

    await doc.execute('core.updateContainer', { id: 'L01', elevation: 3300 });
    expect(doc.brokenRefs()).toHaveLength(0);
    const [d1, d2, w1] = await ranges();
    expect.soft(d1).toEqual([0, 2100]);
    expect.soft(d2).toEqual([3300, 5400]);
    expect.soft(w1).toEqual([4400, 5600]);

    await doc.undo();
    expect(await ranges()).toEqual(before);
    expect(ids.map((id) => doc.scene.elements[id]!.params['sillHeight'])).toEqual([0, 0, 1100]);
  }, 180000);
});

const round = (n: number): number => Math.round(n * 1000) / 1000;
