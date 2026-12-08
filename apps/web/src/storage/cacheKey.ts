// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The per-document key worker (T-081, design `P5_step9_D29_bnn_cache_design.md` §2b, §5 the T-079
 * paragraph): the document posts one scene value, structured-cloned (the only clone), and the worker
 * transfers back every root's input key and sorted hosted ids, so a named save keys nothing on the main
 * thread.
 *
 * ⚠ Imports only `@bunyan/document/cachekey`, whose runtime graph is cachekey, cachesign, joins, scene,
 * entities and designoptions: no kernel and no build code.
 */

import {
  cacheKeyReplyJson,
  type CacheKeyReply,
  type CacheKeyRequest,
  type CacheKeyer,
} from '@bunyan/document/cachekey';

export type { CacheKeyRequest };

/** The worker side: one request, one reply under its `seq`. */
export function handleCacheKeyRequest(request: CacheKeyRequest): CacheKeyReply {
  return { seq: request.seq, json: cacheKeyReplyJson(request.scene) };
}

/** What the worker transfers with a reply: its one buffer. */
export function cacheKeyTransfer(reply: CacheKeyReply): ArrayBuffer[] {
  return [reply.json.buffer as ArrayBuffer];
}

/** What the keyer needs of a `Worker`, so a node test can stand in for one. */
export interface CacheKeyPort {
  postMessage(message: CacheKeyRequest): void;
  addEventListener(type: 'message', listener: (event: { data: CacheKeyReply }) => void): void;
  addEventListener(type: 'error', listener: (event: { message?: string }) => void): void;
}

/**
 * The posting side, for one long-lived worker. The worker answers in order, so each reply settles the oldest
 * pending request; the document drops one whose `seq` is not the one it posted. A worker `error` settles
 * every pending request `undefined`, and every later one: the save keys in process.
 */
export function cacheKeyerOn(port: CacheKeyPort): CacheKeyer {
  const pending: ((reply: CacheKeyReply | undefined) => void)[] = [];
  let failed = false;
  port.addEventListener('message', ({ data }) => {
    pending.shift()?.(data);
  });
  port.addEventListener('error', () => {
    failed = true;
    for (const settle of pending.splice(0)) settle(undefined);
  });
  return (request) =>
    failed
      ? Promise.resolve(undefined)
      : new Promise((resolve) => {
          pending.push(resolve);
          port.postMessage(request);
        });
}
