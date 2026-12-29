// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The P4 shell. Boots the kernel through `bootstrap()`, seeds a scaffold wall through the command
 * layer, and gives it an editing UI: a registry-generated ribbon and a schema-driven property panel.
 * The spine it proves, end to end:
 *
 *     ribbon / property panel ─►  dispatch  ─►  DocumentContext.execute (D19)  ─►  OCCT kernel
 *                                                     │
 *                                     parts (D30) ────┴──► tessellate ──► three.js viewport
 *
 * ⚠ APP HOLDS NO KERNEL CLIENT. It holds a `DocumentContext` (author) and a `RenderGateway` (draw),
 * both handed over by `bootstrap.ts` — the one file allowed to touch `@bunyan/kernel-client` (D19). The
 * ribbon and panel reach the document only through `dispatch`, the one door every actor shares.
 *
 * ⚠ REFRESH MODEL. `DocumentContext` is not React-reactive: a command mutates the scene + the WASM heap
 * in place. So a successful `dispatch` bumps `version`, and everything derived (the render parts, the
 * selected element, its quantities) recomputes from the document. Picking (P4 step 4), storage (step 5)
 * and WebGPU (step 6) build on this spine without reshaping it.
 */

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';

import { bootstrap } from './bootstrap';
import type { BunyanApp, InitialDocument } from './bootstrap';
import { seedFixture } from './scaffold/fixtures';
import {
  createStore,
  deleteDocument,
  docName,
  installSecret,
  latestAutosaveKey,
  listDocKeys,
  namedSaveOptions,
  readInitial,
  requestOpen,
  saveDocumentBytes,
  spawnBnnZipper,
  takeOpenRequest,
} from './storage/documentStorage';
import { browserFileAccess, openFromFile, saveToFile } from './storage/bnnFile';
import type { BnnZipper } from './storage/bnnZip';
import { createBnnAgentSurface } from './storage/agentBnn';
import { createIdleCacheExporter, type IdleCacheExporter } from './storage/idleCacheExport';
import type { IndexedDbStore } from './storage/indexeddb';
import { ViewportCanvas } from './render/ViewportCanvas';
import type { HandleDrop, PointerSample } from './render/ViewportCanvas';
import type { RenderPart, PickResult } from './render/Viewport';
import { useToolController } from './tool/useToolController';
import { TOOLS } from './tool/tools';
import { cornerDragPlan, type DragTarget } from './tool/drag';
import { baselineHandles, type DragHandle } from './tool/handles';
import {
  EMPTY_FILTER,
  isPartVisible,
  isPristine,
  toggleHidden,
  toggleInSet,
  type ViewFilter,
} from './view/viewFilter';
import { encodeSubShapeRef } from '@bunyan/protocol';
import { Ribbon } from './ui/Ribbon';
import { PropertyPanel } from './ui/PropertyPanel';
import { LicensesScreen } from './ui/LicensesScreen';
import { PlanPanel } from './ui/PlanPanel';
import { SchedulePanel, type ScheduleEntry } from './ui/SchedulePanel';
import { RoomsPanel, type RoomEntry } from './ui/RoomsPanel';
import { roomLine } from './view/roomList';
import { planLabels } from './view/planLabels';
import { planDimensions } from './view/planDimensions';
import { planGrids } from './view/planGrids';
import { formatError, isSuperseded } from './edit/runner';
import { createDocLock, type DocLock } from './edit/docLock';
import { pickViews } from './view/viewPick';
import { buildKeepLive } from './view/keepLive';
import type { CameraView } from './view/keepLive';
import type { Dispatch } from './edit/runner';
import { withUiRefresh } from './edit/agentRefresh';
import {
  Autosave,
  describeCommands,
  dispatchView,
  elevationOf,
  type BrokenReference,
  type CommandDescriptor,
  type Dimension,
  type DimensionMeasurement,
  type Element,
  type ElementId,
  type ExecuteOptions,
  type Params,
  type PartQuantity,
  type UndoableEdit,
  type ViewDescriptor,
  type ViewResult,
} from '@bunyan/document';
import './App.css';

/** A stable per-part display palette (foundation-pass placeholder for real material appearance). */
const PART_COLORS = [0x9aa0a6, 0xf4d35e, 0xe8e8e8, 0x7fb069, 0xc45b5b];

/** The selected element's parts render in this colour — a display recolour (design §5/§8), not a mesh
 *  change. It rides the batch's instance-colour swap, so selecting never re-tessellates. */
const SELECTION_COLOR = 0x4aa3ff;

/** Hover (design §5, Q6). Same recolour path as selection — a per-frame instance-colour swap, never a
 *  re-tessellation. Selection wins over hover when an element is both. */
const HOVER_COLOR = 0x8fd0ff;

/**
 * Commands the generated ribbon does NOT render. See the `commands` memo for the argument.
 *
 * ⚠ `core.array` refuses by design, so a button for it is a control that cannot work.
 */
const RIBBON_WITHHELD: ReadonlySet<string> = new Set(['core.array']);

/**
 * One id per gesture, monotonic for the life of the tab.
 *
 * ⚠ A COUNTER RATHER THAN A CLOCK OR A RANDOM, and it matters: `transactionId` groups CONSECUTIVE edits
 * (`UndoStack.takeUndoGroup`), so two gestures must never collide — and `Date.now()` collides outright
 * for two drags inside the same millisecond, which a fast corner-drag can produce. Uniqueness is the
 * whole requirement; there is nothing to read in the value.
 */
let gestureSeq = 0;
const nextGestureId = (): number => ++gestureSeq;

type Status =
  | { readonly kind: 'booting' }
  | { readonly kind: 'ready' }
  | { readonly kind: 'error'; readonly message: string };

