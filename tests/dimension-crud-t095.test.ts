// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-095 — a linear `Dimension` is authored through `execute` into `scene.annotations` and undone like any
 * other edit (`P5_step5A_documentation_anchoring_design.md` §6–§7, D58, D79, D85, D97, D51).
 *
 * The stored definition carries anchors and never a value (rule 17); creating or deleting one rebuilds
 * nothing. Real OCCT, because the anchors are real `SubShapeRef` tokens off a built wall.
 */

import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KernelHost } from '@bunyan/kernel-core';
import { InProcessTransport, KernelClient } from '@bunyan/kernel-client';
import { createOcctKernel } from '@bunyan/kernel-occt';
import type { OcctKernel } from '@bunyan/kernel-occt';
import {
  CORE_COMMANDS,
  CommandFailure,
  DocumentContext,
  createRegistries,
  emptyScene,
  loadBnn,
  saveBnn,
} from '@bunyan/document';
import type { Dimension, Scene } from '@bunyan/document';
import { FIXTURE_TYPES } from './fixtures/bim-types.js';

const KERNEL_BUILD = 'occt-7.9.3-test';

const LAYERS = [
  { name: 'finish.interior', materialId: 'plaster-15', thickness: 15, discipline: 'architectural' },
  { name: 'structure', materialId: 'blockwork-200', thickness: 200, discipline: 'structural' },
] as const;

const failureOf = async (call: Promise<unknown>): Promise<CommandFailure> => {
  const error: unknown = await call.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(CommandFailure);
  return error as CommandFailure;
};

