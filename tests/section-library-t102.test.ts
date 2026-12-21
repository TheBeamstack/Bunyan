// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-102 — the shipped section library (`docs/design/P5_step3_linear_member_design.md` §0 M1, M2, §4
 * catalogue c): registered into `registries.sections`, copied into `scene.sections` by
 * `core.createSection`, so a file built on it needs no library; `core.createStyle` refuses an unknown
 * section and `core.createSection` validates `dimensions` per shape.
 *
 * Revert-verify: dropping the per-shape check in `core.createSection` turns the three refusals green
 * into accepted sections and the refusal test red.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KernelHost } from '@bunyan/kernel-core';
import { InProcessTransport, KernelClient } from '@bunyan/kernel-client';
import { createOcctKernel } from '@bunyan/kernel-occt';
import type { OcctKernel } from '@bunyan/kernel-occt';
import {
  CORE_COMMANDS,
  CommandFailure,
  DocumentContext,
  cacheInputKeys,
  createRegistries,
  loadBnn,
  saveBnn,
} from '@bunyan/document';
import type { Registries, Section } from '@bunyan/document';
import {
  SECTION_LIBRARY,
  curtainWallColumnType,
  curtainWallMullionType,
  curtainWallPanelType,
  curtainWallType,
  linearMemberType,
  openingType,
  slabOpeningType,
  slabType,
  wallType,
} from '@bunyan/types';

const SHIPPED_TYPES = [
  wallType,
  openingType,
  slabType,
  slabOpeningType,
  linearMemberType,
  curtainWallType,
  curtainWallColumnType,
  curtainWallPanelType,
  curtainWallMullionType,
];

const registriesWith = (library: boolean): Registries => {
  const registries = createRegistries();
  for (const type of SHIPPED_TYPES) registries.types.register(type);
  for (const command of CORE_COMMANDS) registries.commands.register(command);
  if (library) for (const section of SECTION_LIBRARY) registries.sections.register(section);
  return registries;
};

/** The args that copy a library entry into the document: the entry itself. */
const copyArgs = (section: Section): Record<string, unknown> => ({ ...section });

const failureOf = async (p: Promise<unknown>): Promise<CommandFailure> => {
  const error = await p.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(CommandFailure);
  return error as CommandFailure;
};

