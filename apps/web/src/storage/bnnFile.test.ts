// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-123 — Save, Save As and Open of a `.bnn` file through stored file handles, with the download fallback
 * (`docs/design/P7_bnn_file_design.md` §1, §3 b, §4). Headless: fake handles and pickers that count their
 * calls, the app's own `saveDocument` over the zip worker's handler, and a `MemoryStore`.
 *
 * REVERT-VERIFY: `saveToFile` ignoring the stored handle turns "the save picker is called once" red;
 * dropping the `prompt` → `requestPermission` step turns the prompt test red; `openFromFile` storing
 * before `loadBnn` turns the hostile-file test red; `deleteDocument` leaving the handle turns its test red.
 */

import { describe, expect, it } from 'vitest';
import { zipSync } from 'fflate';
import { MemoryStore, emptyScene, saveBnn, type SaveOptions } from '@bunyan/document';

import { createBnnZipper, handleZipRequest, type ZipPort, type ZipReply } from './bnnZip';
import {
  browserFileAccess,
  openFromFile,
  saveToFile,
  type BnnFileHandle,
  type FileAccess,
  type HandleStore,
} from './bnnFile';
import { deleteDocument, docKey, saveDocumentBytes } from './documentStorage';

const OPTIONS: SaveOptions = { kernelBuildId: 'occt-7.9.3-emcc-6.0.2', journal: [] };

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

const named = (name: string, message = name): Error => Object.assign(new Error(message), { name });

/** A fake `FileSystemFileHandle`: its writes, permission answers and calls are recorded. */
class FakeHandle implements BnnFileHandle {
  readonly writes: Uint8Array[] = [];
  readonly calls: string[] = [];
  permission: PermissionState = 'granted';
  grant: PermissionState = 'granted';
  missing = false;
  contents: Uint8Array;
  constructor(
    readonly name: string,
    contents: Uint8Array = new Uint8Array(),
  ) {
    this.contents = contents;
  }
  queryPermission(): Promise<PermissionState> {
    this.calls.push('queryPermission');
    return Promise.resolve(this.permission);
  }
  requestPermission(): Promise<PermissionState> {
    this.calls.push('requestPermission');
    this.permission = this.grant;
    return Promise.resolve(this.grant);
  }
  createWritable(): Promise<{
    write(data: Uint8Array): Promise<void>;
    close(): Promise<void>;
  }> {
    this.calls.push('createWritable');
    if (this.missing) return Promise.reject(named('NotFoundError'));
    let pending: Uint8Array | undefined;
    return Promise.resolve({
      write: (data: Uint8Array): Promise<void> => {
        pending = data.slice();
        return Promise.resolve();
      },
      close: (): Promise<void> => {
        if (pending !== undefined) {
          this.writes.push(pending);
          this.contents = pending;
        }
        return Promise.resolve();
      },
    });
  }
  getFile(): Promise<{ readonly name: string; arrayBuffer(): Promise<ArrayBuffer> }> {
    const bytes = this.contents.slice();
    return Promise.resolve({
      name: this.name,
      arrayBuffer: () => Promise.resolve(bytes.buffer),
    });
  }
}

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

interface Rig {
  readonly store: MemoryStore;
  readonly handles: MemoryHandles;
  readonly access: FileAccess;
  readonly picked: FakeHandle[];
  readonly downloads: { name: string; bytes: Uint8Array }[];
  readonly counts: { save: number; open: number; choose: number };
  readonly opened: string[];
}

/** `pick` answers the save picker: a handle, or an error to throw. */
const rig = (
  pick: () => FakeHandle | Error = () => new FakeHandle('picked.bnn'),
  withPickers = true,
): Rig => {
  const picked: FakeHandle[] = [];
  const downloads: { name: string; bytes: Uint8Array }[] = [];
  const counts = { save: 0, open: 0, choose: 0 };
  const access: FileAccess = {
    download(name, bytes) {
      downloads.push({ name, bytes: bytes.slice() });
    },
    chooseFile: () => {
      counts.choose++;
      return Promise.resolve(undefined);
    },
  };
  if (withPickers) {
    access.showSaveFilePicker = () => {
      counts.save++;
      const answer = pick();
      if (answer instanceof Error) return Promise.reject(answer);
      picked.push(answer);
      return Promise.resolve(answer);
    };
  }
  return {
    store: new MemoryStore(),
    handles: new MemoryHandles(),
    access,
    picked,
    downloads,
    counts,
    opened: [],
  };
};

/** `saveDocument`'s bytes for `name`, through the zip worker's handler; the browser-store copy included. */
const producer = (r: Rig, name: string) => async (): Promise<Uint8Array> =>
  (await saveDocumentBytes(r.store, name, emptyScene(), OPTIONS, createBnnZipper(fakeWorker())))
    .bytes;

const save = (r: Rig, name: string, mode: 'save' | 'saveAs') =>
  saveToFile(
    { store: r.store, handles: r.handles, access: r.access },
    name,
    mode,
    producer(r, name),
  );

