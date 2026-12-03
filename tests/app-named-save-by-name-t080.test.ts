// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-080 — the named save carries cache entries by name without inflating them on the main thread
 * (`docs/design/P5_step9_D29_bnn_cache_design.md` §5, the T-067 and T-079 paragraphs; spec §6.5).
 * `geometryCacheFiles({ byName: true })` puts marked stubs where it put inflated `.brep` bytes and parsed
 * records, so the first save after an open calls no `readMany`; the zip worker reads them from the file
 * (T-067) and its bytes equal `saveBnn` of the unflagged cache, and `saveBnn` refuses a stub.
 *
 * REVERT-VERIFY: `geometryCacheFiles` ignoring `byName` turns "no readMany" and "stubs" red; `signGeometryCache`
 * without its stub check turns "saveBnn refuses a stub" red.
 */

import { describe, expect, it } from 'vitest';
import {
  DocumentContext,
  MemoryStore,
  cacheInputKeys,
  createRegistries,
  emptyScene,
  loadBnn,
  saveBnn,
  signGeometryCache,
  signedCacheIndex,
  type CacheRecord,
  type Element,
  type GeometryGateway,
  type Scene,
  type UnsignedGeometryCache,
} from '@bunyan/document';
import { wallType } from '@bunyan/types';

import {
  createBnnZipper,
  handleZipRequest,
  type ZipPort,
  type ZipReply,
  type ZipRequest,
} from '../apps/web/src/storage/bnnZip';
import { handleCacheOpenRequest } from '../apps/web/src/storage/cacheOpen';
import { namedSaveOptions, saveDocument } from '../apps/web/src/storage/documentStorage';
import { ENVELOPE, KERNEL_BUILD_ID, SECRET } from './fixtures/d29-cache-fixture.js';

const encoder = new TextEncoder();

/** A worker stand-in: the request crosses `structuredClone` with the transfer list, as `postMessage`. */
const fakeWorker = (): ZipPort & { posts: ZipRequest[] } => {
  const listeners: ((event: { data: ZipReply }) => void)[] = [];
  const port = {
    posts: [] as ZipRequest[],
    postMessage(message: ZipRequest, transfer: ArrayBuffer[]): void {
      const request = structuredClone(message, { transfer });
      port.posts.push(request);
      setTimeout(() => {
        const reply = structuredClone(handleZipRequest(request));
        for (const listener of listeners) listener({ data: reply });
      }, 0);
    },
    addEventListener(type: string, listener: (event: never) => void): void {
      if (type === 'message') listeners.push(listener as (event: { data: ZipReply }) => void);
    },
  };
  return port;
};

const same = (a: Uint8Array | undefined, b: Uint8Array): boolean =>
  a !== undefined && Buffer.from(a).equals(Buffer.from(b));

const wall = (i: number): Element => ({
  id: `W${String(i).padStart(3, '0')}`,
  typeId: wallType.id,
  typeVersion: 1,
  params: { start: [0, i * 1000], end: [4000, i * 1000], thickness: 200, height: 2400 },
  classification: { ifcClass: 'IfcWall', loadBearing: false },
});

/** The T-067 fixture's one-part record and `.brep` for `root`, keyed `key`. */
const entryFor = (root: string, key: string): { record: CacheRecord; brep: Uint8Array } => {
  const refs = [`${root}#0/a`];
  return {
    brep: encoder.encode(`brep-bytes-of-${root}\n`),
    record: {
      key,
      root: {
        elementId: root,
        parts: [
          {
            name: 'structure',
            materialId: 'concrete',
            discipline: 'structural',
            nodeId: `${root}#0`,
            refs,
            brep: { k: '0', refs, fingerprint: `fingerprint-of-${root}` },
          },
        ],
      },
      voids: [],
    },
  };
};

/**
 * T-067's 5-wall file, its cache covering `cached` walls, opened through the cache-open worker stand-in;
 * `reads` counts every `readMany` the document makes on the file's reader.
 */
const openCachedFile = async (
  cached: number,
): Promise<{
  scene: Scene;
  doc: DocumentContext;
  keys: Map<string, string>;
  reads: string[][];
}> => {
  const elements: Record<string, Element> = {};
  for (let i = 0; i < 5; i++) elements[wall(i).id] = wall(i);
  const scene: Scene = { ...emptyScene(), elements };
  const keys = new Map(cacheInputKeys(scene));
  const files: Record<string, Uint8Array> = {};
  const records: Record<string, CacheRecord> = {};
  for (const [root, key] of [...keys].slice(0, cached)) {
    const { record, brep } = entryFor(root, key);
    files[`${root}/0.brep`] = brep;
    records[root] = record;
  }
  files['index.json'] = signedCacheIndex(ENVELOPE, records, SECRET);
  const pkg = loadBnn(saveBnn(scene, { kernelBuildId: KERNEL_BUILD_ID, cache: files }));
  const reads: string[][] = [];
  const reader = pkg.cache!;
  const spied = {
    ...reader,
    readMany: (names: Iterable<string>) => {
      const list = [...names];
      reads.push(list);
      return reader.readMany(list);
    },
  };
  const registries = createRegistries();
  registries.types.register(wallType);
  const doc = new DocumentContext({
    registries,
    geometry: {} as GeometryGateway, // a save calls no kernel op (design §5)
    scene: pkg.scene,
    geometryCache: {
      files: spied,
      current: ENVELOPE,
      installSecret: SECRET,
      openIndex: (request) =>
        Promise.resolve(structuredClone(handleCacheOpenRequest(structuredClone(request)).index)),
    },
    geometryCacheEnvelope: ENVELOPE,
    geometryCacheSecret: SECRET,
  });
  await doc.openGeometryCache();
  return { scene: pkg.scene, doc, keys, reads };
};

