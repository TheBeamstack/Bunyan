// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-101 — the shipped `core.linearMember` (`docs/design/P5_step3_linear_member_design.md` §1, §2 c and
 * hosting c, §4 shapes c, §5 b, §6 b), against the real OCCT kernel.
 *
 * Revert-verify: building the beam with its section's bottom on the axis (bottom-center) instead of
 * top-center, i.e. at its level plus h, turns the beam's z-bounds assertion red.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KernelHost } from '@bunyan/kernel-core';
import { InProcessTransport, KernelClient } from '@bunyan/kernel-client';
import { createOcctKernel } from '@bunyan/kernel-occt';
import type { OcctKernel } from '@bunyan/kernel-occt';
import { CORE_COMMANDS, CommandFailure, DocumentContext, createRegistries } from '@bunyan/document';
import { linearMemberType } from '@bunyan/types';

/** IPE300 per EN 10365: h, b, tw, tf, r (mm) and its tabulated area 53.81 cm². */
const IPE300 = { h: 300, b: 150, tw: 7.1, tf: 10.7, r: 15 } as const;
const IPE300_AREA = 5381;

type Box = { min: readonly number[]; max: readonly number[] };

describe('T-101 — core.linearMember', () => {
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

  const newDoc = async (): Promise<DocumentContext> => {
    const registries = createRegistries();
    registries.types.register(linearMemberType);
    for (const command of CORE_COMMANDS) registries.commands.register(command);
    const doc = new DocumentContext({ registries, geometry: client });
    await doc.execute('core.createMaterial', {
      id: 'steel',
      name: 'S355',
      category: 'steel',
      density: 7850,
    });
    for (const [id, shape, dimensions] of [
      ['RECT-300x300', 'rectangle', { width: 300, depth: 300 }],
      ['CHS-300', 'circle', { radius: 150 }],
      ['IPE300', 'i-beam', IPE300],
      ['FREE', 'custom', {}],
    ] as const) {
      await doc.execute('core.createSection', { id, name: id, shape, dimensions });
      await doc.execute('core.createStyle', {
        id,
        name: id,
        typeId: 'core.linearMember',
        sectionId: id,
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

  const column = async (
    doc: DocumentContext,
    styleId: string,
    params: Record<string, unknown> = {},
    extra: Record<string, unknown> = {},
  ): Promise<string> =>
    (
      await doc.execute('core.createElement', {
        typeId: 'core.linearMember',
        styleId,
        containerId: 'L00',
        baseLevel: 'L00',
        topLevel: 'L01',
        params: { role: 'column', at: [10000, 10000], ...params },
        ...extra,
      })
    ).changes[0]!.id;

  const beam = async (
    doc: DocumentContext,
    params: Record<string, unknown> = {},
  ): Promise<string> =>
    (
      await doc.execute('core.createElement', {
        typeId: 'core.linearMember',
        styleId: 'IPE300',
        containerId: 'L01',
        ifcClass: 'IfcBeam',
        params: { role: 'beam', start: [10000, 10000], end: [16000, 10000], ...params },
      })
    ).changes[0]!.id;

  const boundsOf = async (doc: DocumentContext, id: string): Promise<Box> => {
    const parts = doc.partsOf(id)!;
    expect(parts).toHaveLength(1);
    const { bounds } = await client.request('bounds', { handle: parts[0]!.handle });
    return { min: bounds.min.map(round), max: bounds.max.map(round) };
  };

  const failureOf = async (p: Promise<unknown>): Promise<CommandFailure> => {
    const error = await p.then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(CommandFailure);
    return error as CommandFailure;
  };

  it('a RECT-300x300 column spans L00 to L01 as one structural part, IfcColumn, and follows L01', async () => {
    const doc = await newDoc();
    const id = await column(doc, 'RECT-300x300');

    expect(doc.partsOf(id)!.map((p) => [p.name, p.nodeId])).toEqual([
      ['structure', `${id}.structure`],
    ]);
    expect(await boundsOf(doc, id)).toEqual({ min: [9850, 9850, 0], max: [10150, 10150, 3000] });
    expect(doc.scene.elements[id]!.classification).toEqual({
      ifcClass: 'IfcColumn',
      loadBearing: true,
    });
    const q = await doc.quantities(id);
    expect(q.parts.map((p) => [p.name, p.discipline])).toEqual([['structure', 'structural']]);

    const params = doc.scene.elements[id]!.params;
    await doc.execute('core.updateContainer', { id: 'L01', elevation: 3500 });
    expect((await boundsOf(doc, id)).max[2]).toBe(3500);
    expect(doc.scene.elements[id]!.params).toEqual(params);
  }, 180000);

  it('an IPE300 beam on L01 hangs from top-center, is IfcBeam, and sweeps the EN 10365 area', async () => {
    const doc = await newDoc();
    const id = await beam(doc);

    const b = await boundsOf(doc, id);
    expect([b.min[2], b.max[2]]).toEqual([2700, 3000]);
    expect([b.min[0], b.max[0], b.min[1], b.max[1]]).toEqual([10000, 16000, 9925, 10075]);
    expect(doc.scene.elements[id]!.classification).toEqual({
      ifcClass: 'IfcBeam',
      loadBearing: true,
    });

    const part = doc.partsOf(id)!.at(0)!;
    const cap = part.refs.find((r) => r.includes(`${part.nodeId}/face/cap-start`))!;
    const { area } = await client.request('measure', { handle: part.handle, ref: cap });
    expect(Math.abs(area - IPE300_AREA) / IPE300_AREA).toBeLessThan(0.005);
    // 12 lines + 4 root-radius arcs, each its own lateral face (D26).
    expect(part.refs.filter((r) => /\/face\/lateral\.\d+(#|$)/.test(r))).toHaveLength(16);

    // Without `r` the profile is the 12-line one, below the catalogue area by the four fillets.
    await doc.execute('core.updateSection', {
      id: 'IPE300',
      dimensions: { h: 300, b: 150, tw: 7.1, tf: 10.7 },
    });
    const square = doc.partsOf(id)!.at(0)!;
    expect(square.refs.filter((r) => /\/face\/lateral\.\d+(#|$)/.test(r))).toHaveLength(12);
  }, 180000);

  it('a CHS-300 column is a cylinder; every cardinal point and rotation moves it in plane, tokens unchanged', async () => {
    const doc = await newDoc();
    const id = await column(doc, 'CHS-300');
    const base = doc.partsOf(id)!.at(0)!;
    expect(await boundsOf(doc, id)).toEqual({ min: [9850, 9850, 0], max: [10150, 10150, 3000] });
    expect(base.refs.filter((r) => r.includes('/face/'))).toHaveLength(3);

    // [cardinal, rotation, expected centre]: the axis at (10000, 10000) runs through that point.
    const cases: [string, number, number, number][] = [
      ['bottom-left', 0, 10150, 10150],
      ['bottom-center', 0, 10000, 10150],
      ['bottom-right', 0, 9850, 10150],
      ['middle-left', 0, 10150, 10000],
      ['center', 0, 10000, 10000],
      ['middle-right', 0, 9850, 10000],
      ['top-left', 0, 10150, 9850],
      ['top-center', 0, 10000, 9850],
      ['top-right', 0, 9850, 9850],
      // Rotated 90° about the axis, the section's top points to −x.
      ['top-center', 90, 10150, 10000],
    ];
    for (const [cardinal, rotation, cx, cy] of cases) {
      await doc.execute('core.setParams', { elementId: id, params: { cardinal, rotation } });
      const b = await boundsOf(doc, id);
      expect(b, `${cardinal} ${rotation}`).toEqual({
        min: [cx - 150, cy - 150, 0],
        max: [cx + 150, cy + 150, 3000],
      });
      const part = doc.partsOf(id)!.at(0)!;
      expect(part.refs, `${cardinal} ${rotation}`).toEqual(base.refs);
      expect(part.exposedRefs, `${cardinal} ${rotation}`).toEqual(base.exposedRefs);
    }
  }, 180000);

  it('rotation turns a rectangular section in its own plane and keeps its face tokens', async () => {
    const doc = await newDoc();
    await doc.execute('core.createSection', {
      id: 'RECT-200x400',
      name: 'RECT-200x400',
      shape: 'rectangle',
      dimensions: { width: 200, depth: 400 },
    });
    await doc.execute('core.createStyle', {
      id: 'RECT-200x400',
      name: 'RECT-200x400',
      typeId: 'core.linearMember',
      sectionId: 'RECT-200x400',
      params: { materialId: 'steel' },
    });
    const id = await column(doc, 'RECT-200x400');
    const before = doc.partsOf(id)!.at(0)!;
    expect(await boundsOf(doc, id)).toEqual({ min: [9900, 9800, 0], max: [10100, 10200, 3000] });
    await doc.execute('core.setParams', { elementId: id, params: { rotation: 90 } });
    expect(await boundsOf(doc, id)).toEqual({ min: [9800, 9900, 0], max: [10200, 10100, 3000] });
    const after = doc.partsOf(id)!.at(0)!;
    expect(after.refs).toEqual(before.refs);
    expect(after.exposedRefs).toEqual(before.exposedRefs);
    expect(after.exposedRefs!.map((r) => r.split('/face/')[1]!.split('#')[0])).toEqual([
      'lateral.0',
      'lateral.1',
      'lateral.2',
      'lateral.3',
    ]);
  }, 180000);

  it('core.createStyle refuses an unknown sectionId, as core.updateStyle does (design §1, M2)', async () => {
    const doc = await newDoc();
    const failure = await failureOf(
      doc.execute('core.createStyle', {
        id: 'NOPE',
        name: 'NOPE',
        typeId: 'core.linearMember',
        sectionId: 'NO-SUCH-SECTION',
        params: { materialId: 'steel' },
      }),
    );
    expect(failure.code).toBe('NOT_FOUND');
    expect(failure.message).toMatch(/NO-SUCH-SECTION/);
    expect(doc.scene.styles['NOPE']).toBeUndefined();
  }, 180000);

  it('a custom section refuses at build with a typed failure', async () => {
    const doc = await newDoc();
    const failure = await failureOf(column(doc, 'FREE'));
    expect(failure.code).toBe('GEOMETRY_FAILED');
    expect(failure.message).toMatch(/custom/);
    expect(Object.keys(doc.scene.elements)).toHaveLength(0);
  }, 180000);

  it('createElement refuses an ifcClass other than IfcColumn or IfcBeam, and a column not on one x and one y grid', async () => {
    const doc = await newDoc();
    const wrongClass = await failureOf(column(doc, 'RECT-300x300', {}, { ifcClass: 'IfcWall' }));
    expect(wrongClass.code).toBe('INVALID_ARGS');
    expect(wrongClass.message).toMatch(/IfcWall/);

    for (const gridRefs of [['A', 'B'], ['A'], ['1'], ['A', '1', 'B']]) {
      const failure = await failureOf(column(doc, 'RECT-300x300', {}, { gridRefs }));
      expect(failure.code, gridRefs.join('+')).toBe('INVALID_ARGS');
      expect(failure.message, gridRefs.join('+')).toMatch(/one x and one y grid/);
    }
    expect(Object.keys(doc.scene.elements)).toHaveLength(0);

    // createConstraint: a second y grid on a hosted column, or a first grid on an unhosted one.
    const hosted = await column(doc, 'RECT-300x300', {}, { gridRefs: ['A', '1'] });
    const free = await column(doc, 'RECT-300x300');
    for (const [element, target] of [
      [hosted, 'B'],
      [free, 'A'],
    ] as const) {
      const failure = await failureOf(
        doc.execute('core.createConstraint', { element, kind: 'grid', target }),
      );
      expect(failure.code, `${element} + ${target}`).toBe('INVALID_ARGS');
      expect(failure.message).toMatch(/one x and one y grid/);
    }
  }, 180000);

  it('a column on grids A and 1 builds at their intersection and follows core.updateGrid (§0 M4)', async () => {
    const doc = await newDoc();
    const id = await column(doc, 'RECT-300x300', { at: [0, 0] }, { gridRefs: ['A', '1'] });
    expect(await boundsOf(doc, id)).toEqual({ min: [9850, 9850, 0], max: [10150, 10150, 3000] });
    await doc.execute('core.updateGrid', { id: 'A', offset: 12000 });
    expect(await boundsOf(doc, id)).toEqual({ min: [11850, 9850, 0], max: [12150, 10150, 3000] });
  }, 180000);
});

const round = (n: number): number => Math.round(n * 1000) / 1000;
