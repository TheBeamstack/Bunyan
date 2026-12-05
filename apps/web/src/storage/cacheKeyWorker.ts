// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/** The key worker's entry (T-081): `handleCacheKeyRequest` per message, its buffer transferred. */

import { cacheKeyTransfer, handleCacheKeyRequest, type CacheKeyRequest } from './cacheKey';

const scope = self as unknown as DedicatedWorkerGlobalScope;

scope.addEventListener('message', (event: MessageEvent<CacheKeyRequest>) => {
  const reply = handleCacheKeyRequest(event.data);
  scope.postMessage(reply, cacheKeyTransfer(reply));
});
