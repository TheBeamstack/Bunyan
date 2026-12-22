# P5 / D29 — the geometry cache in the `.bnn`: where it lives, what invalidates it, what a save pays

**Status:** DESIGN (headless, `zayd`, 2026-10-12, T-038). No code changed.
**Implements:** D93 (the owner wired the `.bnn` half, `D-20261007-03`: `yes`) · D29 · `docs/decisions.md` §4j-2.
**Built already, and not re-opened here:** `exportBrep` / `importBrep`, the fingerprint and the untrusted-bytes
guard (`packages/kernel-occt/src/cache.ts`, `tests/geometry-cache-d29.test.ts`). This document is the `.bnn` half
only: storage, invalidation, the restore path, and the save policy.

---

## 1. The problem in one paragraph

The fingerprint proves _"these bytes are the solid these tokens were assigned to"_; it never proves _"this solid
is what the recipe would build"_ (§4j-2). The manifest's two candidate keys do not close that gap:
`kernelBuildId` moves only when OCCT or the toolchain moves, and `typeVersions` is the **maximum** `typeVersion`
per type (`typeVersionsOf`, `bnn.ts`), which no parameter edit moves. So a `scene.json` whose wall was
lengthened by hand — or by any writer that carries the cache through without understanding it — opens today's
design with a fingerprint that verifies and a wall at its old length. The cache needs a key over **what the build
read**, computable from the scene alone, without a kernel.

---

## 2. ⚠⚠ The invalidation key

### 2a. Two levels

| Level         | Where                              | Contents                                                                                                                        | On mismatch                    |
| ------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| **envelope**  | `geometry-cache/index.json` header | cache scheme `bnnc2` (`CACHE_SCHEME`), `FINGERPRINT_SCHEME` (`bnn1`), the writer's `kernelBuildId`, the writer's `codeId` (§2d) | the **whole cache** is ignored |
| **input key** | one per assembly root in the index | `sha256` of the canonical JSON of the assembly's build inputs (§2b)                                                             | **that assembly** rebuilds     |

⚠ The envelope carries its **own** `kernelBuildId` and never reads `manifest.json`'s. A writer that carries the
cache through verbatim (Miqdar, a script, an older Bunyan) rewrites the manifest with its own id; trusting the
manifest would let a foreign writer vouch for solids it never built.

### 2b. The input key — what the build reads, named one by one

`buildAssembly` (`build.ts`) builds a root, every void hosted on it, and its D59 children as one unit, and calls
`contextFor` once per **each** of them: a generated child gets its own context (`build.ts:753`) under the id
`<rootId>:<slot>` (`childElementId`, `geometry.ts:82`), with a `styleId` the root's Type chose in code
(`build.ts:745`), not one the scene names. The key is the digest of, for the root and for each element of
`hostedBy(scene, root)` sorted by id:

| Input                                                                                                    | Read by                   | Why it is in the key                                                                                                |
| -------------------------------------------------------------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| the full element row (`params`, `placement`, `styleId`, `hostId`, `hostRef`, `typeId`, `typeVersion`, …) | `contextFor`, `placeTree` | the recipe itself; whole row, so a new field cannot be missed                                                       |
| `datumElevations`, `gridPointOf`                                                                         | `contextFor`              | a `Constraint` row elsewhere in the scene moves the element (D50 0b)                                                |
| `resolveJoins(scene, id)` — the **resolved** cap-lines                                                   | `contextFor`              | a neighbour's endpoint moves this wall's miter; the resolved value, not the neighbour's row, is what the Type reads |
| `sketchConstraintsOf(scene, id)`                                                                         | `solveSketch`             | the 0d solver's input                                                                                               |
| `elevationOf(scene, containerId)`                                                                        | `contextFor`              | a storey's elevation edit moves every element on it                                                                 |

⚠ **The child lookups.** The last four rows are scene lookups by element id, and a child's `contextFor` makes them
under `<rootId>:<slot>`. The key pass cannot list the slots without running the Type, so it digests every
`Constraint`, join and `SketchConstraint` row whose subject id starts with `<rootId>:` (nested children included).

