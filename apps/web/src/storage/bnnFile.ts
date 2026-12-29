// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Save, Save As and Open of a `.bnn` file the user can see on disk (`docs/design/P7_bnn_file_design.md`
 * §1, §3 b, §4; spec §7). The File System Access pickers, the handle store and the download/upload
 * fallback are injected, so the flow runs headless over fakes (`bnnFile.test.ts`).
 *
 * ⚠ THE TARGET IS RESOLVED BEFORE THE BYTES ARE MADE. A picker and `requestPermission` need the click's
 * user activation, and zipping in the worker could outlast it; a cancel also leaves the browser-store copy
 * unwritten, since `produce` (which writes it) never runs.
 */

import { loadBnn, type StorageAdapter } from '@bunyan/document';

import { docKey } from './documentStorage';

/** The part of `FileSystemWritableFileStream` this module uses. */
export interface BnnWritable {
  write(data: Uint8Array): Promise<void>;
  close(): Promise<void>;
  abort?(): Promise<void>;
}

/** A file read back from a handle or the hidden input: a `File` in the browser. */
export interface PickedFile {
  readonly name: string;
  arrayBuffer(): Promise<ArrayBuffer>;
}

/** The part of `FileSystemFileHandle` this module uses (TypeScript's DOM lib omits the permission calls). */
export interface BnnFileHandle {
  readonly name: string;
  queryPermission(descriptor: { mode: 'readwrite' }): Promise<PermissionState>;
  requestPermission(descriptor: { mode: 'readwrite' }): Promise<PermissionState>;
  createWritable(): Promise<BnnWritable>;
  getFile(): Promise<PickedFile>;
}

/** Stored handles keyed by `docKey` (design §3 b): `IndexedDbStore`'s `handles` object store. */
export interface HandleStore {
  getHandle(key: string): Promise<BnnFileHandle | undefined>;
  putHandle(key: string, handle: BnnFileHandle): Promise<void>;
  removeHandle(key: string): Promise<void>;
}

interface PickerType {
  readonly description: string;
  readonly accept: Readonly<Record<string, readonly string[]>>;
}

/** The pickers where the browser has them, and the fallback (design §4) that every browser has. */
export interface FileAccess {
  showSaveFilePicker?: (options: {
    suggestedName: string;
    types: readonly PickerType[];
  }) => Promise<BnnFileHandle>;
  showOpenFilePicker?: (options: {
    types: readonly PickerType[];
    multiple: false;
  }) => Promise<BnnFileHandle[]>;
  /** Save As without a picker: the bytes as a download named `fileName`. */
  download(fileName: string, bytes: Uint8Array): void;
  /** Open without a picker: the file a hidden `<input type=file>` was given, or none. */
  chooseFile(): Promise<PickedFile | undefined>;
}

export type SaveOutcome =
  | { readonly kind: 'written'; readonly via: 'handle' | 'picker'; readonly key: string }
  | { readonly kind: 'downloaded'; readonly key: string }
  | { readonly kind: 'cancelled' };

export type OpenOutcome =
  | { readonly kind: 'opened'; readonly key: string }
  | { readonly kind: 'refused'; readonly message: string }
  | { readonly kind: 'cancelled' };

const BNN_TYPES: readonly PickerType[] = [
  { description: 'Bunyan model', accept: { 'application/octet-stream': ['.bnn'] } },
];
const READWRITE = { mode: 'readwrite' } as const;

const errorName = (error: unknown): string | undefined =>
  typeof error === 'object' && error !== null && 'name' in error ? String(error.name) : undefined;

/** A user cancel: nothing happens, no banner and no fallback (design §1). */
const isCancel = (error: unknown): boolean => errorName(error) === 'AbortError';

/** A picker the context forbids (a cross-origin frame, a policy): the fallback runs (design §4). */
const isBlocked = (error: unknown): boolean => {
  const name = errorName(error);
  return name === 'SecurityError' || name === 'NotAllowedError';
};

/**
 * A writable on a stored handle with no picker (design §1, Save): `prompt` asks `requestPermission`
 * inside this click; `undefined` when permission is not granted or the file is gone (`NotFoundError`).
 */
async function storedWritable(handle: BnnFileHandle): Promise<BnnWritable | undefined> {
  let permission = await handle.queryPermission(READWRITE);
  if (permission === 'prompt') permission = await handle.requestPermission(READWRITE);
  if (permission !== 'granted') return undefined;
  try {
    return await handle.createWritable();
  } catch (error) {
    if (errorName(error) === 'NotFoundError') return undefined;
    throw error;
  }
}

async function writeAll(writable: BnnWritable, produce: () => Promise<Uint8Array>): Promise<void> {
  let bytes: Uint8Array;
  try {
    bytes = await produce();
  } catch (error) {
    await writable.abort?.();
    throw error;
  }
  await writable.write(bytes);
  await writable.close();
}

/**
 * Save (`mode: 'save'`) or Save As the document `name`. `produce` makes `saveDocument`'s bytes and writes
 * the browser-store copy under `docKey(name)`; it runs once a target exists, never on a cancel.
 */
