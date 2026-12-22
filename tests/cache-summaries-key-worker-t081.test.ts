// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-081 — the cache-open worker summarises each record and a key worker keys each scene value
 * (`docs/design/P5_step9_D29_bnn_cache_design.md` §2b, §5 the T-079 paragraph; spec §6.5). The open reply's
 * `[key, ok, voids, ks]` per root and the key worker's `[root, key, hosted]` per root let the first named save
 * after an open carry every root by name with no `cacheInputKey` and no record parse on the main thread.
 *
 * REVERT-VERIFY: `geometryCacheFiles` ignoring the summaries turns "parses no record" red; ignoring the key
 * worker's keys turns "calls no cacheInputKey" red; accepting a reply whose seq or scene is not current turns
 * both "superseded" cases red.
 */

import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { KernelHost } from '@bunyan/kernel-core';
import { InProcessTransport, KernelClient } from '@bunyan/kernel-client';
import { createOcctKernel } from '@bunyan/kernel-occt';
import {
  CORE_COMMANDS,
  DocumentContext,
  MemoryStore,
  cacheInputKeys,
  cacheKeyTables,
  createRegistries,
  emptyScene,
  hostedBy,
  lazyRecordLookup,
  loadBnn,
  readCacheKeyReply,
  saveBnn,
  signedCacheIndex,
  summaryCarries,
  usableRecord,
} from '@bunyan/document';
import type {
  CacheKeyer,
  CacheRecord,
  Element,
  OpenedCacheRecords,
  Scene,
  UnsignedGeometryCache,
} from '@bunyan/document';
import * as cachekey from '../packages/document/src/cachekey.js';
import { wallType } from '@bunyan/types';

import {
  createBnnZipper,
  handleZipRequest,
  type ZipPort,
  type ZipReply,
  type ZipRequest,
} from '../apps/web/src/storage/bnnZip';
import { handleCacheOpenRequest } from '../apps/web/src/storage/cacheOpen';
import {
  cacheKeyTransfer,
  cacheKeyerOn,
  handleCacheKeyRequest,
  type CacheKeyPort,
} from '../apps/web/src/storage/cacheKey';
import { saveDocument } from '../apps/web/src/storage/documentStorage';
import {
  ENVELOPE,
  KERNEL_BUILD_ID,
  SECRET,
  buildD29CacheFixture,
  replicateD29Fixture,
} from './fixtures/d29-cache-fixture.js';

vi.mock('../packages/document/src/cachekey.js', async (importOriginal) => {
  const original = await importOriginal<typeof cachekey>();
  return { ...original, cacheInputKey: vi.fn(original.cacheInputKey) };
});
const keyed = vi.mocked(cachekey.cacheInputKey);

const encoder = new TextEncoder();
const source = (path: string): string =>
  readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const imports = (path: string): string[] =>
  [...source(path).matchAll(/^import[^;]*?from '([^']+)'/gms)].map((m) => m[1]!);

/** The key worker's reply for `scene`, as the main thread receives it. */
const keysOf = (scene: Scene): NonNullable<ReturnType<typeof readCacheKeyReply>> => {
  const request = structuredClone({ seq: 1, scene });
  const reply = handleCacheKeyRequest(request);
  return readCacheKeyReply(structuredClone(reply, { transfer: cacheKeyTransfer(reply) }).json)!;
};

/** A record as JSON a hostile writer may change: any field may be set to anything, or removed. */
type Loose = Record<string, unknown>;
interface MutablePart extends Loose {
  refs: string[];
  brep: Loose;
}
interface MutableNode extends Loose {
  parts: MutablePart[];
  children?: MutableNode[];
}
interface MutableRecord extends Loose {
  root: MutableNode;
  voids: MutableNode[];
}

