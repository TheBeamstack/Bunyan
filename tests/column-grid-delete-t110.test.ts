// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-110 — an acknowledged `core.deleteGrid` drops every whole-element grid binding of a member that one of
 * its grids loses, as T-106 does for a beam end, so the column stands at its authored `at`
 * (`docs/design/P5_step0e_design.md` §2, §3.2), against the real OCCT kernel.
 *
 * Revert-verify: keeping the surviving binding to grid 1 places the column at grid 1 alone's [0, 10000]
 * and turns the placement case red.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KernelHost } from '@bunyan/kernel-core';
import { InProcessTransport, KernelClient } from '@bunyan/kernel-client';
import { createOcctKernel } from '@bunyan/kernel-occt';
import type { OcctKernel } from '@bunyan/kernel-occt';
import { CORE_COMMANDS, DocumentContext, createRegistries } from '@bunyan/document';
import { SECTION_LIBRARY, linearMemberType } from '@bunyan/types';

describe('T-110 — a column whose grid is deleted with acknowledge stands at its authored point', () => {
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

  /** An HEA200 column L00→L01 bound to grids A (x 10000) and 1 (y 10000), authored at [500, 10000]. */
  const newDoc = async (): Promise<{ doc: DocumentContext; column: string }> => {
    const registries = createRegistries();
    registries.types.register(linearMemberType);
    for (const command of CORE_COMMANDS) registries.commands.register(command);
    for (const section of SECTION_LIBRARY) registries.sections.register(section);
    const doc = new DocumentContext({ registries, geometry: client });
    await doc.execute('core.createMaterial', {
      id: 'steel',
      name: 'S355',
      category: 'steel',
      density: 7850,
    });
    await doc.execute('core.createSection', { ...SECTION_LIBRARY.find((s) => s.id === 'HEA200')! });
    await doc.execute('core.createStyle', {
      id: 'HEA200',
      name: 'HEA200',
      typeId: 'core.linearMember',
      sectionId: 'HEA200',
      params: { materialId: 'steel' },
    });
    for (const [id, elevation] of [
      ['L00', 0],
      ['L01', 3000],
    ] as const) {
      await doc.execute('core.createContainer', { id, kind: 'level', name: id, elevation });
    }
    for (const [id, axis, offset] of [
      ['A', 'y', 10000],
      ['1', 'x', 10000],
    ] as const) {
      await doc.execute('core.createGrid', { id, name: id, axis, offset });
    }
    const column = (
      await doc.execute('core.createElement', {
        typeId: 'core.linearMember',
        styleId: 'HEA200',
        containerId: 'L00',
        baseLevel: 'L00',
        topLevel: 'L01',
        gridRefs: ['A', '1'],
        params: { role: 'column', at: [500, 10000] },
      })
    ).changes[0]!.id;
    return { doc, column };
  };

  /** The plan centre of the column's one part — where its axis stands. */
  const axisOf = async (doc: DocumentContext, id: string): Promise<number[]> => {
    const parts = doc.partsOf(id)!;
    expect(parts).toHaveLength(1);
    const { bounds } = await client.request('bounds', { handle: parts[0]!.handle });
    return [0, 1].map((i) => Math.round(((bounds.min[i]! + bounds.max[i]!) / 2) * 1000) / 1000);
  };

  const gridBindings = (doc: DocumentContext, id: string): string[] =>
    Object.values(doc.scene.constraints)
      .flatMap((c) => (c.element === id && c.kind === 'grid' && 'target' in c ? [c.target.id] : []))
      .sort();

  it('core.deleteGrid A with acknowledge leaves no grid binding and the axis at [500, 10000]; undo restores both', async () => {
    const { doc, column } = await newDoc();
    expect(await axisOf(doc, column)).toEqual([10000, 10000]);

    await doc.execute('core.deleteGrid', { id: 'A', acknowledge: true });
    // The authored [500, 10000], not grid 1 alone's [0, 10000].
    expect(await axisOf(doc, column)).toEqual([500, 10000]);
    expect(gridBindings(doc, column)).toEqual([]);
    expect(doc.brokenRefs()).toHaveLength(0);

    await doc.undo();
    expect(gridBindings(doc, column)).toEqual(['1', 'A']);
    expect(await axisOf(doc, column)).toEqual([10000, 10000]);
  }, 180000);
});
