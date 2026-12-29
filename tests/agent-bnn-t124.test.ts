// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-124 — an agent saves and opens a `.bnn` without the pickers: `window.bunyan.toBnn()` and `openBnn(bytes)`
 * (`docs/design/P7_bnn_file_design.md` §1 Open row, §2 `surface`, D-20261229-01). On real OCCT over the
 * storey house, with the zip worker's own handler and a `MemoryStore`.
 *
 * REVERT-VERIFY: `toBnn` saving with an empty journal (not `namedSaveOptions`) turns the equality red;
 * `openBnn` storing before `loadBnn` turns the hostile-archive test red.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { zipSync } from 'fflate';
import { KernelHost } from '@bunyan/kernel-core';
import { InProcessTransport, KernelClient } from '@bunyan/kernel-client';
import { createOcctKernel } from '@bunyan/kernel-occt';
import type { OcctKernel } from '@bunyan/kernel-occt';
import { CORE_COMMANDS, DocumentContext, MemoryStore, createRegistries } from '@bunyan/document';
import { openingType, slabOpeningType, slabType, wallType } from '@bunyan/types';

import { seedStoreyHouse } from '../apps/web/src/scaffold/seed.js';
import { createBnnAgentSurface } from '../apps/web/src/storage/agentBnn.js';
import {
  createBnnZipper,
  handleZipRequest,
  type ZipPort,
  type ZipReply,
} from '../apps/web/src/storage/bnnZip.js';
import type { BnnFileHandle, HandleStore } from '../apps/web/src/storage/bnnFile.js';
import { docKey, namedSaveOptions, saveDocument } from '../apps/web/src/storage/documentStorage.js';

const BUILD_ID = 'occt-7.9.3-emcc-6.0.2';

/** A worker stand-in running the zip worker's own handler on structured clones. */
const fakeWorker = (): ZipPort => {
  const listeners: ((event: { data: ZipReply }) => void)[] = [];
  return {
    postMessage(message): void {
      const request = structuredClone(message);
      setTimeout(() => {
        const reply = structuredClone(handleZipRequest(request));
        for (const listener of listeners) listener({ data: reply });
      }, 0);
    },
    addEventListener(type: string, listener: (event: never) => void): void {
      if (type === 'message') listeners.push(listener as (event: { data: ZipReply }) => void);
    },
  };
};

class MemoryHandles implements HandleStore {
  readonly map = new Map<string, BnnFileHandle>();
  getHandle(key: string): Promise<BnnFileHandle | undefined> {
    return Promise.resolve(this.map.get(key));
  }
  putHandle(key: string, handle: BnnFileHandle): Promise<void> {
    this.map.set(key, handle);
    return Promise.resolve();
  }
  removeHandle(key: string): Promise<void> {
    this.map.delete(key);
    return Promise.resolve();
  }
}

describe('T-124 — window.bunyan.toBnn and openBnn (P7 design §2 surface)', () => {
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

  const rig = async () => {
    const registries = createRegistries();
    for (const t of [wallType, openingType, slabType, slabOpeningType])
      registries.types.register(t);
    for (const command of CORE_COMMANDS) registries.commands.register(command);
    const doc = new DocumentContext({ registries, geometry: client });
    await seedStoreyHouse(doc);
    const store = new MemoryStore();
    const handles = new MemoryHandles();
    const opened: string[] = [];
    const commandsBefore = registries.commands.list().map((c) => c.id);
    const surface = createBnnAgentSurface({
      doc,
      kernelBuildId: BUILD_ID,
      zipper: () => createBnnZipper(fakeWorker()),
      store,
      handles,
      requestOpen: (key) => {
        opened.push(key);
      },
    });
    return { doc, registries, store, handles, opened, surface, commandsBefore };
  };

  it('toBnn() of the storey house equals the bytes saveDocument writes for it, and is stable across two saves', async () => {
    const r = await rig();
    const first = await r.surface.toBnn();
    const second = await r.surface.toBnn();
    const key = await saveDocument(
      r.store,
      'house',
      r.doc.scene,
      namedSaveOptions(r.doc, BUILD_ID),
      createBnnZipper(fakeWorker()),
    );
    const written = await r.store.read(key);
    expect(written).toBeDefined();
    expect(Buffer.from(first).equals(Buffer.from(written!))).toBe(true);
    expect(Buffer.from(second).equals(Buffer.from(first))).toBe(true);
    expect(await r.store.list(), 'toBnn stores nothing itself').toEqual([key]);
  });

  it('openBnn of toBnn()’s bytes stores them under docKey and calls requestOpen', async () => {
    const r = await rig();
    const bytes = await r.surface.toBnn();
    await r.handles.putHandle(docKey('house'), {} as BnnFileHandle);
    expect(await r.surface.openBnn(bytes, 'house')).toBe(docKey('house'));
    expect(Buffer.from((await r.store.read(docKey('house')))!).equals(Buffer.from(bytes))).toBe(
      true,
    );
    expect(r.handles.map.size, 'a stale handle for that key is dropped').toBe(0);
    expect(r.opened).toEqual([docKey('house')]);
  });

  it('openBnn of a hostile archive rejects with loadBnn’s refusal and stores nothing', async () => {
    const r = await rig();
    const bomb = zipSync({ 'scene.json': new Uint8Array(4 * 1024 * 1024) });
    await expect(r.surface.openBnn(bomb, 'bomb')).rejects.toThrow(/refused before inflating/);
    expect(await r.store.list()).toEqual([]);
    expect(r.opened).toEqual([]);
  });

  it('adds no command to the @bunyan/document registry', async () => {
    const r = await rig();
    await r.surface.toBnn();
    expect(r.registries.commands.list().map((c) => c.id)).toEqual(r.commandsBefore);
    expect(
      CORE_COMMANDS.map((c) => c.id).filter((id) => /^core\.(save|open)|bnn/i.test(id)),
    ).toEqual([]);
  });
});
