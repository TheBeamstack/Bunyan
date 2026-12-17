// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-096 — `DocumentContext.measureDimension` measures a linear Dimension between two parallel wall faces from
 * the live model (D58 row Ⓐ §1, §3): the definition is the input, the number is derived and never stored.
 * Real OCCT, headless.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KernelHost } from '@bunyan/kernel-core';
import { InProcessTransport, KernelClient } from '@bunyan/kernel-client';
import { createOcctKernel } from '@bunyan/kernel-occt';
import type { OcctKernel } from '@bunyan/kernel-occt';
import { CORE_COMMANDS, DocumentContext, createRegistries } from '@bunyan/document';
import type { Dimension, ModelAnchor } from '@bunyan/document';
import { wallType } from '@bunyan/types';

describe('T-096 — a linear Dimension measured from the live model', () => {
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

  const newDoc = (): DocumentContext => {
    const registries = createRegistries();
    registries.types.register(wallType);
    for (const command of CORE_COMMANDS) registries.commands.register(command);
    return new DocumentContext({ registries, geometry: client });
  };

  const wall = async (doc: DocumentContext, start: number[], end: number[]): Promise<string> =>
    (
      await doc.execute('core.createElement', {
        typeId: 'core.wall',
        params: { start, end, thickness: 200, height: 2400 },
      })
    ).changes[0]!.id;

  const anchor = (doc: DocumentContext, elementId: string, role: string): ModelAnchor => {
    const token = doc.partsOf(elementId)![0]!.refs.find((r) => r.includes(`/face/${role}#`))!;
    expect(token).toBeDefined();
    return { kind: 'ref', elementId, token };
  };

  const linear = (anchors: ModelAnchor[], dimensionKind: Dimension['dimensionKind'] = 'linear') =>
    ({ id: 'dim-1', kind: 'dimension', anchors, dimensionKind }) as const satisfies Dimension;

  /** Walls A at x=0 and B at x=3000, both running +y; A's lateral.1 is x=100, B's lateral.3 is x=2900. */
  const twoWalls = async (): Promise<{ doc: DocumentContext; a: string; b: string }> => {
    const doc = newDoc();
    const a = await wall(doc, [0, 0], [0, 3000]);
    const b = await wall(doc, [3000, 0], [3000, 3000]);
    return { doc, a, b };
  };

  it('measures 2800 between the inner faces, follows a wall move to 4800, and keeps both tokens', async () => {
    const { doc, a, b } = await twoWalls();
    const dim = linear([anchor(doc, a, 'lateral.1'), anchor(doc, b, 'lateral.3')]);

    const before = await doc.measureDimension(dim);
    if (!before.measured) throw new Error(before.reason);
    expect(before.value).toBeCloseTo(2800, 6);
    expect(before.a[0]).toBeCloseTo(100, 6);
    expect(before.b[0]).toBeCloseTo(2900, 6);

    await doc.execute('core.setParams', {
      elementId: b,
      params: { start: [5000, 0], end: [5000, 3000] },
    });

    const after = await doc.measureDimension(dim);
    if (!after.measured) throw new Error(after.reason);
    expect(after.value).toBeCloseTo(4800, 6);
    expect(after.b[0]).toBeCloseTo(4900, 6);
    // The anchors re-resolve byte-identically on the rebuilt wall (D1).
    expect(anchor(doc, a, 'lateral.1')).toEqual(dim.anchors[0]);
    expect(anchor(doc, b, 'lateral.3')).toEqual(dim.anchors[1]);
  });

  it('measures along the normal when the faces are offset along the wall', async () => {
    // The fixture above has both face origins at y=1500, so the point distance equals the normal one there.
    const doc = newDoc();
    const a = await wall(doc, [0, 0], [0, 3000]);
    const b = await wall(doc, [3000, 2000], [3000, 5000]);
    const result = await doc.measureDimension(
      linear([anchor(doc, a, 'lateral.1'), anchor(doc, b, 'lateral.3')]),
    );
    if (!result.measured) throw new Error(result.reason);
    expect(result.value).toBeCloseTo(2800, 6);
  });

  it('refuses non-parallel faces, never measuring a number', async () => {
    const { doc, a, b } = await twoWalls();
    const result = await doc.measureDimension(
      linear([anchor(doc, a, 'lateral.1'), anchor(doc, b, 'lateral.0')]),
    );
    expect(result.measured).toBe(false);
    expect(result).not.toHaveProperty('value');
  });

  it('refuses once an anchored wall is deleted, never 0 and never the previous value', async () => {
    const { doc, a, b } = await twoWalls();
    const dim = linear([anchor(doc, a, 'lateral.1'), anchor(doc, b, 'lateral.3')]);
    expect((await doc.measureDimension(dim)).measured).toBe(true);

    await doc.execute('core.deleteElement', { elementId: b });

    const result = await doc.measureDimension(dim);
    expect(result.measured).toBe(false);
    expect(result).not.toHaveProperty('value');
  });

  it('refuses a dimensionKind other than linear and an anchor other than ref', async () => {
    const { doc, a, b } = await twoWalls();
    const refs = [anchor(doc, a, 'lateral.1'), anchor(doc, b, 'lateral.3')];
    expect((await doc.measureDimension(linear(refs, 'angular'))).measured).toBe(false);
    expect((await doc.measureDimension(linear(refs, 'radial'))).measured).toBe(false);
    expect(
      (await doc.measureDimension(linear([refs[0]!, { kind: 'element', elementId: b }]))).measured,
    ).toBe(false);
  });

  it('writes no undoable edit and caches nothing', async () => {
    const { doc, a, b } = await twoWalls();
    const dim = linear([anchor(doc, a, 'lateral.1'), anchor(doc, b, 'lateral.3')]);
    const history = doc.history().length;
    const revision = doc.revision;
    const scene = JSON.stringify(doc.scene);

    await doc.measureDimension(dim);

    expect(doc.history()).toHaveLength(history);
    expect(doc.revision).toEqual(revision);
    expect(JSON.stringify(doc.scene)).toBe(scene);
  });
});
