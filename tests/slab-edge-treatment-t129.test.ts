// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-129 — a slab carries a fillet or chamfer on an edge named by its SubShapeRef (M-bunyan-15; spec
 * §5.2, §4.5, §6.4; `docs/design/P5_step3_slab_design.md` §1), set through core.setParams, against the
 * real OCCT kernel.
 *
 * Revert-verify: without `edgeTreatments` on core.slab's schema every setParams here is refused as
 * INVALID_ARGS; without the boundary-renumbering guard in core.setParams the vertex insertion is accepted
 * and the chamfer moves to the new segment; without buildLayers discarding the layers already built when
 * a later one refuses, the refused chamfer leaks the structure layer's solid (11 live handles, not 10).
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KernelHost } from '@bunyan/kernel-core';
import { InProcessTransport, KernelClient } from '@bunyan/kernel-client';
import { createOcctKernel } from '@bunyan/kernel-occt';
import type { OcctKernel } from '@bunyan/kernel-occt';
import { CORE_COMMANDS, CommandFailure, DocumentContext, createRegistries } from '@bunyan/document';
import { decodeSubShapeRef } from '@bunyan/protocol';
import { slabType } from '@bunyan/types';

/** 10 × 8 m with its corner at (10000, 10000); segment 0 runs along y = 10000, segment 1 along x = 20000. */
const OUTLINE = [
  [10000, 10000],
  [20000, 10000],
  [20000, 18000],
  [10000, 18000],
];

/** A chamfer of setback d on a right-angled edge of length L is a d√2 × L strip. */
const strip = (d: number, length: number): number => d * Math.SQRT2 * length;