describe('T-095 — core.createDimension / core.deleteDimension write scene.annotations', () => {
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

  /** A two-layer wall and a plan view on its level — the smallest document a dimension can live in. */
  async function house() {
    const registries = createRegistries();
    for (const type of FIXTURE_TYPES) registries.types.register(type);
    for (const command of CORE_COMMANDS) registries.commands.register(command);
    const doc = new DocumentContext({ registries, geometry: client });
    for (const [id, name, category, density] of [
      ['plaster-15', 'Plaster', 'finish', 1200],
      ['blockwork-200', 'Blockwork', 'masonry', 2000],
    ] as const) {
      await doc.execute('core.createMaterial', { id, name, category, density });
    }
    await doc.execute('core.createStyle', {
      id: 'EXT',
      name: 'EXT',
      typeId: 'core.wall.v1',
      layers: LAYERS.map((l) => ({ ...l })),
    });
    await doc.execute('core.createContainer', {
      id: 'L0',
      kind: 'level',
      name: 'L0',
      elevation: 0,
    });
    const wallId = (
      await doc.execute('core.createElement', {
        typeId: 'core.wall.v1',
        styleId: 'EXT',
        containerId: 'L0',
        params: { length: 4000, height: 2500 },
      })
    ).changes[0]!.id;
    const viewId = (
      await doc.execute('core.createView', {
        kind: 'plan',
        name: 'L0 plan',
        scale: 100,
        levelId: 'L0',
      })
    ).changes[0]!.id;
    const faceOf = (part: string): string =>
      doc
        .partsOf(wallId)!
        .find((p) => p.name === part)!
        .refs.find((r) => r.includes('/face/'))!;
    const anchors = [
      { kind: 'ref', elementId: wallId, token: faceOf('finish.interior') },
      { kind: 'ref', elementId: wallId, token: faceOf('structure') },
    ];
    return { doc, wallId, viewId, anchors };
  }

  it('creates the stored definition with no value, and undo/redo remove and restore it', async () => {
    const { doc, viewId, anchors } = await house();
    expect(doc.scene.annotations).toBeUndefined();

    const edit = await doc.execute('core.createDimension', {
      dimensionKind: 'linear',
      viewId,
      anchors,
    });
    expect(edit.changes).toHaveLength(1);
    expect(edit.changes[0]!.collection).toBe('annotations');
    const id = edit.changes[0]!.id;
    const stored = doc.scene.annotations![id] as Dimension;
    expect(stored).toEqual({ id, kind: 'dimension', dimensionKind: 'linear', viewId, anchors });
    expect(Object.keys(stored)).not.toContain('value');

    await doc.undo();
    expect(doc.scene.annotations?.[id]).toBeUndefined();
    await doc.redo();
    expect(doc.scene.annotations?.[id]).toEqual(stored);
  }, 180000);

  it('deleteDimension removes it and undo restores it', async () => {
    const { doc, viewId, anchors } = await house();
    const id = (
      await doc.execute('core.createDimension', { dimensionKind: 'linear', viewId, anchors })
    ).changes[0]!.id;
    const stored = doc.scene.annotations![id];

    await doc.execute('core.deleteDimension', { id });
    expect(doc.scene.annotations?.[id]).toBeUndefined();
    await doc.undo();
    expect(doc.scene.annotations?.[id]).toEqual(stored);
  }, 180000);

  it('refuses each malformed dimension with a validation failure and leaves the scene unchanged', async () => {
    const { doc, wallId, viewId, anchors } = await house();
    const cases: Record<string, Record<string, unknown>> = {
      'one anchor': { dimensionKind: 'linear', viewId, anchors: [anchors[0]] },
      'a point anchor (D97)': {
        dimensionKind: 'linear',
        viewId,
        anchors: [anchors[0], { kind: 'point', at: [0, 0] }],
      },
      'an unknown element': {
        dimensionKind: 'linear',
        viewId,
        anchors: [anchors[0], { ...anchors[1], elementId: 'wall-NOPE' }],
      },
      'an unknown dimensionKind': { dimensionKind: 'diagonal', viewId, anchors },
      'an unknown view': { dimensionKind: 'linear', viewId: 'view-NOPE', anchors },
    };
    expect(doc.scene.elements[wallId]).toBeDefined();
    const before = doc.scene;
    for (const [name, args] of Object.entries(cases)) {
      const failure = await failureOf(doc.execute('core.createDimension', args as never));
      expect(failure.code, name).toBe('INVALID_ARGS');
      expect(doc.scene, name).toBe(before);
    }
  }, 180000);

  it('a document with no dimension has no annotations key and saves byte-identical to main', () => {
    // Hand-built so its ids are fixed; the hash was measured on main 4267590 before this change.
    const scene: Scene = {
      ...emptyScene(),
      containers: { L0: { id: 'L0', kind: 'level', name: 'L0', elevation: 0 } },
    };
    const bytes = saveBnn(scene, { kernelBuildId: KERNEL_BUILD });
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(NO_DIMENSION_SHA256);
    expect(loadBnn(bytes).scene.annotations).toBeUndefined();
  });

  it('a .bnn with "annotations": null is refused naming annotations', () => {
    const hostile = { ...emptyScene(), annotations: null } as unknown as Scene;
    expect(() => loadBnn(saveBnn(hostile, { kernelBuildId: KERNEL_BUILD }))).toThrow(
      /"annotations" must be an object/,
    );
  });

  it('a .bnn with one authored dimension saves and reloads unchanged', async () => {
    const { doc, viewId, anchors } = await house();
    await doc.execute('core.createDimension', { dimensionKind: 'linear', viewId, anchors });
    const bytes = saveBnn(doc.scene, { kernelBuildId: KERNEL_BUILD });
    const loaded = loadBnn(bytes).scene;
    expect(loaded.annotations).toEqual(doc.scene.annotations);
    expect(saveBnn(loaded, { kernelBuildId: KERNEL_BUILD })).toEqual(bytes);
  }, 180000);

  describe('D51 — a layer rename may not silently break a dimension anchored to its face', () => {
    const renamed = LAYERS.map((l) =>
      l.name === 'finish.interior' ? { ...l, name: 'lining' } : { ...l },
    );

    const dimensioned = async () => {
      const h = await house();
      const id = (
        await h.doc.execute('core.createDimension', {
          dimensionKind: 'linear',
          viewId: h.viewId,
          anchors: h.anchors,
        })
      ).changes[0]!.id;
      return { ...h, id };
    };

    it('is refused naming the dimension', async () => {
      const { doc, id } = await dimensioned();
      const before = doc.scene;
      const failure = await failureOf(
        doc.execute('core.updateStyle', { styleId: 'EXT', layers: renamed }),
      );
      expect(failure.code).toBe('REFUSED');
      expect(failure.details.join(' ')).toContain(`dimension "${id}"`);
      expect(doc.scene).toBe(before);
    }, 180000);

    it('retargetMap rewrites the anchor token to the new layer', async () => {
      const { doc, wallId, id, anchors } = await dimensioned();
      await doc.execute('core.updateStyle', {
        styleId: 'EXT',
        layers: renamed,
        retargetMap: { 'finish.interior': 'lining' },
      });
      const dim = doc.scene.annotations![id] as Dimension;
      const tokens = dim.anchors.map((a) => (a.kind === 'element' ? '' : a.token));
      expect(tokens[0]).toBe(
        anchors[0]!.token.replace(`${wallId}.finish.interior/`, `${wallId}.lining/`),
      );
      expect(tokens[1]).toBe(anchors[1]!.token);
      // The rewritten token names a face the rebuilt wall really has.
      expect(doc.partsOf(wallId)!.flatMap((p) => p.refs)).toContain(tokens[0]);
    }, 180000);

    it('acknowledge proceeds and leaves the anchor as it was', async () => {
      const { doc, id } = await dimensioned();
      const stored = doc.scene.annotations![id];
      await doc.execute('core.updateStyle', { styleId: 'EXT', layers: renamed, acknowledge: true });
      expect(doc.scene.annotations![id]).toEqual(stored);
    }, 180000);
  });

  describe('D51 — deleting a view may not silently orphan a dimension drawn in it', () => {
    const dimensioned = async () => {
      const h = await house();
      const id = (
        await h.doc.execute('core.createDimension', {
          dimensionKind: 'linear',
          viewId: h.viewId,
          anchors: h.anchors,
        })
      ).changes[0]!.id;
      return { ...h, id };
    };

    it('is refused naming the dimension', async () => {
      const { doc, viewId, id } = await dimensioned();
      const before = doc.scene;
      const failure = await failureOf(doc.execute('core.deleteView', { id: viewId }));
      expect(failure.code).toBe('REFUSED');
      expect(failure.details.join(' ')).toContain(`dimension "${id}"`);
      expect(doc.scene).toBe(before);
    }, 180000);

    it('retargetMap moves the dimension to another view', async () => {
      const { doc, viewId, id } = await dimensioned();
      const other = (
        await doc.execute('core.createView', {
          kind: 'plan',
          name: 'L0 plan 2',
          scale: 50,
          levelId: 'L0',
        })
      ).changes[0]!.id;
      await doc.execute('core.deleteView', { id: viewId, retargetMap: { [viewId]: other } });
      expect((doc.scene.annotations![id] as Dimension).viewId).toBe(other);
    }, 180000);

    it('acknowledge deletes the view and leaves the dimension as it was', async () => {
      const { doc, viewId, id } = await dimensioned();
      const stored = doc.scene.annotations![id];
      await doc.execute('core.deleteView', { id: viewId, acknowledge: true });
      expect(doc.scene.views?.[viewId]).toBeUndefined();
      expect(doc.scene.annotations![id]).toEqual(stored);
    }, 180000);
  });
});

const NO_DIMENSION_SHA256 = 'd84847bc5a158b0b38011743d83116727281ca847a67adcf2e66d729e6dde49c';