/** Every way the summary and `usableRecord` could disagree: each check `wellFormed` makes, broken once. */
function variants(record: CacheRecord): [string, unknown][] {
  const out: [string, unknown][] = [['as written', record]];
  const edit = (name: string, change: (r: MutableRecord) => void): void => {
    const r = structuredClone(record) as unknown as MutableRecord;
    change(r);
    out.push([name, r]);
  };
  const part = (r: MutableRecord): MutablePart => r.root.parts[0]!;
  const loose = (value: object): Loose => value as Loose;
  edit('key edited', (r) => (r['key'] = `${String(r['key'])}x`));
  edit('key a number', (r) => (r['key'] = 5));
  edit('key absent', (r) => delete r['key']);
  edit('root an array', (r) => (loose(r)['root'] = []));
  edit('root names another element', (r) => (r.root['elementId'] = 'other'));
  edit('root carries an element row', (r) => (r.root['element'] = {}));
  edit('parts absent', (r) => delete loose(r.root)['parts']);
  edit('voids not an array', (r) => (loose(r)['voids'] = {}));
  edit('a void added', (r) => r.voids.push({ elementId: 'ghost', parts: [] }));
  edit('a void not an object', (r) => (loose(r)['voids'] = [...r.voids, 'ghost']));
  if (record.voids.length > 0) {
    edit('a void dropped', (r) => r.voids.shift());
    edit('a void renamed', (r) => (r.voids[0]!['elementId'] = 'ghost'));
    edit('a void with an element row', (r) => (r.voids[0]!['element'] = {}));
  }
  if (record.root.parts.length > 0) {
    edit('a part name a number', (r) => (part(r)['name'] = 1));
    edit(
      'a part materialId edited (tampered, well formed)',
      (r) => (part(r)['materialId'] = 'glass'),
    );
    edit('refs not a permutation (tampered, well formed)', (r) => {
      part(r).refs = [...part(r).refs.slice(1), 'stranger'];
    });
    edit('refs not strings', (r) => (loose(part(r))['refs'] = [1]));
    edit('exposedRefs not a subset', (r) => (part(r)['exposedRefs'] = ['nope']));
    edit('brep absent', (r) => delete loose(part(r))['brep']);
    edit('brep.k unsafe', (r) => (part(r).brep['k'] = '../x'));
    edit('brep.k a number', (r) => (part(r).brep['k'] = 0));
    edit('brep.refs absent', (r) => delete part(r).brep['refs']);
    edit('fingerprint a number', (r) => (part(r).brep['fingerprint'] = 1));
  }
  if (record.root.children !== undefined && record.root.children.length > 0) {
    edit('a child without its element row', (r) => delete r.root.children![0]!['element']);
    edit('a child outside the root', (r) => (r.root.children![0]!['elementId'] = 'else:0'));
  }
  edit('children not an array', (r) => (loose(r.root)['children'] = {}));
  out.push(['null', null], ['an array', []], ['a string', 'record']);
  return out;
}

/** `record` alone in an index this install signed, opened by the cache-open worker's handler. */
function openedWith(
  scene: Scene,
  root: string,
  record: unknown,
): ReturnType<typeof lazyRecordLookup> {
  const index = signedCacheIndex(ENVELOPE, { [root]: record }, SECRET);
  const file = saveBnn(scene, { kernelBuildId: KERNEL_BUILD_ID, cache: { 'index.json': index } });
  const opened = handleCacheOpenRequest({ file, current: ENVELOPE, secret: SECRET }).index!;
  return lazyRecordLookup(structuredClone(opened), file);
}

let fixtureOnce: ReturnType<typeof buildD29CacheFixture> | undefined;
const fixture = (): ReturnType<typeof buildD29CacheFixture> =>
  (fixtureOnce ??= buildD29CacheFixture());

describe('T-081 — the summary predicate equals usableRecord', () => {
  let scene: Scene;
  let unsigned: UnsignedGeometryCache;

  beforeAll(async () => {
    ({ scene, unsigned } = await fixture());
  }, 180_000);

  const agree = (
    s: Scene,
    roots: Record<string, unknown>,
  ): { carried: number; refused: number } => {
    const tables = cacheKeyTables(s);
    const { keys, hosted } = keysOf(s);
    let carried = 0;
    let refused = 0;
    for (const [root, record] of Object.entries(roots)) {
      for (const [name, value] of variants(record as CacheRecord)) {
        const lookup = openedWith(s, root, value);
        const key = keys.get(root)!;
        const expected = usableRecord(s, root, tables, lookup, key) !== undefined;
        if (name === 'as written') expect(expected, `${root} as written is usable`).toBe(true);
        const summary = lookup.summary?.(root);
        expect(summary, `${root} ${name}: a summary`).toBeDefined();
        const actual = summary !== null && summaryCarries(summary!, key, hosted.get(root) ?? []);
        expect(actual, `${root} ${name}`).toBe(expected);
        if (expected) carried++;
        else refused++;
      }
    }
    return { carried, refused };
  };

  it("the restore fixture's records (R4's 20 solids: a hosted opening, D59 children), each broken every way", () => {
    const { carried, refused } = agree(scene, unsigned.records);
    expect(carried).toBeGreaterThan(Object.keys(unsigned.records).length);
    expect(refused).toBeGreaterThan(100);
  });

  it("the trust test's record, keyed by the scene", () => {
    const element: Element = {
      id: 'W1',
      typeId: wallType.id,
      typeVersion: 1,
      params: { start: [0, 0], end: [4000, 0], thickness: 200, height: 2400 },
      classification: { ifcClass: 'IfcWall', loadBearing: false },
    };
    const s: Scene = { ...emptyScene(), elements: { W1: element } };
    const refs = ['n1#f0', 'n1#f1'];
    const record: CacheRecord = {
      key: keysOf(s).keys.get('W1')!,
      root: {
        elementId: 'W1',
        parts: [
          {
            name: 'structure',
            materialId: 'concrete',
            discipline: 'structural',
            nodeId: 'n1',
            refs,
            brep: { k: '0', refs, fingerprint: 'fp' },
          },
        ],
      },
      voids: [],
    };
    expect(agree(s, { W1: record }).carried).toBe(3);
  });

  it('a root the index does not hold has a null summary', () => {
    const [root, record] = Object.entries(unsigned.records)[0]!;
    expect(openedWith(scene, root, record).summary?.('absent')).toBeNull();
  });
});