**And the shared tables, whole:** `styles`, `materials`, `sections`, `containers`, `grids` are digested once per
save as one canonical JSON each, and that digest goes into every key. `BuildContext` exposes the last four as lazy
accessors (`material(id)`, `section(id)`, …), and `styles` is read by a `styleId` a D59 Type may generate (above),
so in both cases the set of rows a build reads is code, not data; digesting the whole table needs no read-tracing
and no change to the frozen `BuildContext`. The price is coarse: a hand-edit to one style or material re-keys every
assembly, which costs exactly today's full rebuild. ⚠ A per-root style row is **not** sound: it misses a style only
a child reads (PR #73 review, reproduced on real OCCT).

⚠ **Canonical JSON** = sorted keys, no whitespace, `JSON.stringify` numbers. A reformatted or key-reordered
`scene.json` keeps every key; a changed value changes the key of the assemblies that read it, and of no other.

⚠ **Cost.** `hostedBy`, `sketchConstraintsOf` and `constraintsOf` scan the whole scene, so computing every key
naively is O(n²) at 16k. The key pass builds one index (by `hostId`, by constraint subject) first. It is pure
TypeScript with no kernel call; its time at 16k is **not measured** and row R1 measures it.

### 2c. Why it catches the hand-edit, and why a stale entry costs only a rebuild

1. A hand-edited value is read by the build (that is what makes it matter), so it is in some assembly's §2b
   inputs; that assembly's recomputed key differs from the stored one, and its entry is never handed to
   `importBrep`. **The assembly is built from the recipe**, through the same `buildAssembly` call as today.
2. An entry whose key matches but whose bytes or tokens were altered fails `importBrep`'s fingerprint with
   `CACHE_STALE` (already built). The restore path (§4) releases every solid it imported for that assembly and
   **rebuilds the whole assembly** — never a partial restore, never a guessed name.
3. Nothing in the restore path assigns, matches or repairs an identity: tokens come only from a verified entry
   or from the recipe. D1 holds.

### 2d. What the input key cannot see: code

A Type's `buildGeometry` fixed without a `version` bump builds a different solid from the same inputs, and no
digest of `scene.json` moves. The envelope's `codeId` closes that: **the shipped bundle's sha256**
(`D-20261012-06`, `bundle` by default, T-044), taken by `vite build` (`apps/web/codeIdPlugin.ts`) over every
emitted file and stamped into each unhashed HTML entry's meta tag, never into a content-hashed chunk whose
unchanged name a cache could serve stale (B-20261020-02), so every deploy discards every cache and the first open after an update is today's rebuild. An
unstamped load (dev server, tests) has a fresh `codeId` per load and restores no cache it did not write.

### 2e. What no key can see: a hostile author

A `.bnn` is a file a user can be **sent**, and the fingerprint is a public SHA-256, not a MAC: an author can write
any solid, any tokens, a matching fingerprint and a matching input key. The recipient then sees and bills
geometry the recipe would not build — for a product whose quantities are `basis: "exact"` (D30/D33), that is the
failure that matters. **Answered: `own`** (`D-20261012-05`, default applied 2026-10-20; built by R5,
`cachetrust.ts`). The envelope carries `mac`, an HMAC-SHA-256 keyed by a per-install secret over the canonical
JSON of its four fields and every record; a file this install did not write, or edited after, restores
nothing and opens at today's rebuild speed. The records carry each `.brep`'s fingerprint, so the MAC covers the
solids. That makes _"this solid is what the recipe built"_ true by provenance. Its cost is one HMAC pass over
`index.json` per save and per open: **2,074 ms to sign at 16k** (R4's fixture, one run) and **2,195–2,229 ms
to verify** (the same fixture at 16k solids, 64 MB index, two runs under node; parse 227–231 ms more). A named
save signs in its zip worker (T-060, §5); an open inflates, parses and verifies in a worker (T-061, T-063), which
transfers back one buffer of per-root record JSON, so the main thread clones no object graph and parses a root
only in its restore batch (`cacheindexfile.ts`, `cacherestore.ts` `lazyRecordLookup`). Persisting the secret in
browser storage belongs to the app wiring (`docs/BACKLOG.md ## Discovered`, 2026-10-14).

---

## 3. Placement in the `.bnn` — additive

```
project.bnn
├── manifest.json            unchanged
├── scene.json               unchanged
├── history.json             unchanged
├── thumbnail.png            unchanged
└── geometry-cache/          NEW, optional
    ├── index.json           envelope + one record per cached assembly root
    └── <rootId>/<k>.brep    one entry per solid, the `exportBrep` bytes
```

**An index record** is the assembly's `ElementGeometry` tree as `buildAssembly` returned it, with each `Part`'s
`handle` replaced by `k` and its `refs`/`fingerprint` from `exportBrep`; generated children keep their synthetic
`element` (D59). Only an assembly whose root, voids and children are all `valid` with no broken reference is
cached; anything else always rebuilds (it is rare, and its `brokenRefs` are re-derived for free).

| Compatibility case                                              | Result                      | Why                                                                                  |
| --------------------------------------------------------------- | --------------------------- | ------------------------------------------------------------------------------------ |
| an old file (no `geometry-cache/`) opens in a cache-aware build | rebuilds, as today          | the no-cache path stays primary (spec §6)                                            |
| a file with a cache opens in today's build                      | opens                       | `loadBnn` reads only the four names it knows; unknown entries are ignored (`bnn.ts`) |
| that build then saves                                           | the cache is dropped        | `saveBnn` writes only what it knows; an absent cache costs a rebuild                 |
| a writer edits `scene.json` and carries the cache verbatim      | affected assemblies rebuild | §2c, by input key                                                                    |
| Miqdar opens it                                                 | ignores it                  | it has no kernel and can never use or produce a cache                                |

**Frozen shapes — none moves.** Checked against `[frozen_surface] watched` (`.agent.toml`): `scene.json`,
`Part`, `BuildContext`, `BimObjectType` and the protocol ops are untouched (`importBrep`'s payload already takes
`nodeId`, `brep`, `refs`, `fingerprint` per solid). `Manifest`, `SaveOptions`, `BnnPackage` and
`ElementGeometry` live in `bnn.ts` / `build.ts`, which are not watched; the cache adds an optional
`SaveOptions.cache` and an optional reader, never a required member.

⚠ **Spec drift to fix when R2 lands:** spec §6's tree names a single `geometry-cache.brep` (marked
PROVISIONAL); this design makes it a directory, so one solid's refusal does not cost the file.

⚠ **The loader must not inflate what it ignores.** `loadBnn` calls `unzipSync` on everything, so a 61 MB cache
would be decompressed on every open even by a build that discards it. The cache-aware `loadBnn` passes
`unzipSync`'s `filter` to skip `geometry-cache/` and reads entries on demand from the retained file bytes.
Today's build pays the inflation once and ignores the result — correct, merely slower. The caps live in the
leaf `bnncaps.ts` (T-063), so the cache-open worker checks them before it inflates `index.json`.

---

## 4. The restore path

One substitution, in `DocumentContext.#stage`, per root, **on the load path only**: `rebuildAll` and `rebuildOnly`
(so `#forceBuild`) pass a `restore` flag; the edit paths (`document.ts:372,455,497`) never pass it and always build.

1. Compute the root's input key (§2b). No entry, or a different key ⇒ `buildAssembly`, unchanged.
2. Same key ⇒ `importBrep` each solid of the record. **Any** refusal ⇒ release the ones imported, `buildAssembly`.
3. Every import verified ⇒ assemble the `ElementGeometry` tree from the record; each `Part.refs` must be a
   permutation of what `importBrep` returned for that solid, else treat as a refusal (step 2).

It composes with D66: `rebuildOnly(keepLive)` restores the keep-live set instead of building it, and FORCE
(`#forceBuild`) restores what it can. An edit rebuilds its assembly from the recipe as today, so a restored solid
is never an input to a later boolean.

⚠ **A restored solid is not bit-identical to a rebuilt one on curves** (§4j-2: the round trip is not bit-exact),
so a quantity read from it may differ below the mm grid. The agreement tripwire (R3) compares `refs` token for
token and quantities at D28's rounding, and R3 measures whether a Clean Delta `prior` computed on a rebuilt
model and a current value on a restored one can disagree on an unedited element.

---

## 5. The budget, and the save policy

Measured (§4j-2, one run, 60 solids, `handoff/archive/zayd/2026-07-30-d29-cache-bodies.md:50-56`): rebuild 24.86 ms/solid, cached import
12.00 ms/solid (**2.07×**), export **6.64 ms/solid**, **3,817 B/solid**. Projected to D48's 16,000 solids:

|                          | Per solid | At 16k             |
| ------------------------ | --------- | ------------------ |
| cold open, recipe        | 24.86 ms  | 398 s              |
| cold open, cache         | 12.00 ms  | 192 s              |
| export, if a save did it | 6.64 ms   | **106 s per save** |
| cache size, uncompressed | 3,817 B   | ~61 MB             |

⇒ **A save never exports. The cache is written LAZILY, and there is no option in v1.0.0.**

- **After each commit**, the rebuilt assemblies are queued for export in idle worker time; an edit to one wall
  costs that wall's few solids (~7 ms each), off the interaction path. A commit that changes §2b's shared-table
  digest queues every live assembly, rebuilt, restored or not (T-052): its key flipped, so none is carried.
- **Restored and unbuilt (D66-deferred) assemblies are carried**, not re-exported: their entries are copied from
  the retained file bytes when their input key still matches the current scene.
- **A save writes only entries whose key matches the scene it writes** — recomputed at save, so an unbuilt
  assembly whose neighbour moved is dropped rather than written stale. An assembly not yet exported is absent.
- A first save after a cache-less open writes a partial cache; the idle exporter fills it (106 s of worker time
  at 16k), and each later save carries more.

**Measured by R4** (`tests/geometry-cache-export-d29.test.ts`, the R3 fixture's 20 real exported solids replicated
to 16,000, box, 2026-10-14; method and command in `handoff/zayd/2026-10-14-T-042-d29-lazy-export.md`):

|                         | Per solid            | At 16k                                   |
| ----------------------- | -------------------- | ---------------------------------------- |
| `.brep`, raw/compressed | 2,747 B / 687 B, 4:1 | 43.9 MB / 11.0 MB                        |
| `index.json`            | 3,830 B / 228 B      | 61.3 MB / 3.6 MB, **one entry**          |
| `saveBnn` (`zipSync` 6) | —                    | **4.1 s** with the cache, 0.3 ms without |

⚠ `index.json` outweighs the solids raw on this mix (each `Part` carries its refs twice, a D59 child its row), so
the ~61 MB above understated the inflated cache: 105 MB, inside every T-046 cap. A save of the full cache
blocks for ~4 s; this fixture is curtain-wall heavy, so another mix moves both figures.

**T-056** splits `saveBnn` into `assembleBnnEntries` and `zipBnnEntries` (`bnnzip.ts`, fflate only), so a worker can
run the ~4 s zip on posted entries and write `saveBnn`'s bytes (`tests/bnn-zip-worker-t056.test.ts`). The 16k
re-run after the split (hmdnah, box, 2026-10-20, `tests/geometry-cache-export-d29.test.ts` with
`BUNYAN_D29_MEASURE_16K=1`): `saveBnn` 4075.8 ms with the cache, 0.4 ms without (best of 3); `.brep` 687 B/solid
compressed, `index.json` 227 B/solid — the split moves no figure.

**T-058** wires it: the app's named save (`saveDocument`) posts `assembleBnnEntries` output to a dedicated zip
worker (`apps/web/src/storage/bnnZipWorker.ts`) and stores the bytes it returns. Measured in headless Chromium
153 (box, 2026-10-23, `node tools/browser-check/named-save.mjs`) on R4's cache replicated to 16,000 solids
(17.9 MB file): the main thread is held at most **124–133 ms** per save over three saves (Long Tasks and a 0 ms
timer chain agree), against **4,939 ms** for `saveBnn` on the main thread; each save takes ~4.9–5.4 s end to end.
That page posted a pre-signed cache, so the figure excludes signing and `geometryCacheFiles()`.

**T-060** signs in the zip worker: `geometryCacheFiles()` returns records, envelope and secret unsigned,
`assembleUnsignedBnnEntries` leaves a placeholder `index.json`, and the worker signs it in place with the leaf
`@bunyan/document/cachesign`; the bytes equal `saveBnn` (`tests/app-named-save-signs-in-worker-t060.test.ts`).
Measured in headless Chromium 153 (box, 2026-10-23, `node tools/browser-check/named-save.mjs`, one run of three
saves), now through `doc.geometryCacheFiles()` on the fixture replicated to 16,000 solids in 4,000 keyed roots
(18.0 MB): the main thread is held **1,431–1,476 ms** per save, against **8,515 ms** for `saveBnn` of the same
options on it; ~9.3 s end to end. Timed alone, `geometryCacheFiles()` (every key recomputed) is 1,178–1,433 ms
and `structuredClone` of the posted records 328–426 ms, so the tool's 200 ms bar fails
(T-062 removes the double key, T-064 the clone).

**T-064** posts the records as one transferred buffer: each record's `JSON.stringify` bytes are kept when
`exportCacheIdle` exports it and when the open worker's slice is parsed (`keepRecordJson`), `createBnnZipper`
copies them into one buffer (`serializeRecords`), and the worker parses them back and signs; the bytes equal
`saveBnn` (`tests/app-named-save-transfers-records-t064.test.ts`). The check page now opens through the
cache-open worker, as `bootstrap` does. Measured as T-060 (box, 2026-10-24, five runs of three saves; the per-step timings below are from
runs 3–5): the main thread is held **154–181 ms** per save in runs 3–5 (PASS), **210–255 ms**
in run 2 (FAIL); run 1 opened in process, so no JSON was kept, and held 380–563 ms. Timed alone:
`serializeRecords` 28–57 ms, `assembleUnsignedBnnEntries` 48–81 ms, and `structuredClone` of the entries, which
`postMessage` copies, 144–206 ms. The bar does not hold reliably: in six later unmodified runs (box, 2026-10-24,
three by hmdnah's step-1 review and three by zayd) the first timed save held 165–246 ms and exceeded 200 ms in
four, the second and third held 149–182 ms, and the tool exited 0 in two; the first iteration's entries clone
alone was 187–216 ms in zayd's three. It is not measured for the first save
after an open: the page's first `geometryCacheFiles()`, which keys and parses every root, runs before the saves.

**T-065** packs the entries, the records' JSON and a copy of the secret into one fresh buffer, transfers it, and
the worker unpacks views in name order (`packZipRequest`, `tests/app-named-save-transfers-entries-t065.test.ts`).
Measured as T-064 (box, 2026-10-25, three unmodified runs at `a3ebb93`), with `save-check` timing each step inside
the save: the main thread is held **121.6–211.2 ms** per save, the five steps' sum, and the tool exited 1, 1, 0.
In-save split: `geometryCacheFiles()` 5.3–23.8 ms, `assembleUnsignedBnnEntries` 51.8–97.5 ms, `serializeRecords`
5.2–6.9 ms, pack 55.2–123.3 ms, post 2.7–6.9 ms. The entries clone is gone; assembly and the pack's copy (R4's table: 43.9 MB `.brep`, ~61 MB records) remain.

**T-067** posts carried `.brep` entries and records by name with the opened file, and the zip worker reads them
from it under the leaf `checkCaps` (`readZipEntries`, `tests/app-named-save-carries-by-name-t067.test.ts`).
Measured as T-065 (box, 2026-11-18, six unmodified runs at `c5c2f35`, 2 cores at load 2.6–4.1 from other lanes):
the main thread is held **89.5–300 ms** per save, and the tool exited 0, 1, 0, 1 in the four runs whose exit was
read; the other two printed PASS and FAIL. In-save split, five runs: `geometryCacheFiles()` 5.3–26.4 ms, assemble
48.7–122.8 ms, `serializeRecords` 8.1–31.7 ms, pack 5.2–44.9 ms, post 17.7–101 ms. The pack's copy is gone; at
`c5c2f35` the 200 ms bar failed, and assembly was the largest remaining main-thread step (T-070 below).

**T-070** assembles with an empty `scene.json`, posts the scene, and the zip worker builds `sceneJsonBytes` from it
(`tests/app-named-save-scene-in-worker-t070.test.ts`). Measured in node on the T-060 file's 4,800-element scene
(2.52 MB `scene.json`, box, 2026-11-22, seven runs each): `JSON.stringify` + encode 10.6–15.7 ms, the whole assembly
12.2–22.3 ms, and `v8.serialize`, the sending half of `postMessage`'s clone, 7.6–9.6 ms, which the post now pays.
With T-067 and T-070 both at `f758b3f` (box, 2026-11-26, three unmodified runs of `named-save.mjs`, 2 cores at
load 0.3–1.3), the main thread is held **78.1–113.4 ms** per save and the tool exited 0, 0, 0: the 200 ms bar holds.
In-save split: `geometryCacheFiles()` 6.8–12.6 ms, assemble 30.2–54.9 ms, `serializeRecords` 8.4–11.4 ms, pack
2.9–31.0 ms, post 25.6–37.3 ms. T-065's bar, re-measured at `c5153dd`'s tree (box, 2026-11-28, three unmodified runs,
Chromium 148.0.7778.0, load 0.4–0.7): held **80.0–186.8 ms** per save, exit 0, 0, 0; `geometryCacheFiles()` 4.9–22.3 ms, assemble 30.2–100.9 ms,
`serializeRecords` 8.6–54.2 ms, pack 3.0–8.5 ms, post 25.6–33.3 ms.

**T-066** keeps the last save's carried entries by root, and a later scene value reuses one whose record key equals
that root's key there, so an edit re-inflates no unchanged root; keys are still recomputed per scene value
(`tests/save-carries-across-edit-t066.test.ts`). `save-check` no longer warms up, so its first timed save is the
first after the open. Measured (box, 2026-11-28, three unmodified runs at `b43f1dc` plus this change, Chromium
148.0.7778.0, load 1.3–1.6): the first save holds the main thread **1,517–1,605 ms**, `geometryCacheFiles()`
1,440–1,520 ms of it, the next two 78–108 ms, and the tool printed FAIL in all three. In node on the same 16k scene,
opened through `handleCacheOpenRequest` (box, three runs), that first `geometryCacheFiles()` is keying 4,000 roots
268–409 ms, record parse and checks 327–483 ms, `.brep` inflate 556–571 ms. The 200 ms bar fails for the first save
after an open. Restore's keys do not seed it: the app's open restores nothing (D66), and T-062's test requires a
first save after a restore to key each root once. Re-measured on T-081's keys and summaries (box, 2026-12-08, three
unmodified runs at `19f09cd`, Chromium 148.0.7778.0, load 0.9–1.0): the first save after the open holds the main thread
**128.3–129.0 ms**, the next two 82.9–95.0 ms, exit 0, 0, 0; that save's `geometryCacheFiles()` 29.7–30.6 ms.

