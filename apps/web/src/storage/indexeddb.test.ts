// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-123 — a `bunyan` database at DB_VERSION 1 opens at 2 with its documents kept, and gains the `handles`
 * store (`docs/design/P7_bnn_file_design.md` §3 b). Node has no IndexedDB, so a minimal fake factory stands
 * in: versioned databases, `onupgradeneeded` with `oldVersion`, and a `createObjectStore` that throws on an
 * existing name as the real one does (`ConstraintError`). The real database is a browser capability.
 *
 * REVERT-VERIFY: leaving DB_VERSION at 1 turns every test red (`handles` never exists); an upgrade that
 * recreates `files` throws ConstraintError on the version-1 database.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { IndexedDbStore } from './indexeddb';

type Stores = Map<string, Map<string, unknown>>;
interface FakeDb {
  version: number;
  stores: Stores;
}

const later = (fn: () => void): void => {
  setTimeout(fn, 0);
};

function fakeRequest<T>(produce: () => T): IDBRequest<T> {
  const req = {} as { result: T; onsuccess?: () => void; onerror?: () => void };
  later(() => {
    req.result = produce();
    req.onsuccess?.();
  });
  return req as unknown as IDBRequest<T>;
}

function connection(db: FakeDb): IDBDatabase {
  return {
    objectStoreNames: { contains: (name: string) => db.stores.has(name) },
    createObjectStore(name: string) {
      if (db.stores.has(name)) throw Object.assign(new Error(name), { name: 'ConstraintError' });
      db.stores.set(name, new Map());
    },
    transaction(name: string) {
      const store = db.stores.get(name);
      if (store === undefined) throw Object.assign(new Error(name), { name: 'NotFoundError' });
      const tx = { oncomplete: undefined as (() => void) | undefined } as Record<string, unknown>;
      later(() => {
        later(() => (tx['oncomplete'] as (() => void) | undefined)?.());
      });
      tx['objectStore'] = () => ({
        get: (key: string) => fakeRequest(() => store.get(key)),
        put: (value: unknown, key: string) => fakeRequest(() => store.set(key, value)),
        delete: (key: string) => fakeRequest(() => store.delete(key)),
        getAllKeys: () => fakeRequest(() => [...store.keys()]),
      });
      return tx;
    },
  } as unknown as IDBDatabase;
}

function fakeFactory(dbs: Map<string, FakeDb>): IDBFactory {
  return {
    open(name: string, version: number) {
      const req = {} as Record<string, unknown>;
      later(() => {
        const db = dbs.get(name) ?? { version: 0, stores: new Map() };
        dbs.set(name, db);
        req['result'] = connection(db);
        try {
          if (version > db.version) {
            (req['onupgradeneeded'] as (e: { oldVersion: number }) => void)({
              oldVersion: db.version,
            });
            db.version = version;
          }
        } catch (error) {
          req['error'] = error;
          (req['onerror'] as () => void)();
          return;
        }
        (req['onsuccess'] as () => void)();
      });
      return req;
    },
  } as unknown as IDBFactory;
}

describe('T-123 — the handles store (DB_VERSION 2)', () => {
  let dbs: Map<string, FakeDb>;
  const saved = globalThis.indexedDB;

  beforeEach(() => {
    dbs = new Map();
    globalThis.indexedDB = fakeFactory(dbs);
  });
  afterEach(() => {
    globalThis.indexedDB = saved;
  });

  it('a version-1 database opens at 2 with its documents kept', async () => {
    const doc = new Uint8Array([7, 7, 7]);
    dbs.set('bunyan', {
      version: 1,
      stores: new Map([['files', new Map<string, unknown>([['doc/house.bnn', doc]])]]),
    });
    const store = new IndexedDbStore();
    expect(await store.list()).toEqual(['doc/house.bnn']);
    expect(await store.read('doc/house.bnn')).toEqual(doc);
    expect(dbs.get('bunyan')!.version).toBe(2);
    expect([...dbs.get('bunyan')!.stores.keys()].sort()).toEqual(['files', 'handles']);
  });

  it('stores, returns and removes a handle by docKey, apart from the files', async () => {
    const store = new IndexedDbStore();
    const handle = { name: 'house.bnn' } as never;
    await store.write('doc/house.bnn', new Uint8Array([1]));
    await store.putHandle('doc/house.bnn', handle);
    expect(await store.getHandle('doc/house.bnn')).toBe(handle);
    expect(await store.list(), 'a handle is not a file').toEqual(['doc/house.bnn']);
    await store.removeHandle('doc/house.bnn');
    expect(await store.getHandle('doc/house.bnn')).toBeUndefined();
    expect(await store.read('doc/house.bnn')).toEqual(new Uint8Array([1]));
  });
});