describe('T-081 — the key worker is leaf code and keys the T-060 file as cacheInputKeys does', () => {
  it('cacheKey.ts imports only @bunyan/document/cachekey, its worker only cacheKey.ts', () => {
    expect(imports('apps/web/src/storage/cacheKey.ts')).toEqual(['@bunyan/document/cachekey']);
    expect(imports('apps/web/src/storage/cacheKeyWorker.ts')).toEqual(['./cacheKey']);
    const pkg = JSON.parse(source('packages/document/package.json')) as {
      exports: Record<string, string>;
    };
    expect(pkg.exports['./cachekey']).toBe('./src/cachekey.ts');
  });

  it("cachekey's runtime graph is cachekey, cachesign, gridpoints, joins, scene, entities and designoptions", () => {
    const runtime = (file: string): string[] =>
      [
        ...source(`packages/document/src/${file}.ts`).matchAll(
          /^import (?!type )[^;]*?from '\.\/([^']+)\.js'/gms,
        ),
      ].map((m) => m[1]!);
    const seen = new Set<string>();
    const walk = (file: string): void => {
      if (seen.has(file)) return;
      seen.add(file);
      runtime(file).forEach(walk);
    };
    walk('cachekey');
    expect([...seen].sort()).toEqual([
      'cachekey',
      'cachesign',
      'designoptions',
      'entities',
      'gridpoints',
      'joins',
      'scene',
    ]);
  });

  it('on the T-060 file (16k solids, 4,000 roots): the keys equal cacheInputKeys, hosted ids sorted, under 1 MB', async () => {
    const built = await fixture();
    const { scene } = replicateD29Fixture(built.scene, built.unsigned);
    const reply = handleCacheKeyRequest(structuredClone({ seq: 7, scene }));
    expect(reply.seq).toBe(7);
    expect(cacheKeyTransfer(reply)).toEqual([reply.json.buffer]);
    expect(reply.json.buffer.byteLength, 'the only view of its buffer').toBe(reply.json.byteLength);
    expect(reply.json.byteLength).toBeLessThan(1024 * 1024);
    const { keys, hosted } = readCacheKeyReply(reply.json)!;
    const expected = cacheInputKeys(scene);
    expect(keys.size).toBe(4000);
    expect([...keys], 'every root, in scene order').toEqual([...expected]);
    for (const root of keys.keys()) {
      expect(hosted.get(root) ?? []).toEqual(
        hostedBy(scene, root)
          .map((e) => e.id)
          .sort(),
      );
    }
  }, 600_000);
});

const wall = (i: number): Element => ({
  id: `W${String(i).padStart(3, '0')}`,
  typeId: wallType.id,
  typeVersion: 1,
  params: { start: [0, i * 1000], end: [4000, i * 1000], thickness: 200, height: 2400 },
  classification: { ifcClass: 'IfcWall', loadBearing: false },
});

/** What ran outside the worker stand-ins: every `JSON.parse` text. */
const caller = { inWorker: false, parsed: [] as string[] };