export function App() {
  const [app, setApp] = useState<BunyanApp | null>(null);
  const [status, setStatus] = useState<Status>({ kind: 'booting' });
  /**
   * THE SELECTION SET (P4.5 §7, owner Q6 — Entry 67 was single-select).
   * ⚠ Insertion-ordered, so "the primary selection" the panels show is simply the LAST one added — which
   * is what every CAD tool means by it, and it keeps the property panel honest without a second state.
   */
  const [selection, setSelection] = useState<ReadonlySet<ElementId>>(() => new Set());
  /** The element under the cursor — hover highlighting (design §5). Display only; never the model. */
  const [hoveredId, setHoveredId] = useState<ElementId | null>(null);
  // The last face the user clicked (P4 step 4) — carries its `SubShapeRef`. This is the substrate
  // P4.5 places a window on: a picked face resolves to a token no human ever types.
  const [picked, setPicked] = useState<PickResult | null>(null);
  // View state (P4.5 design §7) — hide/isolate/type/discipline. App-layer, touches no contract: it
  // decides what the viewport draws, never what the model is.
  const [filter, setFilter] = useState<ViewFilter>(EMPTY_FILTER);
  const [quantities, setQuantities] = useState<readonly PartQuantity[]>([]);
  const [banner, setBanner] = useState<string | null>(null);
  // Bumped after every committed edit — the signal that the document changed under React's feet.
  const [version, bump] = useReducer((n: number) => n + 1, 0);
  // Bumped after every lazy-build batch (D66 §3b). NOT `version`: a build is not an edit, so it must
  // not trigger autosave (domain rule 17); it only changes what is drawable.
  const [built, bumpBuilt] = useReducer((n: number) => n + 1, 0);
  /** The camera as last reported by the viewport — the keep-live set's input. Runtime state only. */
  const [view, setView] = useState<CameraView | null>(null);
  /** Edits and lazy builds both commit into the document; this serialises them (`edit/docLock.ts`). */
  const docLock = useMemo(createDocLock, []);
  // T-003 — the in-app open-source-licences screen. App-layer only; touches no document state.
  const [showLicenses, setShowLicenses] = useState(false);

  /** The primary selection — what the property panel and quantities show. Last one added (see above). */
  const selectedId = useMemo<ElementId | null>(() => {
    let last: ElementId | null = null;
    for (const id of selection) last = id;
    return last;
  }, [selection]);

  /** Replace the whole selection with one element (or clear it). */
  const selectOnly = useCallback((id: ElementId | null): void => {
    setSelection(id === null ? new Set() : new Set([id]));
  }, []);

  /** Add/remove one element from the selection — Ctrl/Cmd/Shift-click (Q6). */
  const toggleSelected = useCallback((id: ElementId): void => {
    setSelection((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  // ---- Persistence (browser storage, plan P4 step 5). The store + autosave live in a ref (plain
  //      objects, not React state); the file list / current name / recover offer are state. ----------
  const storageRef = useRef<{ store: IndexedDbStore; autosave: Autosave } | null>(null);
  /** The named save's zip worker (T-058), spawned on the first save. */
  const zipperRef = useRef<BnnZipper | null>(null);
  const [savedDocs, setSavedDocs] = useState<readonly string[]>([]);
  /** The store key of the document currently open (a `doc/…bnn`), or null for the unsaved demo/scratch. */
  const [currentDoc, setCurrentDoc] = useState<string | null>(null);
  const [saveName, setSaveName] = useState('');
  /** A newer autosave than this session was offered on boot — its store key, to recover on demand. */
  const [recoverKey, setRecoverKey] = useState<string | null>(null);
  const [autosavedAt, setAutosavedAt] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    let started: BunyanApp | null = null;

    void (async () => {
      try {
        // Persistence boot (plan P4 step 5). If a file was chosen (reload-based open), load it; else
        // boot empty and seed the demo. A stored file that fails to parse falls back to the demo rather
        // than bricking the app — a `.bnn` is a file a user can be sent (D43 spirit).
        const store = createStore();
        const openKey = takeOpenRequest();
        let initial: InitialDocument | undefined;
        if (openKey !== null) {
          try {
            initial = await readInitial(store, openKey);
          } catch {
            initial = undefined;
          }
        }

        // No secret (storage refused) ⇒ boot as before, with no geometry cache restored or written.
        const secret = await installSecret(store).catch(() => undefined);
        const bunyan = await bootstrap(initial, secret);
        started = bunyan;
        // Unmounted while the ~14 MB kernel was booting (StrictMode double-mount): dispose it now,
        // because the cleanup below ran before `started` was set.
        if (!live) {
          bunyan.dispose();
          return;
        }

        let selectId: ElementId | null;
        if (initial === undefined) {
          // `?fixture=<name>` seeds a browser check's fixture house (`scaffold/fixtures.ts`), else the demo.
          selectId = await seedFixture(
            bunyan.doc,
            new URLSearchParams(window.location.search).get('fixture'),
          );
        } else {
          // An opened file: select its first element so the panel has something to show.
          selectId = Object.keys(bunyan.doc.scene.elements)[0] ?? null;
        }
        if (!live) return;

        storageRef.current = { store, autosave: new Autosave(store) };
        setCurrentDoc(openKey !== null && openKey.startsWith('doc/') ? openKey : null);
        setSavedDocs(await listDocKeys(store));
        if (!live) return;
        // Offer recovery only on a fresh (non-open) boot: a newer autosave than any file means the last
        // session ended with unsaved work.
        if (openKey === null) {
          const latest = latestAutosaveKey(await store.list());
          if (!live) return;
          if (latest !== undefined) setRecoverKey(latest);
        }

        // ⚠ Wire the agent surface (D22) HERE, on the surviving app only — never inside `bootstrap()`,
        // or StrictMode's discarded first mount races its dead, unseeded document onto the global.
        // ⚠ Wrapped so an agent edit REFRESHES THE VIEW like a human edit does (the D19 equivalence gap
        // Entry 26 found): `bump` is React's stable reducer dispatch, safe to close over here.
        // T-124: `toBnn` / `openBnn` save and open without the pickers (P7 design §2 `surface`).
        window.bunyan = {
          ...withUiRefresh(bunyan.agent, bump, docLock),
          ...createBnnAgentSurface({
            doc: bunyan.doc,
            kernelBuildId: bunyan.kernel.buildId,
            zipper: () => {
              if (zipperRef.current?.failed !== false) zipperRef.current = spawnBnnZipper();
              return zipperRef.current;
            },
            store,
            handles: store,
            requestOpen: (key) => {
              requestOpen(key);
              window.location.reload();
            },
          }),
        };

        setApp(bunyan);
        // `setSelection` is a setState (stable), so the boot effect keeps its empty dep list.
        setSelection(selectId === null ? new Set() : new Set([selectId]));
        setStatus({ kind: 'ready' });
      } catch (error) {
        if (!live) return;
        setStatus({ kind: 'error', message: formatError(error) });
      }
    })();

    return () => {
      live = false;
      started?.dispose();
    };
  }, []);

  // ---- Lazy build (D66 §3a/§3b, T-006). An opened file boots with nothing built; whenever the camera
  //      settles or the selection moves, build what is now kept live and not yet built — the camera's
  //      level first, then outward, redrawing after each batch. The first batch IS the first paint. ----
  useEffect(() => {
    if (app === null || view === null) return;
    docLock
      .run(() => buildKeepLive(app.doc, view, selection, bumpBuilt))
      .catch((error: unknown) => {
        setBanner(formatError(error));
      });
  }, [app, view, selection, docLock]);

  // ---- Idle cache export (D29 R4, T-059). Every commit, an edit's (`version`) or a build's (`built`),
  //      queues its rebuilt roots; idle time exports them under the doc lock so a named save never does.
  const exporterRef = useRef<IdleCacheExporter | null>(null);
  useEffect(() => {
    if (app === null) return;
    const exporter = createIdleCacheExporter(app.doc, docLock, undefined, (error: unknown) => {
      setBanner(formatError(error));
    });
    exporterRef.current = exporter;
    return () => {
      exporter.dispose();
      exporterRef.current = null;
    };
  }, [app, docLock]);
  useEffect(() => {
    exporterRef.current?.kick();
  }, [app, version, built]);

  // ---- Autosave (plan P4 step 5). After a real edit, debounce, then snapshot the whole `.bnn` into the
  //      ring. ⚠ The journal is `changeFeed()`, NEVER `history()` (the moat-losing bug). Recovery is an
  //      ordinary load of the snapshot, so it goes through the exact path a normal open does. ----------
  useEffect(() => {
    if (app === null || version === 0) return; // nothing to save on the pristine boot
    const storage = storageRef.current;
    if (storage === null) return;
    const handle = setTimeout(() => {
      void (async () => {
        try {
          // ⚠ `snapshotScene`, never `snapshot(saveBnn(...))`: it is what keeps the cache out (D29 R7).
          const key = await storage.autosave.snapshotScene(app.doc.scene, {
            kernelBuildId: app.kernel.buildId,
            journal: app.doc.changeFeed(),
            revision: app.doc.revision,
          });
          setAutosavedAt(key);
        } catch {
          // An autosave failure must never surface as a user error; the next edit tries again.
        }
      })();
    }, 1500);
    return () => {
      clearTimeout(handle);
    };
  }, [app, version]);

  /** The File System Access pickers where the browser has them, else the download/input fallback (T-123). */
  const fileAccess = useMemo(() => browserFileAccess(), []);
  /** The open document's file, when its stored handle needs a click to write again (P7 design §3). */
  const [resumeFile, setResumeFile] = useState<string | null>(null);
  useEffect(() => {
    const storage = storageRef.current;
    setResumeFile(null);
    if (currentDoc === null || storage === null) return;
    let live = true;
    void (async () => {
      const handle = await storage.store.getHandle(currentDoc);
      if (handle === undefined) return;
      const permission = await handle.queryPermission({ mode: 'readwrite' });
      if (live && permission === 'prompt') setResumeFile(handle.name);
    })().catch(() => undefined);
    return () => {
      live = false;
    };
  }, [currentDoc]);

  /**
   * Save (through the stored handle, no picker) or Save As the current scene to a `.bnn` file, and to the
   * browser store under the same name (`storage/bnnFile.ts`). Uses the journal, not the undo stack.
   */
  const saveDoc = useCallback(
    async (name: string, mode: 'save' | 'saveAs'): Promise<void> => {
      const storage = storageRef.current;
      if (app === null || storage === null) return;
      const trimmed = name.trim();
      if (trimmed === '') return;
      try {
        const outcome = await saveToFile(
          { store: storage.store, handles: storage.store, access: fileAccess },
          trimmed,
          mode,
          async () => {
            if (zipperRef.current?.failed !== false) zipperRef.current = spawnBnnZipper();
            await app.doc.keyGeometryCache();
            const saved = await saveDocumentBytes(
              storage.store,
              trimmed,
              app.doc.scene,
              namedSaveOptions(app.doc, app.kernel.buildId),
              zipperRef.current,
            );
            return saved.bytes;
          },
        );
        if (outcome.kind === 'cancelled') return;
        setCurrentDoc(outcome.key);
        setResumeFile(null);
        setSavedDocs(await listDocKeys(storage.store));
        setBanner(
          outcome.kind === 'downloaded' ? `Downloaded “${trimmed}.bnn”` : `Saved “${trimmed}”`,
        );
      } catch (error) {
        setBanner(formatError(error));
      }
    },
    [app, fileAccess],
  );

  /** Open a stored document by reloading into it (see `documentStorage.ts` — reload-based open). */
  const openDoc = useCallback((key: string): void => {
    requestOpen(key);
    window.location.reload();
  }, []);

  /** Open a `.bnn` file from disk: checked, stored, then reloaded into (`storage/bnnFile.ts`). */
  const openFile = useCallback(async (): Promise<void> => {
    const storage = storageRef.current;
    if (storage === null) return;
    try {
      const outcome = await openFromFile({
        store: storage.store,
        handles: storage.store,
        access: fileAccess,
        requestOpen,
      });
      if (outcome.kind === 'opened') window.location.reload();
      else if (outcome.kind === 'refused') setBanner(`Not opened: ${outcome.message}`);
    } catch (error) {
      setBanner(formatError(error));
    }
  }, [fileAccess]);

  /** "Resume saving to file": one click grants write permission again, with no picker (P7 design §3). */
  const resumeSaving = useCallback(async (): Promise<void> => {
    const storage = storageRef.current;
    if (storage === null || currentDoc === null) return;
    try {
      const handle = await storage.store.getHandle(currentDoc);
      if ((await handle?.requestPermission({ mode: 'readwrite' })) === 'granted')
        setResumeFile(null);
    } catch (error) {
      setBanner(formatError(error));
    }
  }, [currentDoc]);

  const deleteDoc = useCallback(async (key: string): Promise<void> => {
    const storage = storageRef.current;
    if (storage === null) return;
    await deleteDocument(storage.store, storage.store, key);
    setSavedDocs(await listDocKeys(storage.store));
  }, []);

  /**
   * THE ONE DOOR, as a bound function (D19). Wraps `doc.execute`: on success it bumps `version` so the
   * viewport and panels re-derive; on a real failure it raises the banner; a superseded drag frame is
   * swallowed silently (the newer frame is already on its way). It never throws — callers read the
   * returned edit (`null` ⇒ rejected/superseded).
   */
  const dispatch = useCallback<Dispatch>(
    async (
      commandId: string,
      args: Params,
      options?: ExecuteOptions,
    ): Promise<UndoableEdit | null> => {
      if (app === null) return null;
      try {
        const edit = await docLock.run(() => app.doc.execute(commandId, args, options ?? {}));
        setBanner(null);
        bump();
        return edit;
      } catch (error) {
        if (isSuperseded(error)) return null;
        setBanner(formatError(error));
        return null;
      }
    },
    [app, docLock],
  );

  const onEditError = (e: unknown): void => {
    setBanner(formatError(e));
  };
  const undo = useCallback(() => {
    if (app === null) return;
    void docLock.run(() => app.doc.undo()).then(bump, onEditError);
  }, [app, docLock]);
  const redo = useCallback(() => {
    if (app === null) return;
    void docLock.run(() => app.doc.redo()).then(bump, onEditError);
  }, [app, docLock]);

  // ---- Derived state. Recomputed whenever the document changes (`version`) or selection moves. -----

  /**
   * ⚠⚠ ONE COMMAND IS WITHHELD FROM THE GENERATED RIBBON, AND THE REASON IS NOT TASTE.
   *
   * `core.array` is a **registered shape that REFUSES by design** — it is in the registry so the
   * contract and the agent surface carry it, not because a human can drive it from a button. Rendering
   * it generates a control whose every press is a typed failure, which teaches a user that the ribbon
   * lies. ⚠ The withholding is HERE, in the app, and deliberately not in `describeCommands`: that lives
   * in `@bunyan/document` and is the AGENT's list too (D22), where the verb genuinely belongs. A UI
   * decision does not get to edit a contract — this is the D47 line read in the correct direction.
   *
   * ⚠ It is a LIST, not a special case, so the next such verb is one entry rather than one more `if`.
   */
  const commands = useMemo<readonly CommandDescriptor[]>(
    () =>
      app === null
        ? []
        : describeCommands(app.doc.registries).filter((c) => !RIBBON_WITHHELD.has(c.name)),
    [app],
  );

  // ⚠ `version` is a dependency on purpose — the eslint exhaustive-deps rule cannot see that `app.doc`
  // is mutable, but a commit changes what these reads return without changing `app`.
  const elements = useMemo<readonly Element[]>(
    () => (app === null ? [] : Object.values(app.doc.scene.elements)),
    [app, version],
  );

  /** Every built element's parts, flattened for the viewport — a building is many solids (D30). Each
   *  carries its identity (element id, part name, stable `nodeId`) so the viewport can cache a mesh
   *  against it and re-tessellate only what changed (step 2b). */
  const renderParts = useMemo<readonly RenderPart[]>(() => {
    if (app === null) return [];
    const out: RenderPart[] = [];
    for (const element of elements) {
      const parts = app.doc.partsOf(element.id);
      if (parts === undefined) continue;
      // ⚠ Selection is a SET now (Q6), so this is a membership test, not an equality one. Hover is the
      // same mechanism one step weaker, and SELECTION WINS when an element is both — otherwise moving the
      // cursor over your own selection would appear to deselect it.
      const isSelected = selection.has(element.id);
      const isHovered = !isSelected && element.id === hoveredId;
      parts.forEach((part, i) => {
        // Hide/isolate/type/discipline (design §7): a filtered-out part is simply absent from the array,
        // so the viewport's diff removes it — no separate "hidden" path in the renderer.
        if (!isPartVisible(filter, element.id, element.typeId, part.discipline)) return;
        out.push({
          elementId: element.id,
          nodeId: part.nodeId,
          partName: part.name,
          handle: part.handle,
          // Selection and hover are display recolours (design §5/§8): a changed colour for an unchanged
          // handle is the batch's cheap instance-colour swap, never a re-tessellation.
          color: isSelected
            ? SELECTION_COLOR
            : isHovered
              ? HOVER_COLOR
              : PART_COLORS[i % PART_COLORS.length]!,
        });
      });
    }
    return out;
  }, [app, elements, version, built, selection, hoveredId, filter]);

  /** The types + disciplines actually present in the scene — the universe the View filter offers. */
  const present = useMemo(() => {
    if (app === null)
      return { types: [] as { id: string; label: string }[], disciplines: [] as string[] };
    const typeIds = new Set<string>();
    const disciplines = new Set<string>();
    for (const element of elements) {
      typeIds.add(element.typeId);
      app.doc.partsOf(element.id)?.forEach((p) => disciplines.add(p.discipline));
    }
    const types = [...typeIds].map((id) => ({
      id,
      label: app.doc.registries.types.get(id)?.label ?? id,
    }));
    return { types, disciplines: [...disciplines].sort() };
  }, [app, elements, version, built]);

  /**
   * ⚠ THE TWO FAILURE STATES THE DOCUMENT MODEL EXISTS TO EXPOSE (P4 step 10). An element the app cannot
   * build (an unregistered/future Type — a Miqdar column, a plugin) is NOT dropped: it round-trips
   * verbatim through save (D43), so it must be SHOWN, not silently skipped. Likewise a broken host ref
   * (domain rule 3). The viewport can't draw either (no geometry), so they surface here instead — the one
   * thing D43 forbids is an unbuildable element being invisible.
   */
  const problems = useMemo(() => {
    if (app === null) return { unbuildable: [], broken: [] };
    return { unbuildable: app.doc.unbuildable(), broken: app.doc.brokenRefs() };
  }, [app, version, built]);

  const unbuildableIds = useMemo(
    () => new Set(problems.unbuildable.map((u) => u.elementId)),
    [problems],
  );

  /** The hovered element's display name — never its id (D44: an id is opaque and is not a name). */
  const hoveredName = useMemo<string | null>(() => {
    if (hoveredId === null) return null;
    const element = elements.find((e) => e.id === hoveredId);
    return element?.name ?? null;
  }, [elements, hoveredId]);

  const selected = useMemo(() => {
    if (app === null || selectedId === null) return null;
    const element = app.doc.scene.elements[selectedId];
    if (element === undefined) return null;
    const type = app.doc.registries.types.get(element.typeId);
    if (type === undefined) return null;
    return { element, type };
  }, [app, selectedId, version]);

  /**
   * ⚠⚠ THE DRAG TARGETS — every element the corner-drag may touch, read as AUTHORED FACTS and not
   * classified here (`drag.ts`'s header: the app proposes, the document disposes).
   *
   * It is the whole scene rather than the selection, and that asymmetry is the corner-drag itself: the
   * HANDLES are minted from the selection (identity comes from what the user selected), but the PEERS
   * are found by coordinate across everything on the same Level — dragging one wall of three and leaving
   * its neighbours behind does not move a corner, it opens one.
   */
  const dragTargets = useMemo<readonly DragTarget[]>(() => {
    if (app === null) return [];
    return Object.values(app.doc.scene.elements).map((element) => ({
      elementId: element.id,
      params: element.params,
      ...(element.hostId === undefined ? {} : { hostId: element.hostId }),
      ...(element.containerId === undefined ? {} : { containerId: element.containerId }),
    }));
  }, [app, version]);

  /**
   * The gizmo: one grab handle per baseline endpoint of the SELECTION.
   *
   * ⚠ The z is the LEVEL's elevation, never 0 — a D52 baseline is 2D in the Level plane, so a first-floor
   * wall's handles belong 3 m up. Getting this wrong stacks every storey's gizmo on the ground.
   */
  const dragHandles = useMemo<readonly DragHandle[]>(() => {
    if (app === null || selection.size === 0) return [];
    const scene = app.doc.scene;
    return baselineHandles(
      dragTargets.filter((t) => selection.has(t.elementId)),
      (target) => elevationOf(scene, scene.elements[target.elementId]?.containerId),
    );
  }, [app, dragTargets, selection, version]);

  /**
   * ⚠⚠ A CORNER-DRAG COMMITS AS **ONE** UNDO, AND THAT ID IS THE FEATURE (D23, owner-ruled Q5).
   *
   * `cornerDragPlan` returns one `core.setParams` per wall sharing the corner; every one of them goes
   * through `dispatch` under a SINGLE `transactionId`, so three walls dragged together are three edits
   * and exactly one `Ctrl+Z`. ⚠ The half-undone state this prevents is not untidy — it is a corner left
   * OPEN, a model the user never authored that the join resolver will faithfully resolve. Entry 86
   * measured it, and it only works at all because the same entry fixed `withUiRefresh`, which was
   * silently discarding this very argument.
   *
   * ⚠ SEQUENTIAL, not `Promise.all`: `transactionId` groups CONSECUTIVE edits, so interleaving them
   * with another actor's would split the group. And it stops on the first refusal rather than pressing
   * on — half a corner committed is the exact state the transaction exists to prevent.
   */
  const onHandleDrop = useCallback(
    ({ handle, to }: HandleDrop): void => {
      const plan = cornerDragPlan(
        dragTargets,
        { elementId: handle.elementId, end: handle.end },
        to,
      );
      if (plan === null) return; // the corner did not move, or the endpoint is gone
      const transactionId = `corner-drag-${nextGestureId()}`;
      void (async () => {
        for (const command of plan.commands) {
          const edit = await dispatch(command.commandId, command.args as Params, { transactionId });
          if (edit === null) return;
        }
      })();
    },
    [dragTargets, dispatch],
  );

  /** The plan the picker chose (T-088); `null` or a deleted id falls back to the first plan. */
  const [chosenPlanId, setChosenPlanId] = useState<string | null>(null);
  const views = useMemo(
    () => pickViews(app?.doc.scene.views, chosenPlanId),
    [app, chosenPlanId, version],
  );
  const isElement = useCallback(
    (id: string): boolean => app?.doc.scene.elements[id] !== undefined,
    [app],
  );
  const plan = useProjection(app, views.plan, version, docLock);
  const elevation = useProjection(app, views.elevation, version, docLock);

  const [schedules, setSchedules] = useState<readonly ScheduleEntry[]>([]);

  /**
   * Every stored schedule, re-evaluated on every committed edit as the plan is (design §3: a schedule is
   * a projection, so nothing is stored). Under the doc lock: `evaluateSchedule` FORCEs the build. One
   * schedule's error is shown in its own table and costs no other.
   */
  useEffect(() => {
    if (app === null) {
      setSchedules([]);
      return;
    }
    let live = true;
    const definitions = Object.values(app.doc.scene.schedules ?? {});
    void Promise.all(
      definitions.map((definition) =>
        docLock
          .run(() => app.doc.evaluateSchedule(definition))
          .then(
            (result): ScheduleEntry => ({
              id: definition.id,
              name: definition.name,
              result,
              error: null,
            }),
            (error: unknown): ScheduleEntry => ({
              id: definition.id,
              name: definition.name,
              result: null,
              error: formatError(error),
            }),
          ),
      ),
    ).then((entries) => {
      if (live) setSchedules(entries);
    });
    return () => {
      live = false;
    };
  }, [app, version, docLock]);

  const [rooms, setRooms] = useState<readonly RoomEntry[]>([]);

  /**
   * Every Space, re-measured on every committed edit as the schedules are (design §1: the room is a query,
   * nothing stored). Under the doc lock so no edit lands mid-measure. One Space's error is shown on its
   * own line and costs no other.
   */
  useEffect(() => {
    if (app === null) {
      setRooms([]);
      return;
    }
    let live = true;
    const spaces = Object.values(app.doc.scene.containers).filter((c) => c.kind === 'space');
    void Promise.all(
      spaces.map((space) =>
        docLock
          .run(() => Promise.resolve().then(() => app.doc.roomMetrics(space.id)))
          .then(
            (metrics): RoomEntry => ({
              spaceId: space.id,
              name: space.name,
              line: roomLine(space, metrics),
              error: null,
            }),
            (error: unknown): RoomEntry => ({
              spaceId: space.id,
              name: space.name,
              line: null,
              error: formatError(error),
            }),
          ),
      ),
    ).then((entries) => {
      if (live) setRooms(entries);
    });
    return () => {
      live = false;
    };
  }, [app, version, docLock]);

  /** Each room's line drawn inside it on the plan (T-093): the rooms panel's text, nothing re-measured. */
  const labels = useMemo(() => {
    if (app === null || plan.result === null || views.plan === null) return [];
    const spaces = Object.values(app.doc.scene.containers);
    const lines = new Map(rooms.map((entry) => [entry.spaceId, entry.line]));
    return planLabels(plan.result, views.plan, spaces, (space) => lines.get(space.id) ?? null);
  }, [app, plan.result, views.plan, rooms]);

  const [measurements, setMeasurements] = useState<ReadonlyMap<string, DimensionMeasurement>>(
    () => new Map(),
  );

  /**
   * Every stored dimension, re-measured on every committed edit as the rooms are (D58 row Ⓐ §3: the number
   * is derived, nothing stored). Under the doc lock: `measureDimension` FORCEs the build. A thrown
   * measurement reads as unmeasured, never as 0 or the last number (D45).
   */
  useEffect(() => {
    if (app === null) {
      setMeasurements(new Map());
      return;
    }
    let live = true;
    const dimensions = Object.values(app.doc.scene.annotations ?? {}).filter(
      (a): a is Dimension => a.kind === 'dimension',
    );
    void Promise.all(
      dimensions.map((dimension) =>
        docLock
          .run(() => app.doc.measureDimension(dimension))
          .then(
            (m): DimensionMeasurement => m,
            (error: unknown): DimensionMeasurement => ({
              measured: false,
              reason: formatError(error),
            }),
          )
          .then((m) => [dimension.id, m] as const),
      ),
    ).then((entries) => {
      if (live) setMeasurements(new Map(entries));
    });
    return () => {
      live = false;
    };
  }, [app, version, docLock]);

  /** Each dimension stored on the drawn plan, as a line between its faces with its number (T-098). */
  const dimensions = useMemo(() => {
    if (app === null || plan.result === null || views.plan === null) return [];
    const stored = Object.values(app.doc.scene.annotations ?? {}).filter(
      (a): a is Dimension => a.kind === 'dimension',
    );
    return planDimensions(plan.result, views.plan, stored, (d) => measurements.get(d.id));
  }, [app, plan.result, views.plan, measurements]);

  /** Every `scene.grids` axis on the drawn plan (T-105): a cut draws none (§0 M10). Re-read per projection. */
  const grids = useMemo(() => {
    if (app === null || plan.result === null || views.plan === null) return [];
    return planGrids(plan.result, views.plan, Object.values(app.doc.scene.grids));
  }, [app, plan.result, views.plan]);

  // Quantities for the selected element — measured from the B-Rep (async), refreshed on every edit.
  useEffect(() => {
    if (app === null || selected === null) {
      setQuantities([]);
      return;
    }
    let live = true;
    void app.doc
      .quantities(selected.element.id)
      .then((q) => {
        if (live) setQuantities(q.parts);
      })
      .catch(() => {
        if (live) setQuantities([]);
      });
    return () => {
      live = false;
    };
  }, [app, selected, version]);

  const kernelLabel = useMemo(() => {
    if (app === null) return '—';
    return `${app.kernel.name} ${app.kernel.kernelVersion} · ${app.kernel.buildId}`;
  }, [app]);

  /** A command finished — if it created an element, select it so its parts and params come up. */
  const onCommandDone = useCallback(
    (edit: UndoableEdit) => {
      const created = edit.changes.find(
        (c) => c.collection === 'elements' && c.after !== undefined,
      );
      if (created !== undefined) selectOnly(created.id);
    },
    [selectOnly],
  );

  // ---- THE TOOL LAYER (P4.5 §2/§3). One active tool, the snap seam, numeric entry, one Command. ----
  /**
   * ⚠ The `ToolContext`: the ONE thing a tool may read about the model, and it is read live off the
   * scene rather than captured, because `DocumentContext` is not React-reactive (see this file's
   * header) — a stale closure here would price a door against a wall's PREVIOUS baseline.
   */
  const paramsOf = useCallback(
    (elementId: ElementId) => app?.doc.scene.elements[elementId]?.params ?? null,
    [app],
  );
  const tool = useToolController({ dispatch, onCommitted: onCommandDone, paramsOf });

  /**
   * A viewport click. ⚠ THE TOOL GETS FIRST REFUSAL: while a tool is collecting, a click is an ARGUMENT,
   * not a selection — clicking to place a wall's end must not also select whatever is behind it.
   * The Select tool declines every click, so ordinary picking is unchanged (design §8).
   */
  const onPick = useCallback(
    (hit: PickResult | null, event: { readonly additive: boolean }) => {
      if (tool.handleClick()) return;
      setPicked(hit);
      if (hit === null) {
        if (!event.additive) setSelection(new Set());
        return;
      }
      if (event.additive) toggleSelected(hit.elementId);
      else selectOnly(hit.elementId);
    },
    [selectOnly, toggleSelected, tool],
  );

  /** The pointer moved: feed the tool layer, and drive hover highlighting. */
  const onPointerSample = useCallback(
    (sample: PointerSample) => {
      tool.onPointerSample(sample);
      // ⚠ Only set state when the hovered element actually CHANGES. A pointermove fires far faster than
      // 60 Hz, and setting state per event would re-render (and re-diff every part) for no visible
      // difference — the recolour is cheap, the render that schedules it is not.
      const next = sample.pick?.elementId ?? null;
      setHoveredId((prev) => (prev === next ? prev : next));
    },
    [tool],
  );

  // ---- View actions (design §7). All app-layer; none reaches the document. ----
  const hideSelected = useCallback(() => {
    if (selectedId !== null) setFilter((f) => toggleHidden(f, selectedId));
  }, [selectedId]);
  const isolateSelected = useCallback(() => {
    if (selectedId === null) return;
    setFilter((f) => ({ ...f, isolated: f.isolated === selectedId ? null : selectedId }));
  }, [selectedId]);
  const showAll = useCallback(() => {
    setFilter(EMPTY_FILTER);
  }, []);
  const toggleType = useCallback(
    (id: string) => {
      setFilter((f) => ({
        ...f,
        types: toggleInSet(
          f.types,
          id,
          present.types.map((t) => t.id),
        ),
      }));
    },
    [present.types],
  );
  const toggleDiscipline = useCallback(
    (d: string) => {
      setFilter((f) => ({ ...f, disciplines: toggleInSet(f.disciplines, d, present.disciplines) }));
    },
    [present.disciplines],
  );

  // ---- Keyboard (design §7) — the app's SINGLE keydown owner; there was not one before. Esc clears
  //      selection; Ctrl/Cmd+Z / +Y (or +Shift+Z) drive undo/redo. A key typed into a form field is
  //      never hijacked. ----
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      const t = e.target as HTMLElement | null;
      if (t !== null && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))
        return;
      // ⚠ THE TOOL LAYER GETS FIRST REFUSAL, and only that (design §7). It consumes Esc while a gesture
      // is live, and the digits that open numeric entry; everything else falls through to the app's own
      // owner below. A tool that swallowed keys wholesale would break undo/redo and every future shortcut.
      const mod = e.ctrlKey || e.metaKey;
      if (!mod && tool.handleKey(e)) {
        e.preventDefault();
        return;
      }
      const key = e.key.toLowerCase();
      if (e.key === 'Escape') {
        setSelection(new Set());
        setPicked(null);
      } else if (mod && key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (mod && (key === 'y' || (key === 'z' && e.shiftKey))) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [undo, redo, tool]);

  return (
    <div className="app">
      <header className="app-header">
        <span className="brand">Bunyan</span>
        <span className="status" data-kind={status.kind}>
          {status.kind === 'booting' && 'Booting OCCT kernel…'}
          {status.kind === 'ready' && `Kernel: ${kernelLabel}`}
          {status.kind === 'error' && `Error: ${status.message}`}
        </span>
        <button
          type="button"
          className="header-link-button"
          onClick={() => {
            setShowLicenses(true);
          }}
        >
          Licences
        </button>
        {banner !== null && (
          <span className="banner" role="alert">
            {banner}
            <button
              type="button"
              className="banner-dismiss"
              onClick={() => {
                setBanner(null);
              }}
            >
              ✕
            </button>
          </span>
        )}
        {recoverKey !== null && (
          <span className="banner" role="alert">
            An autosaved session was found.
            <button
              type="button"
              className="banner-dismiss"
              title="Reload into the recovered session"
              onClick={() => {
                openDoc(recoverKey);
              }}
            >
              Recover
            </button>
            <button
              type="button"
              className="banner-dismiss"
              onClick={() => {
                setRecoverKey(null);
              }}
            >
              ✕
            </button>
          </span>
        )}
      </header>

      {app !== null && (
        <>
          <ToolBar
            activeToolId={tool.activeTool.id}
            onActivate={tool.activate}
            selectionCount={selection.size}
            hoveredName={hoveredName}
          />
          <Ribbon
            commands={commands}
            dispatch={dispatch}
            onUndo={undo}
            onRedo={redo}
            canUndo={app.doc.canUndo}
            canRedo={app.doc.canRedo}
            onDone={onCommandDone}
          />
        </>
      )}

      <main className="app-body">
        {app !== null && (
          <ViewportCanvas
            render={app.render}
            parts={renderParts}
            previewFrom={tool.previewFrom}
            snapTo={tool.snapTo}
            authoring={tool.authoring}
            handles={dragHandles}
            onPick={onPick}
            onPointerSample={onPointerSample}
            onViewChange={setView}
            onHandleDrop={onHandleDrop}
          />
        )}
        {/* The tool status line (design §2/§6) — the prompt for the input being collected, and the
            numeric field when it is open. It sits over the canvas because that is where the user is
            looking; it is pure UI and reads nothing from the document. */}
        {tool.prompt !== null && (
          <div className="tool-status" role="status">
            <strong>{tool.activeTool.label}</strong> · {tool.prompt}
            {tool.numericText !== null && (
              <span className="tool-numeric">
                {tool.numericText}
                <span className="tool-unit">mm</span>
              </span>
            )}
            <span className="tool-hint">Esc to cancel</span>
          </div>
        )}
        {status.kind === 'error' && <div className="overlay error">{status.message}</div>}

        <aside className="panel">
          {app !== null && (
            <FilesPanel
              savedDocs={savedDocs}
              currentDoc={currentDoc}
              saveName={saveName}
              autosavedAt={autosavedAt}
              resumeFile={resumeFile}
              onSaveNameChange={setSaveName}
              onSave={saveDoc}
              onOpen={openDoc}
              onOpenFile={openFile}
              onResume={resumeSaving}
              onDelete={deleteDoc}
            />
          )}
          {app !== null && (
            <ViewPanel
              types={present.types}
              disciplines={present.disciplines}
              filter={filter}
              hasSelection={selectedId !== null}
              onHide={hideSelected}
              onIsolate={isolateSelected}
              onShowAll={showAll}
              onToggleType={toggleType}
              onToggleDiscipline={toggleDiscipline}
            />
          )}
          {app !== null && (
            <PlanPanel
              name={views.plan?.name ?? null}
              result={plan.result}
              error={plan.error}
              isElement={isElement}
              labels={labels}
              dimensions={dimensions}
              grids={grids}
            >
              {views.plans.length > 0 && (
                <select
                  className="plan-picker"
                  aria-label="Choose plan view"
                  value={views.plan?.id ?? ''}
                  onChange={(e) => {
                    setChosenPlanId(e.target.value);
                  }}
                >
                  {views.plans.map((v) => (
                    <option key={v.id} value={v.id} data-view-id={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              )}
            </PlanPanel>
          )}
          {app !== null && views.elevation !== null && (
            <PlanPanel
              title="Elevation"
              name={views.elevation.name}
              result={elevation.result}
              error={elevation.error}
              isElement={isElement}
            />
          )}
          {app !== null && <RoomsPanel rooms={rooms} />}
          {app !== null && <SchedulePanel schedules={schedules} />}
          <ProblemsPanel
            unbuildable={problems.unbuildable}
            broken={problems.broken}
            elements={elements}
            onSelect={selectOnly}
          />
          {selected !== null ? (
            <>
              <ElementPicker
                elements={elements}
                selectedId={selectedId}
                unbuildableIds={unbuildableIds}
                onSelect={selectOnly}
              />

              <section className="panel-section">
                <h2>{selected.element.name ?? selected.element.id}</h2>
                <p className="hint">
                  {selected.type.label} · {selected.element.typeId}. Edit a parameter and the
                  geometry rebuilds from the recipe (D19).
                </p>
                {picked !== null && picked.elementId === selected.element.id && (
                  <p className="picked" title="Click a face in the viewport to pick its sub-shape">
                    Picked face · <strong>{picked.partName}</strong> ·{' '}
                    <code>{encodeSubShapeRef(picked.faceRef)}</code>
                  </p>
                )}
                <PropertyPanel
                  element={selected.element}
                  type={selected.type}
                  dispatch={dispatch}
                />
              </section>

              <section className="panel-section">
                <h2>Quantities</h2>
                <p className="hint">
                  Measured from the B-Rep (basis: exact), per part, per material (D30/D45).
                </p>
                <table>
                  <thead>
                    <tr>
                      <th>Part</th>
                      <th>Material</th>
                      <th>Discipline</th>
                      <th>Volume (mm³)</th>
                      <th>Mass (kg)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {quantities.map((q) => (
                      <tr key={q.name}>
                        <td>{q.name}</td>
                        <td>{q.materialName}</td>
                        <td>{q.discipline}</td>
                        <td>{Math.round(q.volume).toLocaleString()}</td>
                        {/* ⚠ D45 — absent mass renders "—", never "0 kg". `mass` is already kg. */}
                        <td>{q.mass === undefined ? '—' : q.mass.toFixed(1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            </>
          ) : (
            <p className="hint">{status.kind === 'ready' ? 'No element selected.' : 'Loading…'}</p>
          )}
        </aside>
      </main>
      {showLicenses && (
        <LicensesScreen
          onClose={() => {
            setShowLicenses(false);
          }}
        />
      )}
    </div>
  );
}

/**
 * One stored view, re-projected through the views registry on every committed edit (imp plan :752 —
 * the plan updates when the model changes). Under the doc lock: `projectView` FORCEs the build (D66
 * §3c). A projection error is returned for the panel to show, never thrown.
 */
function useProjection(
  app: BunyanApp | null,
  view: ViewDescriptor | null,
  version: number,
  docLock: DocLock,
): { readonly result: ViewResult | null; readonly error: string | null } {
  const [projection, setProjection] = useState<{
    readonly result: ViewResult | null;
    readonly error: string | null;
  }>({ result: null, error: null });
  useEffect(() => {
    if (app === null || view === null) {
      setProjection({ result: null, error: null });
      return;
    }
    let live = true;
    docLock
      .run(() => dispatchView(app.doc.registries, app.doc, view))
      .then(
        (result) => {
          if (live) setProjection({ result, error: null });
        },
        (error: unknown) => {
          if (live) setProjection({ result: null, error: formatError(error) });
        },
      );
    return () => {
      live = false;
    };
  }, [app, view, version, docLock]);
  return projection;
}

/**
 * THE TOOL BAR (P4.5 design §2) — and it is the visible answer to D47.
 *
 * ⚠⚠ THE POINT IS WHAT THESE BUTTONS DO *NOT* DO. The generated `Ribbon` below renders a `Command`'s
 * `argsSchema` as a FORM: to draw a wall through it you type four numbers. D47's finding was that a
 * ribbon button in a real BIM tool **activates a tool** which collects those arguments from the viewport
 * — and that `argsSchema`, a machine-readable contract for an AGENT, had been silently substituted for a
 * UI spec for a HUMAN. These buttons activate; they never open a form. Both surfaces reach the document
 * through the same one door, which is the whole design (rule 19).
 */
function ToolBar({
  activeToolId,
  onActivate,
  selectionCount,
  hoveredName,
}: {
  readonly activeToolId: string;
  readonly onActivate: (id: string) => void;
  readonly selectionCount: number;
  /** The element under the cursor — knowing what you are about to click is the point of hover. */
  readonly hoveredName: string | null;
}) {
  return (
    <div className="toolbar" role="toolbar" aria-label="Tools">
      {TOOLS.map((t) => (
        <button
          key={t.id}
          type="button"
          className="tool-button"
          aria-pressed={t.id === activeToolId}
          data-active={t.id === activeToolId}
          onClick={() => {
            onActivate(t.id);
          }}
        >
          {t.label}
        </button>
      ))}
      <span className="tool-hover">{hoveredName === null ? '' : `Hover: ${hoveredName}`}</span>
      <span className="tool-selection-count">
        {selectionCount === 0 ? 'Nothing selected' : `${selectionCount} selected`}
      </span>
    </div>
  );
}

/**
 * The persistence panel (plan P4 step 5, T-123): Save, Save As… and Open… a `.bnn` file, which also keeps
 * a copy in browser storage, and open/delete those copies. Opening reloads into the chosen file (see
 * `documentStorage.ts`). Autosave runs on its own in `App`; this shows its last snapshot.
 */
function FilesPanel({
  savedDocs,
  currentDoc,
  saveName,
  autosavedAt,
  resumeFile,
  onSaveNameChange,
  onSave,
  onOpen,
  onOpenFile,
  onResume,
  onDelete,
}: {
  readonly savedDocs: readonly string[];
  readonly currentDoc: string | null;
  readonly saveName: string;
  readonly autosavedAt: string | null;
  readonly resumeFile: string | null;
  readonly onSaveNameChange: (name: string) => void;
  readonly onSave: (name: string, mode: 'save' | 'saveAs') => void | Promise<void>;
  readonly onOpen: (key: string) => void;
  readonly onOpenFile: () => void | Promise<void>;
  readonly onResume: () => void | Promise<void>;
  readonly onDelete: (key: string) => void | Promise<void>;
}) {
  const current = currentDoc === null ? null : docName(currentDoc);
  // Default the save name to the open document's name, so re-saving overwrites it in place.
  const nameToSave = saveName.trim() === '' ? (current ?? '') : saveName;
  return (
    <section className="panel-section">
      <h2>Files</h2>
      <p className="hint">
        {current === null ? 'Unsaved scratch document.' : `Open: ${current}.`}
        {autosavedAt !== null && ' Autosaved.'}
      </p>
      <div className="field">
        <span className="field-control" style={{ display: 'flex', gap: 6 }}>
          <input
            type="text"
            aria-label="Document name"
            placeholder={current ?? 'document name'}
            value={saveName}
            onChange={(e) => {
              onSaveNameChange(e.target.value);
            }}
          />
          <button
            type="button"
            disabled={nameToSave.trim() === ''}
            onClick={() => {
              void onSave(nameToSave, 'save');
            }}
          >
            Save
          </button>
          <button
            type="button"
            disabled={nameToSave.trim() === ''}
            onClick={() => {
              void onSave(nameToSave, 'saveAs');
            }}
          >
            Save As…
          </button>
          <button
            type="button"
            onClick={() => {
              void onOpenFile();
            }}
          >
            Open…
          </button>
        </span>
      </div>
      {resumeFile !== null && (
        <button
          type="button"
          onClick={() => {
            void onResume();
          }}
        >
          Resume saving to {resumeFile}
        </button>
      )}
      {savedDocs.length > 0 && (
        <ul className="problem-list">
          {savedDocs.map((key) => (
            <li key={key} className="problem">
              <button
                type="button"
                className="problem-link"
                title="Open (reloads into this document)"
                onClick={() => {
                  onOpen(key);
                }}
              >
                {docName(key)}
                {key === currentDoc ? ' ●' : ''}
              </button>
              <button
                type="button"
                className="banner-dismiss"
                title="Delete this document"
                onClick={() => {
                  void onDelete(key);
                }}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * The View panel (P4.5 design §7): hide / isolate the selected element, and filter what the viewport
 * draws by type (element level) and discipline (part level, D45). Every action is app-layer — it changes
 * what is drawn, never the model. `null` in a filter set means "all shown"; a checkbox is checked when
 * its value passes the filter.
 */
function ViewPanel({
  types,
  disciplines,
  filter,
  hasSelection,
  onHide,
  onIsolate,
  onShowAll,
  onToggleType,
  onToggleDiscipline,
}: {
  readonly types: readonly { readonly id: string; readonly label: string }[];
  readonly disciplines: readonly string[];
  readonly filter: ViewFilter;
  readonly hasSelection: boolean;
  readonly onHide: () => void;
  readonly onIsolate: () => void;
  readonly onShowAll: () => void;
  readonly onToggleType: (id: string) => void;
  readonly onToggleDiscipline: (d: string) => void;
}) {
  const pristine = isPristine(filter);
  const hiddenCount = filter.hidden.size;
  return (
    <section className="panel-section">
      <h2>View</h2>
      <p className="hint">
        {pristine
          ? 'Showing everything.'
          : `${filter.isolated !== null ? 'Isolating one element. ' : ''}${
              hiddenCount > 0 ? `${hiddenCount} hidden. ` : ''
            }Filtered.`}
      </p>
      <div className="field" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <button type="button" disabled={!hasSelection} onClick={onHide}>
          Hide
        </button>
        <button type="button" disabled={!hasSelection} onClick={onIsolate}>
          {filter.isolated !== null ? 'Un-isolate' : 'Isolate'}
        </button>
        <button type="button" disabled={pristine} onClick={onShowAll}>
          Show all
        </button>
      </div>
      {types.length > 1 && (
        <fieldset className="view-filter">
          <legend>Types</legend>
          {types.map((t) => (
            <label key={t.id} className="view-filter-row">
              <input
                type="checkbox"
                checked={filter.types === null || filter.types.has(t.id)}
                onChange={() => {
                  onToggleType(t.id);
                }}
              />
              {t.label}
            </label>
          ))}
        </fieldset>
      )}
      {disciplines.length > 1 && (
        <fieldset className="view-filter">
          <legend>Disciplines</legend>
          {disciplines.map((d) => (
            <label key={d} className="view-filter-row">
              <input
                type="checkbox"
                checked={filter.disciplines === null || filter.disciplines.has(d)}
                onChange={() => {
                  onToggleDiscipline(d);
                }}
              />
              {d}
            </label>
          ))}
        </fieldset>
      )}
    </section>
  );
}

function ElementPicker({
  elements,
  selectedId,
  unbuildableIds,
  onSelect,
}: {
  readonly elements: readonly Element[];
  readonly selectedId: ElementId | null;
  readonly unbuildableIds: ReadonlySet<ElementId>;
  readonly onSelect: (id: ElementId) => void;
}) {
  if (elements.length <= 1) return null;
  return (
    <section className="panel-section">
      <label className="field" htmlFor="element-picker">
        <span className="field-label">Element</span>
        <span className="field-control">
          <select
            id="element-picker"
            value={selectedId ?? ''}
            onChange={(e) => {
              onSelect(e.target.value);
            }}
          >
            {elements.map((element) => (
              <option key={element.id} value={element.id}>
                {(element.name ?? element.id) +
                  (unbuildableIds.has(element.id) ? ' ⚠ unbuildable' : '')}
              </option>
            ))}
          </select>
        </span>
      </label>
    </section>
  );
}

/**
 * The two first-class failure states, surfaced (P4 step 10). ⚠ NEITHER is ever offered a "fix" or a
 * "drop": an unbuildable element is somebody's data the app merely can't build (D43) — dropping it
 * deletes their columns from a file they opened to look at — and a broken ref is healed only by a manual
 * retarget, which is itself an `UndoableEdit`. This panel names them and stops; it does not act.
 */
function ProblemsPanel({
  unbuildable,
  broken,
  elements,
  onSelect,
}: {
  readonly unbuildable: readonly { readonly elementId: ElementId; readonly reason: string }[];
  readonly broken: readonly BrokenReference[];
  readonly elements: readonly Element[];
  readonly onSelect: (id: ElementId) => void;
}) {
  if (unbuildable.length === 0 && broken.length === 0) return null;
  const nameOf = (id: ElementId): string => elements.find((e) => e.id === id)?.name ?? id;

  return (
    <section className="panel-section problems">
      <h2>Problems</h2>
      {unbuildable.length > 0 && (
        <>
          <p className="hint">
            The app cannot build these elements (an unregistered or newer Type). They are preserved
            exactly and never modified (D43) — not dropped.
          </p>
          <ul className="problem-list">
            {unbuildable.map((u) => (
              <li key={u.elementId} className="problem unbuildable">
                <button
                  type="button"
                  className="problem-link"
                  onClick={() => {
                    onSelect(u.elementId);
                  }}
                >
                  {nameOf(u.elementId)}
                </button>
                <span className="problem-reason">{u.reason}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {broken.length > 0 && (
        <>
          <p className="hint">
            These elements are hosted on a sub-shape that no longer resolves. Retarget them manually
            — they are never auto-healed (domain rule 3).
          </p>
          <ul className="problem-list">
            {broken.map((b) => (
              <li key={`${b.elementId}:${b.ref}`} className="problem broken-ref">
                <button
                  type="button"
                  className="problem-link"
                  onClick={() => {
                    onSelect(b.elementId);
                  }}
                >
                  {nameOf(b.elementId)}
                </button>
                <span className="problem-reason">
                  {b.reason} · <code>{b.ref}</code>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