**Autosave omits the cache** (`D-20261012-07`, default `omit` applied 2026-10-20; R7, T-045): a five-deep ring
carrying R4's cache would be ~525 MB inflated, or ~73 MB zipped, of OPFS at 16k. `Autosave.snapshotScene` drops
`SaveOptions.cache` (`tests/autosave-cache-d29.test.ts`); a recovered session rebuilds as today.

**T-079 (design): the first named save after an open, off the main thread.** B-20261128-06 split that save's
`geometryCacheFiles()` (node, the T-060 file: 16k solids, 4,000 roots, 4,800 elements) into keying 268–409 ms,
record parse and checks 327–483 ms and `.brep` inflate 556–571 ms. Each moves:

| Step                    | Runs on                                                        | Main thread, in the save                        | Derived from                                                                                 |
| ----------------------- | -------------------------------------------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------- |
| keying                  | a per-document key worker, once per scene value                | scene clone 7.6–9.6 ms + reply parse 5.3–7.9 ms | T-070's `v8.serialize` of this scene; record parse's 5.3–7.9 ms/MB (327–483 ms over 61.3 MB) |
| record parse and checks | the cache-open worker, at open, which parses every record now  | 0 ms                                            | its summaries are parsed once at open, not in the save                                       |
| `.brep` inflate         | the zip worker, which already re-reads carried entries (T-067) | 0 ms                                            | the main thread inflated them only to mark them carried, and posted none of them             |

