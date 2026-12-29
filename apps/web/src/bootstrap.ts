// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * apps/web/src/bootstrap.ts — ⚠⚠ THE ONLY FILE IN THE PRODUCT THAT MAY CONSTRUCT A `KernelClient` (D19).
 *
 * `tests/d19-boundary.test.ts` allowlists exactly `apps/<app>/src/bootstrap.ts` for the kernel-client
 * import, and `@bunyan/document` does not even *depend* on the kernel client — so this rule is
 * structural, not a convention. Everything downstream receives narrow seams:
 *   • `DocumentContext` gets a `GeometryGateway` (a `KernelClient` satisfies it structurally) — for
 *     AUTHORING geometry, the only door (D19).
 *   • the renderer gets a `RenderGateway` — a read-only `tessellate`, for DISPLAY.
 *   • agents get `window.bunyan` — the command layer, versioned separately (D22).
 *
 * If you find yourself importing `@bunyan/kernel-client` anywhere else, stop: the capability you are
 * reaching for belongs behind a command (if it authors) or behind the render seam (if it only draws).
 */

import { KernelClient, WorkerTransport } from '@bunyan/kernel-client';
import {
  CORE_COMMANDS,
  CORE_VIEWS,
  DocumentContext,
  createAgentSurface,
  createRegistries,
} from '@bunyan/document';
import type {
  AgentSurface,
  GeometryCacheReader,
  ModelRevision,
  Scene,
  UndoableEdit,
} from '@bunyan/document';

import {
  curtainWallType,
  curtainWallColumnType,
  curtainWallMullionType,
  curtainWallPanelType,
  linearMemberType,
  openingType,
  roofType,
  slabOpeningType,
  SECTION_LIBRARY,
  slabType,
  wallType,
} from '@bunyan/types';

import { documentOptions } from './documentOptions';
import { openCacheIndexInWorker, spawnCacheKeyer } from './storage/documentStorage';
import { SCAFFOLD_TYPES } from './scaffold/types';
import { createRenderGateway } from './render/RenderGateway';
import type { RenderGateway } from './render/RenderGateway';
import { createQueryGateway } from './tool/QueryGateway';
import type { QueryGateway } from './tool/QueryGateway';

/**
 * ⚠⚠ THE REAL, SHIPPED TYPES (`@bunyan/types`) — REGISTERED HERE AS OF ENTRY 70, AND THE APP HAD NEVER
 * LOADED THEM.
 *
 * P5 shipped the D52 baseline `core.wall` in Entry 42, and `scaffold/types.ts` has said *"when P5's types
 * arrive, delete this file and register those instead"* since P4. Nobody did, so the app ran on
 * `core.wall.v1` — a `{length, height}` box-layer wall with **no baseline at all**. That is not a cosmetic
 * gap: the P4.5 wall tool collects a START POINT and an END POINT, and there is nowhere to put them on a
 * wall parameterised by length. **The tool layer is what made the omission visible** (design §0).
 *
 * ⚠ The scaffold type is deliberately still registered, and NOT because it is still wanted. A document
 * saved before this entry names `core.wall.v1`; dropping the Type would make those elements `unbuildable`
 * (D43 — preserved verbatim, surfaced in the Problems panel, never dropped), which is *correct* behaviour
 * and a pointless demotion of somebody's saved file. It is relabelled so no one authors a new one.
 */
const SHIPPED_TYPES = [
  wallType,
  openingType,
  slabType,
  slabOpeningType,
  roofType,
  linearMemberType,
  curtainWallType,
  curtainWallColumnType,
  curtainWallPanelType,
  curtainWallMullionType,
];

export interface KernelMeta {
  readonly name: string;
  readonly kernelVersion: string;
  readonly buildId: string;
}

/**
 * A document to boot FROM — a scene loaded from a stored `.bnn` (persistence, plan P4 step 5). Absent ⇒
 * the app boots empty and the shell seeds its demo scene. Present ⇒ the doc is constructed over this
 * scene with nothing built; the caller builds the keep-live set from the recipe (D66 §3b).
 */