export async function saveToFile(
  io: {
    readonly store: StorageAdapter;
    readonly handles: HandleStore;
    readonly access: FileAccess;
  },
  name: string,
  mode: 'save' | 'saveAs',
  produce: () => Promise<Uint8Array>,
): Promise<SaveOutcome> {
  const key = docKey(name);
  if (mode === 'save') {
    const stored = await io.handles.getHandle(key);
    const writable = stored === undefined ? undefined : await storedWritable(stored);
    if (writable !== undefined) {
      await writeAll(writable, produce);
      return { kind: 'written', via: 'handle', key };
    }
  }
  const picker = io.access.showSaveFilePicker;
  let handle: BnnFileHandle | undefined;
  if (picker !== undefined) {
    try {
      handle = await picker({ suggestedName: `${name}.bnn`, types: BNN_TYPES });
    } catch (error) {
      if (isCancel(error)) return { kind: 'cancelled' };
      if (!isBlocked(error)) throw error;
    }
  }
  if (handle === undefined) {
    io.access.download(`${name}.bnn`, await produce());
    return { kind: 'downloaded', key };
  }
  await writeAll(await handle.createWritable(), produce);
  await io.handles.putHandle(key, handle);
  return { kind: 'written', via: 'picker', key };
}

/**
 * Open a `.bnn` the user picks (design §1, Open): `loadBnn` checks it before anything is stored, then it
 * is written under `docKey(name)` with its handle (none from the fallback input, which drops a stale one)
 * and `requestOpen(key)` parks it for the reload.
 */
export async function openFromFile(io: {
  readonly store: StorageAdapter;
  readonly handles: HandleStore;
  readonly access: FileAccess;
  readonly requestOpen: (key: string) => void;
}): Promise<OpenOutcome> {
  const picker = io.access.showOpenFilePicker;
  let handle: BnnFileHandle | undefined;
  let blocked = picker === undefined;
  if (picker !== undefined) {
    try {
      [handle] = await picker({ types: BNN_TYPES, multiple: false });
    } catch (error) {
      if (isCancel(error)) return { kind: 'cancelled' };
      if (!isBlocked(error)) throw error;
      blocked = true;
    }
  }
  const file =
    handle !== undefined
      ? await handle.getFile()
      : blocked
        ? await io.access.chooseFile()
        : undefined;
  if (file === undefined) return { kind: 'cancelled' };
  try {
    const key = await storeOpened(
      io,
      file.name.replace(/\.bnn$/i, ''),
      new Uint8Array(await file.arrayBuffer()),
      handle,
    );
    return { kind: 'opened', key };
  } catch (error) {
    if (!(error instanceof BnnRefused)) throw error;
    return { kind: 'refused', message: error.message };
  }
}

/** `loadBnn`'s refusal of an opened file, carrying its message. */
export class BnnRefused extends Error {}

/**
 * The Open row from the `loadBnn` check onward (design §1): checked before anything is stored (else a
 * `BnnRefused`), written under `docKey(name)` with `handle` (none drops a stale one), then `requestOpen`.
 */
export async function storeOpened(
  io: {
    readonly store: StorageAdapter;
    readonly handles: HandleStore;
    readonly requestOpen: (key: string) => void;
  },
  name: string,
  bytes: Uint8Array,
  handle?: BnnFileHandle,
): Promise<string> {
  try {
    loadBnn(bytes);
  } catch (error) {
    throw new BnnRefused(error instanceof Error ? error.message : String(error));
  }
  const key = docKey(name);
  await io.store.write(key, bytes);
  if (handle === undefined) await io.handles.removeHandle(key);
  else await io.handles.putHandle(key, handle);
  io.requestOpen(key);
  return key;
}

interface PickerWindow {
  showSaveFilePicker?: FileAccess['showSaveFilePicker'];
  showOpenFilePicker?: FileAccess['showOpenFilePicker'];
}

/** The browser's `FileAccess`: its pickers where they exist, an `<a download>` and a hidden file input. */
export function browserFileAccess(
  win: PickerWindow = window as unknown as PickerWindow,
  doc: Document = document,
  url: Pick<typeof URL, 'createObjectURL' | 'revokeObjectURL'> = URL,
): FileAccess {
  const access: FileAccess = {
    download(fileName, bytes) {
      const href = url.createObjectURL(
        new Blob([bytes.slice()], { type: 'application/octet-stream' }),
      );
      const a = doc.createElement('a');
      a.href = href;
      a.download = fileName;
      a.click();
      url.revokeObjectURL(href);
    },
    chooseFile() {
      return new Promise((resolve) => {
        const input = doc.createElement('input');
        input.type = 'file';
        input.accept = '.bnn';
        input.style.display = 'none';
        const done = (): void => {
          input.remove();
          resolve(input.files?.[0] ?? undefined);
        };
        input.addEventListener('change', done);
        input.addEventListener('cancel', done);
        doc.body.append(input);
        input.click();
      });
    },
  };
  if (typeof win.showSaveFilePicker === 'function') {
    access.showSaveFilePicker = win.showSaveFilePicker.bind(win);
  }
  if (typeof win.showOpenFilePicker === 'function') {
    access.showOpenFilePicker = win.showOpenFilePicker.bind(win);
  }
  return access;
}
