// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-103 — a `grid` constraint can bind one end of an element (`docs/design/P5_step3_linear_member_design.md`
 * §3 b, D-20261219-02): the engine resolves `ctx.gridPoints` per bound end beside `ctx.gridPoint`, and the
 * D29 cache key digests it.
 *
 * Revert-verify: dropping `gridPoints` from `resolvedConstraints` in `cachekey.ts` turns the cache-key
 * case red (an end binding is invisible to `gridPointOf`, so nothing else in the key moves).
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { unzipSync, zipSync } from 'fflate';
import { InProcessTransport, KernelClient } from '@bunyan/kernel-client';
import { createMockKernelHost } from '@bunyan/kernel-mock';
import {
  CACHE_SCHEME,
  CORE_COMMANDS,
  CommandFailure,
  DocumentContext,
  cacheInputKeys,
  createRegistries,
  loadBnn,
  saveBnn,
} from '@bunyan/document';
import type { BimObjectType, BuildContext, Scene } from '@bunyan/document';
import { constrainedMemberType } from './fixtures/bim-types.js';

/** The last `BuildContext` each element was built with. */
const seen = new Map<string, BuildContext>();
const probeType: BimObjectType = {
  ...constrainedMemberType,
  id: 'test.gridProbe.v1',
  buildGeometry(ctx) {
    seen.set(ctx.element.id, ctx);
    return constrainedMemberType.buildGeometry!(ctx);
  },
};

describe('T-103 — an end-scoped grid binding', () => {
  let client: KernelClient;

  beforeAll(() => {
    client = new KernelClient(new InProcessTransport(createMockKernelHost()));
  });
  afterAll(() => {
    client.dispose();
  });

  /** Grids A (axis y, X=2000), B (axis y, X=8000), 1 (axis x, Y=5000), and one probe element `E`. */
  const newDoc = async (): Promise<{ doc: DocumentContext; id: string }> => {
    const registries = createRegistries();
    registries.types.register(probeType);
    for (const command of CORE_COMMANDS) registries.commands.register(command);
    const doc = new DocumentContext({ registries, geometry: client });
    await doc.execute('core.createGrid', { id: 'A', name: 'A', axis: 'y', offset: 2000 });
    await doc.execute('core.createGrid', { id: 'B', name: 'B', axis: 'y', offset: 8000 });
    await doc.execute('core.createGrid', { id: '1', name: '1', axis: 'x', offset: 5000 });
    const created = await doc.execute('core.createElement', {
      typeId: probeType.id,
      params: { width: 200, depth: 200, height: 3000 },
    });
    return { doc, id: created.changes[0]!.id };
  };

  const bind = (doc: DocumentContext, element: string, target: string, end?: string) =>
    doc.execute('core.createConstraint', {
      element,
      kind: 'grid',
      target,
      ...(end === undefined ? {} : { end }),
    });

  const failureOf = async (p: Promise<unknown>): Promise<CommandFailure> => {
    const error = await p.then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(CommandFailure);
    return error as CommandFailure;
  };

  it('resolves each bound end to its grid intersection, and leaves gridPoint unset', async () => {
    const { doc, id } = await newDoc();
    await bind(doc, id, 'A', 'start');
    await bind(doc, id, '1', 'start');
    await bind(doc, id, 'B', 'end');
    await bind(doc, id, '1', 'end');

    const ctx = seen.get(id)!;
    expect(ctx.gridPoints).toEqual({ start: [2000, 5000], end: [8000, 5000] });
    expect(ctx.gridPoint).toBeUndefined();

    await doc.execute('core.updateGrid', { id: 'B', offset: 9000 });
    expect(seen.get(id)!.gridPoints).toEqual({ start: [2000, 5000], end: [9000, 5000] });
  });

  it('a whole-element binding resolves as before and carries no gridPoints', async () => {
    const { doc, id } = await newDoc();
    await bind(doc, id, 'A');
    await bind(doc, id, '1');
    const ctx = seen.get(id)!;
    expect(ctx.gridPoint).toEqual([2000, 5000]);
    expect('gridPoints' in ctx).toBe(false);
  });

  it('adding or deleting an end-scoped binding changes the element D29 key, under a bumped scheme', async () => {
    expect(CACHE_SCHEME).not.toBe('bnnc1');
    const { doc, id } = await newDoc();
    const before = cacheInputKeys(doc.scene).get(id);
    const added = await bind(doc, id, 'A', 'start');
    const withEnd = cacheInputKeys(doc.scene).get(id);
    expect(withEnd).not.toBe(before);

    await doc.execute('core.deleteConstraint', { id: added.changes[0]!.id });
    const after = cacheInputKeys(doc.scene).get(id);
    expect(after).not.toBe(withEnd);
    expect(after).toBe(before);
  });

  it('createConstraint refuses end on a non-grid constraint and an end other than start or end', async () => {
    const { doc, id } = await newDoc();
    await doc.execute('core.createContainer', {
      id: 'L0',
      kind: 'level',
      name: 'L0',
      elevation: 0,
    });
    const onLevel = await failureOf(
      doc.execute('core.createConstraint', {
        element: id,
        kind: 'base',
        target: 'L0',
        end: 'start',
      }),
    );
    expect(onLevel.code).toBe('INVALID_ARGS');
    expect(onLevel.message).toMatch(/grid/);

    const badEnd = await failureOf(bind(doc, id, 'A', 'middle'));
    expect(badEnd.code).toBe('INVALID_ARGS');
    expect(Object.keys(doc.scene.constraints)).toHaveLength(0);
  });

  // B-20261223-01: `loadBnn` does not validate `end`, so a sent `.bnn` reaches `gridPointsOf` with any string.
  it.each(['middle', '__proto__'])(
    'a loaded scene carrying end %j neither throws nor writes onto Object.prototype',
    async (end) => {
      const { doc, id } = await newDoc();
      await bind(doc, id, 'A', 'start');
      const files = unzipSync(saveBnn(doc.scene, { kernelBuildId: 'test' }));
      const scene = JSON.parse(new TextDecoder().decode(files['scene.json'])) as Scene;
      for (const c of Object.values(scene.constraints)) (c as { end?: string }).end = end;
      files['scene.json'] = new TextEncoder().encode(JSON.stringify(scene));
      const loaded = loadBnn(zipSync(files)).scene;

      expect(() => cacheInputKeys(loaded)).not.toThrow();
      const registries = createRegistries();
      registries.types.register(probeType);
      const reopened = new DocumentContext({ registries, geometry: client, scene: loaded });
      await reopened.rebuildAll();
      expect(Object.prototype).not.toHaveProperty('x');
      expect(Object.prototype).not.toHaveProperty('y');
      expect(reopened.unbuildable()).toEqual([]);
      expect('gridPoints' in seen.get(id)!).toBe(false);
    },
  );
});
