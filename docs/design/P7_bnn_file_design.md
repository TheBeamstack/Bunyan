# P7 — A `.bnn` FILE: SAVE AS, SAME-SESSION RE-SAVE AND OPEN IN DESKTOP CHROME — DESIGN

T-118, M-bunyan-13. Design-first: this doc and **D-20261229-01** are the deliverable; the rows in §7 are cut against it.
Implements `MILESTONES.toml` M-bunyan-13's goal; `V1.0.0_spec.md` §4.3, §6, §7; `P5_step9_D29_bnn_cache_design.md`;
`apps/web/src/storage/documentStorage.ts`; `tools/browser-check/named-save.mjs` (the check pattern).

## 0. Measured at main (`912ef13`)

**M1–M3: a named save of `seedStoreyHouse` today.** A throwaway vitest file (real OCCT, not kept) seeded the house
into a doc built by `documentOptions` with an install secret and saved it through the app's own path:
`keyGeometryCache` → `namedSaveOptions` → `saveDocument` over the zip worker's own handler (`handleZipRequest`)
into a `MemoryStore`. Then it reopened the bytes with `readInitial` → `documentOptions` → `rebuildAll`.
Command: `npx vitest run tests/zz-t118-measure.test.ts --silent=false --reporter=verbose`.

| #   | Probe                                                              | Measured                                                                             |
| --- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| M1  | entries of the stored `.bnn`                                       | `geometry-cache/index.json`, `history.json`, `manifest.json`, `scene.json`           |
| M2  | byte length; equal to `saveBnn(scene, namedSaveOptions(…, false))` | 5,374 B; byte-identical: `true`                                                      |
| M3  | the house                                                          | 13 elements, a 28-entry journal; no idle export ran, so there are no `.brep` entries |
| M4  | `readInitial(store, key).scene` deep-equals the saved scene        | `true` (`toEqual` and `JSON.stringify` equality)                                     |
| M5  | the reopened doc after `rebuildAll`                                | 13 of 13 elements `valid`                                                            |
| M6  | re-saving the reopened doc                                         | byte-identical to the first save                                                     |

`thumbnail.png` (spec §6, §6.6) is not written today. This design neither needs it nor adds it.

**M7–M12: the File System Access API in headless Chrome under Playwright.** A throwaway script was run with
`node /tmp/t118-fsa-probe.mjs` (Chromium 148.0.7778.0, the box's `chromium-1223`, `headless: true`, a page served
on `http://127.0.0.1`, not kept):

| #   | Probe                                                                 | Measured                                                                                                                                    |
| --- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| M7  | `isSecureContext`, `typeof showSaveFilePicker` / `showOpenFilePicker` | `true`, `function`, `function`                                                                                                              |
| M8  | either picker called from a real `page.click` handler                 | rejects `AbortError: The user aborted a request.` immediately                                                                               |
| M9  | the same with a `page.on('filechooser')` listener                     | rejects `AbortError: … Intercepted by Page.setInterceptFileChooserDialog()`; no `filechooser` event fires                                   |
| M10 | an OPFS handle (`navigator.storage.getDirectory().getFileHandle`)     | a `FileSystemFileHandle`; `createWritable` writes 4 B; `queryPermission` `granted`; it round-trips through IndexedDB (`isSameEntry` `true`) |
| M11 | `addInitScript` replacing `showSaveFilePicker` with that OPFS handle  | the page's call resolves to a `FileSystemFileHandle`, and its write lands (1 B)                                                             |
| M12 | `<input type=file>` through Playwright's `filechooser.setFiles`       | the page reads the file (3 B)                                                                                                               |

M13 is a separate probe, `node /tmp/t118-drop-probe.mjs`. A CDP `Input.dispatchDragEvent` drop of a real disk
path gives `getAsFileSystemHandle()` a real `FileSystemFileHandle` with `queryPermission` `prompt`. After a click,
`requestPermission({mode: 'readwrite'})` had not settled after 5 s, and the file on disk stayed at 3 B. **Headless
Chrome cannot complete either picker, and it cannot grant write access to a real disk file.** A handle has to be
supplied another way (§5).