/** Two `saveDocument` saves through one zipper; each stored file's bytes. */
const twoSaves = async (scene: Scene, cache: UnsignedGeometryCache): Promise<Uint8Array[]> => {
  const zipper = createBnnZipper(fakeWorker());
  const store = new MemoryStore();
  const out: Uint8Array[] = [];
  for (let i = 0; i < 2; i++) {
    const options = { kernelBuildId: KERNEL_BUILD_ID, journal: [], cache };
    const key = await saveDocument(store, `Tower ${String(i)}`, scene, options, zipper);
    out.push((await store.read(key))!);
  }
  return out;
};

describe('T-080 — the first by-name save after an open inflates nothing on the main thread', () => {
  it('no readMany during the first geometryCacheFiles({ byName: true }); the carried values are stubs', async () => {
    const { doc, keys, reads } = await openCachedFile(5);
    const cache = doc.geometryCacheFiles({ byName: true })!;
    expect(reads, 'readMany calls').toEqual([]);
    expect(Object.keys(cache.records), 'every root carried').toEqual([...keys.keys()]);
    for (const [root, key] of keys) {
      expect(cache.records[root], `${root}'s record stub`).toEqual({ key });
      expect(cache.files[`${root}/0.brep`]?.length, `${root}'s .brep stub`).toBe(0);
    }
    // The spy sees what it is there to see: the unflagged cache still reads bytes, in one pass.
    doc.geometryCacheFiles();
    expect(reads, 'the unflagged cache reads every carried .brep').toEqual([
      [...keys.keys()].map((root) => `${root}/0.brep`),
    ]);
  });

  it('namedSaveOptions carries by name; byName false gives the bytes', async () => {
    const { doc, keys, reads } = await openCachedFile(5);
    const named = namedSaveOptions(doc, KERNEL_BUILD_ID).cache as UnsignedGeometryCache;
    expect(reads).toEqual([]);
    const root = [...keys.keys()][0]!;
    expect(named.files[`${root}/0.brep`]?.length).toBe(0);
    const read = namedSaveOptions(doc, KERNEL_BUILD_ID, false).cache as UnsignedGeometryCache;
    expect(new TextDecoder().decode(read.files[`${root}/0.brep`])).toBe(`brep-bytes-of-${root}\n`);
  });
});

describe('T-080 — the zip worker writes saveBnn bytes from the by-name cache', () => {
  it('every root carried: two saves equal saveBnn(scene, { cache: geometryCacheFiles() })', async () => {
    const { scene, doc } = await openCachedFile(5);
    const byName = doc.geometryCacheFiles({ byName: true })!;
    const expected = saveBnn(scene, {
      kernelBuildId: KERNEL_BUILD_ID,
      journal: [],
      cache: doc.geometryCacheFiles()!,
    });
    for (const [i, bytes] of (await twoSaves(scene, byName)).entries()) {
      expect(same(bytes, expected), `save ${String(i + 1)}`).toBe(true);
    }
  });

  it('some roots carried, others exported: the bytes equal saveBnn of the unflagged cache', async () => {
    const { scene, doc, keys } = await openCachedFile(3);
    // The other two stand in for `exportCacheIdle` exports, as in T-067.
    const records: Record<string, unknown> = {};
    const files: Record<string, Uint8Array> = {};
    for (const [root, key] of [...keys].slice(3)) {
      const { record, brep } = entryFor(root, key);
      records[root] = record;
      files[`${root}/0.brep`] = brep;
    }
    const withExports = (from: UnsignedGeometryCache): UnsignedGeometryCache => ({
      ...from,
      records: { ...records, ...from.records },
      files: { ...files, ...from.files },
    });
    const byName = withExports(doc.geometryCacheFiles({ byName: true })!);
    const expected = saveBnn(scene, {
      kernelBuildId: KERNEL_BUILD_ID,
      journal: [],
      cache: withExports(doc.geometryCacheFiles()!),
    });
    for (const [i, bytes] of (await twoSaves(scene, byName)).entries()) {
      expect(same(bytes, expected), `save ${String(i + 1)}`).toBe(true);
    }
  });

  it('saveBnn and signGeometryCache refuse a stub', async () => {
    const { scene, doc } = await openCachedFile(5);
    const cache = doc.geometryCacheFiles({ byName: true })!;
    expect(() => saveBnn(scene, { kernelBuildId: KERNEL_BUILD_ID, cache })).toThrow(/by-name stub/);
    expect(() => signGeometryCache(cache)).toThrow(/by-name stub/);
    const onlyRecords = { ...cache, files: {} };
    expect(() => signGeometryCache(onlyRecords), 'a record stub alone').toThrow(/by-name stub/);
  });
});
