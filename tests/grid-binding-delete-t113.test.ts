// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-113 — `core.deleteConstraint` removing one grid binding of a hosted column, or of one beam end, drops
 * the surviving sibling binding in the same edit, as T-110 does for `deleteGrid`, so the member or end stands
 * at its authored point (`docs/design/P5_step0e_design.md` §2, §3.2; linear-member design §2, §3 b), against
 * the real OCCT kernel.
 *
 * Revert-verify: keeping the surviving binding places the column at grid 1 alone's [0, 10000] and the beam
 * start at [0, 10000], turning both placement cases red.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KernelHost } from '@bunyan/kernel-core';
import { InProcessTransport, KernelClient } from '@bunyan/kernel-client';
import { createOcctKernel } from '@bunyan/kernel-occt';
import type { OcctKernel } from '@bunyan/kernel-occt';
import { CORE_COMMANDS, DocumentContext, createRegistries } from '@bunyan/document';
import { SECTION_LIBRARY, linearMemberType } from '@bunyan/types';

describe('T-113 — removing one of a member’s two grid bindings leaves it at its authored point', () => {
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

  /** HEA200/IPE300 styles, L00 (0) and L01 (3000), grids A (y 10000), B (y 16000) and 1 (x 10000). */
  const newDoc = async (): Promise<DocumentContext> => {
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
    for (const sectionId of ['HEA200', 'IPE300']) {
      await doc.execute('core.createSection', {
        ...SECTION_LIBRARY.find((s) => s.id === sectionId)!,
      });
      await doc.execute('core.createStyle', {
        id: sectionId,
        name: sectionId,
        typeId: 'core.linearMember',
        sectionId,
        params: { materialId: 'steel' },
      });
    }
    for (const [id, elevation] of [
      ['L00', 0],
      ['L01', 3000],
    ] as const) {
      await doc.execute('core.createContainer', { id, kind: 'level', name: id, elevation });
    }
    for (const [id, axis, offset] of [
      ['A', 'y', 10000],
      ['B', 'y', 16000],
      ['1', 'x', 10000],
    ] as const) {
      await doc.execute('core.createGrid', { id, name: id, axis, offset });
    }
    return doc;
  };

  /** An HEA200 column L00→L01 bound to grids A and 1, authored at [500, 10000]. */
  const column = async (doc: DocumentContext): Promise<string> =>
    (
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

  /** An IPE300 beam on L01, start bound to A/1 and end to B/1, authored from [500, 10000] to [19000, 10000]. */
  const beam = async (doc: DocumentContext): Promise<string> =>
    (
      await doc.execute('core.createElement', {
        typeId: 'core.linearMember',
        styleId: 'IPE300',
        containerId: 'L01',
        ifcClass: 'IfcBeam',
        startGridRefs: ['A', '1'],
        endGridRefs: ['B', '1'],
        params: { role: 'beam', start: [500, 10000], end: [19000, 10000] },
      })
    ).changes[0]!.id;

  const round = (v: number): number => Math.round(v * 1000) / 1000;

  const boundsOf = async (doc: DocumentContext, id: string) => {
    const parts = doc.partsOf(id)!;
    expect(parts).toHaveLength(1);
    const { bounds } = await client.request('bounds', { handle: parts[0]!.handle });
    return { min: bounds.min.map(round), max: bounds.max.map(round) };
  };

  /** The plan centre of the column's one part — where its axis stands. */
  const axisOf = async (doc: DocumentContext, id: string): Promise<number[]> => {
    const { min, max } = await boundsOf(doc, id);
    return [0, 1].map((i) => round((min[i]! + max[i]!) / 2));
  };

  /** Each datum binding of `id` as `kind[:end]:target`, sorted. */
  const bindings = (doc: DocumentContext, id: string): string[] =>
    Object.values(doc.scene.constraints)
      .flatMap((c) =>
        c.element === id && 'target' in c
          ? [`${c.kind}${'end' in c && c.end !== undefined ? `:${c.end}` : ''}:${c.target.id}`]
          : [],
      )
      .sort();

  const bindingId = (doc: DocumentContext, id: string, target: string, end?: string): string =>
    Object.values(doc.scene.constraints).find(
      (c) =>
        c.element === id &&
        c.kind === 'grid' &&
        'target' in c &&
        c.target.id === target &&
        ('end' in c ? c.end : undefined) === end,
    )!.id;

  it('removing a column’s A binding drops its 1 binding; the axis stands at [500, 10000]; undo restores both', async () => {
    const doc = await newDoc();
    const id = await column(doc);
    expect(await axisOf(doc, id)).toEqual([10000, 10000]);

    await doc.execute('core.deleteConstraint', { id: bindingId(doc, id, 'A') });
    // The authored [500, 10000], not grid 1 alone's [0, 10000].
    expect(await axisOf(doc, id)).toEqual([500, 10000]);
    expect(bindings(doc, id)).toEqual(['base:L00', 'top:L01']);

    await doc.undo();
    expect(bindings(doc, id)).toEqual(['base:L00', 'grid:1', 'grid:A', 'top:L01']);
    expect(await axisOf(doc, id)).toEqual([10000, 10000]);
  }, 180000);

  it('removing a beam start’s A binding drops its 1 start binding only; the start stands at its authored point', async () => {
    const doc = await newDoc();
    const id = await beam(doc);
    expect(await boundsOf(doc, id)).toEqual({
      min: [10000, 9925, 2700],
      max: [16000, 10075, 3000],
    });

    await doc.execute('core.deleteConstraint', { id: bindingId(doc, id, 'A', 'start') });
    expect(bindings(doc, id)).toEqual(['grid:end:1', 'grid:end:B']);
    // Start at the authored [500, 10000], not [0, 10000]; the end still on B/1.
    expect(await boundsOf(doc, id)).toEqual({
      min: [500, 9925, 2700],
      max: [16000, 10075, 3000],
    });

    await doc.undo();
    expect(bindings(doc, id)).toEqual(['grid:end:1', 'grid:end:B', 'grid:start:1', 'grid:start:A']);
    expect(await boundsOf(doc, id)).toEqual({
      min: [10000, 9925, 2700],
      max: [16000, 10075, 3000],
    });
  }, 180000);

  it('removing a column’s base binding removes only that binding', async () => {
    const doc = await newDoc();
    const id = await column(doc);
    const base = Object.values(doc.scene.constraints).find(
      (c) => c.element === id && c.kind === 'base',
    )!.id;
    await doc.execute('core.deleteConstraint', { id: base });
    expect(bindings(doc, id)).toEqual(['grid:1', 'grid:A', 'top:L01']);
    expect(await axisOf(doc, id)).toEqual([10000, 10000]);
  }, 180000);
});