With keys and records in hand, the first save does what a later save does: 78–108 ms on PR #149 (T-066), so
**90.9–125.5 ms**, and 80.0–186.8 ms on main (`c5153dd`), where R8 and R9 build, so 92.9–204.3 ms. Scaling the two
derived costs by the browser/node ratio's upper bound (1,520 ms over 1,151 ms, 1.32×) gives at most 131.1 ms and
209.9 ms, **9.9 ms over the bar** on main's worst later save; R9's re-run decides it. Restore's keys seed nothing
(T-066).

- **Open reply** (`OpenedCacheRecords`): gains `summaries`, a subarray of the one transferred buffer: UTF-8 JSON in
  `roots` order of `[key, ok, voids, ks]`, where `ok` is every `wellFormed` check but voids against the scene's
  hosted ids, `voids` the record's void ids in order and `ks` each part's `brep.k` in `recordEntries` order.
- **Key request** `{ seq, scene }`: the scene is structured-cloned, the only clone. **Reply** `{ seq, json }`, `json`
  transferred: UTF-8 JSON in scene order of `[root, key, hosted]`, `hosted` its sorted hosted ids, under 1 MB
  (4,000 keys and roots, 800 hosted ids). A reply whose `seq` is not the current scene value's is dropped, and that
  scene keys in process. The worker imports a new `@bunyan/document/cachekey` subpath, whose runtime graph is
  `cachekey`, `cachesign`, `joins`, `scene`, `entities` and `designoptions`: no kernel and no build code.