Not measured: a headed Chrome under Xvfb. `Xvfb` is present (`which Xvfb`), `xdotool` is absent (`which xdotool`,
exit 1), and `xvfb-run` needed an approval this session did not have. Also not measured: what `queryPermission`
returns after a reload for a handle that came from the system picker.

## 1. The flow

| Act                     | What happens                                                                                                                                                                                                                                                                                                                                                                            |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Save As**             | `showSaveFilePicker({suggestedName: '<name>.bnn', types: [{accept: {'application/octet-stream': ['.bnn']}}]})` → the bytes `saveDocument` produces today (M2: equal to `saveBnn`) → `createWritable().write(bytes)` → `close()`. Store the handle (§3). The browser-store copy under `docKey(name)` is still written, so the file list and the reload-based open keep working unchanged |
| **Save** (same session) | A handle is stored for the current document and `queryPermission({mode: 'readwrite'})` is `granted`: write through it, with **no picker**. `prompt`: call `requestPermission` inside the same click, still with no picker (spec §7). `denied`, no handle, or `NotFoundError`: fall back to Save As                                                                                      |
| **Open**                | `showOpenFilePicker({types: [… '.bnn']})` → `getFile()` → bytes → `loadBnn` checks them **before** anything is stored (the hostile-archive caps; a refusal shows a banner and nothing is stored) → `store.write(docKey(name), bytes)`, the handle stored under the same key → `requestOpen(key)` → reload. The boot path is unchanged: it opens through `readInitial` (M4, M5)          |
| **cache**               | Whatever the zipper writes today is what lands in the file. The file is opened through `readInitial`, so D29 §2e holds: a file this install signed restores its cache, and any other file rebuilds                                                                                                                                                                                      |

A user **cancel** (`AbortError` from the user, while a picker was showing) does nothing: no banner and no fallback.

## 2. Where Save As and Open live (D19) — **D-20261229-01**

| Option      | What                                                                                                                                                                                                                                                    |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **shell**   | The `FilesPanel` (`App.tsx`) gains Save, Save As… and Open…. `window.bunyan` gains nothing, so an agent cannot save or open                                                                                                                             |
| **surface** | shell, plus `window.bunyan.toBnn(): Promise<Uint8Array>` (the same bytes as M2) and `openBnn(bytes)` (the Open row of §1, from the store write onward). An agent saves and opens without the pickers, which need a click an agent cannot give (spec §7) |
| **command** | `core.saveAs` / `core.open` registered in `@bunyan/document`. A Command produces an `UndoableEdit` and that package has no browser file API, so the pickers stay in the app anyway and the Command only carries bytes                                   |

**Recommendation: `surface`.** D19's test is _"if the UI can do it, a Command expresses it"_. Save and Open do not
edit the Document, and the part of them that only the UI can do is the user gesture. `surface` gives the agent
everything except that gesture. `command` would add a non-undoable verb to an undoable registry.

## 3. The stored handle

| Option     | Where                                                                                        | After a reload-based Open                                     |
| ---------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| a. memory  | a module variable                                                                            | lost: the first Save after an Open shows a picker             |
| **b. IDB** | a second object store `handles` in the `bunyan` database (`DB_VERSION` 2), keyed by `docKey` | kept (M10: a handle survives structured clone into IndexedDB) |

**Recommendation: b.** Open is reload-based (`documentStorage.ts` header), so (a) would break "re-save in the same
session needs no picker" for every opened file. Spec §7 names IndexedDB for "stored file handles". A Save skips
the picker exactly when §1's Save row says so. `deleteDoc` removes the handle along with the bytes.

**After a reload** (spec §7, permission reality): the handle is kept, but `queryPermission` may return `prompt`
(not measured for a picker handle, §0). The panel then shows **"Resume saving to _file_"**, and one click calls
`requestPermission`, still with no picker. A Save under `prompt` does the same thing. That covers both cases
whichever way Chrome treats a same-tab reload.

## 4. The fallback

