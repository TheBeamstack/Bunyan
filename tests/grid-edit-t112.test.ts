// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-112 — `core.updateConstraint` repointing a grid binding and `core.updateGrid` changing a bound grid's
 * axis re-check every member they touch, so an edit that would leave a beam end or a hosted column on two
 * grids of one axis is refused (`docs/design/P5_step3_linear_member_design.md` §2, §3 b), against the
 * real OCCT kernel.
 *
 * Revert-verify: dropping the re-check in `updateConstraint` lets the repoint onto grid 2 through, and
 * dropping it in `updateGrid` lets grid A turn to y; each turns its refusal cases red.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KernelHost } from '@bunyan/kernel-core';
import { InProcessTransport, KernelClient } from '@bunyan/kernel-client';
import { createOcctKernel } from '@bunyan/kernel-occt';
import type { OcctKernel } from '@bunyan/kernel-occt';
import { CORE_COMMANDS, CommandFailure, DocumentContext, createRegistries } from '@bunyan/document';
import { SECTION_LIBRARY, linearMemberType } from '@bunyan/types';

describe('T-112 — a grid edit leaves every member on one x and one y grid', () => {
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

  /** IPE300/HEA200 styles, L00 (0) and L01 (3000), x grids A and B, y grids 1 and 2. */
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
      ['A', 'x', 10000],
      ['B', 'x', 14000],
      ['1', 'y', 10000],
      ['2', 'y', 16000],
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

  /** The id of `element`'s grid binding on grid `grid`. */
  const bindingOn = (doc: DocumentContext, element: string, grid: string): string =>
    Object.values(doc.scene.constraints).find(
      (c) => c.element === element && c.kind === 'grid' && 'target' in c && c.target.id === grid,
    )!.id;

  /** `command` is refused INVALID_ARGS matching `what`; the scene and the undo stack are untouched. */
  const expectRefused = async (
    doc: DocumentContext,
    command: string,
    args: Parameters<DocumentContext['execute']>[1],
    what: RegExp,
  ): Promise<void> => {
    const scene = JSON.stringify(doc.scene);
    const history = doc.history().length;
    const error = await doc.execute(command, args).then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(CommandFailure);
    expect((error as CommandFailure).code).toBe('INVALID_ARGS');
    expect((error as CommandFailure).message).toMatch(what);
    expect(JSON.stringify(doc.scene)).toBe(scene);
    expect(doc.history()).toHaveLength(history);
  };

  it('a beam start on A and 1: repointing A onto y grid 2 is refused; onto x grid B succeeds', async () => {
    const doc = await newDoc();
    const id = await beam(doc);
    const binding = bindingOn(doc, id, 'A');
    await expectRefused(
      doc,
      'core.updateConstraint',
      { id: binding, target: '2' },
      /start of beam .* axes \[y, y\]/,
    );
    expect(gridBindings(doc, id)).toEqual(['1', 'A']);

    await doc.execute('core.updateConstraint', { id: binding, target: 'B' });
    expect(gridBindings(doc, id)).toEqual(['1', 'B']);
    expect(doc.brokenRefs()).toHaveLength(0);
  }, 180000);

  it('a beam start on A and 1: turning A to y is refused; turning an unbound grid still succeeds', async () => {
    const doc = await newDoc();
    const id = await beam(doc);
    await expectRefused(
      doc,
      'core.updateGrid',
      { id: 'A', axis: 'y' },
      /start of beam .* axes \[y, y\]/,
    );
    expect(doc.scene.grids['A']!.axis).toBe('x');

    await doc.execute('core.updateGrid', { id: 'B', axis: 'y' });
    expect(doc.scene.grids['B']!.axis).toBe('y');
    expect(gridBindings(doc, id)).toEqual(['1', 'A']);
  }, 180000);

  it('a hosted column on A and 1: repointing A onto 2 and turning A to y are refused', async () => {
    const doc = await newDoc();
    const id = await column(doc);
    const binding = bindingOn(doc, id, 'A');
    await expectRefused(
      doc,
      'core.updateConstraint',
      { id: binding, target: '2' },
      /column .* axes \[y, y\]/,
    );
    await expectRefused(doc, 'core.updateGrid', { id: 'A', axis: 'y' }, /column .* axes \[y, y\]/);
    expect(gridBindings(doc, id)).toEqual(['1', 'A']);
    expect(doc.scene.grids['A']!.axis).toBe('x');

    await doc.execute('core.updateConstraint', { id: binding, target: 'B' });
    expect(gridBindings(doc, id)).toEqual(['1', 'B']);
    await doc.execute('core.updateGrid', { id: 'A', axis: 'y' });
    expect(doc.scene.grids['A']!.axis).toBe('y');
  }, 180000);
});
