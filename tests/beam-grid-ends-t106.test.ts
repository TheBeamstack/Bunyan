// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-106 — a beam's ends follow the grid intersections they are bound to (`docs/design/P5_step3_linear_member_design.md`
 * §3 b, ruled on D-20261219-02), against the real OCCT kernel.
 *
 * Revert-verify: building the beam from its `start` and `end` params only (ignoring `ctx.gridPoints`) turns
 * the three geometry cases red, the frame house's beam-plan one included; keeping the end's sibling binding
 * on `deleteGrid` turns the delete case red; dropping either new `requireMemberGrids` check turns the
 * refusal case red.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KernelHost } from '@bunyan/kernel-core';
import { InProcessTransport, KernelClient } from '@bunyan/kernel-client';
import { createOcctKernel } from '@bunyan/kernel-occt';
import type { OcctKernel } from '@bunyan/kernel-occt';
import { CORE_COMMANDS, CommandFailure, DocumentContext, createRegistries } from '@bunyan/document';
import type { ViewCurve, ViewResult } from '@bunyan/document';
import { SECTION_LIBRARY, linearMemberType } from '@bunyan/types';
import { seedFrameHouse } from '../apps/web/src/scaffold/seed.js';

type Box = { min: readonly number[]; max: readonly number[] };

