// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * `window.bunyan.toBnn()` and `openBnn(bytes)` (`docs/design/P7_bnn_file_design.md` §2 `surface`,
 * D-20261229-01): an agent saves and opens a `.bnn` without the pickers, whose user gesture it cannot give.
 * No Command: Save and Open edit no Document, and a Command would put a non-undoable verb in the registry.
 */

import type { DocumentContext, StorageAdapter } from '@bunyan/document';

import type { HandleStore } from './bnnFile';
import { storeOpened } from './bnnFile';
import type { BnnZipper } from './bnnZip';
import { bnnBytes, namedSaveOptions } from './documentStorage';

export interface BnnAgentSurface {
  /** The bytes `saveDocument` produces for the current document; nothing is stored. */
  toBnn(): Promise<Uint8Array>;
  /**
   * Design §1's Open row from the `loadBnn` check onward: stored under `docKey(name)`, then opened.
   * Rejects with `loadBnn`'s refusal, storing nothing. Resolves to the store key.
   */
  openBnn(bytes: Uint8Array, name?: string): Promise<string>;
}

/** The name an `openBnn` without one is stored under. */
export const AGENT_OPEN_NAME = 'Untitled';

export function createBnnAgentSurface(deps: {
  readonly doc: Pick<
    DocumentContext,
    'scene' | 'changeFeed' | 'revision' | 'geometryCacheFiles' | 'keyGeometryCache'
  >;
  readonly kernelBuildId: string;
  /** The named save's zip worker, live (respawned by the caller if it failed). */
  readonly zipper: () => BnnZipper;
  readonly store: StorageAdapter;
  readonly handles: HandleStore;
  /** Parks the key and reloads into it (`requestOpen` + reload in the app). */
  readonly requestOpen: (key: string) => void;
}): BnnAgentSurface {
  return {
    async toBnn() {
      await deps.doc.keyGeometryCache();
      return bnnBytes(
        deps.doc.scene,
        namedSaveOptions(deps.doc, deps.kernelBuildId),
        deps.zipper(),
      );
    },
    openBnn(bytes, name = AGENT_OPEN_NAME) {
      return storeOpened(deps, name, bytes);
    },
  };
}