const expected = (): Uint8Array => saveBnn(emptyScene(), OPTIONS);

describe('T-123 — Save and Save As through a stored file handle (design §1, §3 b)', () => {
  it('across Save As then Save the save picker is called once and both writes carry saveDocument bytes', async () => {
    const r = rig();
    expect(await save(r, 'house', 'saveAs')).toMatchObject({ kind: 'written', via: 'picker' });
    expect(await save(r, 'house', 'save')).toMatchObject({ kind: 'written', via: 'handle' });
    expect(r.counts.save, 'the save picker').toBe(1);
    const [handle] = r.picked;
    expect(handle!.writes).toHaveLength(2);
    const stored = await r.store.read(docKey('house'));
    for (const bytes of handle!.writes) {
      expect(Buffer.from(bytes).equals(Buffer.from(stored!))).toBe(true);
      expect(Buffer.from(bytes).equals(Buffer.from(expected()))).toBe(true);
    }
    expect(await r.handles.getHandle(docKey('house'))).toBe(handle);
  });

  it('queryPermission prompt leads to requestPermission, with no picker', async () => {
    const r = rig();
    const handle = new FakeHandle('house.bnn');
    handle.permission = 'prompt';
    await r.handles.putHandle(docKey('house'), handle);
    expect(await save(r, 'house', 'save')).toMatchObject({ kind: 'written', via: 'handle' });
    expect(handle.calls.slice(0, 2)).toEqual(['queryPermission', 'requestPermission']);
    expect(r.counts.save).toBe(0);
    expect(handle.writes).toHaveLength(1);
  });

  it.each([
    ['denied', (h: FakeHandle) => ((h.permission = 'denied'), (h.grant = 'denied'))],
    [
      'a prompt the user refuses',
      (h: FakeHandle) => ((h.permission = 'prompt'), (h.grant = 'denied')),
    ],
    ['NotFoundError', (h: FakeHandle) => (h.missing = true)],
  ])('%s falls back to Save As', async (_, spoil) => {
    const r = rig();
    const stale = new FakeHandle('gone.bnn');
    spoil(stale);
    await r.handles.putHandle(docKey('house'), stale);
    expect(await save(r, 'house', 'save')).toMatchObject({ kind: 'written', via: 'picker' });
    expect(r.counts.save).toBe(1);
    expect(stale.writes).toHaveLength(0);
    expect(r.picked[0]!.writes).toHaveLength(1);
    expect(await r.handles.getHandle(docKey('house'))).toBe(r.picked[0]);
  });

  it('no handle falls back to Save As', async () => {
    const r = rig();
    expect(await save(r, 'house', 'save')).toMatchObject({ kind: 'written', via: 'picker' });
    expect(r.counts.save).toBe(1);
  });

  it('a user AbortError does nothing: no write, no fallback, no stored copy', async () => {
    const r = rig(() => named('AbortError', 'The user aborted a request.'));
    expect(await save(r, 'house', 'saveAs')).toEqual({ kind: 'cancelled' });
    expect(await save(r, 'house', 'save')).toEqual({ kind: 'cancelled' });
    expect(r.downloads).toHaveLength(0);
    expect(await r.store.list()).toEqual([]);
    expect(r.handles.map.size).toBe(0);
  });

  it('any other picker error is not swallowed', async () => {
    const r = rig(() => named('TypeError', 'bad options'));
    await expect(save(r, 'house', 'saveAs')).rejects.toThrow('bad options');
    expect(r.downloads).toHaveLength(0);
  });
});