export interface InitialDocument {
  readonly scene: Scene;
  readonly journal?: readonly UndoableEdit[] | undefined;
  readonly revision?: ModelRevision | undefined;
  /** The file's `geometry-cache/` (D29), restored only under this install's secret. */
  readonly cache?: GeometryCacheReader | undefined;
}

export interface BunyanApp {
  readonly doc: DocumentContext;
  /** The read-only tessellation seam for the renderer. */
  readonly render: RenderGateway;
  /**
   * The read-only SPATIAL-QUERY seam for the tool layer (P4.5 §4, Tier 2). Same argument as
   * `RenderGateway`: it answers questions and authors nothing. See `tool/QueryGateway.ts`.
   */
  readonly query: QueryGateway;
  /** What the kernel reported at handshake — build id feeds the service-worker cache key (D11). */
  readonly kernel: KernelMeta;
  readonly agent: AgentSurface;
  dispose(): void;
}

/** `installSecret` absent ⇒ the doc neither restores nor writes a geometry cache (D29). */
export async function bootstrap(
  initial?: InitialDocument,
  installSecret?: Uint8Array,
): Promise<BunyanApp> {
  // The real OCCT kernel. Swapping it for the mock is this one URL (the transport-agnostic promise).
  const worker = new Worker(new URL('@bunyan/kernel-occt/worker', import.meta.url), {
    type: 'module',
  });
  const client = new KernelClient(new WorkerTransport(worker));

  // Booting instantiates a ~14 MB `.wasm`; the worker queues messages behind `ready`, so this awaits
  // the first real reply rather than a dropped one.
  const handshake = await client.handshake();

  const registries = createRegistries();
  for (const command of CORE_COMMANDS) registries.commands.register(command);
  for (const view of CORE_VIEWS) registries.views.register(view);
  for (const type of SHIPPED_TYPES) registries.types.register(type);
  // The palette (D33): a tool copies an entry into the scene with core.createSection; nothing builds from it.
  for (const section of SECTION_LIBRARY) registries.sections.register(section);
  // Legacy, for saved documents only — see SHIPPED_TYPES above.
  for (const type of SCAFFOLD_TYPES) registries.types.register(type);

  // The named save keys each scene value here, off the main thread (T-081); only a cache-writing doc needs it.
  const keyWorker = installSecret === undefined ? undefined : spawnCacheKeyer();
  const doc = new DocumentContext(
    documentOptions(
      registries,
      client,
      handshake.kernel.buildId,
      initial,
      installSecret,
      openCacheIndexInWorker,
      keyWorker?.keyer,
    ),
  );
  // The cache index is parsed and MAC-checked on a worker, before anything builds (T-061).
  await doc.openGeometryCache();

  // Opening a saved file builds NOTHING here (D66 §3b, T-006): the caller builds what the camera sees
  // with `rebuildOnly` (`view/keepLive.ts`), and every aggregate FORCES the rest (§3c).

  // ⚠ The agent surface is CREATED here but NOT wired to `window` here. Under React StrictMode the boot
  // effect mounts twice, and the first (discarded) app is disposed before it is ever seeded — so wiring
  // `window.bunyan` inside `bootstrap()` would race the dead document onto the global (its scene empty,
  // its kernel already terminated). App wires `window.bunyan` on the SURVIVING app alone (D22).
  const agent = createAgentSurface(doc);

  const render = createRenderGateway(client);
  const query = createQueryGateway(client);

  return {
    doc,
    render,
    query,
    kernel: {
      name: handshake.kernel.name,
      kernelVersion: handshake.kernel.kernelVersion,
      buildId: handshake.kernel.buildId,
    },
    agent,
    dispose(): void {
      client.dispose();
      worker.terminate();
      keyWorker?.terminate();
    },
  };
}
