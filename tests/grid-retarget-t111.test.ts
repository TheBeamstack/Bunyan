// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-111 — `core.deleteGrid` with `retargetMap` re-checks every member whose grid binding it repoints, so a
 * retarget that would leave a beam end or a hosted column on two grids of one axis is refused
 * (`docs/design/P5_step3_linear_member_design.md` §2, §3 b), against the real OCCT kernel.
 *
 * Revert-verify: dropping the re-check in `deleteGrid` lets both retargets onto grid 2 through and turns
 * the refusal cases red.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KernelHost } from '@bunyan/kernel-core';
import { InProcessTransport, KernelClient } from '@bunyan/kernel-client';
import { createOcctKernel } from '@bunyan/kernel-occt';
import type { OcctKernel } from '@bunyan/kernel-occt';
import { CORE_COMMANDS, CommandFailure, DocumentContext, createRegistries } from '@bunyan/document';
import { SECTION_LIBRARY, linearMemberType } from '@bunyan/types';

describe('T-111 — a grid deleted with retargetMap leaves every member on one x and one y grid', () => {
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

  /** IPE300/HEA200 styles, L00 (0) and L01 (3000), grids A (y 10000), 1 (x 10000) and 2 (x 16000). */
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
      ['1', 'x', 10000],
      ['2', 'x', 16000],
    ] as const) {
      await doc.execute('core.createGrid', { id, name: id, axis, offset });
    }
    return doc;
  };

  const createMember = async (
    doc: DocumentContext,
    args: Record<string, unknown>,
  ): Promise<string> =>
    (await doc.execute('core.createElement', { typeId: 'core.linearMember', ...args })).changes[0]!
      .id;

  /** An IPE300 beam on L01 whose start is bound to A and 1; its end is free. */
  const beam = (doc: DocumentContext): Promise<string> =>
    createMember(doc, {
      styleId: 'IPE300',
      containerId: 'L01',
      ifcClass: 'IfcBeam',
      startGridRefs: ['A', '1'],
      params: { role: 'beam', start: [0, 0], end: [5000, 0] },
    });

  /** An HEA200 column L00→L01 bound to A and 1. */
  const column = (doc: DocumentContext): Promise<string> =>
    createMember(doc, {
      styleId: 'HEA200',
      containerId: 'L00',
      baseLevel: 'L00',
      topLevel: 'L01',
      gridRefs: ['A', '1'],
      params: { role: 'column', at: [10000, 10000] },
    });

  const gridBindings = (doc: DocumentContext, id: string): string[] =>
    Object.values(doc.scene.constraints)
      .flatMap((c) => (c.element === id && c.kind === 'grid' && 'target' in c ? [c.target.id] : []))
      .sort();

  /** `core.deleteGrid A` retargeted onto 2 is refused INVALID_ARGS; the scene and undo stack are untouched. */
  const expectRetargetOntoTwoRefused = async (
    doc: DocumentContext,
    what: RegExp,
  ): Promise<void> => {
    const scene = JSON.stringify(doc.scene);
    const history = doc.history().length;
    const error = await doc.execute('core.deleteGrid', { id: 'A', retargetMap: { A: '2' } }).then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(CommandFailure);
    expect((error as CommandFailure).code).toBe('INVALID_ARGS');
    expect((error as CommandFailure).message).toMatch(what);
    expect(JSON.stringify(doc.scene)).toBe(scene);
    expect(doc.history()).toHaveLength(history);
  };

  it('a beam start on A and 1: retargeting 1 onto 2 keeps it on A and 2; retargeting A onto 2 is refused', async () => {
    const doc = await newDoc();
    const id = await beam(doc);
    await doc.execute('core.deleteGrid', { id: '1', retargetMap: { '1': '2' } });
    expect(gridBindings(doc, id)).toEqual(['2', 'A']);
    expect(doc.brokenRefs()).toHaveLength(0);

    await expectRetargetOntoTwoRefused(doc, /start of beam .* axes \[x, x\]/);
    expect(gridBindings(doc, id)).toEqual(['2', 'A']);
  }, 180000);

  it('a hosted column on A and 1: retargeting A onto 2 is refused', async () => {
    const doc = await newDoc();
    const id = await column(doc);
    await expectRetargetOntoTwoRefused(doc, /column .* axes \[x, x\]/);
    expect(gridBindings(doc, id)).toEqual(['1', 'A']);
  }, 180000);
});
