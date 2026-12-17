// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-097 — the Living room's width on `seedDimensionHouse`: one linear Dimension on 'Level 00 Plan' from the
 * west wall's inner finish face to the partition's west face, measured from the live model and re-measured
 * when the partition moves (D58 row Ⓐ, `P5_step5A_documentation_anchoring_design.md` §3). Real OCCT.
 *
 * Revert-verify: anchoring the finish layer's `lateral.1` (x = 132.5) instead measures 3817.5 and turns the
 * 3802.5 assertion red.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KernelHost } from '@bunyan/kernel-core';
import { InProcessTransport, KernelClient } from '@bunyan/kernel-client';
import { createOcctKernel } from '@bunyan/kernel-occt';
import type { OcctKernel } from '@bunyan/kernel-occt';
import { CORE_COMMANDS, DocumentContext, createRegistries } from '@bunyan/document';
import type { Dimension } from '@bunyan/document';
import { openingType, wallType } from '@bunyan/types';
import { seedDimensionHouse } from '../apps/web/src/scaffold/seed.js';
import type { DimensionHouse } from '../apps/web/src/scaffold/seed.js';

// The west wall's inner finish face is x = 147.5 (295 thick on x = 0); the partition's west face is 3950.
const WIDTH = 3950 - 147.5; // 3802.5

describe('T-097 — the Living room width, dimensioned wall face to wall face', () => {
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

  const seeded = async (): Promise<{
    doc: DocumentContext;
    house: DimensionHouse;
    dim: Dimension;
  }> => {
    const registries = createRegistries();
    for (const t of [wallType, openingType]) registries.types.register(t);
    for (const command of CORE_COMMANDS) registries.commands.register(command);
    const doc = new DocumentContext({ registries, geometry: client });
    const house = await seedDimensionHouse(doc);
    return { doc, house, dim: doc.scene.annotations![house.dimensionId] as Dimension };
  };

  const valueOf = async (doc: DocumentContext, dim: Dimension): Promise<number> => {
    const m = await doc.measureDimension(dim);
    if (!m.measured) throw new Error(m.reason);
    return m.value;
  };

  it('stores one linear dimension on the Level 00 Plan and measures 3802.5', async () => {
    const { doc, house, dim } = await seeded();
    expect(Object.keys(doc.scene.annotations!)).toEqual([house.dimensionId]);
    expect(dim).toMatchObject({ kind: 'dimension', dimensionKind: 'linear', viewId: house.planId });
    expect(dim.anchors.map((a) => a.kind === 'ref' && a.elementId)).toEqual([
      house.walls[3],
      house.partition,
    ]);
    expect(await valueOf(doc, dim)).toBeCloseTo(WIDTH, 6);
  });

  it('moving the partition by core.setParams re-measures 4802.5 with the same tokens and no broken ref', async () => {
    const { doc, house, dim } = await seeded();
    const tokens = JSON.stringify(dim.anchors);
    await doc.execute('core.setParams', {
      elementId: house.partition,
      params: { start: [5000, 0], end: [5000, 8000] },
    });
    const after = doc.scene.annotations![house.dimensionId] as Dimension;
    expect(JSON.stringify(after.anchors)).toBe(tokens);
    // Every stored token is still among the rebuilt parts' refs, byte for byte (D1).
    for (const a of after.anchors) {
      if (a.kind !== 'ref') throw new Error('expected a ref anchor');
      expect(doc.partsOf(a.elementId)!.flatMap((p) => p.refs)).toContain(a.token);
    }
    expect(doc.brokenRefs()).toEqual([]);
    expect(await valueOf(doc, after)).toBeCloseTo(WIDTH + 1000, 6);
  });

  it("deleting the partition's door changes nothing", async () => {
    const { doc, house, dim } = await seeded();
    await doc.execute('core.deleteElement', { elementId: house.door });
    expect(doc.scene.elements[house.door]).toBeUndefined();
    expect(doc.scene.annotations![house.dimensionId]).toEqual(dim);
    expect(await valueOf(doc, dim)).toBeCloseTo(WIDTH, 6);
  });

  it('deleting the west wall leaves the dimension unmeasured, never 0', async () => {
    const { doc, house, dim } = await seeded();
    await doc.execute('core.deleteElement', { elementId: house.walls[3]! });
    const result = await doc.measureDimension(dim);
    expect(result.measured).toBe(false);
    expect(result).not.toHaveProperty('value');
  });
});