describe('T-129 — a fillet or chamfer on a slab edge', () => {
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
    registries.types.register(slabType);
    for (const command of CORE_COMMANDS) registries.commands.register(command);
    const doc = new DocumentContext({ registries, geometry: client });
    for (const [id, density] of [
      ['rc', 2400],
      ['tile', 2300],
    ] as const) {
      await doc.execute('core.createMaterial', { id, name: id, category: 'other', density });
    }
    await doc.execute('core.createStyle', {
      id: 'SLAB',
      name: 'SLAB',
      typeId: 'core.slab',
      layers: [
        { name: 'structure', materialId: 'rc', thickness: 250, discipline: 'structural' },
        { name: 'finish', materialId: 'tile', thickness: 30, discipline: 'architectural' },
      ],
    });
    await doc.execute('core.createContainer', {
      id: 'L00',
      kind: 'level',
      name: 'L00',
      elevation: 0,
    });
    return doc;
  };

  const slab = async (doc: DocumentContext): Promise<string> =>
    (
      await doc.execute('core.createElement', {
        typeId: 'core.slab',
        styleId: 'SLAB',
        containerId: 'L00',
        params: { boundary: OUTLINE },
      })
    ).changes[0]!.id;

  const layer = (doc: DocumentContext, id: string, name: string) =>
    doc.partsOf(id)!.find((p) => p.name === name)!;
  const faces = async (doc: DocumentContext, id: string, name: string): Promise<number> =>
    (await client.request('measure', { handle: layer(doc, id, name).handle })).counts.faces;
  const stateOf = (doc: DocumentContext, id: string): string | undefined =>
    doc.modelElements().find((e) => e.id === id)?.state;
  /** The top layer's edge between its top face and the face swept from segment k (D26). */
  const topEdge = (doc: DocumentContext, id: string, k: number): string =>
    layer(doc, id, 'finish').refs.find((r) => r.endsWith(`/edge/cap-end|lateral.${String(k)}#0`))!;
  /** The faces a treatment minted, named from the edge it cut (D1 DERIVE). */
  const treatmentFaces = (doc: DocumentContext, id: string, name: string): string[] => {
    const part = layer(doc, id, name);
    return part.refs.filter((r) => {
      const ref = decodeSubShapeRef(r);
      return ref?.kind === 'face' && ref.nodeId.startsWith(`${part.nodeId}~`);
    });
  };
  const area = async (doc: DocumentContext, id: string, ref: string): Promise<number> =>
    (await client.request('measure', { handle: layer(doc, id, 'finish').handle, ref })).area;

  it('a 20 mm chamfer on a named top edge rebuilds the top layer valid with one more face, the structure layer unchanged', async () => {
    const doc = await newDoc();
    const id = await slab(doc);
    const edge = topEdge(doc, id, 0);
    expect(edge).toBe(`${id}.finish/edge/cap-end|lateral.0#0`);
    const before = await faces(doc, id, 'finish');
    const structure = layer(doc, id, 'structure');
    const structureMeasure = await client.request('measure', { handle: structure.handle });

    await doc.execute('core.setParams', {
      elementId: id,
      params: { edgeTreatments: [{ edge, op: 'chamfer', size: 20 }] },
    });
    expect(stateOf(doc, id)).toBe('valid');
    expect(await faces(doc, id, 'finish')).toBe(before + 1);
    expect(layer(doc, id, 'finish').refs).not.toContain(edge);
    const [cut] = treatmentFaces(doc, id, 'finish');
    expect(decodeSubShapeRef(cut!)?.role).toContain('cap-end|lateral.0');
    expect(await area(doc, id, cut!)).toBeCloseTo(strip(20, 10000), 0);

    // The other layer is rebuilt to the same solid, under the same names, with no treatment node.
    expect(layer(doc, id, 'structure').refs).toEqual(structure.refs);
    expect(treatmentFaces(doc, id, 'structure')).toEqual([]);
    const after = await client.request('measure', { handle: layer(doc, id, 'structure').handle });
    expect(after.volume).toBeCloseTo(structureMeasure.volume, 3);
    expect(after.counts).toEqual(structureMeasure.counts);
  }, 180000);

  it('a fillet on a named edge of the lower layer applies to that layer alone', async () => {
    const doc = await newDoc();
    const id = await slab(doc);
    const edge = layer(doc, id, 'structure').refs.find((r) =>
      r.endsWith('/edge/cap-start|lateral.1#0'),
    )!;
    const finishRefs = layer(doc, id, 'finish').refs;
    await doc.execute('core.setParams', {
      elementId: id,
      params: { edgeTreatments: [{ edge, op: 'fillet', size: 20 }] },
    });
    expect(stateOf(doc, id)).toBe('valid');
    expect(treatmentFaces(doc, id, 'structure')).toHaveLength(1);
    expect(layer(doc, id, 'finish').refs).toEqual(finishRefs);
  }, 180000);

  it('moving a boundary vertex keeps the stored token on the same physical edge', async () => {
    const doc = await newDoc();
    const id = await slab(doc);
    const edge = topEdge(doc, id, 0);
    await doc.execute('core.setParams', {
      elementId: id,
      params: { edgeTreatments: [{ edge, op: 'chamfer', size: 20 }] },
    });
    const cut = treatmentFaces(doc, id, 'finish');

    // Vertex 1 moves 1 m along +x: segment 0 (y = 10000) grows to 11 m, segment 1 turns.
    const moved = [OUTLINE[0]!, [21000, 10000], OUTLINE[2]!, OUTLINE[3]!];
    await doc.execute('core.setParams', { elementId: id, params: { boundary: moved } });

    expect(stateOf(doc, id)).toBe('valid');
    expect(doc.scene.elements[id]!.params['edgeTreatments']).toEqual([
      { edge, op: 'chamfer', size: 20 },
    ]);
    expect(treatmentFaces(doc, id, 'finish')).toEqual(cut);
    // The strip runs the whole 11 m edge; segment 1's end is no longer square, so it is not exactly d√2 × L.
    const a = await area(doc, id, cut[0]!);
    expect(a).toBeGreaterThan(strip(20, 10990));
    expect(a).toBeLessThan(strip(20, 11010));
  }, 180000);

  it('inserting a boundary vertex before the edge is refused with EDGE_TREATMENT_RENUMBERED, and restating the treatment keeps it on that edge', async () => {
    const doc = await newDoc();
    const id = await slab(doc);
    const edge = topEdge(doc, id, 1);
    await doc.execute('core.setParams', {
      elementId: id,
      params: { edgeTreatments: [{ edge, op: 'chamfer', size: 20 }] },
    });
    const goodParams = doc.scene.elements[id]!.params;
    const goodHandle = layer(doc, id, 'finish').handle;
    const feed = doc.changeFeed().length;

    // A notch vertex between 0 and 1: the x = 20000 edge becomes segment 2, and lateral.1 names the new one.
    const inserted = [OUTLINE[0]!, [15000, 9000], ...OUTLINE.slice(1)];
    const error = await doc
      .execute('core.setParams', { elementId: id, params: { boundary: inserted } })
      .then(
        () => undefined,
        (e: unknown) => e,
      );
    expect(error).toBeInstanceOf(CommandFailure);
    expect((error as CommandFailure).code).toBe('REFUSED');
    expect((error as CommandFailure).message).toContain('EDGE_TREATMENT_RENUMBERED');
    expect(doc.scene.elements[id]!.params).toEqual(goodParams);
    expect(layer(doc, id, 'finish').handle).toBe(goodHandle);
    expect(doc.changeFeed()).toHaveLength(feed);

    // The same edit restating the treatment on the edge's new name chamfers the same physical edge.
    const renamed = `${id}.finish/edge/cap-end|lateral.2#0`;
    await doc.execute('core.setParams', {
      elementId: id,
      params: { boundary: inserted, edgeTreatments: [{ edge: renamed, op: 'chamfer', size: 20 }] },
    });
    expect(stateOf(doc, id)).toBe('valid');
    const [cut] = treatmentFaces(doc, id, 'finish');
    expect(decodeSubShapeRef(cut!)?.role).toContain('cap-end|lateral.2');
    // Segment 1 now meets it obliquely, so the strip is within a few mm of d√2 × 8 m, not exactly it.
    const a = await area(doc, id, cut!);
    expect(a).toBeGreaterThan(strip(20, 7990));
    expect(a).toBeLessThan(strip(20, 8010));
  }, 180000);

  it('a chamfer larger than the edge allows is refused with FILLET_RADIUS_TOO_LARGE, keeping last-good and undo', async () => {
    const doc = await newDoc();
    const id = await slab(doc);
    const edge = topEdge(doc, id, 0);
    await doc.execute('core.setParams', {
      elementId: id,
      params: { edgeTreatments: [{ edge, op: 'chamfer', size: 20 }] },
    });
    const goodParams = doc.scene.elements[id]!.params;
    const goodHandles = doc.partsOf(id)!.map((p) => p.handle);
    const live = kernel.wasmLiveHandles();
    const feed = doc.changeFeed().length;

    const error = await doc
      .execute('core.setParams', {
        elementId: id,
        params: { edgeTreatments: [{ edge, op: 'chamfer', size: 5000 }] },
      })
      .then(
        () => undefined,
        (e: unknown) => e,
      );
    expect(error).toBeInstanceOf(CommandFailure);
    expect((error as CommandFailure).code).toBe('GEOMETRY_FAILED');
    expect((error as CommandFailure).message).toContain('FILLET_RADIUS_TOO_LARGE');

    expect(doc.scene.elements[id]!.params).toEqual(goodParams);
    expect(doc.partsOf(id)!.map((p) => p.handle)).toEqual(goodHandles);
    expect(kernel.wasmLiveHandles()).toBe(live);
    expect(doc.changeFeed()).toHaveLength(feed);

    const undone = await doc.undo();
    expect(undone?.command).toBe('core.setParams');
    expect(doc.scene.elements[id]!.params['edgeTreatments']).toBeUndefined();
    expect(treatmentFaces(doc, id, 'finish')).toEqual([]);
  }, 180000);
});