**When:** `typeof window.showSaveFilePicker !== 'function'` (Firefox, Safari), or a picker throws
`SecurityError` / `NotAllowedError` (a cross-origin frame, or a policy). **Not** on a user cancel.

- **Save As fallback:** a `Blob` of the same bytes, an `<a download="<name>.bnn">` click, then revoke the URL. No
  handle is stored, so every Save in this mode is a download (spec §7: "not silent").
- **Open fallback:** a hidden `<input type=file accept=".bnn">`. Its `File` follows the same path as §1's Open row,
  with no handle.

Options rejected: OPFS as the user's file, because the user cannot see it on disk. A handle or file name written
into `scene.json` would change `packages/document/src/scene.ts`/`schema.ts`, which is **owner-gated**
(`[frozen_surface] watched`) and not needed.

## 5. The browser check (box, desktop Chrome) — `tools/browser-check/bnn-file.mjs`

It follows the pattern of `named-save.mjs`: one foreground run, Vite's dev server, `?fixture=storey-house`, and an
exit code of 0 only on PASS.

| Option      | How the picker is answered                                                                                        | Proves                                                               |
| ----------- | ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| **a. stub** | `addInitScript` replaces both pickers with functions that count their calls and return one OPFS handle (M10, M11) | every app step except Chrome's dialog; the file is browser-private   |
| b. drop     | a CDP drop of a real disk path (M13)                                                                              | Open of a real disk file; write is blocked at `requestPermission`    |
| c. headed   | a visible Chrome under Xvfb, driving the system dialog                                                            | the dialog too; needs `xdotool` and a new `requires:` (not measured) |

**Recommendation: a, plus the fallback leg, plus one attended check by `amer`.** The check:

1. Save As → the picker is called once → the OPFS file's bytes (`getFile()` in the page) equal `toBnn()`'s. Under
   `shell`, the check compares them with the stored `docKey` bytes instead.
2. Edit (`core.setParams` on a wall) → Save → **the picker is still at 1 call**, the file's bytes changed, and they
   equal the new `toBnn()`.
3. Open → the stubbed open picker returns that handle → reload → `window.bunyan` scene equals the saved scene (M4's
   equality) and every element is `valid` (M5).
4. Fallback leg: `addInitScript` deletes `showSaveFilePicker` → Save As fires a Playwright `download`, which is
   `saveAs` to a **real file on disk**; its bytes equal `toBnn()`'s. Open feeds that disk path through
   `filechooser.setFiles` (M12) and reaches the same model.
5. No `pageerror`, and no `console` error, anywhere.

D9 (spec §9.0, "we trust OCCT, we verify our own code") is the reason for leaving Chrome's own dialog to one
attended run. That is reasoning, not a ruling. If the steward reads D9 as not settling it, the follow-up is a `D-`
on T-118 once D-20261229-01 closes, because `state.py ask` keeps one open `D-` per item.

## 6. The frozen surface

No recommended option changes a `[frozen_surface] watched` file. The work is in `apps/web` (`documentStorage.ts`,
`indexeddb.ts`, `App.tsx`, the agent shim) and `tools/browser-check`. The one owner-gated option is the rejected
one in §4: putting the handle or file name in `scene.json`.

## 7. The ruling, and the rows cut against it

- **D-20261229-01** (by zayd, T-118): `shell`, `surface` or `command`; the default is `surface` (§2).
- **File handles in the app:** §1, §3 and §4 in `apps/web/src/storage` (`saveToFile`, `openFromFile`, the
  `handles` store, the fallback), with node tests over fake handles: the picker is called once across two saves,
  `prompt` leads to `requestPermission`, a cancel does nothing, and a hostile file is refused before it is stored.
- **`window.bunyan` `toBnn` / `openBnn`**, if D-20261229-01 answers `surface`.
- **The box browser check** (§5, steps 1–5), `requires: browser`.
- **The attended Chrome-dialog check** (`machine: pc`, `amer`): Save As in the real system dialog, a second Save
  with no dialog, Open of that file, and a reload followed by "Resume saving".