- **Carry**: a root not built is carried iff its summary's key is the reply's, `ok` holds, `voids` equals `hosted`
  and every `<root>/<k>.brep` is in `source.files.names`: `usableRecord` and today's presence check, split at
  their one scene-dependent comparison. `geometryCacheFiles({ byName: true })` puts a zero-length `.brep` stub and a
  `{ key }` record stub, each marked by `keepCarried`, where it put inflated bytes and the parsed record; the zip
  request is T-067's. `saveBnn` and `signGeometryCache` refuse a stub, and `geometryCacheFiles()` without the flag
  still reads bytes. A save after an edit takes the same path.

**Why the bytes still equal `saveBnn(scene, options)`**: the keys come from the same `cacheInputKey` on a
structured clone, which keeps every value a scene holds, and canonical JSON sorts keys besides; the carry set is
the same predicate; the zip worker reads every carried entry and record from the same retained file under the same
caps (T-067), so only a copy the save never posted is removed; stubs keep each entry's place, so the zip order holds.
`tests/bnn-save-deterministic-t047.test.ts` and the worker-equals-`saveBnn` tests
`tests/app-named-save-{signs-in-worker-t060,transfers-records-t064,transfers-entries-t065,carries-by-name-t067,scene-in-worker-t070}.test.ts`
prove it and must pass unchanged. Without a key worker (every node test) keys are computed in process as now, so
`tests/save-keys-once-t062.test.ts` holds unchanged.

