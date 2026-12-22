// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Real OCCT behind an in-process `KernelClient`, handed out as the narrow `GeometryGateway` alone — for an
 * `apps/` test that projects a seeded view (T-105). The client stays here, under `tests/`, so the app's own
 * files keep D19's one door (`tests/d19-boundary.test.ts`).
 */

import { KernelHost } from '@bunyan/kernel-core';
import { InProcessTransport, KernelClient } from '@bunyan/kernel-client';
import { createOcctKernel } from '@bunyan/kernel-occt';
import type { GeometryGateway } from '@bunyan/document';

export async function occtGateway(): Promise<{
  readonly geometry: GeometryGateway;
  dispose(): void;
}> {
  const kernel = await createOcctKernel();
  const client = new KernelClient(new InProcessTransport(new KernelHost(kernel)));
  return {
    geometry: client,
    dispose() {
      client.dispose();
      kernel.dispose?.();
    },
  };
}
