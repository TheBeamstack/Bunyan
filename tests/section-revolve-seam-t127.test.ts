// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-127 (disc:18) — a section through a full revolve's SEAM attributes every curve.
 *
 * A 360° revolve's seam is the authored profile edge, lying in the profile's plane. A cut on that plane
 * returns the seam itself as a section edge, and OCCT's `Generated(face)` reports no face for it: at
 * main 2 of K2's 5 curves came back with no `ref`, and `projectView` (which buckets curves by ref)
 * dropped them — the elevation drew half the solid. Real OCCT; the fixture is T-122's K2.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KernelHost } from '@bunyan/kernel-core';
import { InProcessTransport, KernelClient } from '@bunyan/kernel-client';
import { createOcctKernel } from '@bunyan/kernel-occt';
import type { OcctKernel } from '@bunyan/kernel-occt';
import { CORE_COMMANDS, DocumentContext, createRegistries } from '@bunyan/document';
import type { BimObjectType, BuildContext, BuiltPart } from '@bunyan/document';
import type { Profile, RevolvePayload } from '@bunyan/protocol';

const R = 1500;
const VIA = R * Math.SQRT1_2;

/** K2's meridian in the y = 0 plane: base, side, a quarter arc up to the axis, back down the axis. */
const K2: Profile = {
  plane: { origin: [0, 0, 0], normal: [0, -1, 0], xAxis: [1, 0, 0] },
  start: [0, 0],
  segments: [
    { kind: 'line', to: [R, 0] },
    { kind: 'line', to: [R, 2000] },
    { kind: 'arc', via: [VIA, 2000 + VIA], to: [0, 3500] },
    { kind: 'line', to: [0, 0] },
  ],
};

const revolveK2 = (nodeId: string): RevolvePayload => ({
  nodeId,
  profile: K2,
  axis: { origin: [0, 0, 0], direction: [0, 0, 1] },
  angle: 360,
});

/** One part, K2 — the GenericSolid's revolve as a type, without depending on T-122's interpreter. */
const k2Type: BimObjectType = {
  id: 'test.k2',
  version: 1,
  label: 'K2 revolve',
  parameterSchema: {},
  defaultClassification: { ifcClass: 'IfcBuildingElementProxy', loadBearing: false },
  buildGeometry: async (ctx: BuildContext): Promise<readonly BuiltPart[]> => {
    const nodeId = ctx.nodeId('body');
    const solid = await ctx.geometry.request('revolve', revolveK2(nodeId));
    return [
      {
        name: 'body',
        materialId: 'concrete',
        discipline: ctx.defaultDiscipline,
        nodeId,
        handle: solid.handle,
        refs: solid.refs,
      },
    ];
  },
};

/** The seam plane: through the axis, normal to the profile plane. */
const SEAM_PLANE = { origin: [0, 0, 0], normal: [0, 1, 0], xAxis: [1, 0, 0] } as const;

describe('T-127 — a cut on a full revolve’s seam plane attributes every curve', () => {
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

  it('sectionCut returns 5 of 5 curves with a ref, each a face of the solid', async () => {
    const solid = await client.request('revolve', revolveK2('k2'));
    const { curves } = await client.request('sectionCut', {
      handles: [solid.handle],
      plane: SEAM_PLANE,
      mode: 'cut',
    });

    expect(curves).toHaveLength(5);
    const refs = curves.map((c) =>
      c.ref === undefined
        ? undefined
        : `${c.ref.nodeId}/${c.ref.kind}/${c.ref.role}#${String(c.ref.occurrence)}`,
    );
    expect(refs.filter((r) => r !== undefined)).toHaveLength(5);
    for (const ref of refs) expect(solid.refs).toContain(ref);

    // The two seam curves (x = +R side, +x half of the arc) belong to the faces they bound.
    const onSeam = (role: string) =>
      curves.filter((c) => c.ref?.role === role && c.points.every((v, i) => i % 2 === 1 || v > -1));
    expect(onSeam('lateral.1').length, 'the side on the seam').toBe(1);
    expect(onSeam('lateral.2').length, 'the arc on the seam').toBe(1);
  });

  it('every curve of an off-seam cut is still attributed (normal [1, 0, 0])', async () => {
    const solid = await client.request('revolve', revolveK2('k2-off'));
    const { curves } = await client.request('sectionCut', {
      handles: [solid.handle],
      plane: { origin: [0, 0, 0], normal: [1, 0, 0], xAxis: [0, 1, 0] },
      mode: 'cut',
    });
    expect(curves).toHaveLength(5);
    expect(curves.filter((c) => c.ref !== undefined)).toHaveLength(5);
  });

  it('projectView of the seam-plane elevation keeps all 5 curves', async () => {
    const registries = createRegistries();
    registries.types.register(k2Type);
    for (const command of CORE_COMMANDS) registries.commands.register(command);
    const doc = new DocumentContext({ registries, geometry: client });
    await doc.execute('core.createMaterial', {
      id: 'concrete',
      name: 'C25/30',
      category: 'concrete',
      density: 2400,
    });
    await doc.execute('core.createElement', { typeId: 'test.k2', params: {} });
    const viewId = (
      await doc.execute('core.createView', {
        kind: 'elevation',
        name: 'Seam',
        scale: 100,
        direction: [0, 1, 0],
        origin: [0, 0, 0],
      })
    ).changes[0]!.id;

    const result = await doc.projectView(doc.scene.views![viewId]!);
    expect(result.unprojected).toEqual([]);
    expect(result.curves).toHaveLength(5);
  });
});