**T-081** builds it: `cacherecord.ts` (a leaf the open worker imports) holds the summary and the checks it shares with
`usableRecord`, `doc.keyGeometryCache()` posts the scene to the key worker (`apps/web/src/storage/cacheKey.ts`), and the
named save awaits it before `namedSaveOptions` (`tests/cache-summaries-key-worker-t081.test.ts`). Measured as T-065,
save-check now timing the first save after the open (box, 2026-12-05, three unmodified runs at `cd3086e`, Chromium
148.0.7778.0, load 1.9–3.0): that save holds the main thread **129.5, 134.9, 183.2 ms** (before: 670.7 ms, one run),
later saves 87.4–138.7 ms, exit 0, 0, 0. First-save split: `keyGeometryCache()` 328–373 ms end to end, the main thread
free while the worker keys; `geometryCacheFiles()` 30.6–80.6 ms, assemble 35.2–36.5 ms, `serializeRecords` 10.1–10.9 ms,
pack 5.7–5.9 ms, post 25.5–26.4 ms.

---

## 6. Decomposition — rows a steward can file

| Row                | Scope                                                                                                                   | Done when                                                                                                                                                                                                                                                                                                                                             | Depends on     |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| **R1** key         | `cacheInputKey(scene, root, tables)` + envelope + canonical JSON + the one-pass index; `packages/document`              | each §2b input class, hand-edited, flips exactly the keys of the assemblies that read it, a style only a D59 child reads flips its root's key, and a reformat flips none (test-first); key time at 1k/4k/16k elements printed                                                                                                                         | —              |
| **R2** layout      | optional `SaveOptions.cache`; `loadBnn` filters `geometry-cache/` and exposes an on-demand reader; spec §6 tree amended | an old file opens; a cached file opens in a build that ignores it (today's `loadBnn` on the fixture)                                                                                                                                                                                                                                                  | R1             |
| **R3** restore     | the load-only `#stage` substitution of §4                                                                               | restored ≡ rebuilt (`refs` token for token, quantities at D28 rounding) on the D66 fixture; a hand-edited value rebuilds exactly the assemblies whose §2b key it flips (a joined neighbour's included; a shared-table edit rebuilds all); a tampered `.brep` rebuilds and leaks no handle; the Clean Delta question of §4 answered with a measurement | R1, R2         |
| **R4** lazy export | the idle exporter, carry-through, write-only-valid-keys; measure compressed size and save time                          | a save calls no `exportBrep`; an unbuilt assembly whose neighbour moved is not written                                                                                                                                                                                                                                                                | R3             |
| **R5** trust       | the envelope MAC per `D-20261012-05`                                                                                    | a file from another install restores nothing (revert-verified)                                                                                                                                                                                                                                                                                        | R2, the answer |
| **R6** `codeId`    | stamping per `D-20261012-06`                                                                                            | a changed bundle discards the cache                                                                                                                                                                                                                                                                                                                   | R2, the answer |
| **R7** autosave    | per `D-20261012-07`                                                                                                     | autosave's snapshot matches the answer                                                                                                                                                                                                                                                                                                                | R4, the answer |

R3 is `risk: high` (it is where a wrong name would come from); the others are `normal`. None touches a watched
file, so none is contract-touching.

**The first save after an open (T-079, §5).** Each row's fields copy into `state.py add`; R9 is `risk: high`, since a
wrong carry predicate writes a stale solid under a current key. Neither touches a watched file. Both build on main
and neither waits on T-066: R9 takes T-066's save-check change, so its bar times the first save after an open, and
T-066's own 200 ms bar re-runs once R9 merges (B-20261128-08).

**R8 — the named save carries cache entries by name without inflating them on the main thread**

- outcome: `geometryCacheFiles({ byName: true })` returns marked stubs for carried `.brep` entries and records,
  `namedSaveOptions` uses it, and the zip worker reads them from the opened file as in T-067
- implements: docs/design/P5_step9_D29_bnn_cache_design.md §5 (the T-067 and T-079 paragraphs) ·
  docs/contracts/V1.0.0_spec.md §6.5
- done-when: a counting `readMany` spy sees no call during the first `geometryCacheFiles({ byName: true })` after an
  open (test-first, revert-verified)
- done-when: on the T-067 fixtures the zip worker's bytes from the by-name cache equal
  `saveBnn(scene, { cache: geometryCacheFiles() })`, and `saveBnn` given a stub throws
- done-when: the T-047, T-060, T-062, T-064, T-065, T-067 and T-070 tests named in §5 pass unchanged
- verify: pnpm verify
- depends-on: T-067 · area: workers · machine: box · risk: normal

**R9 — the cache-open worker summarises each record and a key worker keys each scene value**

- outcome: the open reply carries §5's summaries, a per-document key worker keys each new scene value, and the
  first named save after an open holds the main thread at or under 200 ms at 16k
- implements: docs/design/P5_step9_D29_bnn_cache_design.md §2b, §5 (the T-079 paragraph) ·
  docs/contracts/V1.0.0_spec.md §6.5
- done-when: for every record in the restore and trust tests' fixtures, malformed and tampered ones included, the
  summary predicate equals `usableRecord` (test-first)
- done-when: the key worker's keys equal `cacheInputKeys(scene)` on the T-060 file, and a reply for a superseded
  scene value is dropped and that scene keys in process
- done-when: with the key worker, the first save calls no `cacheInputKey` and parses no record on the main thread
  (spies); without it, `tests/save-keys-once-t062.test.ts` passes unchanged
- done-when: save-check drops its warm-up `geometryCacheFiles()` before the timed saves (`saveCheckMain.ts:103`),
  so its first timed save is the first after the open
- done-when: `node tools/browser-check/named-save.mjs --playwright <playwright-core entry> --browser <chrome>`, three
  unmodified runs on box, holds the first save after an open at or under 200 ms and exits 0 in all three, the
  figures recorded in §5
- verify: pnpm verify && node tools/browser-check/named-save.mjs --playwright <playwright-core entry> --browser <chrome>
- depends-on: R8 · area: workers · machine: box · requires: browser · risk: high

---

## 7. What this document does not claim

- **Nothing here is measured on 16k solids.** §5's right column is a ×267 extrapolation of a 60-solid run.
- The fingerprint, the tie refusal and the hardening are built and tested; this document assumes them.
- The `.bnn` zip loader has no decompression or entry-count caps today, against spec §9; a cache makes that
  larger. Recorded in `docs/BACKLOG.md ## Discovered`, not claimed.