describe('T-102 — the shipped section library', () => {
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

  /** A beam on L01 swept from `sectionId`, its style and material authored; returns its id. */
  const authorBeam = async (doc: DocumentContext, sectionId: string): Promise<string> => {
    await doc.execute('core.createMaterial', {
      id: 'steel',
      name: 'S355',
      category: 'steel',
      density: 7850,
    });
    await doc.execute('core.createContainer', {
      id: 'L01',
      kind: 'level',
      name: 'L01',
      elevation: 3000,
    });
    await doc.execute('core.createStyle', {
      id: sectionId,
      name: sectionId,
      typeId: 'core.linearMember',
      sectionId,
      params: { materialId: 'steel' },
    });
    const edit = await doc.execute('core.createElement', {
      typeId: 'core.linearMember',
      styleId: sectionId,
      containerId: 'L01',
      ifcClass: 'IfcBeam',
      params: { role: 'beam', start: [0, 0], end: [6000, 0] },
    });
    return edit.changes[0]!.id;
  };

  const capArea = async (doc: DocumentContext, id: string): Promise<number> => {
    const part = doc.partsOf(id)!.at(0)!;
    const cap = part.refs.find((r) => r.includes(`${part.nodeId}/face/cap-start`))!;
    return (await client.request('measure', { handle: part.handle, ref: cap })).area;
  };

  it('registers at least four sections; IPE300 carries EN 10365 and its catalogue area (M1)', () => {
    const registries = registriesWith(true);
    expect(registries.sections.size).toBeGreaterThanOrEqual(4);
    const ipe = registries.sections.get('IPE300')!;
    expect(ipe.standard).toBe('EN 10365');
    expect(ipe.properties?.['area']).toBe(5381);
    expect(registries.sections.get('HEA200')?.standard).toBe('EN 10365');
    expect(registries.sections.list().map((s) => s.shape)).toEqual(
      expect.arrayContaining(['i-beam', 'rectangle', 'circle']),
    );
  });

  it('createSection copies a library entry into the scene; the reopened file builds with no library', async () => {
    const registries = registriesWith(true);
    const ipe = registries.sections.require('IPE300');
    const doc = new DocumentContext({ registries, geometry: client });
    await doc.execute('core.createSection', copyArgs(ipe));
    expect(doc.scene.sections['IPE300']).toEqual(ipe);
    const id = await authorBeam(doc, 'IPE300');
    expect(Math.abs((await capArea(doc, id)) - 5381) / 5381).toBeLessThan(0.005);

    const { scene } = loadBnn(saveBnn(doc.scene, { kernelBuildId: 'T-102' }));
    const bare = registriesWith(false);
    expect(bare.sections.size).toBe(0);
    const reopened = new DocumentContext({ registries: bare, geometry: client, scene });
    await reopened.rebuildAll();
    expect(reopened.partsOf(id)).toHaveLength(1);
    expect(Math.abs((await capArea(reopened, id)) - 5381) / 5381).toBeLessThan(0.005);
  }, 180000);

  it('createStyle refuses an unknown section as updateStyle does (M2); createSection checks dimensions per shape', async () => {
    const doc = new DocumentContext({ registries: registriesWith(true), geometry: client });
    const refused = await failureOf(
      doc.execute('core.createStyle', {
        id: 'S',
        name: 'S',
        typeId: 'core.linearMember',
        sectionId: 'nope',
        params: { materialId: 'steel' },
      }),
    );
    expect(refused.code).toBe('NOT_FOUND');
    await doc.execute(
      'core.createSection',
      copyArgs(SECTION_LIBRARY.find((s) => s.id === 'IPE300')!),
    );
    await doc.execute('core.createMaterial', {
      id: 'steel',
      name: 'S',
      category: 'steel',
      density: 7850,
    });
    await doc.execute('core.createStyle', {
      id: 'S',
      name: 'S',
      typeId: 'core.linearMember',
      sectionId: 'IPE300',
      params: { materialId: 'steel' },
    });
    expect(
      (await failureOf(doc.execute('core.updateStyle', { styleId: 'S', sectionId: 'nope' }))).code,
    ).toBe('NOT_FOUND');

    const bad: [string, string, Record<string, number>, RegExp][] = [
      ['I', 'i-beam', { h: 300, b: 150, tw: 7.1 }, /tf/],
      ['R', 'rectangle', { width: -300, depth: 600 }, /width/],
      ['C', 'circle', {}, /radius/],
    ];
    for (const [id, shape, dimensions, field] of bad) {
      const failure = await failureOf(
        doc.execute('core.createSection', { id, name: id, shape, dimensions }),
      );
      expect(failure.code, id).toBe('INVALID_ARGS');
      expect(failure.message, id).toMatch(field);
      expect(doc.scene.sections[id], id).toBeUndefined();
    }
  });

  it('the D29 cache key cannot tell a library copy from the same section authored by hand', async () => {
    const ipe = SECTION_LIBRARY.find((s) => s.id === 'IPE300')!;
    const doc = new DocumentContext({ registries: registriesWith(true), geometry: client });
    await doc.execute('core.createSection', copyArgs(ipe));
    await authorBeam(doc, 'IPE300');
    const byHand: Section = {
      id: 'IPE300',
      name: 'IPE 300',
      shape: 'i-beam',
      standard: 'EN 10365',
      dimensions: { h: 300, b: 150, tw: 7.1, tf: 10.7, r: 15 },
      properties: { area: 5381, Iy: 83_560_000, Iz: 6_038_000 },
    };
    const copied = [...cacheInputKeys(doc.scene)];
    expect(copied).toHaveLength(1);
    const authored = [...cacheInputKeys({ ...doc.scene, sections: { IPE300: byHand } })];
    expect(authored).toEqual(copied);
  }, 180000);
});