describe('T-123 — the download fallback (design §4)', () => {
  it.each([
    ['showSaveFilePicker absent', rig(undefined, false)],
    ['a SecurityError picker', rig(() => named('SecurityError'))],
    ['a NotAllowedError picker', rig(() => named('NotAllowedError'))],
  ])('%s: Save As downloads the same bytes and stores no handle', async (_, r) => {
    expect(await save(r, 'house', 'saveAs')).toMatchObject({ kind: 'downloaded' });
    expect(await save(r, 'house', 'save')).toMatchObject({ kind: 'downloaded' });
    expect(r.downloads.map((d) => d.name)).toEqual(['house.bnn', 'house.bnn']);
    for (const d of r.downloads) {
      expect(Buffer.from(d.bytes).equals(Buffer.from(expected()))).toBe(true);
    }
    expect(r.handles.map.size).toBe(0);
  });

  it('browserFileAccess downloads through an <a download> and opens through a hidden <input type=file accept=.bnn>', async () => {
    const made: Record<string, unknown>[] = [];
    const urls: string[] = [];
    const revoked: string[] = [];
    let blob: Blob | undefined;
    const doc = {
      createElement(tag: string) {
        const el: Record<string, unknown> = {
          tag,
          style: {},
          click() {
            el['clicked'] = true;
            if (tag === 'input') {
              el['files'] = [new File([new Uint8Array([1, 2, 3])], 'tower.bnn')];
              (el['onchange'] as () => void)();
            }
          },
          remove() {
            el['removed'] = true;
          },
          addEventListener(type: string, fn: () => void) {
            el[`on${type}`] = fn;
          },
        };
        made.push(el);
        return el;
      },
      body: { append() {} },
    };
    const url = {
      createObjectURL(b: Blob) {
        blob = b;
        urls.push('blob:1');
        return 'blob:1';
      },
      revokeObjectURL(u: string) {
        revoked.push(u);
      },
    };
    const access = browserFileAccess(
      {},
      doc as unknown as Parameters<typeof browserFileAccess>[1],
      url,
    );
    expect(access.showSaveFilePicker).toBeUndefined();
    expect(access.showOpenFilePicker).toBeUndefined();
    access.download('house.bnn', new Uint8Array([9, 8, 7]));
    const anchor = made[0]!;
    expect(anchor).toMatchObject({
      tag: 'a',
      download: 'house.bnn',
      href: 'blob:1',
      clicked: true,
    });
    expect(new Uint8Array(await blob!.arrayBuffer())).toEqual(new Uint8Array([9, 8, 7]));
    expect(revoked).toEqual(['blob:1']);

    const file = await access.chooseFile();
    const input = made[1]!;
    expect(input).toMatchObject({ tag: 'input', type: 'file', accept: '.bnn', clicked: true });
    expect((input['style'] as Record<string, string>)['display']).toBe('none');
    expect(file?.name).toBe('tower.bnn');
    expect(new Uint8Array(await file!.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
  });
});

describe('T-123 — Open (design §1, §4)', () => {
  const opener = (r: Rig) => ({
    store: r.store,
    handles: r.handles,
    access: r.access,
    requestOpen: (key: string) => {
      r.opened.push(key);
    },
  });

  it('refuses a hostile file through loadBnn before anything is stored', async () => {
    const r = rig();
    const bomb = zipSync({ 'scene.json': new Uint8Array(4 * 1024 * 1024) });
    const handle = new FakeHandle('bomb.bnn', bomb);
    r.access.showOpenFilePicker = () => Promise.resolve([handle]);
    const outcome = await openFromFile(opener(r));
    expect(outcome.kind).toBe('refused');
    expect(outcome.kind === 'refused' && outcome.message).toMatch(/refused before inflating/);
    expect(await r.store.list()).toEqual([]);
    expect(r.handles.map.size).toBe(0);
    expect(r.opened).toEqual([]);
  });

  it('an accepted file is stored under docKey(name) with its handle, then requestOpen(key)', async () => {
    const r = rig();
    const handle = new FakeHandle('Tower A.bnn', expected());
    r.access.showOpenFilePicker = () => Promise.resolve([handle]);
    expect(await openFromFile(opener(r))).toEqual({ kind: 'opened', key: docKey('Tower A') });
    expect(await r.store.read(docKey('Tower A'))).toEqual(expected());
    expect(await r.handles.getHandle(docKey('Tower A'))).toBe(handle);
    expect(r.opened).toEqual([docKey('Tower A')]);
  });

  it('a user AbortError on the open picker does nothing', async () => {
    const r = rig();
    r.access.showOpenFilePicker = () => Promise.reject(named('AbortError'));
    expect(await openFromFile(opener(r))).toEqual({ kind: 'cancelled' });
    expect(r.counts.choose).toBe(0);
    expect(r.opened).toEqual([]);
  });

  it.each([
    ['absent', undefined],
    ['SecurityError', () => Promise.reject(named('SecurityError'))],
    ['NotAllowedError', () => Promise.reject(named('NotAllowedError'))],
  ])('open picker %s: the hidden input is read, and no handle is stored', async (_, picker) => {
    const r = rig();
    if (picker !== undefined) r.access.showOpenFilePicker = picker;
    await r.handles.putHandle(docKey('house'), new FakeHandle('old.bnn'));
    const bytes = expected();
    r.access.chooseFile = () => {
      r.counts.choose++;
      return Promise.resolve({
        name: 'house.bnn',
        arrayBuffer: () => Promise.resolve(bytes.slice().buffer),
      });
    };
    expect(await openFromFile(opener(r))).toEqual({ kind: 'opened', key: docKey('house') });
    expect(r.counts.choose).toBe(1);
    expect(r.handles.map.size, 'a stale handle for that key is dropped').toBe(0);
    expect(r.opened).toEqual([docKey('house')]);
  });

  it('no file chosen in the hidden input does nothing', async () => {
    const r = rig(undefined, false);
    expect(await openFromFile(opener(r))).toEqual({ kind: 'cancelled' });
    expect(r.opened).toEqual([]);
  });
});

describe('T-123 — deleteDocument removes the handle with the bytes (design §3)', () => {
  it('removes both', async () => {
    const r = rig();
    await r.store.write(docKey('house'), new Uint8Array([1]));
    await r.handles.putHandle(docKey('house'), new FakeHandle('house.bnn'));
    await deleteDocument(r.store, r.handles, docKey('house'));
    expect(await r.store.list()).toEqual([]);
    expect(r.handles.map.size).toBe(0);
  });
});
