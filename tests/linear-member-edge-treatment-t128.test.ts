// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-128 — a column or beam carries a fillet or chamfer on an edge named by its SubShapeRef
 * (M-bunyan-15; spec §5.2, §4.5, §6.4; D24), set through core.setParams, against the real OCCT kernel.
 *
 * Revert-verify: without `edgeTreatments` on core.linearMember's schema every setParams here is
 * refused as INVALID_ARGS, and with the param accepted but not applied the face counts do not rise.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KernelHost } from '@bunyan/kernel-core';
import { InProcessTransport, KernelClient } from '@bunyan/kernel-client';
import { createOcctKernel } from '@bunyan/kernel-occt';
import type { OcctKernel } from '@bunyan/kernel-occt';
import { CORE_COMMANDS, CommandFailure, DocumentContext, createRegistries } from '@bunyan/document';
import { decodeSubShapeRef } from '@bunyan/protocol';
import { linearMemberType } from '@bunyan/types';

/** The vertical edge between the swept faces of profile segments 0 and 1 (D26). */
const VERTICAL_EDGE = /\/edge\/lateral\.0\|lateral\.1#0$/;

describe('T-128 — a fillet or chamfer on a linear member edge', () => {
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
      id: 'concrete',
      name: 'C30/37',
      category: 'concrete',
      density: 2400,
    });
    await doc.execute('core.createSection', {
      id: 'RECT-300x300',
      name: 'RECT-300x300',
      shape: 'rectangle',
      dimensions: { width: 300, depth: 300 },
    });
    await doc.execute('core.createStyle', {
      id: 'RECT-300x300',
      name: 'RECT-300x300',
      typeId: 'core.linearMember',
      sectionId: 'RECT-300x300',
      params: { materialId: 'concrete' },
    });
    await doc.execute('core.createContainer', {
      id: 'L00',
      kind: 'level',
      name: 'L00',
      elevation: 0,
    });
    return doc;
  };

  const column = async (doc: DocumentContext): Promise<string> =>
    (
      await doc.execute('core.createElement', {
        typeId: 'core.linearMember',
        styleId: 'RECT-300x300',
        containerId: 'L00',
        baseLevel: 'L00',
        params: { role: 'column', at: [10000, 10000], height: 3000 },
      })
    ).changes[0]!.id;

  const beam = async (doc: DocumentContext): Promise<string> =>
    (
      await doc.execute('core.createElement', {
        typeId: 'core.linearMember',
        styleId: 'RECT-300x300',
        containerId: 'L00',
        ifcClass: 'IfcBeam',
        params: { role: 'beam', start: [0, 0], end: [6000, 0], zOffset: 3000 },
      })
    ).changes[0]!.id;

  const part = (doc: DocumentContext, id: string) => {
    const parts = doc.partsOf(id)!;
    expect(parts).toHaveLength(1);
    return parts[0]!;
  };
  const faces = async (doc: DocumentContext, id: string): Promise<number> =>
    (await client.request('measure', { handle: part(doc, id).handle })).counts.faces;
  const stateOf = (doc: DocumentContext, id: string): string | undefined =>
    doc.modelElements().find((e) => e.id === id)?.state;
  /** The faces a treatment minted — named from the edge it rounded (D1 DERIVE). */
  const treatmentFaces = (doc: DocumentContext, id: string): string[] =>
    part(doc, id).refs.filter((r) => {
      const ref = decodeSubShapeRef(r);
      return ref?.kind === 'face' && ref.nodeId.startsWith(`${part(doc, id).nodeId}~`);
    });

  it('a 20 mm fillet on a column edge and a 20 mm chamfer on a beam edge rebuild valid with one more face', async () => {
    const doc = await newDoc();
    const col = await column(doc);
    const edge = part(doc, col).refs.find((r) => VERTICAL_EDGE.test(r))!;
    expect(edge).toBe(`${col}.structure/edge/lateral.0|lateral.1#0`);
    const before = await faces(doc, col);

    await doc.execute('core.setParams', {
      elementId: col,
      params: { edgeTreatments: [{ edge, op: 'fillet', size: 20 }] },
    });
    expect(stateOf(doc, col)).toBe('valid');
    expect(await faces(doc, col)).toBe(before + 1);
    expect(part(doc, col).refs).not.toContain(edge);
    const [round] = treatmentFaces(doc, col);
    expect(decodeSubShapeRef(round!)?.role).toContain('lateral.0|lateral.1');
    // The rounded face is a painted surface of the member (D72).
    expect(part(doc, col).exposedRefs).toContain(round);

    const bm = await beam(doc);
    const beamEdge = part(doc, bm).refs.find((r) => VERTICAL_EDGE.test(r))!;
    const beamBefore = await faces(doc, bm);
    await doc.execute('core.setParams', {
      elementId: bm,
      params: { edgeTreatments: [{ edge: beamEdge, op: 'chamfer', size: 20 }] },
    });
    expect(stateOf(doc, bm)).toBe('valid');
    expect(await faces(doc, bm)).toBe(beamBefore + 1);
    expect(part(doc, bm).refs).not.toContain(beamEdge);
    // A 20 mm chamfer takes a 20 × 20 / 2 triangle off the 6 m beam's 300 × 300 section.
    const { volume } = await client.request('measure', { handle: part(doc, bm).handle });
    expect(volume).toBeCloseTo((300 * 300 - 200) * 6000, 0);
  }, 180000);

  it('a resize keeps the stored edge token, which still resolves, and the body stays filleted on it', async () => {
    const doc = await newDoc();
    const col = await column(doc);
    const edge = part(doc, col).refs.find((r) => VERTICAL_EDGE.test(r))!;
    await doc.execute('core.setParams', {
      elementId: col,
      params: { edgeTreatments: [{ edge, op: 'fillet', size: 20 }] },
    });
    const round = treatmentFaces(doc, col);
    expect(round).toHaveLength(1);

    await doc.execute('core.setParams', { elementId: col, params: { height: 4000 } });
    await doc.execute('core.updateSection', {
      id: 'RECT-300x300',
      dimensions: { width: 400, depth: 500 },
    });

    expect(doc.scene.elements[col]!.params['edgeTreatments']).toEqual([
      { edge, op: 'fillet', size: 20 },
    ]);
    expect(stateOf(doc, col)).toBe('valid');
    const { bounds } = await client.request('bounds', { handle: part(doc, col).handle });
    expect(bounds.max.map((n) => Math.round(n))).toEqual([10200, 10250, 4000]);
    // The same face, derived from the same edge, is on the resized body: a quarter cylinder r 20 × 4 m.
    expect(treatmentFaces(doc, col)).toEqual(round);
    const { area } = await client.request('measure', {
      handle: part(doc, col).handle,
      ref: round[0]!,
    });
    expect(area).toBeCloseTo((Math.PI / 2) * 20 * 4000, 0);
  }, 180000);

  it('a fillet larger than the edge allows is refused with FILLET_RADIUS_TOO_LARGE, keeping last-good, undo and handles', async () => {
    const doc = await newDoc();
    const col = await column(doc);
    const edge = part(doc, col).refs.find((r) => VERTICAL_EDGE.test(r))!;
    await doc.execute('core.setParams', {
      elementId: col,
      params: { edgeTreatments: [{ edge, op: 'fillet', size: 20 }] },
    });
    const goodHandle = part(doc, col).handle;
    const goodParams = doc.scene.elements[col]!.params;
    const live = kernel.wasmLiveHandles();
    const feed = doc.changeFeed().length;

    const error = await doc
      .execute('core.setParams', {
        elementId: col,
        params: { edgeTreatments: [{ edge, op: 'fillet', size: 5000 }] },
      })
      .then(
        () => undefined,
        (e: unknown) => e,
      );
    expect(error).toBeInstanceOf(CommandFailure);
    expect((error as CommandFailure).code).toBe('GEOMETRY_FAILED');
    expect((error as CommandFailure).message).toContain('FILLET_RADIUS_TOO_LARGE');

    expect(doc.scene.elements[col]!.params).toEqual(goodParams);
    expect(part(doc, col).handle).toBe(goodHandle);
    expect(kernel.wasmLiveHandles()).toBe(live);
    expect(doc.changeFeed()).toHaveLength(feed);

    // The undo history is intact: its top is still the 20 mm fillet, and undoing it removes it.
    const undone = await doc.undo();
    expect(undone?.command).toBe('core.setParams');
    expect(doc.scene.elements[col]!.params['edgeTreatments']).toBeUndefined();
    expect(treatmentFaces(doc, col)).toEqual([]);
  }, 180000);

  it('projectView of a plan and an elevation through a filleted column returns its cut curves with refs, the fillet arc among them', async () => {
    const doc = await newDoc();
    const col = await column(doc);
    const edge = part(doc, col).refs.find((r) => VERTICAL_EDGE.test(r))!;
    await doc.execute('core.setParams', {
      elementId: col,
      params: { edgeTreatments: [{ edge, op: 'fillet', size: 20 }] },
    });
    const [round] = treatmentFaces(doc, col);
    const token = (c: {
      ref?: { nodeId: string; kind: string; role: string; occurrence: number };
    }) =>
      c.ref === undefined
        ? undefined
        : `${c.ref.nodeId}/${c.ref.kind}/${c.ref.role}#${String(c.ref.occurrence)}`;

    const planId = (
      await doc.execute('core.createView', {
        kind: 'plan',
        name: 'Plan',
        scale: 100,
        levelId: 'L00',
        cutHeight: 1200,
      })
    ).changes[0]!.id;
    const plan = await doc.projectView(doc.scene.views![planId]!);
    expect(plan.unprojected).toEqual([]);
    const planCurves = plan.curves.filter((c) => c.elementId === col).map((c) => c.curve);
    // Four straight sides and the arc, every one owned by a face this column carries.
    expect(planCurves).toHaveLength(5);
    for (const c of planCurves) expect(part(doc, col).refs).toContain(token(c));
    const arc = planCurves.find((c) => token(c) === round)!;
    expect(arc).toBeDefined();
    expect(arc.points.length).toBeGreaterThan(4);
    expect(collinear(arc.points)).toBe(false);

    // The elevation plane passes through the rounded corner, 10 mm in from the column's y-min face.
    const elevationId = (
      await doc.execute('core.createView', {
        kind: 'elevation',
        name: 'South',
        scale: 100,
        direction: [0, 1, 0],
        origin: [0, 9860, 0],
      })
    ).changes[0]!.id;
    const elevation = await doc.projectView(doc.scene.views![elevationId]!);
    expect(elevation.unprojected).toEqual([]);
    const elevationCurves = elevation.curves.filter((c) => c.elementId === col).map((c) => c.curve);
    expect(elevationCurves.length).toBeGreaterThan(0);
    for (const c of elevationCurves) expect(part(doc, col).refs).toContain(token(c));
    expect(elevationCurves.map(token)).toContain(round);
  }, 180000);
});

/** Whether a flat [x0, y0, x1, y1, …] polyline lies on one line, to 1e-6 mm. */
function collinear(p: readonly number[]): boolean {
  const [x0, y0, x1, y1] = [p[0]!, p[1]!, p.at(-2)!, p.at(-1)!];
  for (let i = 2; i < p.length - 2; i += 2) {
    const cross = (x1 - x0) * (p[i + 1]! - y0) - (y1 - y0) * (p[i]! - x0);
    if (Math.abs(cross) > 1e-6 * Math.hypot(x1 - x0, y1 - y0)) return false;
  }
  return true;
}