describe('T-106 — a beam bound at its ends follows its grids', () => {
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

  const newRegistries = () => {
    const registries = createRegistries();
    registries.types.register(linearMemberType);
    for (const command of CORE_COMMANDS) registries.commands.register(command);
    for (const section of SECTION_LIBRARY) registries.sections.register(section);
    return registries;
  };

  /** IPE300/HEA200 styles, L00 (0) and L01 (3000), grids A (x 10000), B (x 16000), C (x 20000), 1 (y 10000). */
  const newDoc = async (): Promise<DocumentContext> => {
    const doc = new DocumentContext({ registries: newRegistries(), geometry: client });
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
      ['C', 'y', 20000],
      ['1', 'x', 10000],
    ] as const) {
      await doc.execute('core.createGrid', { id, name: id, axis, offset });
    }
    return doc;
  };

  /** An IPE300 beam on L01 authored from [0, 0] to [5000, 0], so a grid-placed end is never the authored one. */
  const beam = async (doc: DocumentContext, extra: Record<string, unknown> = {}): Promise<string> =>
    (
      await doc.execute('core.createElement', {
        typeId: 'core.linearMember',
        styleId: 'IPE300',
        containerId: 'L01',
        ifcClass: 'IfcBeam',
        params: { role: 'beam', start: [0, 0], end: [5000, 0] },
        ...extra,
      })
    ).changes[0]!.id;

  const boundBeam = (doc: DocumentContext): Promise<string> =>
    beam(doc, { startGridRefs: ['A', '1'], endGridRefs: ['B', '1'] });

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

  it('a beam bound start to A/1 and end to B/1 builds between them; moving B by 2000 moves only its end', async () => {
    const doc = await newDoc();
    const id = await boundBeam(doc);
    expect(await boundsOf(doc, id)).toEqual({
      min: [10000, 9925, 2700],
      max: [16000, 10075, 3000],
    });

    await doc.execute('core.updateGrid', { id: 'B', offset: 18000 });
    expect(await boundsOf(doc, id)).toEqual({
      min: [10000, 9925, 2700],
      max: [18000, 10075, 3000],
    });
    expect(doc.scene.elements[id]!.params).toMatchObject({ start: [0, 0], end: [5000, 0] });
  }, 180000);

  it('core.deleteGrid on B with acknowledge drops the end binding; the end rebuilds at its authored point', async () => {
    const doc = await newDoc();
    const id = await beam(doc, {
      startGridRefs: ['A', '1'],
      endGridRefs: ['B', '1'],
      params: { role: 'beam', start: [0, 0], end: [19000, 10000] },
    });
    await doc.execute('core.deleteGrid', { id: 'B', acknowledge: true });

    const ends = Object.values(doc.scene.constraints).filter((c) => c.element === id);
    expect(ends.map((c) => ('end' in c ? c.end : undefined))).toEqual(['start', 'start']);
    // The start stays on A/1; the end is its authored [19000, 10000], not grid 1 alone's [0, 10000].
    expect(await boundsOf(doc, id)).toEqual({
      min: [10000, 9925, 2700],
      max: [19000, 10075, 3000],
    });
  }, 180000);

  it('createConstraint refuses an end on a column, a whole-element grid on a beam and an end on two y grids; core.move refuses a bound beam', async () => {
    const doc = await newDoc();
    const column = (
      await doc.execute('core.createElement', {
        typeId: 'core.linearMember',
        styleId: 'HEA200',
        containerId: 'L00',
        baseLevel: 'L00',
        topLevel: 'L01',
        gridRefs: ['A', '1'],
        params: { role: 'column', at: [10000, 10000] },
      })
    ).changes[0]!.id;
    const bound = await boundBeam(doc);
    const free = await beam(doc);

    for (const [args, message] of [
      [{ element: column, target: 'B', end: 'start' }, /a grid binding with an end is a beam's/],
      [{ element: free, target: 'A' }, /never the whole beam/],
      [{ element: bound, target: 'C', end: 'start' }, /start of beam .* axes \[y, x, y\]/],
    ] as const) {
      const failure = await failureOf(
        doc.execute('core.createConstraint', { kind: 'grid', ...args }),
      );
      expect(failure.code, String(message)).toBe('INVALID_ARGS');
      expect(failure.message).toMatch(message);
    }
    const twoY = await failureOf(beam(doc, { startGridRefs: ['A', 'C'] }));
    expect(twoY.code).toBe('INVALID_ARGS');
    expect(twoY.message).toMatch(/start of beam .* one x and one y grid/);

    const moved = await failureOf(doc.execute('core.move', { elementId: bound, by: [1000, 0, 0] }));
    expect(moved.code).toBe('REFUSED');
    // The free beam still moves: the refusal is the binding's, not the type's.
    await doc.execute('core.move', { elementId: free, by: [1000, 0, 0] });
  }, 180000);

  it("moving grid B moves the frame house's beam-plan curves for the beams ending on B, with no view re-authored", async () => {
    const doc = new DocumentContext({ registries: newRegistries(), geometry: client });
    const house = await seedFrameHouse(doc);
    const views = structuredClone(doc.scene.views);
    const project = async (): Promise<ViewResult> => {
      const result = await doc.projectView(doc.scene.views![house.beamPlanId]!);
      expect(result.unprojected).toEqual([]);
      return result;
    };
    const boxes = (result: ViewResult) =>
      Object.fromEntries(
        Object.entries(house.beams).map(([span, id]) => [
          span,
          planBox(
            result,
            result.curves.filter((c) => c.elementId === id),
          ),
        ]),
      );

    const before = boxes(await project());
    await doc.execute('core.updateGrid', { id: 'B', offset: 16000 + 500 });
    expect(doc.brokenRefs()).toHaveLength(0);
    const after = boxes(await project());

    // [minX, minY, maxX, maxY]: A1-B1 and A2-B2 end on B (their maxX), B1-B2 lies on B, A1-A2 on A.
    const shift: Record<string, [number, number]> = {
      'A1-B1': [0, 500],
      'A2-B2': [0, 500],
      'B1-B2': [500, 500],
      'A1-A2': [0, 0],
    };
    for (const [span, [dMin, dMax]] of Object.entries(shift)) {
      const b = before[span]!;
      expect(after[span], span).toEqual([b[0]! + dMin, b[1], b[2]! + dMax, b[3]]);
    }
    expect(doc.scene.views).toEqual(views);
  }, 180000);
});

/** The world-plan bbox [minX, minY, maxX, maxY] of `curves`, mapped back from the drawing's 2D frame. */
function planBox(result: ViewResult, curves: readonly ViewCurve[]): number[] {
  expect(curves.length).toBeGreaterThan(0);
  const { origin, normal: n, xAxis: x } = result.plane;
  const y = [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]];
  const xs: number[] = [];
  const ys: number[] = [];
  for (const { curve } of curves) {
    for (let i = 0; i + 1 < curve.points.length; i += 2) {
      const [u, v] = [curve.points[i]!, curve.points[i + 1]!];
      xs.push(origin[0] + u * x[0] + v * y[0]!);
      ys.push(origin[1] + u * x[1] + v * y[1]!);
    }
  }
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(round);
}

const round = (n: number): number => Math.round(n * 1000) / 1000;