describe('T-081 — the first save after an open, with the key worker', () => {
  let client: KernelClient;
  const live: DocumentContext[] = [];
  const realParse = JSON.parse;

  beforeAll(async () => {
    client = new KernelClient(new InProcessTransport(new KernelHost(await createOcctKernel())));
    vi.spyOn(JSON, 'parse').mockImplementation((text, reviver) => {
      if (!caller.inWorker && typeof text === 'string') caller.parsed.push(text);
      return realParse(text, reviver) as unknown;
    });
  }, 120_000);

  afterAll(async () => {
    vi.mocked(JSON.parse).mockRestore();
    for (const doc of live) await doc.dispose();
    client.dispose();
  });

  /** The key worker stand-in, on `cacheKeyerOn`: the request and reply cross `structuredClone`. */
  const keyWorker = (hold?: Promise<void>, seqShift = 0): CacheKeyPort & { posted: number } => {
    const listeners: ((event: { data: ReturnType<typeof handleCacheKeyRequest> }) => void)[] = [];
    const port = {
      posted: 0,
      postMessage(message: Parameters<typeof handleCacheKeyRequest>[0]): void {
        port.posted++;
        const request = structuredClone(message);
        void (async () => {
          await hold;
          caller.inWorker = true;
          const reply = handleCacheKeyRequest({ ...request, seq: request.seq + seqShift });
          const received = structuredClone(reply, { transfer: cacheKeyTransfer(reply) });
          caller.inWorker = false;
          for (const listener of listeners) listener({ data: received });
        })();
      },
      addEventListener(type: string, listener: (event: never) => void): void {
        if (type === 'message') listeners.push(listener as never);
      },
    };
    return port;
  };

  /** T-080's 5-wall file, every root cached, opened through the cache-open worker's handler. */
  const openCached = async (
    keyer: CacheKeyer | undefined,
    summaries = true,
  ): Promise<{
    doc: DocumentContext;
    records: CacheRecord[];
    roots: string[];
    file: Uint8Array;
  }> => {
    const elements: Record<string, Element> = {};
    for (let i = 0; i < 5; i++) elements[wall(i).id] = wall(i);
    const scene: Scene = { ...emptyScene(), elements };
    const files: Record<string, Uint8Array> = {};
    const records: Record<string, CacheRecord> = {};
    for (const [root, key] of cacheInputKeys(scene)) {
      const refs = [`${root}#0/a`];
      files[`${root}/0.brep`] = encoder.encode(`brep-bytes-of-${root}\n`);
      records[root] = {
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
      };
    }
    files['index.json'] = signedCacheIndex(ENVELOPE, records, SECRET);
    const file = saveBnn(scene, { kernelBuildId: KERNEL_BUILD_ID, cache: files });
    const pkg = loadBnn(file);
    const registries = createRegistries();
    registries.types.register(wallType);
    for (const command of CORE_COMMANDS) registries.commands.register(command);
    const doc = new DocumentContext({
      registries,
      geometry: client,
      scene: pkg.scene,
      geometryCache: {
        files: pkg.cache!,
        current: ENVELOPE,
        installSecret: SECRET,
        openIndex: (request) => {
          caller.inWorker = true;
          try {
            const index = structuredClone(handleCacheOpenRequest(structuredClone(request)).index);
            if (summaries || index === undefined) return Promise.resolve(index);
            const { envelope, roots, offsets, json } = index;
            const without: OpenedCacheRecords = { envelope, roots, offsets, json };
            return Promise.resolve(without);
          } finally {
            caller.inWorker = false;
          }
        },
      },
      geometryCacheEnvelope: ENVELOPE,
      geometryCacheSecret: SECRET,
      ...(keyer === undefined ? {} : { geometryCacheKeyer: keyer }),
    });
    live.push(doc);
    await doc.openGeometryCache();
    return { doc, records: Object.values(records), roots: Object.keys(records), file };
  };

  /** `cacheInputKey` calls, and record texts parsed on the caller, while `run` runs. */
  const during = async <T>(
    records: readonly CacheRecord[],
    run: () => Promise<T>,
  ): Promise<{ result: T; keyCalls: number; recordParses: number }> => {
    const texts = new Set(records.map((r) => JSON.stringify(r)));
    keyed.mockClear();
    caller.parsed.length = 0;
    const result = await run();
    return {
      result,
      keyCalls: keyed.mock.calls.length,
      recordParses: caller.parsed.filter((t) => texts.has(t)).length,
    };
  };

  const firstSave = (doc: DocumentContext) => async () => {
    await doc.keyGeometryCache();
    return doc.geometryCacheFiles({ byName: true })!;
  };

  it('calls no cacheInputKey and parses no record on the main thread; every root carried by name', async () => {
    const port = keyWorker();
    const { doc, records, roots } = await openCached(cacheKeyerOn(port));
    const { result, keyCalls, recordParses } = await during(records, firstSave(doc));
    expect(port.posted).toBe(1);
    expect(keyCalls, 'cacheInputKey calls').toBe(0);
    expect(recordParses, 'records parsed on the main thread').toBe(0);
    expect(Object.keys(result.records)).toEqual(roots);
    for (const record of records) {
      expect(result.records[record.root.elementId]).toEqual({ key: record.key });
      expect(result.files[`${record.root.elementId}/0.brep`]?.length).toBe(0);
    }
    // A second save of the same scene value posts nothing.
    await doc.keyGeometryCache();
    expect(port.posted).toBe(1);
  });

  it('its zip worker bytes equal saveBnn of the unflagged cache', async () => {
    const { doc } = await openCached(cacheKeyerOn(keyWorker()));
    const byName = await firstSave(doc)();
    const listeners: ((event: { data: ZipReply }) => void)[] = [];
    const zipPort: ZipPort = {
      postMessage(message: ZipRequest, transfer: ArrayBuffer[]): void {
        const request = structuredClone(message, { transfer });
        setTimeout(() => {
          const reply = structuredClone(handleZipRequest(request));
          for (const listener of listeners) listener({ data: reply });
        }, 0);
      },
      addEventListener(type: string, listener: (event: never) => void): void {
        if (type === 'message') listeners.push(listener as (event: { data: ZipReply }) => void);
      },
    };
    const store = new MemoryStore();
    const options = { kernelBuildId: KERNEL_BUILD_ID, journal: [], cache: byName };
    const key = await saveDocument(store, 'Tower', doc.scene, options, createBnnZipper(zipPort));
    const expected = saveBnn(doc.scene, { ...options, cache: doc.geometryCacheFiles()! });
    expect(Buffer.from((await store.read(key))!).equals(Buffer.from(expected))).toBe(true);
  });

  it('the spies see: without a key worker every root keys in process; without summaries records parse', async () => {
    const plain = await openCached(undefined);
    expect((await during(plain.records, firstSave(plain.doc))).keyCalls).toBe(5);
    const bare = await openCached(cacheKeyerOn(keyWorker()), false);
    const { keyCalls, recordParses } = await during(bare.records, firstSave(bare.doc));
    expect(keyCalls).toBe(0);
    expect(recordParses).toBe(5);
  });

  it('a reply for a superseded scene value is dropped, and the current scene keys in process', async () => {
    let release!: () => void;
    const hold = new Promise<void>((resolve) => (release = resolve));
    const { doc, roots } = await openCached(cacheKeyerOn(keyWorker(hold)));
    const keying = doc.keyGeometryCache();
    await doc.execute('core.createMaterial', {
      id: 'steel',
      name: 'S355',
      category: 'steel',
      density: 7850,
    });
    release();
    await keying;
    // The save that awaited `keying` goes on with the edited scene (App.tsx reads `doc.scene` after it).
    const { result, keyCalls } = await during([], () =>
      Promise.resolve(doc.geometryCacheFiles({ byName: true })!),
    );
    expect(keyCalls, 'the edited scene keys in process, once per root').toBe(roots.length);
    expect(doc.cacheKeys()).toEqual(cacheInputKeys(doc.scene));
    expect(result.records, 'no root carried under its old key').toEqual({});
  });

  it('a reply whose seq is not the posted one is dropped', async () => {
    const { doc, roots } = await openCached(cacheKeyerOn(keyWorker(undefined, 1)));
    const { keyCalls } = await during([], firstSave(doc));
    expect(keyCalls).toBe(roots.length);
    expect(doc.cacheKeys()).toEqual(cacheInputKeys(doc.scene));
  });
});

describe('T-081 — save-check times the first save after the open', () => {
  it('no geometryCacheFiles() or namedSaveOptions() runs before the timed saves', () => {
    const text = source('apps/web/src/storage/saveCheckMain.ts');
    const before = text.slice(
      text.indexOf('async function main'),
      text.indexOf('window.__saveCheck = '),
    );
    expect(before).not.toMatch(/geometryCacheFiles\(|namedSaveOptions\(|keyGeometryCache\(/);
  });
});
