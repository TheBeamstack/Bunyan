# BACKLOG

**What it is, and who reads it when.** The forward-planning artifact: every claimable unit of work, its
readiness and its sequence. Read by a builder or reviewer at claim time (diwan's `agent_start.py`), and
maintained by `brahim`, who owns readiness and sequencing (D82, `AGENTS.md §1.3`). Seats decide what
they take. `T-nnn` succeeds `Entry N` as the working unit; a steward turn carries no `T-nnn` and titles
its PR `STEWARD: …`.

## Task IDs

Flat, monotonic, **allocated once and never reused**: re-planning must never invalidate a branch name, a
PR title, or a `depends-on:`. Branch: `task/T-nnn-<slug>`.

## What makes a task READY

All of the below, or it is not ready and **must not be claimed**:

1. a stable id and a one-sentence outcome;
2. **`implements:`** naming the exact section(s) it builds against — a `docs/contracts/*.md` section, a
   `docs/design/*.md` document, or a `D`-number. Without it a claiming seat reads everything or guesses,
   and `AGENTS.md §2`'s three-tier reading rule cannot work;
3. an explicit **`verify:`** command a cold session can run;
4. a **`done-when:`** list that is checkable, not aspirational;
5. **`depends-on:`**, even when empty (`—`);
6. an **`area:`** — `kernel | document | apps-web | infra | design`. A reading-profile hint and a
   grouping key. **Not an identity and not a claim filter** — package ownership is a separate standing
   fact in `docs/seats/README.md`;
7. a **`machine:`** — `any | box | pc`, informational (below);
8. a **`risk:`** flag (`normal` | `high`), set at decomposition and **auto-`high`** when a task touches
   persistent naming (D1), the kernel identity cache (D29), the frozen surface, or `dependency.ts`'s
   invalidator. ⚠ `risk: high` buys a **two-step review** (D88, `REVIEW.md`); a mechanically-detected
   `RISK: contract-touching` buys the **owner's merge** (`AGENTS.md §5`). Either makes
   diwan's `agent_finish.py` write `NEXT TURN: REVIEW ONLY`, naming the resolved reviewer seat;
9. small enough to reach a green `pnpm verify` in one turn.

A task's `machine:` is informational; what it needs is `requires:`, probed on the machine running the
turn (`diwan/AGENTS.md §0`).

## Status values

Four, and `done` means **merged** — nothing earlier in the list does.

- **`blocked`** — waiting on `depends-on:` or a `docs/OWNER-DECISIONS.md` answer.
- **`ready`** — every READY criterion is met, nobody has claimed it, and every `depends-on:` id is `done`.
- **`review`** — the builder finished and its PR is open. `agent_finish.py` sets this; a builder
  finishing with no open `done-when:` item is refused unless the row already reads `review`.
- **`done`** — the PR **merged**. Only a reviewer's `agent_finish.py --review` (additive risk) or
  `brahim`'s readiness sweep (confirming via `gh pr list --state merged`) ever writes this.

**Why the extra state.** A dependency is satisfied by `done`, never by `review` — diwan's
`can_claim` refuses mechanically on this. Collapsing `review` into `done` at build-finish time would let a
dependent start against unreviewed work. Only a row naming the pending PR's task waits.

---

## Backlog

> **Row order is the sequence, not the id order.** diwan's `ready_for` takes the first
> `ready` row a machine can satisfy, so this table's order is how the steward sequences work.
>
> ⚠ **PRs #16 and #17 predated `T-nnn` and were closed 2026-08-15 by owner ruling** — too stale against
> `main` to rebase without re-litigating design choices `main` has moved past. Their work is
> re-decomposed as **T-018** and **T-019**, against current `main` rather than ported.
>
> `docs/CURRENT_STATE.md §5`'s "Later (post-freeze / v1.0.x)" list is deliberately not decomposed here —
> the freeze has not happened, and rows nobody may claim bury rows somebody must.
>
> A `done` row's `### T-nnn` entry is sealed in `docs/backlog-phase-01.md`.

| ID    | Status  | Task                                                                                                               | Area     | Machine | Risk     | Depends on          |
| ----- | ------- | ------------------------------------------------------------------------------------------------------------------ | -------- | ------- | -------- | ------------------- |
| T-001 | done    | The perpendicular-foot snap candidate                                                                              | apps-web | pc      | normal   | —                   |
| T-002 | done    | The two-candidate-line intersection snap                                                                           | apps-web | pc      | normal   | T-001               |
| T-003 | done    | The in-app open-source licences screen                                                                             | apps-web | pc      | normal   | —                   |
| T-004 | done    | Does per-element build cost stay flat from 54 to 10,000?                                                           | document | box     | normal   | —                   |
| T-006 | done    | D66 §3a/b — the keep-live set and a lazy first paint                                                               | apps-web | box     | normal   | T-005               |
| T-007 | done    | Q17c — a dangling `designOptionId` becomes a broken ref                                                            | document | box     | normal   | —                   |
| T-008 | done    | Q19 — the belongs-to deletion reconciliation                                                                       | document | box     | high     | —                   |
| T-009 | done    | Q18 — a hosted void may only host on its host's base part                                                          | document | box     | high     | —                   |
| T-010 | done    | Q18 — two doors on one wall, confirmed in the browser                                                              | apps-web | box     | normal   | T-009               |
| T-011 | done    | Q17a — `scene.designOptions` becomes a `SceneCollection`                                                           | document | box     | high     | —                   |
| T-012 | done    | `--review` routes a PR whose title carries no `T-nnn`                                                              | infra    | box     | high     | —                   |
| T-013 | done    | The seat identity guard — `gh api user` must match the seat                                                        | infra    | box     | high     | —                   |
| T-014 | done    | `--review` must read the task's `risk:`, not only the surface                                                      | infra    | box     | high     | —                   |
| T-015 | done    | `agent-start.mjs --continue` returns a branch to its builder                                                       | infra    | box     | high     | —                   |
| T-016 | done    | `§0b`'s baton carries the builder separately from the holder                                                       | infra    | box     | high     | T-015               |
| T-017 | done    | `docs-budget.test.ts`'s newest-first check verifies itself                                                         | infra    | box     | normal   | —                   |
| T-018 | done    | D66's lazy-build design doc + measurement, reproduced                                                              | document | box     | normal   | —                   |
| T-019 | done    | The move-tool gizmo + corner-drag, redone against `main`                                                           | apps-web | box     | normal   | —                   |
| T-032 | done    | Agent edits through `window.bunyan` wait on the same document lock as human edits and lazy builds                  | frontend | box     | normal   | —                   |
| T-020 | done    | The pinned vitest cannot collect `tests/protocol/*` on Windows                                                     | infra    | box     | high     | —                   |
| T-021 | done    | `pnpm verify` reaches green on the pc, confirmed there                                                             | infra    | pc      | normal   | T-020               |
| T-024 | done    | `_baselinedAtEntry` names a position, so a cross-day §7 append goes red                                            | infra    | box     | high     | —                   |
| T-022 | done    | `kernel-occt`'s glue decodes from growable WASM memory                                                             | kernel   | box     | high     | —                   |
| T-023 | ready   | The kernel boots on the pc's system Chrome, confirmed there                                                        | apps-web | pc      | normal   | T-022               |
| T-005 | done    | D66 §3c — force-on-measure, and whether `save` reads built                                                         | document | box     | normal   | T-018               |
| T-026 | blocked | The identity gate fires at approve/merge, not only at claim                                                        | infra    | box     | high     | —                   |
| T-025 | blocked | `--review` keeps an owner-gated row at `review`                                                                    | infra    | box     | high     | —                   |
| T-028 | blocked | `agent-finish.mjs` is resumable after an interrupted run                                                           | infra    | box     | normal   | —                   |
| T-027 | done    | §6's relink cap is measured, not guessed                                                                           | infra    | box     | normal   | —                   |
| T-033 | done    | Q10 — `Dimension.anchors` excludes the free `point` anchor                                                         | document | box     | **high** | —                   |
| T-034 | done    | Q9 — `FamilyDefinition` reserves a way for data to name billable faces                                             | document | box     | **high** | —                   |
| T-035 | done    | Q8 — design: moving a D52 baseline wall, properly                                                                  | design   | box     | normal   | —                   |
| T-050 | done    | Q8a — `ParamField.motion?` is reserved: a schema says which params a motion moves                                  | backend  | box     | **high** | —                   |
| T-051 | done    | Q8a — `core.move`/`rotate`/`copy` move a D52 wall through its `motion` tags                                        | backend  | box     | **high** | T-050               |
| T-036 | done    | Q7 — `core.copy` deep-copies a host's openings                                                                     | document | box     | **high** | T-051               |
| T-037 | done    | Q5 — the section chord tolerance, chosen for Revit-class drawings and asserted                                     | kernel   | box     | normal   | —                   |
| T-069 | done | Section points cross the WASM boundary as float64, within D92's chord tolerance far from the view origin | kernel | box | **high** | T-072 |
| T-038 | done    | Q6 — design: the D29 cache in the `.bnn`                                                                           | design   | box     | **high** | —                   |
| T-039 | done    | D29 R1 — the cache input key, one pass over the scene                                                              | backend  | box     | **high** | —                   |
| T-040 | done    | D29 R2 — `geometry-cache/` in the `.bnn`, optional and filtered on load                                            | backend  | box     | **high** | T-039               |
| T-041 | done    | D29 R3 — the load-only restore substitution in `#stage`                                                            | backend  | box     | **high** | T-039, T-040        |
| T-042 | done    | D29 R4 — the lazy idle exporter; a save never exports                                                              | workers  | box     | **high** | T-041               |
| T-047 | done    | A `.bnn` saved twice from one scene is byte-identical whatever the wall clock reads                                | backend  | box     | normal   | —                   |
| T-043 | done    | D29 R5 — the cache envelope is trusted per the owner answer to D-20261012-05                                       | backend  | box     | **high** | T-040               |
| T-044 | done    | D29 R6 — `codeId` is stamped per the owner answer to D-20261012-06                                                 | backend  | box     | **high** | T-040               |
| T-045 | done    | D29 R7 — autosave carries the cache or not, per D-20261012-07                                                      | backend  | box     | **high** | T-042               |
| T-046 | done    | A hostile `.bnn` is refused before it inflates past an entry-count or size cap                                     | backend  | box     | **high** | —                   |
| T-048 | done    | A `.bnn` of many small high-ratio entries is refused by an aggregate ratio cap                                     | backend  | box     | **high** | —                   |
| T-049 | done    | A cache restore reads each batch of roots' entries in one `readMany`, not one `read` per part                      | backend  | box     | **high** | —                   |
| T-052 | done    | A shared-table edit re-queues every live assembly whose cache key flipped                                          | backend  | box     | **high** | T-042               |
| T-053 | done    | Wall auto-joins pair only walls whose vertical extents overlap                                                     | backend  | box     | **high** | —                   |
| T-054 | done    | A container move re-stages every datum on a Level beneath it                                                       | backend  | box     | **high** | —                   |
| T-055 | done    | A design-option set with no primary or two primaries surfaces in brokenRefs()                                      | backend  | box     | normal   | —                   |
| T-056 | done    | A save carrying the D29 cache can zip off the main thread, byte-identical to saveBnn                               | backend  | box     | **high** | —                   |
| T-057 | done    | Opening a stored `.bnn` in the app restores its geometry cache, under a per-install secret kept in browser storage | frontend | box     | **high** | —                   |
| T-058 | done    | A named save in the app zips in a dedicated worker, byte-identical to saveBnn                                      | workers  | box     | **high** | T-056               |
| T-059 | done    | The app exports built assemblies in idle time, and a named save carries the geometry cache                         | frontend | box     | **high** | T-057, T-058        |
| T-060 | done    | A named save signs its geometry-cache index in the zip worker, not on the main thread                              | workers  | box     | **high** | T-058, T-059        |
| T-061 | done    | Opening a file verifies its geometry-cache index off the main thread                                               | workers  | box     | **high** | T-060               |
| T-062 | done    | A named save keys each cached root once, and not at all for an unchanged scene                                     | backend  | box     | **high** | —                   |
| T-063 | done    | Opening a file inflates its geometry-cache index in the worker and parses it root by root                          | workers  | box     | **high** | —                   |
| T-064 | done   | A named save posts its geometry-cache records to the zip worker as one transferred buffer                          | workers  | box     | **high** | T-062, T-063, T-065 |
| T-065 | done   | A named save posts its entries to the zip worker as one transferred buffer                                         | workers  | box     | **high** | T-062, T-063, T-067 |
| T-067 | done | A named save names its carried cache entries and records, and the zip worker reads them from the opened file | workers | box | **high** | T-062, T-063, T-070 |
| T-068 | done    | A dependabot PR passes the PR-shape check by its head branch and bot author, not its title                         | infra    | box     | **high** | —                   |
| T-066 | done | The first named save after an open or an edit re-keys and re-inflates no unchanged root | backend | box | **high** | T-081 |
| T-029 | blocked | `seats.mjs` collapses `machine: any` to `box` in two functions                                                     | infra    | box     | high     | —                   |
| T-030 | blocked | A steward cannot review, and its readiness view lists nothing                                                      | infra    | box     | high     | —                   |
| T-031 | parked | `requires:` supersedes a task's `machine:`                                                                         | infra    | box     | high     | T-029               |
| T-070 | done | A named save assembles scene.json in the zip worker, off the main thread | workers | box | **high** | T-062, T-063 |
| T-071 | done | The docs-budget gate counts only git-tracked handoff bodies, so a finish's untracked body passes verify | infra | box | normal | — |
| T-072 | done | The prebuilt OCCT 7.9.3 WebAssembly static libs exist on box 2 at /home/brahim/occt-wasm-spike/install, built in rootless podman on the pinned emsdk digest | infra | box | normal | — |
| T-073 | done | A plan view and an elevation register as ViewDefinitions and project through the views registry | backend | box | normal | — |
| T-074 | done | A cut-only elevation's plane is ruled so a house off the world origin gets one, and the plan-plus-elevation versus plan-plus-section scope is reconciled | spec | box | normal | — |
| T-075 | done | A small house's plan view draws in desktop Chrome from the live model and redraws when the model changes | frontend | box | normal | T-073 |
| T-076 | done | An elevation carries an origin, so a house off the world origin gets a non-empty elevation | backend | box | normal | T-074 |
| T-077 | done | A window's model, and how one door and window schedule tells doors from windows, are ruled | spec | box | normal | — |
| T-078 | done | The T-048 aggregate-ratio tests pass a full pnpm verify on box, not only CI | backend | box | normal | — |
| T-079 | done | A design names how the first named save after an open keys, parses and inflates its roots off the main thread | spec | box | normal | — |
| T-080 | done | The named save carries cache entries by name without inflating them on the main thread | workers | box | normal | T-067 |
| T-081 | done | The cache-open worker summarises each record and a key worker keys each scene value | workers | box | **high** | T-080 |
| T-082 | done | A small house's doors and windows are counted by two stored ifcClass-filtered schedules, and recounted when the model changes | backend | box | normal | — |
| T-083 | done | apps/web shows the stored door and window schedules as two tables that re-evaluate on every committed edit | frontend | box | normal | T-082 |
| T-084 | done | A small practice's house gets its door and window schedule in desktop Chrome, counted live off the model and redrawn when the model changes | frontend | box | normal | T-083 |
| T-085 | done | A layered floor slab, the opening that cuts it, and how the plan and elevation show it, are ruled | spec | box | normal | — |
| T-086 | done | A layered floor slab on any outline, and the void-only opening that cuts it, are shipped types | backend | box | **high** | — |
| T-087 | done | A small house's floor slab and its stair void are drawn by a slab plan and an elevation, and redrawn when the model changes | backend | box | normal | T-086 |
| T-088 | done | apps/web lets the user pick which plan to show and draws the first elevation beside it, both redrawn on every committed edit | frontend | box | normal | T-087 |
| T-089 | done | A small practice's house gets its floor slab in desktop Chrome, shown in the slab plan and the elevation and redrawn when the model changes | frontend | box | normal | T-088 |
| T-090 | done | A Space's seed point is set through core.createContainer and core.updateContainer, so roomMetrics measures a Space created only through execute | backend | box | normal | — |
| T-091 | done | A small house's two rooms are measured from the walls around them and re-measured when the partition moves | backend | box | normal | T-090 |
| T-092 | done | apps/web lists a small house's rooms beside the plan, one line per room with its number, name and measured area, re-measured on every committed edit | frontend | box | normal | T-091 |
| T-093 | done | apps/web draws each room's number, name and measured area inside the room on the plan, redrawn on every committed edit | frontend | box | normal | T-092 |
| T-094 | done | A small practice's house gets its named rooms in desktop Chrome, listed beside the plan and labelled inside it, re-measured when a wall moves | frontend | box | normal | T-093 |
| T-095 | done | A linear Dimension between two wall faces is created and deleted through execute, stored in scene.annotations and undone like any other edit | backend | box | **high** | — |
| T-096 | done | The document measures a linear Dimension between two parallel wall faces from the live model, and the number follows a wall move | backend | box | normal | — |
| T-097 | done | A small house's Living-room width is dimensioned wall face to wall face and re-measured when the partition moves | backend | box | normal | T-095,T-096 |
| T-098 | done | apps/web draws each plan dimension as a dimension line, ticks and its measured number on the plan, redrawn on every committed edit | frontend | box | normal | T-097 |
| T-099 | done | A small practice's house gets its dimension in desktop Chrome, drawn on the plan and re-measured when a wall moves | frontend | box | normal | T-098 |
| T-100 | done | A beam and a column swept from a catalogued Section, a column hosted on a grid intersection, and how the plan and elevation show them, are ruled | spec | box | normal | — |
| T-101 | done | A column and a beam swept from a rectangle, circle or i-beam Section are one shipped type | backend | box | **high** | — |
| T-102 | done | A shipped section library is copied into a file when first used, and a style or section with a bad section is refused | backend | box | **high** | — |
| T-103 | done | A grid binding can name one end of an element, and the engine resolves each bound end's point | backend | box | **high** | — |
| T-104 | done | A small frame house's columns are drawn by every floor plan, its beams by a beam plan, and both by an elevation on a grid axis, redrawn when a grid moves | backend | box | normal | T-101, T-102 |
| T-105 | done | apps/web draws each grid line and its name on the plan, redrawn on every committed edit | frontend | box | normal | T-104 |
| T-106 | done | A beam's ends follow the grid intersections they are bound to when a grid moves | backend | box | **high** | T-101, T-103, T-104 |
| T-107 | done | A small practice's house gets its columns and beams in desktop Chrome, a column following its grid when the grid moves, shown in the live plan and elevation cuts | frontend | box | normal | T-105 |
| T-108 | done | A house's second storey, and how an opening holds its height when its wall grows, are ruled in a design | spec | box | normal | — |
| T-109 | done | A two-storey house's walls, openings and upper slab are drawn by a plan per level and an elevation, redrawn when a Level is raised | backend | box | normal | — |
| T-110 | done | A column whose grid is deleted with acknowledge stands at its authored point, not at x or y = 0 | backend | box | normal | T-106 |
| T-111 | done | A grid deleted with retargetMap leaves every member still bound to one x and one y grid | backend | box | normal | T-110 |
| T-112 | done | Repointing a grid constraint or changing a bound grid's axis leaves every member on one x and one y grid | backend | box | normal | T-111 |
| T-113 | done | Removing one of a member's two grid bindings leaves it at its authored point, not at x or y = 0 | backend | box | normal | T-112 |
| T-114 | done | A two-storey house fixture stands on Levels L00, L01 and L02, its walls following when L01 is raised, drawn by a plan per level, a slab plan and an elevation | backend | box | normal | T-108 |
| T-115 | done | An opening authored with a sill height keeps its sill when its wall's top Level is raised, and the storey house's doors stand on their floors | backend | box | normal | T-109 |
| T-116 | done | A small practice's house gets its upper storey in desktop Chrome, a plan per level and an elevation redrawn when Level 01 is raised | frontend | box | normal | T-115 |
| T-117 | done | A house's flat or single-slope roof slab on Level L02, and how the upper walls' tops meet it, are ruled in a design | spec | box | normal | — |
| T-118 | done | A .bnn file's Save As, same-session re-save and Open in desktop Chrome are ruled in a design | spec | box | normal | — |
| T-119 | done | A core.roof element builds a layered flat or single-slope roof whose underside sits on its Level and follows it when the Level is raised | backend | box | normal | — |
| T-120 | done | A roof-house fixture carries a flat roof on Level L02 over the storey house, drawn by a Roof Plan and the elevation, and both follow when L02 is raised | backend | box | normal | T-119 |
| T-121 | done | A small practice's house gets its roof in desktop Chrome, the Roof Plan and the elevation redrawn when Level L02 is raised | frontend | box | normal | T-120 |
| T-122 | review | A sketched GenericSolid, extruded or revolved from a closed sketch on a Level, is ruled in a design | spec | box | normal | — |
| T-123 | done | Save, Save As and Open of a .bnn file run in the app through stored file handles, with the download fallback | frontend | box | normal | — |
| T-124 | done | An agent saves and opens a .bnn without the pickers through window.bunyan.toBnn and openBnn | frontend | box | normal | — |
| T-125 | done | A browser check proves Save As, a picker-free re-save and Open of a .bnn file in desktop Chrome | frontend | box | normal | T-123, T-124 |
| T-126 | ready | The owner's Chrome saves, re-saves and opens a .bnn through the real system dialog | frontend | **pc** | normal | T-125 |
| T-127 | done | A section cut through a full revolve's seam attributes every curve, so its elevation draws the whole solid | backend | box | **high** | — |
| T-128 | done | A column or beam carries a fillet or chamfer on an edge named by its SubShapeRef, kept through a resize and refused when too large | backend | box | normal | — |
| T-129 | claimed | A slab carries a fillet or chamfer on an edge named by its SubShapeRef, kept through a resize and refused when too large | backend | box | normal | T-128 |
| T-130 | blocked | In desktop Chrome a user picks an element edge and rounds or chamfers it, seen in the plan and elevation | frontend | box | normal | T-128, T-129 |

---

### T-006 — D66 §3a/b — the keep-live set and a lazy first paint

- implements: `docs/design/P5_step9_D66_lazy_build_design.md` §3a (the keep-live set) · §3b (first paint
  = `rebuildOnly(visible)`)
- verify: `pnpm verify`
- done-when:
  - the keep-live set is computed from camera/selection/viewport and is **never persisted** — ⚠
    persisting it violates recipe-is-truth exactly as persisting a mesh would (`AGENTS.md §4.1`);
  - first paint calls `rebuildOnly(visible)`, ordered by container: the camera's level, then outward;
  - **no new API, and no frozen byte moves** — `rebuildOnly` already ships and `releaseShape` is frozen;
  - the first-paint improvement is measured **in the real browser**, on this machine, and reported as a
    number against T-018's deferrable-fraction figure;
  - ⚠ eviction is **not** built here — §3d rules it unnecessary at the measured 0.31 GB heap
    (_"build lazily; evict later, or never"_).
- depends-on: T-005
- requires: browser
- area: apps-web · machine: **box** · risk: **normal**

### T-010 — Q18 — two doors on one wall, confirmed in the browser

- implements: `open_rulings.md` **Q18** · T-009's document-layer rule
- verify: `pnpm verify`, plus the gesture in the real browser
- done-when:
  - click 1 and **click 2** on the same wall both come back `state: 'valid'` with `parts: [leaf, frame]`;
  - console-error-free boot;
  - ⚠ measured in a real browser on the machine running the turn (`requires: browser`).
- depends-on: T-009
- requires: browser
- area: apps-web · machine: **box** · risk: **normal**

> ⚠ Split from T-009 because the rule is headless and the gesture needs a browser (`requires: browser`);
> one row would let a seat with no browser tick a criterion it cannot run.

### T-019 — The move-tool gizmo + corner-drag, redone against `main`

Baseline-endpoint handles and single-corner drag (D80's move verbs, `unbuildable`-checked and
`transactionId`-atomic) shipped on closed PR #17 (9 commits stale, conflicts with the prompt-sync removal
D82 made). `docs/CURRENT_STATE.md §5` (Amer, item 3) still names this open.

- implements: `docs/decisions.md` D80 · `docs/design/P4.5_interaction_model_design.md` ·
  `docs/CURRENT_STATE.md §5` (Amer, item 3)
- verify: `pnpm verify` (headless half) + a browser run (the gesture, undo, orbit-suppression)
- done-when:
  - `baselineHandles` mints one handle per authored endpoint of the selection, pure (projection injected,
    asserted headlessly);
  - a corner-drag matches peers by the **full authored position, not a 2D coincidence** — two stacked
    walls sharing an x/y at different `containerId`s must not move together, a named regression case (the
    closed PR's own two-out-of-three-coordinates defect);
  - both endpoints move under **one `transactionId`**, one undo;
  - `brokenRefs()`/`unbuildable()` stay empty through drag, drop and undo;
  - browser-measured: `changeFeed()` growth during a drag is zero (no kernel call mid-gesture); a fixed
    world point's screen projection is byte-identical before/during/after (orbit suppression);
  - ⚠ **out of scope, named so it is not assumed shipped:** whole-element drag (`dragPlans()` + `dryRun`
    probe-and-route) is not wired to any gesture here — a later task.
- depends-on: —
- requires: browser
- area: apps-web · machine: **box** · risk: **normal**

### T-032 — Agent edits through `window.bunyan` wait on the same document lock as human edits and lazy builds

- outcome: `withUiRefresh` takes the `DocLock` and runs `execute`, `undo`, `redo` and `dryRun` through `lock.run`, so an agent call cannot commit or free the kernel heap while `buildKeepLive` or a human edit is in flight; `options` forwarding is unchanged
- implements: `docs/decisions.md` D66 · `docs/design/P5_step9_D66_lazy_build_design.md` §2 (the safety condition) and §3b · D19–D23 (D19, surface equivalence) · provenance: `## Discovered` 2026-10-08 (T-006)
- done-when: in `apps/web/src/edit/agentRefresh.test.ts`, with a lock task held open, the wrapped `execute`, `undo`, `redo` and `dryRun` do not call the inner agent until it settles — test-first, red against current `main`
- done-when: lock tasks and agent calls run in call order, and a rejected agent call does not jam the lock for the next task
- done-when: the existing `options`/`transactionId` forwarding test stays green and `notify` still fires only after a successful commit
- done-when: `App.tsx` passes its `docLock` into `withUiRefresh` (one line, checked by the reviewer — not reachable headlessly)
- verify: pnpm verify
- depends-on: — · area: frontend · machine: box · risk: normal
- note: diagnosed headless-only by a brahim R39 subagent, 2026-10-11: no browser needed, no `[frozen_surface]` file touched

### T-023 — The kernel boots on the pc's system Chrome, confirmed there

- implements: T-022's fix
- verify: a browser run on the pc
- done-when:
  - the app boots on that machine's system Chrome (151.x) with **no `BUNYAN_BROWSER_CMD` override**, and
    the `TextDecoder` error is gone by name;
  - console-error-free boot;
  - revert-verified: the pre-fix artifact still hangs on the same browser;
  - ⚠ **the workaround is removed once the fix is proven** — the persistent `BUNYAN_BROWSER_CMD` pinning
    Chromium 148 is unset and the removal recorded, so it cannot outlive what it works around.
- depends-on: T-022
- area: apps-web · machine: **pc** · risk: **normal**
- session: 10
- note: owner 2026-11-28 attach: M-bunyan-04's section cuts run in desktop Chrome, which needs the kernel to boot on the pc's system Chrome with no override
- milestone: M-bunyan-04

### T-026 — The identity gate fires at approve/merge, not only at claim

D87's check lives in `agent-start.mjs`, but a reviewer approves and merges _after_ `agent-finish.mjs` has
returned, so any session reaching the merge without a fresh claim acts under whatever account `gh`
resolves to. `agent-finish --review` compounds it by writing the verdict as accomplished fact.

- implements: this file's `## Discovered` entry of 2026-08-21 (the identity gate guards the CLAIM) ·
  `scripts/agent-start.mjs`'s `identityGate` · `docs/RUNBOOK.md` §"Seat credentials" (D87) · `AGENTS.md §6`
- verify: `pnpm verify`
- done-when:
  - the identity gate is callable independently of a claim, and runs before any `gh pr review` or
    `gh pr merge` the harness prints or performs;
  - `agent-finish --review` states its verdict as **owed** rather than performed — no abstract or PR text
    asserts an approval or a merge that has not happened;
  - revert-verified: a seat whose resolved `gh` login is the PR's own author is refused, and the refusal
    names the account mismatch rather than failing generically;
  - ⚠ **the gate is added, not moved** — `agent-start.mjs`'s existing claim-time check keeps its behaviour.
- depends-on: —
- area: infra · machine: **box** · risk: **high**
- note: `blocked` 2026-10-08 (steward): superseded, not done (nothing merged for it). It fixes the node
  turn engine (`scripts/agent-*.mjs`, `scripts/seats.mjs`), retired on the owner's answer to D-20261006-01 and
  deleted by `STEWARD: retire the node turn engine`; the live start/finish are diwan's `agent_start.py`/
  `agent_finish.py`.

> `risk: high` — it is the crossed-account rule, which `AGENTS.md §6` says is not optional twice. Measured
> on PR #39: the box default resolved to the PR's author and only the seat's own reading of `AGENTS.md`
> stopped the merge.

### T-025 — `--review` keeps an owner-gated row at `review`

`seats.reviewFlipsToDone` reads `contractTouching` from §8's frozen-surface row alone, so a PR carrying
any other `needs-operator/*` class is stamped `done` and handed a `gh pr merge` command while the owner
has not merged. `done` is what satisfies a `depends-on:`, so this releases dependents on an unmerged PR.

- implements: this file's `## Discovered` entry of 2026-08-19 and its 2026-08-20 amendment
  (`agent-finish.mjs --review` stamps the row `done`) · `scripts/seats.mjs`'s `reviewFlipsToDone` · `scripts/reserved-classes.mjs` ·
  `AGENTS.md §5`
- verify: `pnpm verify`
- done-when:
  - `--review` resolves the reserved classes through `reserved-classes.mjs`, not §8's frozen-surface row,
    and keeps the row `review` when **any** of `AGENTS.md §5`'s three classes applies;
  - the printed next step names the owner's merge for all three, never `gh pr merge`;
  - revert-verified: a fixture PR carrying `needs-operator/freeze` at `RISK: additive` goes red without
    the fix;
  - ⚠ **this widens the class set; it does not re-decide the additive case**, which keeps merging on the
    reviewer's own account.
- depends-on: —
- area: infra · machine: **box** · risk: **high**
- note: `blocked` 2026-10-08 (steward): superseded, not done (nothing merged for it). It fixes the node
  turn engine (`scripts/agent-*.mjs`, `scripts/seats.mjs`), retired on the owner's answer to D-20261006-01 and
  deleted by `STEWARD: retire the node turn engine`; the live start/finish are diwan's `agent_start.py`/
  `agent_finish.py`.

> `risk: high` — it decides whether an owner-gated row is released to its dependents. Fired twice on PR
> #38, caught by hand both times.

### T-028 — `agent-finish.mjs` is resumable after an interrupted run

A finish interrupted during its multi-minute `pnpm verify` leaves work committed-but-unpushed or written
-but-uncommitted, and `agent-start.mjs` then refuses at its own `git checkout main`, so recovery needs a
hand-directed session that knows what the previous one was doing.

- implements: this file's `## Discovered` entry of 2026-08-23 · `scripts/agent-finish.mjs` steps 1–5 ·
  `scripts/agent-start.mjs`'s dirty-tree path · `AGENTS.md §1.1`
- verify: `pnpm verify`
- done-when:
  - re-running `agent-finish.mjs` after an interrupted run completes the turn rather than starting over
    or refusing, and is safe to run twice;
  - `agent-start.mjs` names an interrupted finish as such when it finds one, instead of failing at the
    pull with a message about resolving by hand;
  - revert-verified: a fixture whose finish is killed mid-`verify` is reproducibly recovered by re-running
    it, and is not recovered without the fix;
  - ⚠ **no `done-when:` item here claims a fix for the session ending** — this makes the interruption
    recoverable, not impossible.
- depends-on: —
- area: infra · machine: **box** · risk: **normal**
- note: `blocked` 2026-10-08 (steward): superseded, not done (nothing merged for it). It fixes the node
  turn engine (`scripts/agent-*.mjs`, `scripts/seats.mjs`), retired on the owner's answer to D-20261006-01 and
  deleted by `STEWARD: retire the node turn engine`; the live start/finish are diwan's `agent_start.py`/
  `agent_finish.py`.

### T-027 — §6's relink cap is measured, not guessed

`docs/CURRENT_STATE.md §6`'s relink recipe caps the container at `--memory=2g`; the link fits in 1 GB, and the
overstatement cost a box seat a verification it had to record as undischarged.

- implements: this file's `## Discovered` entry of 2026-08-21 (§6's relink recipe) · `docs/CURRENT_STATE.md §6` ·
  `docs/CURRENT_STATE.md §6a` (box discipline) · `AGENTS.md §4-11`
- verify: `pnpm verify`
- done-when:
  - §6's recipe carries the measured cap, stated with the measurement behind it, so the next seat can tell
    a measurement from a guess;
  - ⚠ **no relink is required to close this** — T-022's step-2 abstract carries the figure (78 s, exit 0,
    output byte-identical to the committed pair); re-running it is optional and box-discipline-gated.
- depends-on: —
- area: infra · machine: **box** · risk: **normal**

### T-033 — Q10 — `Dimension.anchors` excludes the free `point` anchor

- outcome: A `Dimension` can be anchored only to the model, so its number re-derives on every edit (rule 17).
- implements: `docs/decisions.md` D97 · D58 · `docs/design/P5_step5A_documentation_anchoring_design.md`
- done-when: `Dimension.anchors` in `packages/document/src/documentation.ts` admits only the `ref`, `vertex` and `element` anchors; `AnnotationAnchor` keeps `point` for every other annotation
- done-when: a test holding `@ts-expect-error` on a `point` anchor in a `Dimension` fails `pnpm verify` when the narrowing is reverted (revert-verified)
- done-when: every reader of `Dimension.anchors` under `packages/` is swept for a `point` branch, and each one found is named in the PR
- done-when: `tests/freeze-boundary.test.ts`'s verdict is reported as measured, and a `contract-touching` verdict goes to the owner's merge (`docs/INVARIANTS.md §2.1`)
- verify: pnpm verify
- depends-on: — · area: document · machine: box · risk: **high**

### T-034 — Q9 — `FamilyDefinition` reserves a way for data to name billable faces

- outcome: A data-authored family (D61) can name the faces that bill, as D72's `exposedRefs` does for a code Type.
- implements: `docs/decisions.md` D96 · D72 · D61 · `docs/design/P5_step5D_family_seam_design.md`
- done-when: an optional field in `packages/document/src/families.ts` lets a family's data name its billable faces by role on a primitive, never by area or geometric index (D1, rule 15)
- done-when: `docs/design/P5_step5D_family_seam_design.md` records the shape, and that no interpreter reads it in v1.0.0
- done-when: a family carrying the field round-trips through `scene.json` save and load unchanged, asserted in a test that fails when the field is removed (revert-verified)
- done-when: `tests/freeze-boundary.test.ts`'s verdict is reported as measured, and a `contract-touching` verdict goes to the owner's merge (`docs/INVARIANTS.md §2.1`)
- verify: pnpm verify
- depends-on: — · area: document · machine: box · risk: **high**

### T-035 — Q8 — design: moving a D52 baseline wall, properly

- outcome: A design doc proposes how a D52 wall is moved, copied and rotated without putting wall knowledge in the general command layer, for the owner to rule on.
- implements: `docs/decisions.md` D95 · D52 · D80 · `docs/design/P4.5_interaction_model_design.md` §9
- done-when: `docs/design/P4.5_baseline_move_design.md` exists, is under 400 lines, and quotes D95's owner free-text verbatim
- done-when: it measures today's refusal with a named command (`core.move`/`copy`/`rotate` on every baseline element of the demo scene) and names every derivation that reads the baseline (`joins.ts`, `room.ts`, D72's billed length)
- done-when: it recommends a mechanism that is neither framed option D95 rejects (keep refusing; wall knowledge in `core.move`), compares at least two candidates with each one's frozen-surface cost and whether it must land before P5 step 6, and says how Revit, Archicad and Rhino move a wall, citing a source or marking it unverified
- done-when: it says how D94's deep-copy (T-036) and `D-20261007-08` depend on its answer
- done-when: its open questions are `D-` records in `docs/OWNER-DECISIONS.md`, each with options and a default; no code changes
- verify: pnpm verify
- depends-on: — · area: design · machine: box · risk: normal

### T-050 — Q8a — `ParamField.motion?` is reserved: a schema says which params a motion moves

- outcome: A `ParamField` can declare how a rigid motion acts on it, the member `D-20261012-03` (`annotation`) chose, landed before P5 step 6 freezes `schema.ts`.
- implements: `docs/design/P4.5_baseline_move_design.md` §5 A · `docs/decisions.md` D95 · `D-20261012-03` (default `annotation`, applied 2026-10-20)
- done-when: `ParamField` in `packages/document/src/schema.ts` has `readonly motion?: 'planPoint' | 'point' | 'direction'`, documented as: absent means a motion never touches the param
- done-when: `tests/freeze-boundary.test.ts` flags this member and nothing else, so the PR is `RISK: contract-touching` and merges only on the owner's signature (`docs/INVARIANTS.md §2.1`)
- done-when: no param of any shipped type carries `motion` yet and no code reads it; the `core.wall` tags and the verbs are the next row
- done-when: a test pins the three members of the union, and goes red when one is removed (revert-verified)
- verify: pnpm verify
- depends-on: — · area: backend · machine: box · risk: **high**

### T-051 — Q8a — `core.move`/`rotate`/`copy` move a D52 wall through its `motion` tags

- outcome: A wall moves, rotates and copies through the general verbs, which read `motion` from the schema and name no wall (D95).
- implements: `docs/design/P4.5_baseline_move_design.md` §5 A, §6, §7 · `docs/decisions.md` D95 · D80 · `D-20261012-03` (`annotation`) · `D-20261012-04` (`detach`)
- done-when: `core.wall` tags `start` and `end` `motion: 'planPoint'`; `positioningOf`'s `baseline` rung reads the schema's tags, not `baselineOf`, and no verb body names `start`, `end` or `core.wall` (the grep is in the handoff)
- done-when: the design's §A probe, re-run on the demo scene: `core.move` `by: [1000, 0, 0]`, `core.rotate` `axis: [0, 0, 1]` `angle: 90` and `core.copy` `by: [1000, 0, 0]` succeed on both walls (§1 measured 6 of 6 refused), each one edit and one undo, writing the tagged params and leaving `placement` untouched
- done-when: refused, each with a named reason: a `planPoint` under a non-vertical rotation axis or a translation with `dz ≠ 0` (the message names `core.updateContainer`), any mirror of a tagged element (§6), `core.setPlacement` on a params-positioned element (the message names `core.move`)
- done-when: `core.rotate`'s default `about` on a params-positioned element is the centroid of its tagged points
- done-when: moving a wall leaves the walls joined to it unmoved (`detach`); `core.copy` of a wall that hosts an opening still refuses at the hosted check, which T-036 lifts
- done-when: `tests/goldens/` is re-seeded, since any edit under `packages/types/src/` trips the re-seed gate whether or not geometry moves; if no value moved, a `Re-seed-unchanged:` trailer gives the reason (`docs/INVARIANTS.md §5`)
- done-when: revert-verified: removing the tags from `core.wall` turns the move test red
- verify: pnpm verify
- depends-on: T-050 · area: backend · machine: box · risk: **high**
- note: `blocked` 2026-10-20 (steward): on T-050, whose member it reads; promoted by step 4 once T-050 is `done`. The box loop's seeder run is refused while B-20261012-03 stands.

### T-036 — Q7 — `core.copy` deep-copies a host's openings

- outcome: Copying a host also copies its hosted openings, each under a fresh PEI with its `hostRef` on the copy, in one undoable edit.
- implements: `docs/decisions.md` D94 · D51 · D80 · D44 · T-035's design, once ruled
- done-when: copying a host with N hosted openings yields N new openings with fresh PEIs (D44), each `hostRef` naming the copy's corresponding face and every new element `state: 'valid'` after build; the source and its openings are unchanged
- done-when: each new `hostRef` is built from the `SubShapeRef`'s structure (`nodeId`, `role`, `occurrence`), never by string substitution or geometric matching (D1)
- done-when: one edit, one undo; `dryRun` names the openings it would copy; `brokenRefs()` is empty after the copy and after its undo
- done-when: a sketch constraint or join override pointing at the source still refuses, unchanged
- done-when: revert-verified: removing the deep-copy turns the new test red
- verify: pnpm verify
- depends-on: T-051 · area: document · machine: box · risk: **high**
- note: `blocked` 2026-10-10 (steward): `positioningRefusal` refuses every D52 baseline element (`packages/document/src/placement.ts:348`) before `core.copy`'s hosted check, so no wall reaches this until T-035's design is ruled and built. 2026-10-20: ruled (`D-20261012-03` `annotation`, `-04` `detach`), built by T-050 then T-051; re-read against design §7, this row's items stand as written.

### T-037 — Q5 — the section chord tolerance, chosen for Revit-class drawings and asserted

- outcome: The section chord tolerance is chosen against the drawing scales a Revit-class tool prints, documented, and held by a test.
- implements: `docs/decisions.md` D92 · `docs/design/P5_step6C_plan_section_design.md` §4.1
- done-when: §4.1 states the value, the smallest drawing scale it is chosen for (detail scales included), its on-paper error at that scale, and D92's owner free-text verbatim
- done-when: `SECTION_DEFLECTION` in `packages/kernel-occt/src/kernel.ts` carries that value, and its comment no longer argues from 1:100 alone
- done-when: a real-OCCT test cuts a circular column and asserts every polyline point lies within the tolerance of the exact radius, and fails when the constant is loosened (revert-verified)
- done-when: no quantity reads the polyline (rule 15) and `SectionCutPayload` is unchanged; if the chosen value needs a per-view tolerance, that frozen-protocol change is recorded as a finding, not made
- done-when: if the value changes, the re-seed gate is discharged (`docs/INVARIANTS.md §5`)
- verify: pnpm verify
- depends-on: — · area: kernel · machine: box · risk: normal
- note: steward ruling 2026-10-12: merging `main` into this branch, take `main`'s `docs/BLOCKERS.md` and re-append the branch's two unmerged records as `B-20261012-05`/`-06` — they were never on `main`, so this edits no record; `main`'s `B-20261012-03` already carries the re-seed need.

### T-069 — Section points cross the WASM boundary as float64, within D92's chord tolerance far from the view origin

- outcome: sectionCut emits its 2D points in double precision end to end (tools/kernel-build/src/kernel.cpp SectionOut.points, packages/kernel-occt/src/kernel.ts, wasm/bunyan-kernel.d.ts), so a section polyline whose coordinates lie beyond 131 m from its view origin stays within D92's 0.01 mm of the exact curve, where float32 adds a half-ulp of 0.0078 mm per coordinate beyond 131 m and 0.0156 mm beyond 262 m.
- implements: docs/decisions.md D92 · docs/design/P5_step6C_plan_section_design.md §4.1 (the float32 limit row, :222); provenance: BACKLOG ## Discovered 2026-10-12 (T-037); kernel.cpp:2434,2541-2542 casts to float and kernel.ts:799 reads a Float32Array at main 0f62778
- done-when: test-first, red at main: a real-OCCT test cuts a circular column centred at (300000, 300000) mm from its view origin and every vertex and chord midpoint lies within BUDGET_MM of the exact radius with no ulp allowance; revert-verified: the prebuilt float32 artefact turns it red
- done-when: SectionOut.points in kernel.cpp is std::vector<double> with no float cast, kernel.ts copies it into a Float64Array and bunyan-kernel.d.ts types points: Float64Array
- done-when: the artefact is relinked with tools/kernel-build/link.sh in rootless podman (podman run, never docker) on toolchain.json's pinned emsdk digest, never hand-edited; node tools/kernel-build/verify.mjs passes and toolchain.json verifiedBy names the new wasm and glue sha256
- done-when: tests/section-chord-tolerance.test.ts drops its + ulp allowance and §4.1's float32 row records the limit as removed
- done-when: no [frozen_surface] watched file changes (SectionCutPayload and SectionCurve in packages/protocol/src/ops.ts are byte-unchanged), and the re-seed gate is cleared by a Re-seed-unchanged: trailer because tests/goldens holds no section case (docs/INVARIANTS.md §5)
- verify: pnpm verify && node tools/kernel-build/verify.mjs
- depends-on: T-072 · area: kernel · machine: box · risk: **high**
- requires: podman
- note: risk high per T-022's rationale (it changes the committed WASM artefact and the toolchain pin's verifiedBy), not READY rule 8; owner 2026-11-22 "Rework to podman": seats never get docker, so the pinned emsdk image runs under rootless podman (tools/kernel-build/README.md's docker run lines, as podman run; --userns=keep-id keeps mounted files owned by the lane user); it also needs read access to the prebuilt OCCT 7.9.3 static libs at /home/brahim/occt-wasm-spike/install (B-20261106-01's other need), and if the session refuses podman or that path, or the libs are absent (a ~2.5 h OCCT rebuild), stop and record a B- instead; the release keeps branch task/T-069-section-points-cross-the-wasm-boundary-a (claim 88c8022, no code); the float32 tessellation mesh is display-only and out of scope

### T-038 — Q6 — design: the D29 cache in the `.bnn`

- outcome: A design doc says how the D29 cache is stored in a `.bnn` and what invalidates it, so its build can be decomposed.
- implements: `docs/decisions.md` D93 · D29 · `docs/decisions.md` §4j-2
- done-when: `docs/design/P5_step9_D29_bnn_cache_design.md` exists and is under 400 lines
- done-when: it names the invalidation key that catches a hand-edited `scene.json` (§4j-2: neither `kernelBuildId` nor `typeVersions` moves for one), and shows a stale entry costs a rebuild, never a wrong name
- done-when: it places the cache in the `.bnn` additively (an old file opens; a file with a cache opens in a build that ignores it) and says whether any frozen shape moves
- done-when: it budgets the measured 2.07×, 6.64 ms/solid per save and ~61 MB at 16k, and says whether a save writes the cache always, lazily or by option
- done-when: it decomposes the build into rows a steward can file, and opens `D-` records for its open questions; no code changes
- verify: pnpm verify
- depends-on: — · area: design · machine: box · risk: **high**

### T-039 — D29 R1 — the cache input key, one pass over the scene

- outcome: Each cached assembly root has an input key that moves exactly when an input its build reads moves, hand-edits of scene.json included.
- implements: docs/design/P5_step9_D29_bnn_cache_design.md §2a–§2c, §6 R1 · docs/decisions.md D93 · D29
- done-when: cacheInputKey(scene, root, tables), its envelope, canonical JSON and the one-pass index exist in packages/document
- done-when: test-first: each per-element §2b input class, hand-edited in scene.json, flips exactly the keys of the assemblies that read it; an edit to any of the five whole-digested tables (`styles`, `materials`, `sections`, `containers`, `grids`) flips every key, a style only a D59 child reads included; a whitespace/key-order reformat flips none
- done-when: revert-verified: dropping one §2b input class from the key turns its test red
- done-when: key time at 1k/4k/16k elements is printed by a test and recorded in the handoff
- verify: pnpm verify
- depends-on: — · area: backend · machine: box · risk: **high**
- note: risk high by READY rule 8 (touches the D29 cache); area is the backlog.py enum, which has no `document`

### T-040 — D29 R2 — `geometry-cache/` in the `.bnn`, optional and filtered on load

- outcome: A .bnn may carry an optional geometry-cache/ directory that old builds ignore and the cache-aware loader never inflates unless it reads it.
- implements: docs/design/P5_step9_D29_bnn_cache_design.md §3, §6 R2 · docs/contracts/V1.0.0_spec.md §6
- done-when: SaveOptions gains an optional cache member; no required member is added to Manifest, BnnPackage or ElementGeometry, and no [frozen_surface] watched file changes
- done-when: loadBnn passes unzipSync a filter that skips geometry-cache/ and exposes an on-demand reader over the retained bytes
- done-when: test: an old file (no geometry-cache/) opens; a file with a cache opens through the pre-R2 loadBnn on the fixture
- done-when: spec §6 tree names geometry-cache/ as a directory (index.json + <rootId>/<k>.brep), replacing the single PROVISIONAL geometry-cache.brep
- verify: pnpm verify
- depends-on: T-039 · area: backend · machine: box · risk: **high**
- note: risk high by READY rule 8 (touches the D29 cache); area is the backlog.py enum, which has no `document`

### T-041 — D29 R3 — the load-only restore substitution in `#stage`

- outcome: On load, an assembly whose input key matches its cache record is restored by importBrep instead of rebuilt, and any refusal falls back to a rebuild with no handle leaked.
- implements: docs/design/P5_step9_D29_bnn_cache_design.md §4, §6 R3 · D1 · D66 · D28
- done-when: only rebuildAll and rebuildOnly pass restore; the edit paths in document.ts never do (asserted by a test)
- done-when: restored ≡ rebuilt on the D66 fixture: refs token for token, quantities at D28 rounding
- done-when: a hand-edited per-element value rebuilds exactly the assemblies whose input key it flips (its own, plus any joined neighbour via `resolveJoins`; a whole-digested table edit rebuilds all); a tampered .brep rebuilds and leaks no handle; a Part.refs that is not a permutation of importBrep output is treated as a refusal
- done-when: the §4 Clean Delta question is answered by a measurement recorded in the handoff
- done-when: revert-verified: removing the refusal fallback turns the tampered-brep test red
- verify: pnpm verify
- depends-on: T-039, T-040 · area: backend · machine: box · risk: **high**
- note: risk high: design §6 names R3 as where a wrong name would come from; area is the backlog.py enum

### T-042 — D29 R4 — the lazy idle exporter; a save never exports

- outcome: The cache is written lazily from idle worker time and carried through saves, and a save writes only entries whose key matches the scene it writes.
- implements: docs/design/P5_step9_D29_bnn_cache_design.md §5, §6 R4
- done-when: a save calls no exportBrep (asserted by a spy)
- done-when: restored and D66-deferred assemblies are carried from the retained bytes when their key still matches
- done-when: an unbuilt assembly whose neighbour moved is not written (test)
- done-when: compressed cache size and zipSync save time are measured and recorded in the design §5 and the handoff
- verify: pnpm verify
- depends-on: T-041 · area: workers · machine: box · risk: **high**
- note: risk high by READY rule 8 (touches the D29 cache); area is the backlog.py enum, which has no `document`

### T-047 — A `.bnn` saved twice from one scene is byte-identical whatever the wall clock reads

- outcome: saveBnn writes every zip entry with one constant timestamp, so its bytes depend on the document alone, never on when it was saved.
- implements: docs/contracts/V1.0.0_spec.md §6.5 (determinism) · D71 (the codec write equals saveBnn) · D76; provenance: brahim cycle 2026-10-14, tests/journal-transport-rule14.test.ts:305 red once under gates.py verify on main 5ae192f
- done-when: packages/document/src/bnn.ts:182 passes zipSync a constant `mtime` built from a local-time date no earlier than 1980 (fflate 0.8.3 throws below it in the local year, esm/index.mjs:1903), with a comment naming why
- done-when: test-first: a test saves one scene twice with the system clock moved more than 2 s between the saves (vi.setSystemTime) and asserts identical bytes; revert-verified: dropping the `mtime` option turns it red
- done-when: tests/journal-transport-rule14.test.ts:305, tests/format-codec-seam.test.ts:157-161 and apps/web/src/view/keepLive.test.ts:172-175 pass unchanged
- done-when: no [frozen_surface] watched file changes
- verify: pnpm verify
- depends-on: — · area: backend · machine: box · risk: normal
- note: fflate stamps Date.now() as a 2 s DOS time when no mtime is given (esm/index.mjs:1902,1905), so two saves straddling a tick differ in local and central header bytes only; bnn.ts:182 is the only zipSync call in packages/ and apps/; area is the backlog.py enum

### T-043 — D29 R5 — the cache envelope is trusted per the owner answer to D-20261012-05

- outcome: A geometry cache restores only under the trust rule the owner chose in D-20261012-05.
- implements: docs/design/P5_step9_D29_bnn_cache_design.md §2e, §6 R5 · docs/OWNER-DECISIONS.md D-20261012-05
- done-when: the envelope carries the trust mark D-20261012-05 answered (recommended: an HMAC keyed by a per-install secret)
- done-when: revert-verified: a file from another install restores nothing and opens at rebuild speed
- verify: pnpm verify
- depends-on: T-040 · area: backend · machine: box · risk: **high**
- note: blocked also on D-20261012-05 (pending); the steward re-reads this row against the answer before flipping it; area is the backlog.py enum

### T-044 — D29 R6 — `codeId` is stamped per the owner answer to D-20261012-06

- outcome: A change to the code that builds geometry discards the cache, under the codeId the owner chose in D-20261012-06.
- implements: docs/design/P5_step9_D29_bnn_cache_design.md §2d, §6 R6 · docs/OWNER-DECISIONS.md D-20261012-06
- done-when: the envelope codeId is stamped as D-20261012-06 answered
- done-when: revert-verified: a changed bundle (or changed codeId) discards the cache
- verify: pnpm verify
- depends-on: T-040 · area: backend · machine: box · risk: **high**
- note: blocked also on D-20261012-06 (pending); the steward re-reads this row against the answer before flipping it; area is the backlog.py enum

### T-045 — D29 R7 — autosave carries the cache or not, per D-20261012-07

- outcome: Autosave snapshots carry or omit the geometry cache exactly as the owner chose in D-20261012-07.
- implements: docs/design/P5_step9_D29_bnn_cache_design.md §5 (Autosave), §6 R7 · docs/OWNER-DECISIONS.md D-20261012-07 · spec §7
- done-when: an autosave snapshot matches the D-20261012-07 answer (test)
- done-when: spec §7 autosave line is amended to state the answer
- verify: pnpm verify
- depends-on: T-042 · area: backend · machine: box · risk: **high**
- note: blocked also on D-20261012-07 (pending); the steward re-reads this row against the answer before flipping it; area is the backlog.py enum

### T-046 — A hostile `.bnn` is refused before it inflates past an entry-count or size cap

- outcome: loadBnn and the geometry-cache reader refuse a zip whose entry count or inflated size passes a named cap, with a message, before inflating it.
- implements: docs/contracts/V1.0.0_spec.md §9 (Import hardening tests) · docs/design/P5_step9_D29_bnn_cache_design.md §3, §5 · D29
- done-when: packages/document/src/bnn.ts bounds the entry count and the total and per-entry inflated size before unzipSync inflates anything, in loadBnn (line 202) and in geometryCacheReader.read (line 303); each cap is a named constant whose comment states the figure it is sized against (design §5: 16k solids, ~61 MB uncompressed cache)
- done-when: test-first: a zip over the entry cap, an entry over the size cap and a high-ratio entry each make loadBnn throw an Error naming the cap, and inflate nothing past it; a .bnn at the 16k target size still opens
- done-when: revert-verified: removing the entry-count bound turns its test red
- done-when: no [frozen_surface] watched file changes
- verify: pnpm verify
- depends-on: — · area: backend · machine: box · risk: **high**
- note: risk high by READY rule 8 (the D29 cache read path) and spec §9 hostile input; from ## Discovered 2026-10-12 (T-038); area is the backlog.py enum

### T-048 — A `.bnn` of many small high-ratio entries is refused by an aggregate ratio cap

- outcome: loadBnn and the geometry-cache reader refuse a zip whose summed inflated size passes BNN_MAX_RATIO times the summed bytes the file holds for its entries, so entries at or under RATIO_FLOOR_BYTES can no longer amplify ~900:1 together.
- implements: docs/contracts/V1.0.0_spec.md §9 (Import hardening tests) · docs/design/P5_step9_D29_bnn_cache_design.md §3, §5 · D29; provenance: ## Discovered 2026-10-13 (T-046), probe in handoff/zayd/2026-10-13-T-046-bnn-zip-caps.md
- done-when: packages/document/src/bnn.ts checkCaps (and the geometry-cache reader path that shares checkEntry) refuses, before unzipSync inflates anything, when the summed inflated bytes pass RATIO_FLOOR_BYTES and BNN_MAX_RATIO times the summed `entryRoom` bytes; the error names the cap
- done-when: test-first: the T-046 handoff probe (500 zero entries, each <= 1 MiB, 577,279 B on disk) makes loadBnn throw naming the aggregate cap and inflate nothing; revert-verified: removing the aggregate check turns it red
- done-when: the existing T-046 and T-042/T-047 .bnn tests pass unchanged, and a .bnn at the 16k target with a full cache (design §5: 105 MB inflated from ~14.6 MB) still opens
- done-when: no [frozen_surface] watched file changes
- verify: pnpm verify
- depends-on: — · area: backend · machine: box · risk: **high**
- note: risk high by READY rule 8 (the D29 cache read path) and spec §9 hostile input; BNN_MAX_TOTAL_BYTES already bounds the probe at 512 MiB, so this is defence in depth; area is the backlog.py enum

### T-049 — A cache restore reads each batch of roots' entries in one `readMany`, not one `read` per part

- outcome: Restoring N cached roots costs one central-directory pass per batch of roots instead of one per part, so a 16k-part restore no longer spends ~6 min in zip scans.
- implements: docs/design/P5_step9_D29_bnn_cache_design.md §4, §5 (cold open, cache: 12.00 ms/solid) · docs/contracts/V1.0.0_spec.md §6 (D29), §14 D66 (cold-load axis) · D29
- done-when: test-first: a counting GeometryCacheReader passed as `geometryCache.files` shows a full restore of N roots makes 0 `.brep` `read` calls and at most ceil(N/B) `readMany` calls whatever the part count (B a named constant); red on main, where cacherestore.ts:104 calls `read` once per part
- done-when: a batch `readMany` that throws a cap error (T-046, T-048) rebuilds the roots of that batch, as a per-part throw does today inside restoreAssembly (cacherestore.ts:140), and a test shows it
- done-when: tests/geometry-cache-restore-d29.test.ts, tests/bnn-zip-caps-t046.test.ts and tests/bnn-aggregate-ratio-t048.test.ts pass unmodified, and packages/document/src/bnn.ts is unchanged
- done-when: revert-verified: restoring the per-part `files.read` at cacherestore.ts:104 turns the call-count test red
- done-when: the handoff records headless ms for restoring 16,000 cached entries, against the baseline 22.56 ms per `read` and 694 ms for one `readMany` of 16,000 names
- done-when: no [frozen_surface] watched file changes
- verify: pnpm verify
- depends-on: — · area: backend · machine: box · risk: **high**
- note: risk high by READY rule 8 (the D29 cache read path); not reachable from apps/ today (no product caller passes geometryCache); from ## Discovered 2026-10-19 (T-048 review step 2); area is the backlog.py enum

### T-052 — A shared-table edit re-queues every live assembly whose cache key flipped

- outcome: An edit to `styles`, `materials`, `sections`, `containers` or `grids` queues every live root whose cache key changed for `exportCacheIdle`, whether it was rebuilt, restored or untouched, so a save after draining writes a record for every live root instead of none.
- implements: `docs/design/P5_step9_D29_bnn_cache_design.md` §2b ("And the shared tables, whole"), §5 (the commit-queue and save-filter bullets), §6 row R4; `docs/contracts/V1.0.0_spec.md` §6, the `geometry-cache/` box. Provenance: the 2026-10-14 `## Discovered` finding from T-042.
- done-when: On a built, drained document, one `core.createMaterial` leaves `edit.rebuilt` `[]`, `exportCacheIdle()` returns more than 0, and after draining `geometryCacheFiles()` holds a record for every root under its current key; the test is red with the fix reverted
- done-when: A style edit that rebuilds only that style's instances also re-queues the roots that do not use it; after draining every root has a record
- done-when: In a document opened from a cached `.bnn` and restored, a material edit yields a full record set after draining with no restored root built from its recipe (a build/`exportBrep` spy, as `tests/geometry-cache-export-d29.test.ts:92-110`)
- done-when: With no `geometryCacheEnvelope`, a material edit queues nothing: `exportCacheIdle()` returns 0
- verify: npx vitest run tests/cache-requeue-table-edit.test.ts tests/geometry-cache-export-d29.test.ts tests/geometry-cache-restore-d29.test.ts && pnpm verify
- depends-on: T-042 · area: backend · machine: box · risk: **high**
- note: Mechanism (main ba7dc72): `cacheKeyTables` digests the five tables whole into every key (`cachekey.ts:73-82,136-142`), but `#commit` queues only `staged.built` (`document.ts:1481-1485`) and `geometryCacheFiles` drops stale keys (`:688,:693-695`). Fix shape: in `#commit`, when the shared digest changed and `#writeEnvelope` is set, queue every live root not already built. Same file as open PRs #88 (`#stage`) and #89 (`geometryCacheFiles`); put the test in `tests/cache-requeue-table-edit.test.ts`. risk high: it decides which solid is written under which key.

### T-053 — Wall auto-joins pair only walls whose vertical extents overlap

- outcome: partnersAt and throughWallsAt consider only candidate walls whose [base, top] extent overlaps the queried wall's by a positive length, so authoring the same corner on the storey above leaves the lower storey's joins and geometry unchanged.
- implements: docs/design/P5_step0c_design.md §2 (joins computed in the Level plane), §0a and §4; docs/decisions.md D68 (the ambiguity flip) and D73 (filter at query time, the index stays unfiltered). Provenance: the 2026-08-17 ## Discovered finding, re-measured at main 5b4dc73.
- done-when: In a two-level scene (l0 at 0, l1 at 3000) with the same 200 mm 90-degree corner on each level, the l0 wall [0,0]->[4000,0] has resolveJoins ['start'] and built bbox min[0] within 1e-6 of -100, as it does with l1 empty; the test is red with the extent filter reverted
- done-when: Two walls whose extents only touch (one's top equals the other's base) or are disjoint get no auto-miter or auto-butt; a corner whose extents overlap still miters, including one whose top is set by a datum
- done-when: indexOf still indexes every wall unfiltered (D73) and the filter is applied in both scans at query time; every existing test under tests/ that exercises joins passes unchanged
- verify: npx vitest run tests/wall-join-level-scope.test.ts tests/wall-joins.test.ts tests/join-option-cascade.test.ts && pnpm verify
- depends-on: — · area: backend · machine: box · risk: **high**
- note: Mechanism (main 5b4dc73): indexOf adds every element with a baseline (packages/document/src/joins.ts:201-220); partnersAt (:333, scan :343) and throughWallsAt (:369, scan :379) filter only by isElementActive (:347, :383); nothing reads containerId or datums. A wall's extent is base = baseElevation ?? elevation, top = topElevation ?? base + height (packages/types/src/wall.ts:77-78), fed by elevationOf (scene.ts:360) and datumElevations (scene.ts:427) as build.ts:600-610 wires them; add a document-side wallExtentOf rather than editing packages/types/src (a [reseed] source). No golden holds stacked walls. risk high: cachekey.ts:132 digests resolveJoins, so every stacked lower wall's cache key and geometry change.

### T-054 — A container move re-stages every datum on a Level beneath it

- outcome: Moving a Building (or any container) re-stages every element whose base/top datum targets a Level under that container and inheriting its elevation, plus those elements' join neighbours, so the incremental build equals rebuildAll.
- implements: docs/design/P5_step0b_design.md §5 (the container→element datum edge, 'move a Level, the building follows') and §6 (derived datums); docs/decisions.md D50. Provenance: the 2026-10-20 ## Discovered finding from PR #98's step-2 review.
- done-when: Building b2 at 3000 holding Level u with no elevation, wall C with a base datum on u: after core.updateContainer b2 to 2000, C's built bbox min[2] equals its value after rebuildAll (2000); the test is red with the fix reverted
- done-when: In the same scene with wall A on l0 forming a corner with C, A's incremental built min[0] equals its value after rebuildAll after the Building move, and after undo of that move
- done-when: A container move under which no Level inherits elevation re-stages the same set as on main; every existing test in tests/ passes unchanged
- verify: npx vitest run tests/datum-inherited-level-restage.test.ts tests/wall-join-level-scope.test.ts && pnpm verify
- depends-on: — · area: backend · machine: box · risk: **high**
- note: Mechanism (main after PR #98): dependency.ts:104-116 case 'containers' calls elementsConstrainedToLevel(scene, change.id) (scene.ts:393-398), which matches a datum's direct target only, while datumElevations reads elevationOf, which walks containerPath (scene.ts:360-365), so a Level with no elevation follows its ancestor in the build but not in the invalidator. Pre-existing on main; T-053 widens the stale set to join neighbours. Fix shape: in dependency.ts, also collect datums targeting every Level beneath the changed container. scene.ts is in [frozen_surface] watched; keep the fix in dependency.ts. Probe: handoff/hmdnah/2026-10-20-T-053-review-step-2.md. risk high: dependency.ts's invalidator is an auto-high class.

### T-055 — A design-option set with no primary or two primaries surfaces in brokenRefs()

- outcome: A scene whose design-option set has a primary count other than 1, reached by loadBnn or a code-assembled Scene, reports one brokenRefs() entry per element tagged with an option in that set; nothing is auto-healed and the file still loads.
- implements: docs/decisions.md D65, D85, D86; docs/design/P5_step6D_design_options_crud_design.md §4.2 (the refusals the verbs must carry) and §7 (Q17c); docs/design/P5_step5F_reservations_design.md §5.1 (Design Options — and the trap). Provenance: the 2026-08-17 ## Discovered finding, re-measured at a7c903e.
- done-when: A code-assembled Scene with walls wA/wB tagged opt-a/opt-b, both isPrimary true in one set: brokenRefs() holds one entry each for wA and wB, ref set to their option ids, hostId the element id (T-007's convention); the test is red with the new brokenRefs() spread reverted
- done-when: The same scene after loadBnn(saveBnn(scene)) reports the same entries
- done-when: Zero primaries in the set (both isPrimary false) reports entries for both walls, on both roads
- done-when: A set with exactly one primary adds no entries, and a violating set with no tagged elements adds none; isElementActive and modelElements() return what they did on main
- done-when: git diff --name-only origin/main names no [frozen_surface] watched path; tests/design-option-refs.test.ts and tests/design-option-crud.test.ts pass unchanged
- verify: npx vitest run tests/design-option-primary-invariant.test.ts tests/design-option-refs.test.ts tests/design-option-crud.test.ts && pnpm verify
- depends-on: — · area: backend · machine: box · risk: normal
- note: Mechanism (main a7c903e): checkPrimaryInvariant (commands.ts:2665) runs only at create/update/delete (:2768, :2821, :2844); loadBnn checks only that designOptions is a plain object (bnn.ts:411-415) and DocumentContext takes options.scene unchecked (document.ts:283). With two primaries isElementActive counts both walls; with none it drops both (designoptions.ts:140); brokenRefs()/unbuildable() report 0. Fix shape: a primaryViolations(scene) in document.ts that brokenRefs() spreads in, beside danglingDesignOptionRefs (document.ts:1551, D86). Keep it out of designoptions.ts and entities.ts (both [frozen_surface] watched) and do not change isElementActive, else the PR is owner-gated.

### T-056 — A save carrying the D29 cache can zip off the main thread, byte-identical to saveBnn

- outcome: saveBnn is split into entry assembly and a zip step a worker can run, so a save with a full 16k cache need not block the calling thread ~4.1 s, and its bytes equal saveBnn exactly.
- implements: docs/design/P5_step9_D29_bnn_cache_design.md §5 (budget and save policy), §6 R4 · docs/contracts/V1.0.0_spec.md §6.5 (determinism, T-047); provenance: BACKLOG ## Discovered 2026-10-14, re-measured by a brahim R39 diagnosis 2026-10-20 at 12fa699 (zipSync level 6: 4076-4249 ms at 16k; level 1: ~3.0 s; level 0: ~0.4 s but 6x the bytes)
- done-when: packages/document exports the save as two pure steps, entry assembly and zip (zipSync at level 6 with BNN_ZIP_MTIME, as packages/document/src/bnn.ts:189 does today), and saveBnn is their composition
- done-when: test-first: a node-testable worker-side handler given the assembled entries returns bytes equal to saveBnn, for the 20-solid fixture with a cache and for a scene without one; revert-verified: changing the handler level or mtime turns it red
- done-when: tests/geometry-cache-export-d29.test.ts, tests/autosave-cache-d29.test.ts and every T-047 byte-identity test pass unchanged
- done-when: the 16k measurement (BUNYAN_D29_MEASURE_16K=1) is re-run and its numbers recorded in design §5 next to the 4.1 s figure
- done-when: no [frozen_surface] watched file changes
- verify: pnpm verify
- depends-on: — · area: backend · machine: box · risk: **high**
- note: a lower geometry-cache/ level is not the fix: level 1 saves ~25%, level 0 makes the file 6x larger against design §5 OPFS budget; fflate async zip() deflates entries under 160,000 B on the calling thread (fflate@0.8.3 esm/index.mjs:2287-2289), so a dedicated worker is needed; the kernel worker (apps/web/src/bootstrap.ts:101) is not it, it would stall OCCT; wiring the worker into apps/web needs a browser and T-044, and is a separate row; risk high per READY rule 8 (D29 save path)

### T-057 — Opening a stored `.bnn` in the app restores its geometry cache, under a per-install secret kept in browser storage

- outcome: readInitial keeps pkg.cache, and the boot path builds DocumentContext with geometryCache {files, current: cacheEnvelope(buildId), installSecret}, geometryCacheEnvelope and geometryCacheSecret; the secret is created once per store and read back on every later boot.
- implements: docs/design/P5_step9_D29_bnn_cache_design.md §2a, §2d, §2e (secret persistence belongs to the app wiring), §4, §6 R3/R5/R6 · docs/contracts/V1.0.0_spec.md §6 (geometry-cache box) · D29; provenance: BACKLOG ## Discovered 2026-10-14 (T-042), confirmed by a brahim R39 diagnosis 2026-10-23 at 3d72653 (apps/web/src/storage/documentStorage.ts:67-75 drops pkg.cache; apps/web/src/bootstrap.ts:116-122 passes no geometryCache*)
- done-when: test-first, on a MemoryStore: the secret helper returns the same 32 bytes on a second call and writes exactly one key, which listDocKeys, latestAutosaveKey and the Autosave ring do not count
- done-when: a pure options builder factored out of bootstrap.ts (node-testable, no Worker) given a cached file signed with the stored secret builds a doc that restores (rebuildOnly calls no build for a matching root); given another secret it restores nothing; revert-verified: dropping geometryCache turns it red
- done-when: a file without geometry-cache/ opens as today; every `tests/*-d29.test.ts` test and the T-049 and T-052 tests pass unchanged
- done-when: no [frozen_surface] watched file changes
- verify: pnpm verify
- depends-on: — · area: frontend · machine: box · risk: **high**
- note: every done-when item checks under node (vitest collects apps/**/*.test.ts; MemoryStore is bnn.ts:532); main-thread verify cost at 16k is unmeasured (## Discovered 2026-10-20); risk high per READY rule 8 (D29 load path); owner answers D-20261012-05/06/07 already applied per design §2e and §5

### T-058 — A named save in the app zips in a dedicated worker, byte-identical to saveBnn

- outcome: apps/web posts assembleBnnEntries output to a new zip worker (not the kernel worker, apps/web/src/bootstrap.ts:101) and writes the zipBnnEntries bytes it returns, so a save with a full cache does not block the main thread on deflate.
- implements: docs/design/P5_step9_D29_bnn_cache_design.md §5 (budget and save policy, the T-056 paragraph), §6 R4 · docs/contracts/V1.0.0_spec.md §6.5 (determinism, T-047); provenance: T-056 note (wiring the worker into apps/web is a separate row), brahim R39 diagnosis 2026-10-23 at 3d72653 (zipBnnEntries is called only from packages/document/src/bnn.ts:131)
- done-when: test-first: a node test drives the worker message handler and gets bytes equal to saveBnn for the 20-solid fixture with a cache and for a cache-less scene; revert-verified: posting to the main-thread path instead turns the worker-usage assertion red
- done-when: in a real browser, a named save of a scene with a large cache keeps the main thread responsive (longest task on the save gesture under 200 ms), measured and the figure recorded in design §5
- done-when: every T-047 byte-identity test and tests/autosave-cache-d29.test.ts pass unchanged
- done-when: no [frozen_surface] watched file changes
- verify: pnpm verify
- depends-on: T-056 · area: workers · machine: box · risk: **high**
- requires: browser
- note: signing (~2.1 s at 16k, ## Discovered 2026-10-20) could move into the same worker but is a separate finding; risk high per READY rule 8 (D29 save path)

### T-059 — The app exports built assemblies in idle time, and a named save carries the geometry cache

- outcome: an idle scheduler calls doc.exportCacheIdle(1) under docLock until it returns 0 and runs again after each commit; saveDoc passes cache: app.doc.geometryCacheFiles(); autosave stays cache-less (D-20261012-07).
- implements: docs/design/P5_step9_D29_bnn_cache_design.md §5 (commit queue, carry and save filter), §6 R4/R7 · docs/contracts/V1.0.0_spec.md §6 (geometry-cache box) · D29; provenance: BACKLOG ## Discovered 2026-10-14 (T-042), confirmed by a brahim R39 diagnosis 2026-10-23 at 3d72653 (apps/web/src/App.tsx:297-301 passes no cache)
- done-when: test-first, with an injected fake idle scheduler and a real doc: one edit queues that root, the scheduled runs drain it, and a following save carries a geometry-cache/index.json that verifies under the install secret; the export takes the doc lock and never runs alongside an edit
- done-when: a save before the export finishes writes only matching-key entries and calls no exportBrep; reopening that save through the T-057 path restores the exported roots
- done-when: tests/autosave-cache-d29.test.ts and every T-047 byte-identity test pass unchanged
- done-when: no [frozen_surface] watched file changes
- verify: pnpm verify
- depends-on: T-057, T-058 · area: frontend · machine: box · risk: **high**
- note: depends on T-058 so a cache-carrying save never ships blocking the main thread ~6 s at 16k (zip 4.1 s + sign 2.1 s, design §5/§2e); every done-when item checks under node; risk high per READY rule 8 (D29 save path)

### T-060 — A named save signs its geometry-cache index in the zip worker, not on the main thread

- outcome: geometryCacheFiles() hands the zip worker unsigned records and the envelope, and the worker computes the HMAC and writes index.json, so a 16k-solid named save no longer holds the main thread ~2.1 s on signing, and its bytes equal saveBnn exactly.
- implements: docs/design/P5_step9_D29_bnn_cache_design.md §2e, §5 (the T-058 paragraph), §6 R4/R5 · docs/contracts/V1.0.0_spec.md §6.5 (determinism, T-047); provenance: BACKLOG ## Discovered 2026-10-20 (T-043), confirmed by a brahim R39 diagnosis 2026-10-23 at b927f6e (apps/web/src/App.tsx:328 signs via documentStorage.ts:89 before documentStorage.ts:109 posts; packages/document/src/cachetrust.ts:53-63)
- done-when: test-first: canonicalJson, sha256 and the cache HMAC move to a leaf module exported as a new @bunyan/document subpath beside ./bnnzip, importing no scene/joins/document code; the zip worker still imports nothing else (apps/web/src/storage/bnnZip.ts:9)
- done-when: a node test with a fake ZipPort shows the stored bytes equal saveBnn(scene, options) byte for byte, for the 20-solid fixture with a cache and a cache-less scene; revert-verified: signing on the caller again turns a spy assertion that no HMAC runs on the caller red
- done-when: tests/geometry-cache-trust-d29.test.ts, every T-047 byte-identity test and tests/app-named-save-zip-worker-t058.test.ts pass unchanged
- done-when: tools/browser-check/named-save.mjs saves through doc.geometryCacheFiles() at 16k, and the main-thread hold on the save gesture and the structured-clone cost of posting the records are measured and recorded in design §5 beside the T-058 figure
- done-when: no [frozen_surface] watched file changes
- verify: pnpm verify; node tools/browser-check/named-save.mjs
- depends-on: T-058, T-059 · area: workers · machine: box · risk: **high**
- requires: browser
- note: save side only; the open-side verify is T-061, because making #stage's synchronous #openCache (packages/document/src/document.ts:1342, 1547-1551) async is the larger change; the T-058 124-133 ms browser figure excludes signing (saveCheckMain.ts:49-50 copies a pre-signed index); risk high per READY rule 8 (D29 save path)

### T-061 — Opening a file verifies its geometry-cache index off the main thread

- outcome: the D29 index's JSON.parse and HMAC verify run in a worker before rebuildAll, and #stage consumes the already-opened index, so a 16k-solid open no longer runs the verify pass on the main thread, and a file from another install still restores nothing.
- implements: docs/design/P5_step9_D29_bnn_cache_design.md §2e, §4, §6 R3/R5 · D29; provenance: BACKLOG ## Discovered 2026-10-20 (T-043), confirmed by a brahim R39 diagnosis 2026-10-23 at b927f6e (packages/document/src/cacherestore.ts:80,91 parse and verify synchronously from #openCache, document.ts:1342, 1547-1551)
- done-when: test-first: the index is opened (parsed and verified) by a step that runs before rebuildAll through the T-060 leaf module, and #stage reads the opened result; a node test with a fake worker port shows the verify runs on the port, not the caller; revert-verified: calling verifyCacheIndex from #stage again turns it red
- done-when: a file signed with another install's secret restores nothing, and a file without geometry-cache/ opens as today (the T-043 and T-057 tests pass unchanged)
- done-when: every tests/*-d29.test.ts test and the T-049 and T-052 tests pass unchanged
- done-when: the 16k verify time is measured under node and recorded in design §2e beside the 2,074 ms signing figure
- done-when: no [frozen_surface] watched file changes
- verify: pnpm verify
- depends-on: T-060 · area: workers · machine: box · risk: **high**
- note: blocked on T-060, whose leaf module this reuses; every done-when item checks under node; the save path's carried-cache verify (document.ts:709) is in scope only if it re-verifies an index already verified on open; risk high per READY rule 8 (D29 load path)

### T-062 — A named save keys each cached root once, and not at all for an unchanged scene

- outcome: geometryCacheFiles() passes the key it already computed into usableRecord instead of re-keying each carried root, and keeps a key map and the carried .brep bytes tied to the scene object, so a second save of an unchanged scene runs no cacheInputKey and re-inflates no carried entry, and its bytes still equal saveBnn exactly.
- implements: docs/design/P5_step9_D29_bnn_cache_design.md §2b, §5 (the T-060 paragraph), §6 R1/R4 · docs/contracts/V1.0.0_spec.md §6.5 (determinism, T-047); provenance: BACKLOG ## Discovered 2026-10-23 (T-060), confirmed by a brahim R39 diagnosis 2026-10-23 at 624b5ba (packages/document/src/document.ts:737-740 keys every root, document.ts:749 re-keys it through usableRecord at cacherestore.ts:224, document.ts:755 re-inflates every carried .brep)
- done-when: test-first: a spy on cacheInputKey shows at most one call per root per save, and none on a second save of the same scene; revert-verified: restoring document.ts:740,749 turns it red
- done-when: after the edits in tests/cache-requeue-table-edit.test.ts and tests/geometry-cache-export-d29.test.ts the kept keys equal cacheInputKeys(scene), and both files pass unchanged
- done-when: every T-047 byte-identity test and the T-058 and T-060 tests pass unchanged
- done-when: no [frozen_surface] watched file changes
- verify: pnpm verify
- depends-on: — · area: backend · machine: box · risk: **high**
- note: every done-when item checks under node; keys stay recomputed per scene object, never kept from the last commit, because a shared-table edit re-keys every root but rebuilds only its readers (document.ts:1543-1552) and design §5 drops an unbuilt root whose neighbour moved; the records-as-bytes post is T-064; risk high per READY rule 8 (D29 save path)

### T-063 — Opening a file inflates its geometry-cache index in the worker and parses it root by root

- outcome: the cache-open worker inflates index.json from posted file bytes under a leaf cap check, verifies it, and transfers back one buffer of per-root record JSON with offsets; #stage parses a root's record only inside its restore batch, so a 16k open runs no unzipSync of index.json, no whole-index JSON.parse and no object-graph clone on the main thread, and a file from another install still restores nothing.
- implements: docs/design/P5_step9_D29_bnn_cache_design.md §2e, §3 (the cap check moved to a leaf), §4, §6 R3/R5 · D29; provenance: BACKLOG ## Discovered 2026-10-23 (T-061), confirmed by a brahim R39 diagnosis 2026-10-23 at 624b5ba (packages/document/src/cacherestore.ts:92 reads index.json on the caller through bnn.ts:491-492,498; apps/web/src/storage/cacheOpen.ts:28,51 posts without a transfer and replies with an object graph; usableRecord needs an object per record, cacherestore.ts:223-226)
- done-when: test-first: a node test with a fake worker port asserts the caller runs no unzipSync of index.json and no JSON.parse of the whole index, and that the reply is a transferred ArrayBuffer; revert-verified: restoring cacherestore.ts:92 turns it red
- done-when: the cap check the worker runs is a leaf module importing no scene/joins/document code, and the worker bundle still imports only leaf modules (apps/web/src/storage/cacheOpen.ts:10)
- done-when: a file signed with another install's secret restores nothing, and a file without geometry-cache/ opens as today
- done-when: every tests/*-d29.test.ts test and the T-049, T-052, T-057 and T-061 tests pass unchanged, except the one T-061 import pin on cacheOpen.ts (tests/app-cache-open-verifies-in-worker-t061.test.ts:157), which T-063 amends to admit the new leaf cap-check module
- done-when: no [frozen_surface] watched file changes
- verify: pnpm verify
- depends-on: — · area: workers · machine: box · risk: **high**
- note: every done-when item checks under node; replying with the whole index as bytes alone would move the parse back to the main thread, hence the per-root lazy parse; the file bytes stay with the reader (bnn.ts:489) so they are cloned, not transferred; a browser open timing is not in scope; T-064 reuses this row's per-root record bytes; risk high per READY rule 8 (D29 load path)

### T-064 — A named save posts its geometry-cache records to the zip worker as one transferred buffer

- outcome: each record's serialized JSON is kept at export and at open, and geometryCacheFiles() transfers them to the zip worker as one buffer that the worker signs and assembles index.json from, so posting the records clones no object graph, and the stored bytes still equal saveBnn exactly.
- implements: docs/design/P5_step9_D29_bnn_cache_design.md §2e, §5 (the T-060 paragraph), §6 R4/R5 · docs/contracts/V1.0.0_spec.md §6.5 (determinism, T-047); provenance: BACKLOG ## Discovered 2026-10-23 (T-060), confirmed by a brahim R39 diagnosis 2026-10-23 at 624b5ba (apps/web/src/storage/bnnZip.ts:52,84 clones records and entries; the MAC is over canonicalJson at packages/document/src/cachesign.ts:81 and the stored index is JSON.stringify at cachesign.ts:94)
- done-when: test-first: a node test with a fake ZipPort shows the records are posted as one transferred ArrayBuffer and the stored bytes equal saveBnn(scene, options) byte for byte, for the 20-solid fixture with a cache and a cache-less scene; revert-verified: posting the record objects again turns the transfer assertion red
- done-when: tests/geometry-cache-trust-d29.test.ts, every T-047 byte-identity test and the T-058, T-060, T-062 and T-063 tests pass unchanged
- done-when: node tools/browser-check/named-save.mjs --playwright <playwright-core entry> --browser <chrome> exits 0 on its 200 ms bar at 16k, and the main-thread hold is recorded in design §5 beside the T-060 figure
- done-when: no [frozen_surface] watched file changes
- verify: pnpm verify; node tools/browser-check/named-save.mjs --playwright <playwright-core entry> --browser <chrome>
- depends-on: T-062, T-063, T-065 · area: workers · machine: box · risk: **high**
- requires: browser
- note: blocked on T-062 (the key cost) and T-063 (whose per-root record bytes this reuses); the 200 ms bar is unproven reachable: the first save after an open may still exceed it without the keys computed during restore (cacherestore.ts:224), and a turn that cannot reach it records the figure and stops with a B- record, never a reworded bar; risk high per READY rule 8 (D29 save path)

### T-065 — A named save posts its entries to the zip worker as one transferred buffer

- outcome: the named save packs its entries into one buffer plus names and offsets and transfers it, so postMessage clones no entry Uint8Array, the worker unpacks them in name order, the document's carried and exported .brep buffers stay attached, and the stored bytes still equal saveBnn exactly.
- implements: docs/design/P5_step9_D29_bnn_cache_design.md §5 (the T-058, T-060 and T-064 paragraphs), §6 R4 · docs/contracts/V1.0.0_spec.md §6.5 (determinism, T-047); provenance: B-20261024-02, B-20261025-02, a brahim R39 diagnosis 2026-10-25 (BnnEntries is Record<string, Uint8Array>, packages/document/src/bnnzip.ts:16; the entries are cloned because the document keeps the carried and exported buffers, document.ts:716,760,776-779)
- done-when: test-first: a node test with a fake ZipPort shows, for the 20-solid fixture with a cache and a cache-less scene, that the posted message holds no Uint8Array outside its transferred buffers, the caller's packed buffer is detached after the post, every carried and exported .brep buffer keeps its byteLength, and two consecutive saves each store bytes equal to saveBnn(scene, options), and neither cache-less case is it.fails; revert-verified: posting the entries object again turns the no-cloned-entry assertion red
- done-when: every T-047 byte-identity test and the T-058, T-060, T-062, T-063, T-064 and geometry-cache-trust-d29 tests pass unchanged, except T-064's cache-less expect(posted.transfer).toEqual([]) (tests/app-named-save-transfers-records-t064.test.ts:141), which T-065 amends to expect its one packed buffer, because done-when 1 detaches it (B-20261025-03)
- done-when: save-check records the in-save split (geometryCacheFiles, assemble, serializeRecords, pack, post) in design §5 beside the T-064 figure
- done-when: node tools/browser-check/named-save.mjs --playwright <playwright-core entry> --browser <chrome> exits 0 on its 200 ms bar at 16k in 3 of 3 unmodified runs, which is also T-064's done-when 3
- done-when: no [frozen_surface] watched file changes
- verify: pnpm verify; node tools/browser-check/named-save.mjs --playwright <playwright-core entry> --browser <chrome>
- depends-on: T-062, T-063, T-067 · area: workers · machine: box · risk: **high**
- requires: browser
- note: built on origin/task/T-064-a-named-save-posts-its-geometry-cache-re, merged into this row's branch first, because T-064's records buffer and this row both change apps/web/src/storage/bnnZip.ts and T-064's bar cannot be met without this row; merging this PR lands PR #116's commits too; if the bar is still missed, record the figures and stop with a B- record, never a reworded bar (the next shape is the worker inflating carried entries from reader.file, bnn.ts:378); risk high per READY rule 8 (D29 save path)

### T-067 — A named save names its carried cache entries and records, and the zip worker reads them from the opened file

- outcome: a named save of a file opened with a geometry cache packs no carried root's .brep or record JSON bytes: it posts their names, and the zip worker reads both from the opened file's bytes (GeometryCacheReader.file, packages/document/src/bnn.ts) under the leaf cap check, so the main thread's pack copies only the manifest, scene, journal and the exported roots, and the stored bytes still equal saveBnn exactly.
- implements: docs/design/P5_step9_D29_bnn_cache_design.md §3 (the loader must not inflate what it ignores), §5 (the T-064 and T-065 paragraphs), §6 R4/R5 · docs/contracts/V1.0.0_spec.md §6.5 (determinism, T-047); provenance: B-20261025-04 (T-065 branch), B-20261026-01, hmdnah's PR #120 step 2 2026-10-26 (pack 54.5-132.8 ms of a 105 MB copy, R4's 43.9 MB .brep and ~61 MB records; assemble 48.7-59.8 ms), apps/web/src/storage/bnnZip.ts:93-98 at 9b51781 copies every entry and record
- done-when: test-first: a node test with a fake ZipPort, on a file opened through the cache-open worker (the 5-wall cached file of the T-064 and T-065 tests), shows the posted message holds no carried root's .brep or record JSON bytes and names those roots instead, and two consecutive saves each store bytes equal to saveBnn(scene, options); a save carrying some roots and exporting others stores saveBnn's bytes too; revert-verified: packing the carried bytes again turns the no-carried-bytes assertion red
- done-when: the zip worker checks the file's caps through the leaf bnncaps.ts before it inflates a carried entry, its bundle still imports only leaf modules (apps/web/src/storage/bnnZip.ts:10), and a carried name the file does not hold rejects the save rather than storing a file without that entry
- done-when: T-065's done-when 1 and 2 as amended 2026-10-26 hold at this row's head: a cache-less save's packed buffer is transferred and detached, and neither T-065 cache-less case is it.fails
- done-when: every T-047 byte-identity test and the T-058, T-060, T-062, T-063 and geometry-cache-trust-d29 tests pass unchanged; the T-064 and T-065 tests pass, amended only in their opened-file cases (T-064's 'records carried from an opened file' and T-065's 'entries carried from an opened file' describes) to expect carried roots by name, each amendment listed in the PR body
- done-when: save-check records the in-save split (geometryCacheFiles, assemble, serializeRecords, pack, post) in design §5 beside the T-065 figure, and node tools/browser-check/named-save.mjs --playwright <playwright-core entry> --browser <chrome> exits 0 on its 200 ms bar at 16k in 3 of 3 unmodified runs, which is also T-065's done-when 4 and T-064's done-when 3
- done-when: no [frozen_surface] watched file changes
- verify: pnpm verify; node tools/browser-check/named-save.mjs --playwright <playwright-core entry> --browser <chrome>
- depends-on: T-062, T-063, T-070 · area: workers · machine: box · risk: **high**
- requires: browser
- note: built on origin/task/T-065-a-named-save-posts-its-entries-to-the-zi, merged into this row's branch first, because both rows change apps/web/src/storage/bnnZip.ts and T-065's bar cannot be met without this row; merging this PR lands PR #116's and PR #120's commits; when that merge takes main's docs/BLOCKERS.md, re-append the branch-only B-20261024-02, B-20261025-03 and B-20261025-04 unchanged; if the bar is still missed, record the figures and stop with a B- record, never a reworded bar (one candidate next shape is assembling scene.json in the worker, 48.7-59.8 ms on the main thread); risk high per READY rule 8 (D29 save path)

### T-068 — A dependabot PR passes the PR-shape check by its head branch and bot author, not its title

- outcome: scripts/pr-ready.mjs --pr accepts a PR whose head branch starts with dependabot/ and whose author is the dependabot app, printing that it routed as a dependency PR, and still refuses every other PR whose title carries no T-nnn: or STEWARD: prefix, so a dependabot bump is no longer red on the title alone.
- implements: diwan/AGENTS.md §1 (the PR title is the routing key, never --fill) · docs/INVARIANTS.md §2 (the PR shape · reserved classes CI step); provenance: B-20261025-01 (CI run 40150898247; scripts/pr-ready.mjs:27 accepts only T-nnn: or STEWARD:; PR #118 head dependabot/npm_and_yarn/vite-6.4.4, author app/dependabot, is_bot true, per gh pr view 118)
- done-when: test-first in tests/protocol/pr-ready.test.ts through an injected PR view: title 'Bump vite from 6.4.3 to 6.4.4', head dependabot/npm_and_yarn/vite-6.4.4 and author app/dependabot (is_bot) routes; the same head with a human author, and the same title on a non-dependabot head, are refused; revert-verified: removing the dependabot route turns the first case red
- done-when: the existing title tests pass unchanged, and node scripts/pr-ready.mjs --title 'Bump vite from 6.4.3 to 6.4.4' still exits 1, because a bare title carries no head or author
- done-when: the mergeable half is unchanged: a dependabot PR that GitHub reports CONFLICTING or UNKNOWN still fails
- verify: npx vitest run tests/protocol/pr-ready.test.ts && pnpm verify
- depends-on: — · area: infra · machine: box · risk: **high**
- note: Bunyan half of B-20261025-01 only; diwan agent_start.py routing a dependabot/* PR to a reviewer is diwan's and is not sequenced here, so B-20261025-01 stays uncleared until both halves land and PR #118 is routed to hmdnah; risk high because it loosens a CI merge gate; every done-when item checks under node

### T-066 — The first named save after an open or an edit re-keys and re-inflates no unchanged root

- outcome: carried .brep bytes and cache keys survive a new scene value for every root whose key is unchanged, and restore's keys seed the first save, so the first named save after an open or an edit does no full re-key and no synchronous re-inflate of unchanged roots, and the stored bytes still equal saveBnn exactly.
- implements: docs/design/P5_step9_D29_bnn_cache_design.md §5 (the T-060, T-062 and T-064 paragraphs), §6 R4 · docs/contracts/V1.0.0_spec.md §6.5 (determinism, T-047); provenance: hmdnah's PR #116 step-1 review 2026-10-24 (the first geometryCacheFiles() after an open took 1437.9 ms synchronously), a brahim R39 diagnosis 2026-10-25 (#keyedFor makes a new carried Map per scene value, document.ts:1601-1604; restore's keys are discarded, document.ts:1403; usableRecord's cacheInputKey, cacherestore.ts:274)
- done-when: test-first: a node test shows that after an open and one save, a further save and a save after an edit that keeps a root's key inflate none of that root's entries (a counting readMany spy) and store bytes equal to saveBnn(scene, options); revert-verified: dropping the carry reuse turns the inflate count red
- done-when: keys stay recomputed per scene object and never kept from the last commit (T-062's note); every T-047 byte-identity test and the T-058, T-060, T-062, T-063, T-064, T-065 and geometry-cache-trust-d29 tests pass unchanged
- done-when: save-check drops its warm-up geometryCacheFiles() before the timed saves, and node tools/browser-check/named-save.mjs --playwright <playwright-core entry> --browser <chrome> exits 0 on its 200 ms bar at 16k for the first save after an open, recorded in design §5
- done-when: no [frozen_surface] watched file changes
- verify: pnpm verify; node tools/browser-check/named-save.mjs --playwright <playwright-core entry> --browser <chrome>
- depends-on: T-081 · area: backend · machine: box · risk: **high**
- requires: browser
- note: owner 2026-11-28: no approved milestone covers it; parked until the owner approves proposed M-bunyan-06 (docs/MILESTONES.toml), then re-attached with --milestone M-bunyan-06; PR #149 kept
- milestone: M-bunyan-06

### T-029 — `seats.mjs` collapses `machine: any` to `box` in two functions

`reviewerFor` and `builderFor` resolve a `machine: any` task by silently defaulting to `box` when no
finishing seat is passed, so an `any` task run on the pc routes its review to `hmdnah` and its branch
ownership to `zayd` — a machine nothing on the task proves the work ran on. **Two functions, not the three
ADR-0001 §0.1 ratified**; `reviewerForBranch` has no `any` branch of its own (see `done-when`).

- implements: `TheBeamstack/diwan` `docs/adr/0001-seven-seat-architecture.md` §0.1 defect 3 (ratified
  2026-09-01) · §3.2's ratified "a seat's `machine:` is never `any`" · `docs/seats/README.md`
- verify: `pnpm verify`
- ⚠ **re-measure the line numbers before you start.** Pinned to `seats.mjs` blob `509b299` (`9b792e6`,
  2026-08-31): `reviewerFor` declared `439`, collapse `449`/`450`; `builderFor` declared `514`, collapse
  `519`/`520`; `reviewerForBranch` declared `489`, **no `any` branch**. These numbers have already moved
  twice under people who cited them. **A bare line number is a claim with a shelf life** — `grep -n`,
  then cite the blob you measured.
- done-when:
  - **measured before the fix**: `reviewerFor(root,'any')` and `builderFor(root,'<any task>')` with no
    finishing seat each return the `box` seat, and the returned value carries nothing saying it was a
    default — paste both outputs;
  - an `any` task with no finishing seat no longer resolves to a machine: the caller is told the machine is
    unresolved, in the shape `reviewerForBranch` already uses for an unroutable branch
    (`seat: null` plus a `reason`), never by picking one;
  - `reviewerForBranch` is checked rather than assumed — its `m` comes from a **seat's** machine and is
    therefore never `any`, so state in the diff whether it needed a change at all;
  - `readRegistry` refuses a seat row whose machine is not `box` or `pc`, naming the row — the Bunyan half
    of ADR-0001 §0.1 defect 2 (`seat.sh` never validates a seat's own machine);
  - `tests/protocol/seats.test.ts` covers each, and its fixture registry gains the two seats
    `docs/seats/README.md` now carries so the fixture stops describing a roster that no longer exists;
  - ⚠ **two existing tests currently bless the defect and must be rewritten, not deleted** —
    `seats.test.ts`'s _"`machine: any` resolves to the builder sharing the FINISHING seat's machine, **else
    box**"_ asserts the hardcoded default as intended behaviour, and `agent-start.test.ts`'s _"a
    `machine: any` task admits the caller's OWN builder, never a hardcoded box default"_ covers only the
    case where a finishing seat **is** given, so it passes while its own title is false for the case that
    matters (`REVIEW.md` §6);
  - ⚠ **no `requires:` parsing** — that is T-031, and ADR-0002 §5 orders it after `maitre_d_ouvrage`.
- depends-on: —
- area: infra · machine: **box** · risk: **high**
- note: `blocked` 2026-10-08 (steward): superseded, not done (nothing merged for it). It fixes the node
  turn engine (`scripts/agent-*.mjs`, `scripts/seats.mjs`), retired on the owner's answer to D-20261006-02 and
  deleted by `STEWARD: retire the node turn engine`; the live start/finish are diwan's `agent_start.py`/
  `agent_finish.py`.

### T-030 — A steward cannot review, and its readiness view lists nothing

Two defects in `scripts/agent-start.mjs`, both measured 2026-09-04, both consequences of prose that already
ships. `:576` dies with _"A steward does not review build work"_ for any `--review` by a steward — but
`docs/seats/README.md` now routes `mahjob`'s and `hamadi`'s PRs to `brahim`, and that routing cannot
execute. `:755`'s `/^\| (T-\d{3}) \| ready \|/gm` matches **0** of the 8 ready rows, because prettier pads
the status cell (`| ready  |`, two spaces) — so the steward's whole readiness view is silently empty. That
is the defect PR #19 fixed in `seats.mjs` and did not sweep back into `agent-start.mjs` (`AGENTS.md §4-7`).

- implements: `TheBeamstack/diwan` `docs/adr/0001-seven-seat-architecture.md` §0.1 defect 1 (the same
  refusal, found in `maitre_d_ouvrage`'s `agent-start.sh:482`) · `docs/seats/README.md` · `AGENTS.md §4-7`
- verify: `pnpm verify`
- done-when:
  - **measured before the fix, both pasted**: `node -e` over the committed `docs/BACKLOG.md` showing
    `:755`'s regex returning **0** while `seats.readyFor`'s returns every `ready` row in the same file
    (8 when this row was written, and the count moves); and `--seat brahim --review` dying;
  - a steward may take the review limb for a `manager` or `custodian` PR **and for nothing else** — the
    `T-028` reasoning behind the original refusal is preserved for builder work, not deleted;
  - the ready-row regex tolerates the padding the committed table actually has, asserted against a
    **padded** fixture — `tests/protocol/fixture.mjs` already pads for exactly this reason;
  - both are covered in `tests/protocol/agent-start.test.ts`.
- depends-on: —
- area: infra · machine: **box** · risk: **high**
- note: `blocked` 2026-10-08 (steward): superseded, not done (nothing merged for it). It fixes the node
  turn engine (`scripts/agent-*.mjs`, `scripts/seats.mjs`), retired on the owner's answer to D-20261006-01 and
  deleted by `STEWARD: retire the node turn engine`; the live start/finish are diwan's `agent_start.py`/
  `agent_finish.py`.

### T-031 — `requires:` supersedes a task's `machine:`

A task declares the capabilities it needs and each is probed at turn start; a seat lacking one refuses the
turn and **leaves the task claimable**, never re-routing it. A task's `machine:` is retained as
informational provenance.

- implements: `TheBeamstack/diwan` `docs/adr/0002-two-box-topology-and-the-capability-model.md` §2.1, §2.3
  and §5 step E · `CROSS.md` `X-001`
- verify: `pnpm verify`
- done-when:
  - `docs/BACKLOG.md`'s grammar carries `requires:`, every row has one, and `machine:` is documented as
    provenance;
  - `canClaim` probes each declared capability instead of comparing the seat's machine to the task's;
  - a refused turn prints what was asked for, what was found, and that the row stays `ready` (§2.3);
  - review routing is **unchanged** — role + account crossing, never capability (§2.3);
  - the whole thing lands as **one** PR, after a builder turn and never mid-turn.
- depends-on: T-029 · ⚠ **and `maitre_d_ouvrage`'s `T-106`, which is not a Bunyan row.** ADR-0002 §5 orders
  Bunyan's port at step **E**, after mdo's step **D**, and says explicitly "the proven diff, ported — never
  simultaneously with D". `T-106` is in flight now; porting a mechanism whose shape is not yet proven is
  what this row is blocked on. `brahim` flips it to `ready` when mdo's PR has merged.
- area: infra · machine: **box** · risk: **high**
- note: `blocked` 2026-10-08 (steward): superseded, not done (nothing merged for it). `requires:` is
  diwan's job, in `scripts/protocol.py` (owner, 2026-10-08), not a port into this repo; T-029, which it
  depends on, fixed `scripts/seats.mjs`, deleted with the node turn engine.

### T-070 — A named save assembles scene.json in the zip worker, off the main thread
- outcome: a named save no longer serialises the scene on the main thread: the zip worker builds scene.json's bytes (JSON.stringify(scene, null, 2), UTF-8) from the scene it is posted, so the main thread's assemble step drops its largest cost (T-067 measured assemble 48.7-122.8 ms at 16k), and the stored bytes still equal saveBnn exactly.
- implements: docs/design/P5_step9_D29_bnn_cache_design.md §5 (the T-060, T-065 and T-067 paragraphs: assembleUnsignedBnnEntries runs on the main thread, and assembly is the largest remaining main-thread step) · docs/contracts/V1.0.0_spec.md §6 (the .bnn tree, scene.json) and §6.5 (determinism, T-047); provenance: B-20261118-01, D-20261118-01 derived from P-20261118-01, packages/document/src/bnn.ts:223 at 86b321a stringifies the scene on the caller's thread
- done-when: test-first: a node test with a fake ZipPort, on the 5-wall cached file of the T-064, T-065 and T-067 tests and on a cache-less save, shows the main thread's save path makes no JSON.stringify of the scene and the posted message holds no scene.json bytes, and two consecutive saves each store bytes equal to saveBnn(scene, options); revert-verified: building scene.json on the main thread again turns the no-scene-bytes assertion red
- done-when: the zip worker's bundle still imports only leaf modules (apps/web/src/storage/bnnZip.ts:10), and a scene the worker cannot serialise rejects the save rather than storing a file without scene.json
- done-when: every T-047 byte-identity test and the T-058, T-060, T-062, T-063, T-064, T-065, T-067 and geometry-cache-trust-d29 tests pass unchanged
- done-when: no [frozen_surface] watched file changes
- verify: pnpm verify
- depends-on: T-062, T-063 · area: workers · machine: box · risk: **high**
- note: built on origin/task/T-067-a-named-save-names-its-carried-cache-ent, merged into this row's branch first, because both rows change the named save path and T-067's 200 ms bar waits on this row; depends-on omits T-067 because T-067 depends on this row; the 200 ms bar stays T-067's done-when 5, so this row needs no browser and records no browser figure; if posting the scene would cost the main thread what stringifying did, record the measurement and stop with a B- record, never a reworded bar; risk high per READY rule 8 (D29 save path)
- milestone: M-bunyan-03
- from: D-20261118-01

### T-071 — The docs-budget gate counts only git-tracked handoff bodies, so a finish's untracked body passes verify
- outcome: pnpm verify passes with an untracked handoff/<seat>/<date>-<label>-<slug>.md on disk, as agent_finish.py requires, and still fails on a tracked body that has no abstract and is not indexed.
- implements: diwan docs/LANE-CONTRACT.md §7 (the handoff/<seat>/ row: the finish posts the body and no commit carries it) and AGENTS.md §2 (old handoffs live on tag archive/records-2026-11) · tests/docs-budget.test.ts 'points at a body that exists, and every body has an abstract or is archived'; provenance: B-20261122-02, scripts/docs-state.mjs:386 entryBodies walks the disk at 12ddc5f
- done-when: test-first: a node test creates an untracked handoff/<seat>/<file>.md and shows entryBodies omits it and the docs-budget check passes; revert-verified: walking the disk again turns that test red
- done-when: a git-tracked handoff body with no abstract and no PHASE_LOG.md index still fails the docs-budget check
- done-when: pnpm verify exits 0 with an untracked handoff body present
- done-when: no [frozen_surface] watched file changes
- verify: pnpm verify
- depends-on: — · area: infra · machine: box · risk: normal
- repair: incident B-20261122-02

### T-072 — The prebuilt OCCT 7.9.3 WebAssembly static libs exist on box 2 at /home/brahim/occt-wasm-spike/install, built in rootless podman on the pinned emsdk digest
- outcome: /home/brahim/occt-wasm-spike/install holds upstream OCCT 7.9.3's static WebAssembly libs and headers, compiled by tools/kernel-build/configure.sh under rootless podman on toolchain.json's pinned emsdk digest, so T-069's relink (link.sh) has the libs it links against; the libs are proved right by relinking main's unchanged kernel to the committed artefact byte for byte
- implements: tools/kernel-build/README.md ## Build (steps 1-2: configure and compile OCCT; ## Pinned toolchain) · tools/kernel-build/toolchain.json (occt V7_9_3 unpatched; emsdk digest) · docs/CURRENT_STATE-reference.md §6 (the link recipe, Q14/Entry 79 pin) and §6a (box discipline: cap memory and -j) · T-069's note and B-20261122-09 (the libs at /home/brahim/occt-wasm-spike/install are absent on box 2)
- done-when: /home/brahim/occt-wasm-spike/install/lib holds every libTK*.a that link.sh's LIBS names (TKMesh … TKernel, 17) and install/include/opencascade exists, compiled from upstream tag V7_9_3, unpatched, with tools/kernel-build/configure.sh unchanged; OCCT's source and build tree stay under /home/brahim/occt-wasm-spike, out of the repo and off /tmp
- done-when: every configure and compile step ran as podman run --userns=keep-id on toolchain.json's emsdk image@digest, rootless (podman info reports rootless), never docker and never sudo, capped at --memory=2g --cpus=2 and cmake --build -j 2 (§6a); the PR body gives each command, its exit code and the compile's wall time
- done-when: proof, not trust: link.sh run in rootless podman against the new install on main's unchanged kernel.cpp gives a dist/bunyan-kernel.wasm whose sha256 equals the committed packages/kernel-occt/wasm/bunyan-kernel.wasm's, and node tools/kernel-build/verify.mjs passes; if the sha256 differs, stop and record a B- with both hashes instead of committing anything
- done-when: tools/kernel-build/README.md's Build and naming-probe recipes read podman run --userns=keep-id where they read docker run --user, and say 'Needs rootless podman'; tools/kernel-build/verify.mjs's one kernel.measure(h) call reads kernel.measure(h, -1, 0), the whole-shape form of kernel.cpp's measure(int handle, int kind, int index) (kind < 0 measures the whole shape; three-argument since ee241df, B-20261125-01); no other repo file changes (no artefact, toolchain.json, configure.sh or link.sh), so pnpm verify stays green
- verify: pnpm verify && node tools/kernel-build/verify.mjs && ls /home/brahim/occt-wasm-spike/install/lib/libTKMesh.a /home/brahim/occt-wasm-spike/install/lib/libTKernel.a
- depends-on: — · area: infra · machine: box · risk: normal
- note: the producer of T-069's libs (owner 2026-11-22 'Rework to podman': seats never get docker); the compile is ~2.5 h on 2 cores (README ## Build) and cmake --build resumes an interrupted build from /home/brahim/occt-wasm-spike/build, so a turn that runs out continues in the next one from the same build dir, never from scratch; if the session refuses podman or writing under /home/brahim/occt-wasm-spike, stop and record a B-; the seat's .agent.toml [tools] read_dirs entry for the install dir (diwan #265) is added only once the dir exists
- milestone: M-bunyan-03
- requires: podman

### T-073 — A plan view and an elevation register as ViewDefinitions and project through the views registry
- outcome: registries.views holds a plan and an elevation ViewDefinition with the projection member and dispatcher packages/document/src/registries.ts:162-178 reserves, and dispatching a stored view through the registry returns DocumentContext.projectView's ViewResult unchanged
- implements: docs/contracts/v1.0.0_imp_plan.md:728 (Phase 6 step 2, register a plan view and one elevation in the View/Representation registry) · docs/contracts/V1.0.0_spec.md §4.4 View / Representation Registry · docs/design/P5_step6C_plan_section_design.md §4.5 (DocumentContext.projectView) · packages/document/src/registries.ts:162-178
- done-when: test-first, red at main: a real-OCCT test asserts registries.views has a plan member and that dispatching a stored plan view returns curves deep-equal to doc.projectView(descriptor) for the same descriptor
- done-when: the same assertion holds for an elevation member on a fixture whose geometry crosses the elevation's cut plane
- done-when: revert-verified: removing either registration turns its assertion red
- done-when: no [frozen_surface] watched file changes, and tests/plan-section.test.ts passes unchanged
- verify: pnpm verify
- depends-on: — · area: backend · machine: box · risk: normal
- note: the registries.ts comment block saying nothing registers a ViewDefinition is updated in the same PR (Entry 60)
- milestone: M-bunyan-04

### T-074 — A cut-only elevation's plane is ruled so a house off the world origin gets one, and the plan-plus-elevation versus plan-plus-section scope is reconciled
- outcome: an addendum to docs/design/P5_step6C_plan_section_design.md rules where a v1.0.0 ElevationView's cut plane sits under D81 Q1(a), and reconciles v1.0.0_imp_plan.md:728/:752 (a plan and an elevation) with design §6.2 (D58: one plan and one section), so the elevation half of M-bunyan-04 has a buildable next row
- implements: docs/contracts/v1.0.0_imp_plan.md:728 and :752 (exit criterion: a non-horizontal elevation as a genuine section cut) · docs/design/P5_step6C_plan_section_design.md §6.2 (ElevationView needs no body; an elevation is a section with no cut) and §7 Q1 ruling (D81, mode:'cut' only) · packages/document/src/view.ts:273-279 (elevation plane at world origin)
- done-when: the addendum records the behaviour measured at main, citing the command: an elevation whose clip encloses a house with no part crossing the world-origin plane yields zero curves
- done-when: it lists the placement options (the clip's face, an origin field on the frozen ElevationView in documentation.ts, reopening Q1 for elevation only, or a section standing in for the elevation), recommends one, and marks any option changing a [frozen_surface] watched file as owner-gated
- done-when: it states which of imp plan :728 or design §6.2 governs v1.0.0 and opens a D- for the owner where neither D58 nor D81 settles it
- done-when: no file outside docs/ changes
- verify: pnpm docs:check
- depends-on: — · area: spec · machine: box · risk: normal
- note: design-first: the doc and its D- are the deliverable; the elevation build row is cut after the ruling
- milestone: M-bunyan-04

### T-075 — A small house's plan view draws in desktop Chrome from the live model and redraws when the model changes
- outcome: apps/web shows a 2D plan panel drawing the ViewResult curves the views registry's plan member returns from the real OCCT worker, and an edit to the model re-projects and redraws it with no re-authoring
- implements: docs/contracts/v1.0.0_imp_plan.md:728 (render the cut profiles, linked live to the 3D document graph) and :752 (exit criterion: the plan updates when the model changes) · docs/contracts/V1.0.0_spec.md §5.2 (section-cut-based 2D views, not a separate drafting engine) · docs/design/P5_step6C_plan_section_design.md §4.5 (projectView) and §5 (the fixture cases)
- done-when: test-first: a vitest test of the panel's curve-to-path mapping shows every point it draws equals the ViewResult point it came from
- done-when: a new tools/browser-check/plan-view.mjs --playwright <playwright-core entry> --browser <chrome> boots apps/web with a fixture house (a layered wall, an opening, a curtain wall), asserts the plan panel draws a non-empty path set, resizes a wall, asserts the drawn paths change, and asserts no console error; it exits 0 in 3 of 3 runs
- done-when: no [frozen_surface] watched file changes
- verify: pnpm verify; node tools/browser-check/plan-view.mjs --playwright <playwright-core entry> --browser <chrome>
- depends-on: T-073 · area: frontend · machine: box · risk: normal
- note: points beyond about 131 m from the world origin are inexact until T-069's float64 kernel lands; this row does not claim exactness there
- milestone: M-bunyan-04
- requires: browser

### T-076 — An elevation carries an origin, so a house off the world origin gets a non-empty elevation
- outcome: ElevationView gains an optional origin (world mm) on the frozen descriptor, cutPlaneFor places the elevation's plane through it, and an elevation of a house away from the world origin draws curves; option B of the T-074 addendum, as the owner ruled on D-20261125-02
- implements: docs/design/P5_step6C_plan_section_design.md §10.2 option B (ElevationView.origin?) · §10.1 (the measured fixture) · packages/document/src/documentation.ts:258-263 (ElevationView) · packages/document/src/view.ts:273-279 (cutPlaneFor)
- done-when: test-first, red at main: a real-OCCT test on the §10.1 fixture (four core.walls round a 10 x 8 m house cornered at (10000, 10000)) asserts an elevation with origin inside the house returns curves.length > 0 for each of the four horizontal directions
- done-when: an ElevationView with no origin projects exactly as at main: tests/plan-section.test.ts and T-073's elevation test pass unchanged
- done-when: revert-verified: making cutPlaneFor ignore origin turns the new assertion red
- done-when: the only [frozen_surface] change is the added optional origin field on ElevationView, and tests/frozen-surface.snapshot.json is updated in the same PR, so the PR is owner-gated and merges only on the owner's sign-off
- verify: pnpm verify
- depends-on: T-074 · area: backend · machine: box · risk: normal
- note: the frozen-file change is owner-signed at merge (INVARIANTS.md §2.1); D-20261125-02's answer chose the option, it is not the merge sign-off
- milestone: M-bunyan-04
- from: D-20261125-02

### T-077 — A window's model, and how one door and window schedule tells doors from windows, are ruled
- outcome: an addendum (§11) to docs/design/P5_step6B_schedules_design.md rules how v1.0.0 models a window and how a schedule tells doors from windows, so M-bunyan-05's fixture-count and Chrome-panel rows can be cut against a fixed shape
- implements: docs/design/P5_step6B_schedules_design.md §4.3 (column keys) and §6 (the reserved shape: one typeId) · packages/document/src/documentation.ts:163-199 (ScheduleFilter, ScheduleColumn) · packages/types/src/opening.ts:31-55 (core.opening, IfcDoor) · packages/document/src/commands.ts:693-694 and :1135 (create takes the type's class; core.setClassification) · docs/contracts/V1.0.0_spec.md §5 (D58: one plan, one section, one schedule; two element types)
- done-when: the addendum records the behaviour measured at main, citing the command: no type or class models a window (grep IfcWindow packages finds nothing), and a core.opening-filtered schedule gives a door and a reclassified opening identical type cells
- done-when: it lists the options — (a) a window is a core.opening reclassified IfcWindow, scheduled by ifcClass; (b) a new core.window type (packages/types/src/ is a [reseed] source); (c) a new column such as field:'ifcClass' on the frozen ScheduleColumn — recommends one, and marks every option changing a [frozen_surface] watched file as owner-gated
- done-when: it states whether two ifcClass-filtered tables satisfy D58's one schedule, and opens a D- for the owner where D58 does not settle it
- done-when: no file outside docs/ changes
- verify: pnpm docs:check
- depends-on: — · area: spec · machine: box · risk: normal
- note: design-first, like T-074: the addendum and its D- are the deliverable; the fixture-count row (evaluateSchedule, document.ts:1199) and the Chrome schedule panel row (the T-075 PlanPanel pattern) are cut after the ruling; the schedule engine and its CRUD commands already exist (design §10, Entries 65 and 68)
- milestone: M-bunyan-05

### T-078 — The T-048 aggregate-ratio tests pass a full pnpm verify on box, not only CI
- outcome: tests/bnn-aggregate-ratio-t048.test.ts no longer hits vitest's 30000 ms testTimeout under a full pnpm verify on box, so agent_finish stops refusing unrelated turns (B-20261128-01, B-20261128-02)
- implements: docs/contracts/V1.0.0_spec.md §9 (Import hardening tests); provenance: disc:4, disc:5, disc:8
- done-when: each case in tests/bnn-aggregate-ratio-t048.test.ts runs well under 30000 ms on box (measured, figures in the handoff), by building its probe once per file or a cheaper probe that still exercises the aggregate cap
- done-when: the aggregate-cap assertions are unchanged in meaning: removing the aggregate check in packages/document/src/bnn.ts still turns the file red (revert-verified)
- done-when: three consecutive full pnpm verify runs on box show 0 failures in this file (.vitest-summary.json)
- done-when: vitest.config.ts testTimeout is not raised, no per-test timeout above 30000 ms is added, and no [frozen_surface] watched file changes
- verify: pnpm verify
- depends-on: — · area: backend · machine: box · risk: normal
- note: test-only change; three of four full verifies on 2026-11-28 failed one case at 30276/30960 ms while the file alone takes 40 s; close disc:4, disc:5, disc:8 once it merges
- from: disc:8
- repair: incident B-20261128-02

### T-079 — A design names how the first named save after an open keys, parses and inflates its roots off the main thread
- outcome: design §5 and §6 state where the first save's keying of 4,000 roots, record parse and .brep inflate run instead of the main thread, the message shape across that boundary, why the stored bytes still equal saveBnn exactly, and each step's main-thread budget against the 200 ms bar, so T-066's bar can be re-run against a filed build row
- implements: docs/design/P5_step9_D29_bnn_cache_design.md §5 (the T-064, T-065 and T-066 paragraphs), §6 · docs/contracts/V1.0.0_spec.md §6.5 (determinism, T-047); provenance: B-20261128-06 (zayd, PR #149: first save after an open held 1,517-1,605 ms at 16k; node split keying 268-409 ms, record parse 327-483 ms, inflate 556-571 ms)
- done-when: design §5 gains a paragraph naming, for each of keying, record parse and .brep inflate, the thread it runs on and its main-thread cost, each cost derived from the B-20261128-06 figures and the sum under the 200 ms bar, or the shortfall stated as a number
- done-when: the paragraph states the posted message shape (what is transferred, what is cloned) and the argument that the stored bytes still equal saveBnn(scene, options), naming the T-047 byte-identity tests that prove it
- done-when: §6 files one or more build rows, each with outcome, implements, done-when and verify a steward can copy into state.py add, the last of which re-runs node tools/browser-check/named-save.mjs on its 200 ms bar for the first save after an open
- done-when: every open question is a D- record opened by the turn; no file outside docs/ changes
- verify: pnpm verify
- depends-on: — · area: spec · machine: box · risk: normal
- note: design-first: the doc is the deliverable, no code; T-066's carried-entry reuse (PR #149) is the starting state; the outcome's 'restore's keys seed the first save' conflicts with T-062's save-keys-once test and the app's open restores nothing (D66), so the design does not assume seeding
- milestone: M-bunyan-03

### T-080 — The named save carries cache entries by name without inflating them on the main thread
- outcome: geometryCacheFiles({ byName: true }) returns marked stubs for carried .brep entries and records, namedSaveOptions uses it, and the zip worker reads them from the opened file as in T-067
- implements: docs/design/P5_step9_D29_bnn_cache_design.md §5 (the T-067 and T-079 paragraphs) · docs/contracts/V1.0.0_spec.md §6.5
- done-when: a counting readMany spy sees no call during the first geometryCacheFiles({ byName: true }) after an open (test-first, revert-verified)
- done-when: on the T-067 fixtures the zip worker's bytes from the by-name cache equal saveBnn(scene, { cache: geometryCacheFiles() }), and saveBnn given a stub throws
- done-when: the T-047, T-060, T-062, T-064, T-065, T-067 and T-070 tests named in the design §5 pass unchanged
- verify: pnpm verify
- depends-on: T-067 · area: workers · machine: box · risk: normal
- note: R8 of the T-079 design §6; moves to M-bunyan-06 once the owner approves it
- milestone: M-bunyan-03

### T-081 — The cache-open worker summarises each record and a key worker keys each scene value
- outcome: the open reply carries the design §5 summaries, a per-document key worker keys each new scene value, and the first named save after an open holds the main thread at or under 200 ms at 16k
- implements: docs/design/P5_step9_D29_bnn_cache_design.md §2b, §5 (the T-079 paragraph) · docs/contracts/V1.0.0_spec.md §6.5
- done-when: for every record in the restore and trust tests' fixtures, malformed and tampered ones included, the summary predicate equals usableRecord (test-first)
- done-when: the key worker's keys equal cacheInputKeys(scene) on the T-060 file, and a reply for a superseded scene value is dropped and that scene keys in process
- done-when: with the key worker, the first save calls no cacheInputKey and parses no record on the main thread (spies); without it, tests/save-keys-once-t062.test.ts passes unchanged
- done-when: save-check drops its warm-up geometryCacheFiles() before the timed saves (saveCheckMain.ts:103), so its first timed save is the first after the open
- done-when: node tools/browser-check/named-save.mjs --playwright <playwright-core entry> --browser <chrome>, three unmodified runs on box, holds the first save after an open at or under 200 ms and exits 0 in all three, the figures recorded in the design §5
- verify: pnpm verify && node tools/browser-check/named-save.mjs --playwright <playwright-core entry> --browser <chrome>
- depends-on: T-080 · area: workers · machine: box · risk: **high**
- note: R9 of the T-079 design §6; T-066's 200 ms bar re-runs once this merges (B-20261128-08); moves to M-bunyan-06 once the owner approves it
- milestone: M-bunyan-03
- requires: browser

### T-082 — A small house's doors and windows are counted by two stored ifcClass-filtered schedules, and recounted when the model changes
- outcome: apps/web/src/scaffold/seed.ts gains seedDoorWindowHouse: four core.walls round a 10 x 8 m house, two core.opening doors (marks D1, D2) and four core.opening windows (W1-W4, each created then set ifcClass IfcWindow by core.setClassification), and two schedules stored by core.createSchedule, 'Door schedule' filter {ifcClass:'IfcDoor'} and 'Window schedule' filter {ifcClass:'IfcWindow'}, columns field:mark, param:width, param:height, count; a real-OCCT test shows evaluateSchedule counts 2 and 4 off the live model and recounts after edits with no re-authoring
- implements: docs/design/P5_step6B_schedules_design.md §11.2 option (a) and §11.3 ruling (D-20261126-04 two-tables), §4.2 (DocumentContext.evaluateSchedule), §4.3 (column keys) · docs/contracts/V1.0.0_spec.md §5 (D58) · docs/decisions.md D58 · packages/document/src/documentation.ts:163-199 (ScheduleFilter, ScheduleColumn; read only)
- done-when: test-first, red at main: a real-OCCT test seeds seedDoorWindowHouse and asserts doc.evaluateSchedule on each stored schedule returns exactly the two door ids and the four window ids, the two sets disjoint, every opening state valid, and each row's count cell equal to its table's row count
- done-when: the same test adds a window (core.createElement then core.setClassification IfcWindow) and the tables show 2 doors and 5 windows; reclassifies D2 to IfcWindow and gets 1 and 6; deletes a window and gets 1 and 5; scene.schedules is deep-equal before and after every edit
- done-when: revert-verified: removing the core.setClassification call from the seed turns the window-count assertion red (6 doors, 0 windows)
- done-when: no [frozen_surface] watched file and no [reseed] source changes; seedPlanHouse and tools/browser-check/plan-view.mjs are byte-unchanged
- verify: pnpm verify
- depends-on: — · area: backend · machine: box · risk: normal
- milestone: M-bunyan-05
- from: D-20261126-04

### T-083 — apps/web shows the stored door and window schedules as two tables that re-evaluate on every committed edit
- outcome: a SchedulePanel (apps/web/src/ui/SchedulePanel.tsx) renders each stored schedule's ScheduleResult as one table titled by the schedule's name: column headings with units, one row per ScheduleRow carrying data-element-id, an absent cell blank and never 0, and the row count; App.tsx evaluates every scene.schedules entry through doc.evaluateSchedule under docLock on each version bump as it does the plan, and ?fixture=door-window-house boots seedDoorWindowHouse
- implements: docs/design/P5_step6B_schedules_design.md §11.3 (two ifcClass-filtered tables), §3 (a schedule is a projection: nothing stored) · packages/document/src/schedule.ts ScheduleCell.unknown (absent is not zero) · docs/contracts/V1.0.0_spec.md §5 (D58) · apps/web/src/App.tsx:596-616 (the plan panel's live re-projection pattern)
- done-when: test-first: a vitest test of the pure result-to-table mapping (apps/web/src/view/, the planPaths.ts pattern) shows every rendered cell equals its ScheduleCell value and unit, an absent value renders empty, and the displayed count equals result.rows.length
- done-when: revert-verified: rendering an absent value as 0 in the mapping turns the test red
- done-when: App.tsx evaluates every stored schedule under docLock in an effect keyed on version, an evaluation error is shown in the panel and not thrown, ?fixture=door-window-house boots seedDoorWindowHouse, and ?fixture=plan-house boots exactly as at main
- done-when: no [frozen_surface] watched file changes; tables are titled by schedule name, never by the opening type's label (a window still inherits label 'Door', packages/types/src/opening.ts:33)
- verify: pnpm verify
- depends-on: T-082 · area: frontend · machine: box · risk: normal
- milestone: M-bunyan-05
- from: D-20261126-04

### T-084 — A small practice's house gets its door and window schedule in desktop Chrome, counted live off the model and redrawn when the model changes
- outcome: a new tools/browser-check/door-window-schedule.mjs boots apps/web with ?fixture=door-window-house in desktop Chrome and proves the two schedule tables count the fixture's doors and windows and redraw after agent edits, with no console error
- implements: docs/MILESTONES.toml M-bunyan-05 goal · docs/design/P5_step6B_schedules_design.md §11.3 · docs/contracts/V1.0.0_spec.md §5 (D58) · tools/browser-check/plan-view.mjs (the T-075 check pattern)
- done-when: node tools/browser-check/door-window-schedule.mjs --playwright <absolute playwright-core entry> --browser <chrome> asserts the door table's rows are D1, D2 and the window table's W1-W4 (by data-element-id against the fixture's ids)
- done-when: through window.bunyan.execute it adds a window (core.createElement then core.setClassification IfcWindow) and the window table shows 5 rows, then reclassifies D2 to IfcWindow and the tables show 1 and 6, with no page reload and no schedule re-authored
- done-when: no console error or pageerror; the check exits 0 in 3 of 3 unmodified runs on box, and its JSON reports are in the PR body
- done-when: a defect the check exposes is fixed in apps/web/src with a vitest test that fails first; no [frozen_surface] watched file changes
- verify: pnpm verify && node tools/browser-check/door-window-schedule.mjs --playwright /home/brahim/projects/Bunyan/node_modules/.t065-pw/node_modules/playwright-core/index.mjs --browser /home/brahim/.cache/ms-playwright/chromium-1223/chrome-linux/chrome
- depends-on: T-083 · area: frontend · machine: box · risk: normal
- milestone: M-bunyan-05
- from: D-20261126-04
- requires: browser

### T-085 — A layered floor slab, the opening that cuts it, and how the plan and elevation show it, are ruled
- outcome: a new docs/design/P5_step3_slab_design.md rules how v1.0.0 builds a layered Slab/Floor on any outline, what cuts it, and how the cut-only plan and elevation draw it, so M-bunyan-07's type, fixture, panel and Chrome rows can be cut against a fixed shape
- implements: docs/contracts/V1.0.0_spec.md §4.1 (parts; the anti-fuse rule), §5.1 Slab/Floor and Opening rows (D30, D36/D45), §5.2 (one plan, one elevation), §5.4 · docs/contracts/core_logic.md §3.6 (Opening & Host, D12 anchoring) · docs/decisions.md D72 (exposedRefs), D81 (cut-only plan and section), D84 (a void hosts on its host's base part) · docs/design/P5_step0c_design.md §1 (the wall as extruded plan polygon, the pattern) · docs/design/P5_step6C_plan_section_design.md §7 Q1 and §10 · packages/document/src/view.ts cutPlaneFor and straddlesPlane · tests/fixtures/bim-types.ts core.slab.v1 and core.opening.v1 (test-only)
- done-when: the design records the behaviour measured at main, citing the command: no shipped type models a slab (packages/types/src has none), and a plan at the default cutHeight 1200 over a slab at its level draws no slab curve because straddlesPlane skips it under D81
- done-when: it rules, with options and one recommendation each: the slab's vertical placement against its level and the walls' bases; the penetration (a void-only slab opening, IfcOpeningElement, or a parameter on core.opening, which builds a door leaf and is IfcDoor) and the face it hosts on under D84; its anchoring under D12 when the outline is edited; the slab's exposedRefs under D72
- done-when: it rules how the live plan and elevation show a slab under D81 — a slab plan whose cutHeight lies inside the slab, cut+projection, or the elevation as the slab drawing — and how apps/web shows an elevation, which it does not today (App.tsx shows only the first plan view)
- done-when: every option changing a [frozen_surface] watched file is marked owner-gated, and a D- for the owner is opened where D81 or the spec does not settle a point
- done-when: no file outside docs/ changes
- verify: pnpm docs:check
- depends-on: — · area: spec · machine: box · risk: normal
- note: design-first, like T-074 and T-077: the design and its D- are the deliverable; the core.slab type row (packages/types/src, a [reseed] source), the slab-house fixture row, the elevation panel row and the Chrome check row are cut after the ruling
- milestone: M-bunyan-07

### T-086 — A layered floor slab on any outline, and the void-only opening that cuts it, are shipped types
- outcome: packages/types/src gains core.slab (one extrude of the boundary per style layer listed bottom to top, each its own part <id>.<layer.name>, occupying [elevation - t, elevation] + heightOffset, IfcSlab loadBearing, exposedRefs top [cap-end] / bottom [cap-start] / middle []) and core.slabOpening (void-only, IfcOpeningElement, hosted on the top layer's cap-end, placed by at [x, y] world mm or centered, sweeping from 100 mm above that face through the full thickness + 200), both registered beside core.wall and core.opening
- implements: docs/design/P5_step3_slab_design.md §1, §2a, §3a, §4a, §5a (ruled by D-20261209-01) · docs/contracts/V1.0.0_spec.md §4.1 (parts; anti-fuse), §5.1 Slab/Floor and Opening rows · docs/contracts/core_logic.md §3.6 · docs/decisions.md D12, D30, D45, D72, D84 · packages/types/src/wall.ts and opening.ts (the pattern; opening.ts:63-72 the void sweep) · tests/fixtures/bim-types.ts core.slab.v1 (test-only, the measured fixture)
- done-when: test-first, real OCCT: a core.slab on a 10 x 8 m outline with style SLAB-280 (structure 250 + finish.floor 30) on a level at elevation 0 builds two parts whose z bounds are -280..-30 and -30..0 (§2a), heightOffset 500 moves both by +500, it classifies IfcSlab with loadBearing true, and each part's discipline comes from its layer
- done-when: exposedRefs per §5a: the top layer declares [cap-end], the bottom layer [cap-start], a single-layer slab both, and the middle layer of a three-layer style [] (never absent)
- done-when: a core.slabOpening on the top layer's cap-end at [x, y] builds no part, classifies IfcOpeningElement, and a plan cut inside each layer (cutHeight -140 and -15) shows the hole; after core.setParams moves the slab's boundary the hole stays at the same world position, a boundary that no longer covers it gives no hole while the slab still builds, and centered follows the top face's centre
- done-when: a boundary with fewer than 3 points or self-intersecting is refused with a validation failure before any extrude
- done-when: revert-verified: placing the slab at [elevation, elevation + t] turns the z-bounds assertion red
- done-when: the PR re-seeds tests/goldens (uv run --directory tools/oracle seed-goldens ../../tests/goldens) or carries a Re-seed-unchanged: trailer naming why no value moved, pnpm reseed:check passes against origin/main, and no [frozen_surface] watched file changes
- verify: pnpm verify
- depends-on: — · area: backend · machine: box · risk: **high**
- note: risk high: packages/types/src is a [reseed] source; the slab's §2 placement is new geometry under a level
- milestone: M-bunyan-07
- from: D-20261209-01
- command: uv run --directory tools/oracle seed-goldens ../../tests/goldens

### T-087 — A small house's floor slab and its stair void are drawn by a slab plan and an elevation, and redrawn when the model changes
- outcome: apps/web/src/scaffold/seed.ts gains seedSlabHouse: level L00 at elevation 0, a core.slab (style SLAB-280) on a 10 x 8 m outline away from the world origin, four core.walls round it, one core.slabOpening stair void at a fixed [x, y], and three stored views by core.createView: 'Level 00 Plan' (cutHeight 1200), 'Level 00 Slab Plan' (cutHeight -140, inside the slab) and one elevation whose origin lies inside the house (T-076); a real-OCCT test shows what each view draws and that it follows edits
- implements: docs/design/P5_step3_slab_design.md §6 (ruled A, D-20261209-01) and §0 M1-M5 (the measured counts) · docs/contracts/V1.0.0_spec.md §5.2 (one plan, one elevation) · docs/decisions.md D81 (cut-only plan and section) · packages/document/src/view.ts cutPlaneFor and straddlesPlane (read only) · apps/web/src/scaffold/seed.ts seedPlanHouse (the pattern)
- done-when: test-first, red at main: a real-OCCT test seeds seedSlabHouse and projects each stored view: the floor plan draws the walls and no curve whose element is the slab; the slab plan draws the slab outline and the void's hole, every curve carrying the slab's or the void's element id, and no wall curve; the elevation draws curves of both slab layers
- done-when: the same test moves the void by core.setParams and the slab plan's hole curves move by the same offset; moves one slab boundary vertex and the slab plan's outline follows while the void's hole stays put; each with no view re-authored (scene views deep-equal before and after)
- done-when: revert-verified: giving the slab plan cutHeight 1200 turns the slab-plan assertion red (0 slab curves, §0 M1)
- done-when: no [frozen_surface] watched file and no [reseed] source changes; seedPlanHouse, seedDoorWindowHouse and every tools/browser-check script are byte-unchanged
- verify: pnpm verify
- depends-on: T-086 · area: backend · machine: box · risk: normal
- milestone: M-bunyan-07
- from: D-20261209-01

### T-088 — apps/web lets the user pick which plan to show and draws the first elevation beside it, both redrawn on every committed edit
- outcome: the plan panel gains a picker over every stored plan view (default the first, as at main), a second PlanPanel draws the first stored elevation, both re-projected through the same dispatchView effect on each version bump, and ?fixture=slab-house boots seedSlabHouse
- implements: docs/design/P5_step3_slab_design.md §6 apps/web option b · docs/contracts/V1.0.0_spec.md §5.2 (one plan, one elevation) · apps/web/src/App.tsx:589-616 (the first-plan memo and its re-projection effect) and :218-230 (the ?fixture= boot) · apps/web/src/view/planPaths.ts (the pure-mapping test pattern)
- done-when: test-first: a vitest test of a pure selector in apps/web/src/view/ shows it returns every stored plan view in scene order, the chosen one when its id is present, the first when the chosen id was deleted, and the first elevation or null when there is none
- done-when: revert-verified: making the selector ignore the chosen id turns the test red
- done-when: App.tsx renders the picker (each option carrying data-view-id) and an elevation panel that is absent when no elevation is stored; a projection error in either panel is shown in it and not thrown; ?fixture=slab-house boots seedSlabHouse, and ?fixture=plan-house and ?fixture=door-window-house boot exactly as at main
- done-when: no [frozen_surface] watched file and no [reseed] source changes
- verify: pnpm verify
- depends-on: T-087 · area: frontend · machine: box · risk: normal
- milestone: M-bunyan-07
- from: D-20261209-01

### T-089 — A small practice's house gets its floor slab in desktop Chrome, shown in the slab plan and the elevation and redrawn when the model changes
- outcome: a new tools/browser-check/slab-house.mjs boots apps/web with ?fixture=slab-house in desktop Chrome and proves the slab plan draws the slab and its stair void, the elevation draws the slab, and both redraw after agent edits, with no console error
- implements: docs/MILESTONES.toml M-bunyan-07 goal · docs/design/P5_step3_slab_design.md §6 · docs/contracts/V1.0.0_spec.md §5.2 · tools/browser-check/plan-view.mjs and door-window-schedule.mjs (the check pattern)
- done-when: node tools/browser-check/slab-house.mjs --playwright <absolute playwright-core entry> --browser <chrome> picks 'Level 00 Slab Plan' and asserts its paths carry the slab's and the void's data-element-id and no wall's, the default floor plan carries no slab path, and the elevation panel carries the slab's
- done-when: through window.bunyan.execute it moves the void by core.setParams and the slab plan's void paths change, then moves a slab boundary vertex and the slab outline paths change, with no page reload and no view re-authored
- done-when: no console error or pageerror; the check exits 0 in 3 of 3 unmodified runs on box, and its JSON reports are in the PR body
- done-when: a defect the check exposes is fixed in apps/web/src with a vitest test that fails first; no [frozen_surface] watched file changes
- verify: pnpm verify && node tools/browser-check/slab-house.mjs --playwright /home/brahim/projects/Bunyan/node_modules/.t065-pw/node_modules/playwright-core/index.mjs --browser /home/brahim/.cache/ms-playwright/chromium-1223/chrome-linux/chrome
- depends-on: T-088 · area: frontend · machine: box · risk: normal
- milestone: M-bunyan-07
- requires: browser

### T-090 — A Space's seed point is set through core.createContainer and core.updateContainer, so roomMetrics measures a Space created only through execute
- outcome: core.createContainer and core.updateContainer take an optional location ([x, y] in the Level's plane, mm, entities.ts:219-224) for a space, using an existing arg kind, so DocumentContext.roomMetrics measures a Space authored only through execute
- implements: docs/design/P5_step1_room_bounding_design.md §0, §6 and the Q3/Q4 rulings · packages/document/src/entities.ts:198-232 (the Space, read only) · packages/document/src/commands.ts core.createContainer (:1401-1438) and core.updateContainer (:1851-1878) · packages/document/src/room.ts assembleRoomInput (:398-431) · packages/document/src/schema.ts the existing 'array' arg kind (read only) · docs/decisions.md D35, D55
- done-when: test-first, red at main: a level, four walls and core.createContainer {kind:'space', parentId, name, number, location} through execute give a roomMetrics area equal to the hand-computed inner-finish-face area
- done-when: core.updateContainer {location} moving the seed outside the walls gives {enclosed:false}, and undo restores the previous location and area
- done-when: a location that is not two finite numbers is refused with a validation failure before any edit
- done-when: revert-verified: dropping location from the created container turns the area assertion red
- done-when: no [frozen_surface] watched file changes (schema.ts and entities.ts untouched: only an existing arg kind is used) and no [reseed] source changes
- verify: pnpm verify
- depends-on: — · area: backend · machine: box · risk: normal
- milestone: M-bunyan-08

### T-091 — A small house's two rooms are measured from the walls around them and re-measured when the partition moves
- outcome: apps/web/src/scaffold/seed.ts gains seedRoomHouse: level L00 (and L01 above), four outer walls, one partition ending mid-span on two outer walls (the D69 T-junction), a door in the partition, and two Spaces with names, numbers and seeds authored through execute; a test proves both rooms' areas and that they follow edits
- implements: docs/design/P5_step1_room_bounding_design.md §3, §7 items 1, 3, 4, 6, Q1 (inner finish face) · packages/document/src/room.ts footprintOf and assembleRoomInput (:360-431) · packages/document/src/document.ts roomMetrics (:1395-1416) · docs/decisions.md D55, D68, D69 · apps/web/src/scaffold/seed.ts seedSlabHouse (the pattern)
- done-when: test-first, red at main: each Space's roomMetrics area equals its hand-computed inner-finish-face area, and the door changes neither area
- done-when: moving the partition by core.setParams changes both areas by the hand-computed amounts, with nothing re-seeded; deleting one outer wall makes the room it bounded {enclosed:false}, never area 0
- done-when: revert-verified: forcing footprintOf to the wall centreline (half thickness 0) turns the area assertion red
- done-when: if the T-junction stubs break the trace, the fix is in packages/document/src/room.ts with a pure solver test that fails first
- done-when: no [frozen_surface] watched file and no [reseed] source changes; seedPlanHouse, seedDoorWindowHouse, seedSlabHouse and every tools/browser-check script are byte-unchanged
- verify: pnpm verify
- depends-on: T-090 · area: backend · machine: box · risk: normal
- milestone: M-bunyan-08

### T-092 — apps/web lists a small house's rooms beside the plan, one line per room with its number, name and measured area, re-measured on every committed edit
- outcome: a RoomsPanel (apps/web/src/ui/RoomsPanel.tsx) shows one line per Space in scene order (number, name, area in m2 to two decimals, or 'not enclosed' when roomMetrics reports {enclosed:false}), each line carrying data-space-id; App.tsx re-measures every Space through doc.roomMetrics under docLock on each version bump, as it evaluates the schedules; seedRoomHouse gains a stored 'Level 00 Plan' (core.createView plan, L00, cutHeight 1200) and ?fixture=room-house boots it
- implements: D-20261215-01 (ANSWER both: the list half; m2 to two decimals; 'not enclosed', never 0) · docs/design/P5_step1_room_bounding_design.md §1 (the room is a query, nothing stored), §6 (DocumentContext.roomMetrics) and Q4 (not enclosed is unavailable, never 0) · docs/decisions.md D45, D55 · apps/web/src/ui/SchedulePanel.tsx and apps/web/src/view/scheduleTable.ts (the panel and pure-mapping pattern, T-083) · apps/web/src/App.tsx:218-235 (the ?fixture= boot) and :603-645 (the version-keyed re-evaluation) · apps/web/src/scaffold/seed.ts seedRoomHouse
- done-when: test-first: a vitest test of a pure Space-to-line mapping in apps/web/src/view/ shows each line's number and name equal the Space's, an enclosed area of 29298262.5 mm2 renders '29.30 m²', 44708262.5 renders '44.71 m²', and {enclosed:false} renders 'not enclosed'
- done-when: revert-verified: rendering {enclosed:false} as area 0 in the mapping turns the test red
- done-when: App.tsx renders the panel only when the document has a Space, and a roomMetrics error is shown in the panel and not thrown; ?fixture=room-house boots seedRoomHouse, and ?fixture=plan-house, ?fixture=door-window-house and ?fixture=slab-house boot exactly as at main
- done-when: seedRoomHouse's added view is authored through core.createView and returned by id; tests/room-house-t091.test.ts passes unmodified
- done-when: no [frozen_surface] watched file and no [reseed] source changes; nothing under packages/ changes
- verify: pnpm verify
- depends-on: T-091 · area: frontend · machine: box · risk: normal
- milestone: M-bunyan-08
- from: D-20261215-01

### T-093 — apps/web draws each room's number, name and measured area inside the room on the plan, redrawn on every committed edit
- outcome: a pure label mapping in apps/web/src/view/ turns the plan's ViewResult and the Spaces on its level into one label per Space (spaceId, number, name and the same area text as the rooms panel), anchored at the Space's seed location expressed in the ViewResult.plane 2D frame; PlanPanel draws each as upright SVG text carrying data-space-id; the app alone draws them, nothing is stored and the document layer is untouched
- implements: D-20261215-01 (ANSWER both: the plan-label half, drawn by the app only, frozen document contract unchanged; m2 to two decimals; 'not enclosed', never 0) · docs/design/P5_step1_room_bounding_design.md §0 (the seed point is inside the room it names), §1, §6 and Q4 · packages/document/src/view.ts CutPlane and ViewResult.plane (the 2D frame annotations use; read only) · apps/web/src/ui/PlanPanel.tsx and apps/web/src/view/planPaths.ts (the y-flip group and the pure-mapping test pattern) · docs/decisions.md D45, D55
- done-when: test-first, real OCCT: a test seeds seedRoomHouse and projects its 'Level 00 Plan'; the mapping gives exactly two labels, S01 '001' 'Living' '29.30 m²' and S02 '002' 'Bedroom' '44.71 m²', each anchor inside its own room's roomMetrics boundary mapped into the plan frame by the same function, and that function maps a wall corner of the fixture onto a vertex the plan's curves for that wall carry
- done-when: the same test moves the partition by core.setParams and both labels read '37.00 m²'; deletes the west outer wall and S01's label reads 'not enclosed', never 0; a Space whose level is not the plan's level gets no label, and the elevation panel draws none
- done-when: revert-verified: anchoring S02's label at S01's seed turns the inside-its-room assertion red
- done-when: labels add no path and no data-element-id, so planPaths and planBounds results are unchanged; ?fixture=plan-house, ?fixture=door-window-house and ?fixture=slab-house draw exactly as at main
- done-when: no [frozen_surface] watched file and no [reseed] source changes; nothing under packages/ changes
- verify: pnpm verify
- depends-on: T-092 · area: frontend · machine: box · risk: normal
- milestone: M-bunyan-08
- from: D-20261215-01

### T-094 — A small practice's house gets its named rooms in desktop Chrome, listed beside the plan and labelled inside it, re-measured when a wall moves
- outcome: a new tools/browser-check/room-house.mjs boots apps/web with ?fixture=room-house in desktop Chrome and proves the rooms panel and the plan labels show each Space's number, name and measured area, and both follow agent edits, with no console error
- implements: docs/MILESTONES.toml M-bunyan-08 goal · D-20261215-01 (ANSWER both) · docs/design/P5_step1_room_bounding_design.md §6, §7 items 4 and 6, Q4 · tools/browser-check/door-window-schedule.mjs and slab-house.mjs (the check pattern)
- done-when: node tools/browser-check/room-house.mjs --playwright <absolute playwright-core entry> --browser <chrome> asserts the rooms panel has exactly the lines for S01 (001, Living, 29.30 m²) and S02 (002, Bedroom, 44.71 m²) by data-space-id, and the plan carries one label per Space by data-space-id with the same number, name and area
- done-when: through window.bunyan.execute it moves the partition by core.setParams and both the panel and the labels read 37.00 m² for each room, then deletes the west outer wall and S01 reads 'not enclosed' in both and no text anywhere reads 0.00 m², with no page reload and nothing re-seeded
- done-when: no console error or pageerror; the check exits 0 in 3 of 3 unmodified runs on box, and its JSON reports are in the PR body
- done-when: a defect the check exposes is fixed in apps/web/src with a vitest test that fails first; no [frozen_surface] watched file changes
- verify: pnpm verify && node tools/browser-check/room-house.mjs --playwright /home/brahim/projects/Bunyan/node_modules/.t065-pw/node_modules/playwright-core/index.mjs --browser /home/brahim/.cache/ms-playwright/chromium-1223/chrome-linux/chrome
- depends-on: T-093 · area: frontend · machine: box · risk: normal
- milestone: M-bunyan-08
- from: D-20261215-01
- requires: browser

### T-095 — A linear Dimension between two wall faces is created and deleted through execute, stored in scene.annotations and undone like any other edit
- outcome: 'annotations' becomes an undoable scene collection with core.createDimension and core.deleteDimension; the stored definition carries no value (D58), and nothing is rebuilt when a dimension changes
- implements: docs/design/P5_step5A_documentation_anchoring_design.md §6, §7 · docs/decisions.md D58, D79, D85, D97, D51 · packages/document/src/documentation.ts:53-89 (read only) · packages/document/src/scene.ts:213-255 (SceneCollection, add 'annotations') · packages/document/src/dependency.ts:161-189 · packages/document/src/bnn.ts:327-342 · packages/document/src/commands.ts:2570-2672 (createView/deleteView pattern), :3423 (CORE_COMMANDS), :455-476 (layerRenameReferrers) · docs/INVARIANTS.md §2.1
- done-when: test-first, red at main: core.createDimension {dimensionKind:'linear', viewId, anchors:[ref, ref]} through execute writes scene.annotations[id] as the stored definition with no value field; undo removes it and redo restores it; core.deleteDimension removes it and undo restores it
- done-when: each is refused with a validation failure and leaves the scene unchanged: fewer than 2 anchors, a point anchor (D97), an anchor elementId not in scene.elements, an unknown dimensionKind, a viewId not in scene.views
- done-when: a document with no dimension saves byte-identical to main; a .bnn with "annotations": null is refused naming annotations; a .bnn with one dimension saves and reloads unchanged; tests/documentation-anchoring.test.ts passes unmodified
- done-when: creating or deleting a dimension rebuilds no element (dependents returns []), covered in tests/dependency-graph.test.ts
- done-when: core.updateStyle removing or renaming the layer whose face a dimension anchors is refused naming the dimension unless given retargetMap (which rewrites the token) or acknowledge (D51)
- done-when: revert-verified: dropping 'annotations' from the bnn.ts check turns the null test red, and un-registering core.createDimension turns the first item red
- done-when: the only watched declaration changed is type SceneCollection in scene.ts; tests/frozen-surface.snapshot.json is re-baselined in the PR, which reports the freeze-boundary verdict as measured and goes to the owner's merge (docs/INVARIANTS.md §2.1); documentation.ts unchanged, no SCENE_SCHEMA_VERSION bump, no [reseed] source changes
- verify: pnpm verify
- depends-on: — · area: backend · machine: box · risk: **high**
- milestone: M-bunyan-09

### T-096 — The document measures a linear Dimension between two parallel wall faces from the live model, and the number follows a wall move
- outcome: DocumentContext.measureDimension(dim) (document.ts, helper in a new unwatched packages/document/src/dimension.ts) returns {measured:true, value, a, b} with a and b world points on each face, or {measured:false, reason}; it takes the definition, not a stored id, measures with the kernel's faceFrame (|(o2-o1)·n1|), and stores or caches nothing
- implements: docs/design/P5_step5A_documentation_anchoring_design.md §1, §3 · packages/document/src/documentation.ts:66-89 (read only) · packages/document/src/document.ts:721 (#forceBuild), :1376-1385 (faceArea, the pattern) · packages/protocol/src/ops.ts:425-434 (faceFrame, read only) · packages/types/src/wall.ts:97-122, :209-220 (wall face refs) · docs/decisions.md D26, D45, D58
- done-when: test-first, real OCCT, red at main: walls A [0,0]->[0,3000] and B [3000,0]->[3000,3000], 200 thick, no style; a linear dimension from A /face/lateral.1# (x=100) to B /face/lateral.3# (x=2900) measures 2800; after core.setParams moves B to x=5000 it measures 4800, and both anchor tokens are byte-identical before and after
- done-when: non-parallel faces and a deleted anchored wall each give {measured:false, reason}, never 0 and never the previous value
- done-when: a dimensionKind other than linear, or an anchor other than ref, gives {measured:false, reason}; measuring writes no undoable edit and caches nothing
- done-when: with B offset along the wall to [3000,2000]->[3000,5000] the same dimension measures 2800; revert-verified: dropping the parallel check turns the non-parallel assertion red, and measuring the point distance |o2-o1| instead of the normal projection turns this offset assertion red (3440.93 != 2800)
- done-when: no [frozen_surface] watched file and no [reseed] source changes
- verify: pnpm verify
- depends-on: — · area: backend · machine: box · risk: normal
- milestone: M-bunyan-09

### T-097 — A small house's Living-room width is dimensioned wall face to wall face and re-measured when the partition moves
- outcome: apps/web/src/scaffold/seed.ts gains seedDimensionHouse: seedRoomHouse plus one core.createDimension on its 'Level 00 Plan', linear, from walls[3] finish /face/lateral.3# (x=147.5) to the partition /face/lateral.3# (x=3950); a real-OCCT test proves the number and that it follows edits
- implements: apps/web/src/scaffold/seed.ts:361-460 (seedRoomHouse, the base) · tests/room-house-t091.test.ts (the pattern) · docs/design/P5_step5A_documentation_anchoring_design.md §3 (the stable-anchor proof) · packages/types/src/wall.ts:97-122, :209-220 · docs/decisions.md D26, D58
- done-when: test-first, real OCCT, red at main: measureDimension of the seeded dimension gives 3802.5 (3950 - 147.5)
- done-when: core.setParams moving the partition to start [5000,0], end [5000,8000] gives 4802.5 with nothing re-seeded; the anchor tokens are byte-identical and brokenRefs() is empty
- done-when: deleting the partition's door changes nothing; deleting walls[3] gives {measured:false}, never 0
- done-when: revert-verified: anchoring the finish layer's lateral.1 (x=132.5) instead gives 3817.5 and turns the 3802.5 assertion red
- done-when: no [frozen_surface] watched file and no [reseed] source changes; seedRoomHouse, seedPlanHouse, seedDoorWindowHouse, seedSlabHouse and every tools/browser-check script are byte-unchanged
- verify: pnpm verify
- depends-on: T-095,T-096 · area: backend · machine: box · risk: normal
- milestone: M-bunyan-09

### T-098 — apps/web draws each plan dimension as a dimension line, ticks and its measured number on the plan, redrawn on every committed edit
- outcome: a pure apps/web/src/view/planDimensions.ts maps the plan's ViewResult, its view, the scene's dimensions whose viewId is that plan and their measurements to {id, text, from, to} in the plan's 2D frame, the ends on the cut curves whose ref equals each anchor token; PlanPanel.tsx draws each with data-dimension-id; App.tsx re-measures under docLock on each version bump and ?fixture=dimension-house boots seedDimensionHouse
- implements: D-20261216-01 (owner: mm-whole — whole millimetres, halves round up; a lost anchor reads 'unresolved') · docs/design/P5_step5A_documentation_anchoring_design.md §3 · apps/web/src/view/planLabels.ts:27-71 (the plan-frame mapping, T-093) · apps/web/src/ui/PlanPanel.tsx:26-38, :87 · apps/web/src/App.tsx:234-244 (fixture boot), :660-705 (re-measure pattern) · packages/protocol/src/ops.ts:658-674 (SectionCurve.ref, read only) · docs/decisions.md D1, D45, D58
- done-when: test-first: a vitest test of the pure mapping on a hand-built plan result gives one dimension whose ends differ by 3802.5 along the measured axis and share the other coordinate, with text '3803' for 3802.5 and '4803' for 4802.5 (whole millimetres, halves round up — D-20261216-01)
- done-when: a dimension whose viewId is another view, or a ViewResult of another view, draws nothing; the elevation panel draws none
- done-when: {measured:false} draws the text 'unresolved', never 0 and never the last number
- done-when: revert-verified: placing the ends on the finish layer's lateral.1 (3817.5 apart) turns the first item red
- done-when: dimensions add no path and no data-element-id, so planPaths and planBounds results are unchanged; ?fixture=plan-house, door-window-house, slab-house and room-house boot and draw exactly as at main; no [frozen_surface] watched file and no [reseed] source changes; nothing under packages/ changes
- verify: pnpm verify
- depends-on: T-097 · area: frontend · machine: box · risk: normal
- milestone: M-bunyan-09

### T-099 — A small practice's house gets its dimension in desktop Chrome, drawn on the plan and re-measured when a wall moves
- outcome: a new tools/browser-check/dimension-house.mjs boots apps/web with ?fixture=dimension-house in desktop Chrome and proves the plan shows the Living-room dimension with its measured number, and that it follows agent edits, with no console error
- implements: docs/MILESTONES.toml M-bunyan-09 goal · D-20261216-01 (owner: mm-whole; a lost anchor reads 'unresolved') · tools/browser-check/room-house.mjs (the check pattern) · apps/web/src/scaffold/seed.ts seedDimensionHouse
- done-when: node tools/browser-check/dimension-house.mjs --playwright <absolute playwright-core entry> --browser <chrome> asserts the plan carries exactly one element with data-dimension-id, reading '3803'
- done-when: through window.bunyan.execute it moves the partition to x=5000 by core.setParams and the dimension reads '4803', then deletes the west outer wall and it reads 'unresolved', with no 0 and no stale number on the page, no reload and nothing re-seeded
- done-when: no console error or pageerror; the check exits 0 in 3 of 3 unmodified runs on box, and its JSON reports are in the PR body
- done-when: a defect the check exposes is fixed in apps/web/src with a vitest test that fails first; no [frozen_surface] watched file changes
- verify: pnpm verify && node tools/browser-check/dimension-house.mjs --playwright /home/brahim/projects/Bunyan/node_modules/.t065-pw/node_modules/playwright-core/index.mjs --browser /home/brahim/.cache/ms-playwright/chromium-1223/chrome-linux/chrome
- depends-on: T-098 · area: frontend · machine: box · risk: normal
- milestone: M-bunyan-09
- requires: browser

### T-100 — A beam and a column swept from a catalogued Section, a column hosted on a grid intersection, and how the plan and elevation show them, are ruled
- outcome: a new docs/design/P5_step3_linear_member_design.md rules the shipped core.linearMember, how a column is hosted on a grid intersection and follows it, and how the cut-only plan and elevation draw columns, beams and grids, so M-bunyan-10's type, fixture, plan and Chrome rows can be cut against a fixed shape
- implements: docs/contracts/core_logic.md §3.2a, §3.5a, §3.11a · docs/contracts/V1.0.0_spec.md §4.4b, §5.1 LinearMember and Grid rows, D32, D33 · docs/contracts/v1.0.0_imp_plan.md step 1a, step 3 · docs/decisions.md D30-D33, D45, D50, D52, D53, D81 · docs/design/P5_step0b_design.md §3, §5, §6 · docs/design/P5_step6_clean_delta_design.md §4 · docs/design/P5_step6C_plan_section_design.md §10 · docs/design/P5_step3_slab_design.md (the pattern) · tests/fixtures/bim-types.ts core.linearMember.v1 (test-only) · packages/document/src/scene.ts gridPointOf · packages/document/src/commands.ts createStyle, createSection, updateGrid, deleteGrid · packages/document/src/registries.ts sections
- done-when: the design records the behaviour measured at main, citing the command: no shipped type is a LinearMember (packages/types/src has none), the test fixture core.linearMember.v1 ignores ctx.gridPoint, registries.sections has no registered Section, core.createStyle does not check sectionId while updateStyle does, and gridPointOf returns 0 for an unbound axis
- done-when: it rules, with options and one recommendation each: the member's axis parameters (length+direction, start/end points, or a column's grid point plus its base/top level span under D52); whether a beam's ends follow grids (any option needing a new Constraint member or BuildContext field is owner-gated); which Section shapes are swept (rectangle, circle, i-beam); what 'catalogued' means (document sections from core.createSection, or a shipped library registered into registries.sections); cardinal point and rotation; how a beam is classified IfcBeam against a column's IfcColumn
- done-when: it rules how the live plan at cutHeight 1200 and a cut-only elevation show columns and beams under D81, and whether grid axes are drawn on the plan
- done-when: every option changing a [frozen_surface] watched file is marked owner-gated, and a D- for the owner is opened where D32, D52, D81 or the spec does not settle a point
- done-when: no file outside docs/ changes
- verify: pnpm docs:check
- depends-on: — · area: spec · machine: box · risk: normal
- note: design-first, like T-085: the design and its D- are the deliverable; the core.linearMember type row (packages/types/src, a [reseed] source), the frame-house fixture row, the plan grid row and the Chrome check row are cut after the ruling
- milestone: M-bunyan-10

### T-101 — A column and a beam swept from a rectangle, circle or i-beam Section are one shipped type
- outcome: packages/types/src gains core.linearMember (one structure part, structural discipline, style sectionId and materialId required, loadBearing true): role column at [x, y] spanning its base to top level, hosted by gridPoint ?? at; role beam from start to end [x, y] at its level plus zOffset; a rectangle or i-beam profile (root radius r optional) extruded along the axis or a circle as a cylinder, placed by a cardinal point and rotation; core.createElement takes ifcClass IfcColumn or IfcBeam for it, and refuses a column bound to anything but one x and one y grid
- implements: docs/design/P5_step3_linear_member_design.md §1, §2 option c and hosting c, §4 shapes c, §5 b, §6 b (ruled with T-100) · docs/contracts/core_logic.md §3.2a, §3.11a · docs/contracts/V1.0.0_spec.md §5.1 LinearMember row · docs/decisions.md D26, D30, D32, D45, D52 · packages/types/src/slab.ts and wall.ts (the pattern) · tests/fixtures/bim-types.ts core.linearMember.v1 (test-only, the measured fixture)
- done-when: test-first, real OCCT: a column on RECT-300x300 at [10000, 10000] spanning L00 (0) to L01 (3000) builds one part whose bounds are x, y 9850..10150 and z 0..3000, classifies IfcColumn with loadBearing true, and after core.updateContainer raises L01 to 3500 its top is 3500 with no param edited
- done-when: a beam on IPE300 (h 300, b 150, tw 7.1, tf 10.7, r 15) from [10000, 10000] to [16000, 10000] on L01 with default cardinal top-center has z bounds 2700..3000, classifies IfcBeam when created with ifcClass IfcBeam, and its swept cross-section area equals the EN 10365 area of those dimensions within 0.5 %
- done-when: a CHS-300 (circle, radius 150) column builds a cylinder; each of the nine cardinal points and rotation 90 moves the profile in its own plane and leaves every face token unchanged (exposedRefs deep-equal); a custom section refuses at build with a typed failure
- done-when: core.createElement refuses ifcClass other than IfcColumn or IfcBeam for core.linearMember, and core.createElement or core.createConstraint refuses a column bound to two x grids or to one grid only, each with a validation failure
- done-when: a column created with grid constraints on A and 1 builds at their intersection and moves 2000 mm when core.updateGrid moves A by 2000 (§0 M4)
- done-when: revert-verified: building the beam at its level plus h instead of top-center turns the z-bounds assertion red
- done-when: the PR re-seeds tests/goldens (uv run --directory tools/oracle seed-goldens ../../tests/goldens) or carries a Re-seed-unchanged: trailer naming why no value moved, pnpm reseed:check passes against origin/main, and no [frozen_surface] watched file changes
- verify: pnpm verify
- depends-on: — · area: backend · machine: box · risk: **high**
- note: risk high: packages/types/src is a [reseed] source. Beam ends are authored points here; the grid-ends row binds them
- milestone: M-bunyan-10
- from: D-20261219-02
- command: uv run --directory tools/oracle seed-goldens ../../tests/goldens

### T-102 — A shipped section library is copied into a file when first used, and a style or section with a bad section is refused
- outcome: packages/types/src ships a section library (IPE300, HEA200, RECT-300x600, a CHS circle; standard EN 10365 on the steel ones) registered into registries.sections and copied into scene.sections by core.createSection with its id, name and dimensions; core.createStyle refuses an unknown sectionId as core.updateStyle does, and core.createSection validates dimensions per shape
- implements: docs/design/P5_step3_linear_member_design.md §0 M1, M2, §4 catalogue c (ruled with T-100) · docs/contracts/core_logic.md §3.11a · docs/decisions.md D21 · packages/document/src/registries.ts sections · packages/document/src/commands.ts createStyle, updateStyle, createSection
- done-when: test-first, red at main: registries.sections.size after createRegistries() with the shipped types registered is at least 4 (§0 M1 measured 0), and IPE300's library entry carries standard EN 10365 and its catalogue properties.area
- done-when: core.createSection with the library's IPE300 id, name and dimensions adds it to scene.sections, and a scene saved and reopened builds a member on it with no library registered (the file is self-contained)
- done-when: core.createStyle with sectionId nope fails NOT_FOUND as core.updateStyle does (§0 M2); core.createSection refuses an i-beam missing tf, a rectangle with a negative width and a circle with no radius, each with a validation failure
- done-when: the D29 cache key code (cachekey.ts) is unchanged and an existing scene's keys are byte-equal before and after
- done-when: the PR re-seeds tests/goldens (uv run --directory tools/oracle seed-goldens ../../tests/goldens) or carries a Re-seed-unchanged: trailer naming why no value moved, pnpm reseed:check passes against origin/main, and no [frozen_surface] watched file changes
- verify: pnpm verify
- depends-on: — · area: backend · machine: box · risk: **high**
- note: risk high: packages/types/src is a [reseed] source
- milestone: M-bunyan-10
- command: uv run --directory tools/oracle seed-goldens ../../tests/goldens

### T-103 — A grid binding can name one end of an element, and the engine resolves each bound end's point
- outcome: DatumConstraint gains end?: 'start' | 'end' (absent binds the whole element as today), core.createConstraint takes it, gridPointOf skips a constraint carrying end, BuildContext gains gridPoints?: { start?: [x, y]; end?: [x, y] } resolved by the engine beside gridPoint by the same axis rule, and the D29 cache key digests gridPoints with CACHE_SCHEME bumped; option §3 b, as the owner ruled on D-20261219-02
- implements: docs/design/P5_step3_linear_member_design.md §3 option b, §8 · packages/document/src/entities.ts DatumConstraint · packages/document/src/scene.ts gridPointOf · packages/document/src/types.ts BuildContext · packages/document/src/build.ts:594-611 · packages/document/src/cachekey.ts:19, :80-87 · packages/document/src/commands.ts:1588 createConstraint · docs/decisions.md D29, D52
- done-when: test-first, red at main: a test element with grid constraints A (axis y) and 1 (axis x) carrying end start, and B and 1 carrying end end, gets ctx.gridPoints { start: [A, 1], end: [B, 1] } and ctx.gridPoint undefined; core.updateGrid on B changes gridPoints.end only
- done-when: a constraint with no end resolves exactly as at main: every existing test and golden passes unchanged, and a scene with no end-scoped constraint has byte-equal geometry
- done-when: adding or deleting an end-scoped constraint changes the element's D29 cache key, CACHE_SCHEME is bumped, and revert-verified: dropping gridPoints from the key digest turns that assertion red
- done-when: core.createConstraint refuses end on a non-grid target and an end value other than start or end, each with a validation failure
- done-when: the only [frozen_surface] changes are the added optional end on DatumConstraint and gridPoints on BuildContext (and gridPointOf's skip), tests/frozen-surface.snapshot.json is updated in the same PR, so the PR is owner-gated and merges only on the owner's sign-off
- verify: pnpm verify
- depends-on: — · area: backend · machine: box · risk: **high**
- note: the frozen-file change is owner-signed at merge (INVARIANTS.md §2.1); D-20261219-02's answer chose the option, it is not the merge sign-off
- milestone: M-bunyan-10
- from: D-20261219-02

### T-104 — A small frame house's columns are drawn by every floor plan, its beams by a beam plan, and both by an elevation on a grid axis, redrawn when a grid moves
- outcome: apps/web/src/scaffold/seed.ts gains seedFrameHouse: levels L00 (0) and L01 (3000), grids A, B (axis y) and 1, 2 (axis x) away from the world origin, a core.linearMember column on each of the four intersections spanning L00 to L01, IPE300 beams between them on L01, and three stored views by core.createView: 'Level 00 Plan' (cutHeight 1200), 'Level 01 Beam Plan' (on L01, cutHeight -100, inside the beam depth) and one elevation whose origin lies on grid A; a real-OCCT test shows what each view draws and that it follows edits
- implements: docs/design/P5_step3_linear_member_design.md §7 A (ruled, D-20261219-01) and §0 M3, M6-M8 (the measured counts) · docs/contracts/V1.0.0_spec.md §5.2 · docs/decisions.md D81 · packages/document/src/view.ts (read only) · apps/web/src/scaffold/seed.ts seedSlabHouse (the pattern)
- done-when: test-first, red at main: a real-OCCT test seeds seedFrameHouse and projects each stored view: the floor plan draws every column's outline and no curve whose element is a beam; the beam plan draws every beam, each curve carrying its beam's element id; the elevation draws curves of the columns and the beam on grid A
- done-when: the same test moves grid B by core.updateGrid and the floor plan's curves for the two columns on B move by the same offset while those on A stay put, with no view re-authored (scene views deep-equal before and after)
- done-when: revert-verified: giving the beam plan cutHeight 1200 turns the beam-plan assertion red (0 beam curves, §0 M6)
- done-when: no [frozen_surface] watched file and no [reseed] source changes; seedPlanHouse, seedSlabHouse and every tools/browser-check script are byte-unchanged
- verify: pnpm verify
- depends-on: T-101, T-102 · area: backend · machine: box · risk: normal
- note: beam ends are authored points here; the beam-follows-grid case is the grid-ends row's
- milestone: M-bunyan-10
- from: D-20261219-01

### T-105 — apps/web draws each grid line and its name on the plan, redrawn on every committed edit
- outcome: apps/web draws each scene.grids line across the plan's curve extent (or its clip) in ViewResult.plane's frame, its name in a bubble at both ends, following planDimensions.ts's pattern; a geometry grid is drawn from geometry, never axis+offset
- implements: docs/design/P5_step3_linear_member_design.md §7 grid axes option a, §0 M10 · packages/document/src/entities.ts:265-267 (Grid geometry, read only) · apps/web/src/view/planDimensions.ts (the pattern)
- done-when: test-first, a vitest test in apps/web: for seedFrameHouse's floor plan the overlay returns four grid lines named A, B, 1, 2 at their offsets in the plan frame, each spanning the plan's curve extent, with a name bubble at both ends
- done-when: after core.updateGrid moves A by 2000 the overlay's A line moves by 2000 on the next committed edit, and a grid added by core.createGrid appears, with no page reload
- done-when: a grid carrying geometry is drawn from its geometry; revert-verified: drawing it from axis+offset turns that assertion red
- done-when: no [frozen_surface] watched file and no packages/document/src file changes
- verify: pnpm verify
- depends-on: T-104 · area: frontend · machine: box · risk: normal
- milestone: M-bunyan-10

### T-106 — A beam's ends follow the grid intersections they are bound to when a grid moves
- outcome: core.linearMember builds a beam from gridPoints.start ?? start to gridPoints.end ?? end, the authored point the fallback once core.deleteGrid with acknowledge drops a binding; a column's grid constraints carry no end, a beam's all carry one, each bound end has one x and one y grid, and a beam with a bound end is refused a move as a column is; seedFrameHouse's beams are bound at both ends
- implements: docs/design/P5_step3_linear_member_design.md §3 option b (ruled, D-20261219-02), §9 grid-ends rows · packages/types/src linearMember (T-101) · packages/document/src/commands.ts:3175 (the move refusal) · apps/web/src/scaffold/seed.ts seedFrameHouse (T-104)
- done-when: test-first, real OCCT: a beam bound start to A/1 and end to B/1 builds between those intersections; core.updateGrid moving B by 2000 moves its end by 2000 and leaves its start put
- done-when: core.deleteGrid on B with acknowledge drops the end binding and the beam's end rebuilds at its authored end point
- done-when: core.createConstraint refuses an end-scoped grid constraint on a column, a whole-element grid constraint on a beam, and a beam end bound to two y grids; core.move refuses a beam with a bound end; each with a validation failure
- done-when: seedFrameHouse's test moves grid B and the beam plan's curves for the beams ending on B follow, with no view re-authored; revert-verified: building the beam from start and end only turns that assertion red
- done-when: the PR re-seeds tests/goldens (uv run --directory tools/oracle seed-goldens ../../tests/goldens) or carries a Re-seed-unchanged: trailer naming why no value moved, pnpm reseed:check passes against origin/main, and no [frozen_surface] watched file changes
- verify: pnpm verify
- depends-on: T-101, T-103, T-104 · area: backend · machine: box · risk: **high**
- note: risk high: packages/types/src is a [reseed] source; waits on T-103's owner-signed merge
- milestone: M-bunyan-10
- from: D-20261219-02
- command: uv run --directory tools/oracle seed-goldens ../../tests/goldens

### T-107 — A small practice's house gets its columns and beams in desktop Chrome, a column following its grid when the grid moves, shown in the live plan and elevation cuts
- outcome: a new tools/browser-check/frame-house.mjs boots apps/web with ?fixture=frame-house in desktop Chrome and proves the floor plan draws the columns and the grid lines, the beam plan draws the beams, the elevation draws the frame on grid A, and a grid moved by an agent edit moves its columns and its line, with no console error
- implements: docs/MILESTONES.toml M-bunyan-10 goal · docs/design/P5_step3_linear_member_design.md §7 · docs/contracts/V1.0.0_spec.md §5.2 · tools/browser-check/slab-house.mjs (the check pattern)
- done-when: node tools/browser-check/frame-house.mjs --playwright <absolute playwright-core entry> --browser <chrome> asserts the default floor plan's paths carry each column's data-element-id and no beam's, with four grid lines named A, B, 1, 2; 'Level 01 Beam Plan' carries each beam's; the elevation panel carries the columns and the beam on grid A
- done-when: through window.bunyan.execute it moves grid B by core.updateGrid and the floor plan's paths for the columns on B and the B grid line change while those on A do not, with no page reload and no view re-authored
- done-when: no console error or pageerror; the check exits 0 in 3 of 3 unmodified runs on box, and its JSON reports are in the PR body
- done-when: a defect the check exposes is fixed in apps/web/src with a vitest test that fails first; no [frozen_surface] watched file changes
- verify: pnpm verify && node tools/browser-check/frame-house.mjs --playwright /home/brahim/projects/Bunyan/node_modules/.t065-pw/node_modules/playwright-core/index.mjs --browser /home/brahim/.cache/ms-playwright/chromium-1223/chrome-linux/chrome
- depends-on: T-105 · area: frontend · machine: box · risk: normal
- milestone: M-bunyan-10
- requires: browser

### T-108 — A house's second storey, and how an opening holds its height when its wall grows, are ruled in a design
- outcome: a new docs/design/P5_step3_upper_storey_design.md rules the Level set (L00, L01, roof datum L02), walls bound by baseLevel/topLevel and how they meet the L01 slab, the L01 slab and its void, the stored views per level, and core.opening's vertical datum when its host's height changes, so the opening and Chrome rows are cut against a fixed shape
- implements: docs/contracts/core_logic.md §3.2, §3.6, §3.10 · docs/contracts/V1.0.0_spec.md §5.1 (Wall, Opening, Site → Building → Level → Space rows), §5.2 · docs/decisions.md D12, D50, D52, D81, D84 · docs/design/P5_step0b_design.md §3.1, §6 · docs/design/P5_step0e_design.md §3.1 · docs/design/P5_step3_slab_design.md §2, §6 · docs/design/P5_step6C_plan_section_design.md §10 · packages/types/src/opening.ts faceBasis · packages/types/src/wall.ts
- done-when: the design records behaviour measured at main, citing the command: walls derive base/top from datums (wall.ts:80-81) and follow core.updateContainer (tests/datum-inherited-level-restage.test.ts); a plan cuts at elevation + cutHeight (view.ts:263); and core.opening's sill z-shift when its wall's top Level is raised by 300, measured with a real-OCCT run
- done-when: it rules, with options and one recommendation each: core.opening's vertical datum (the face centre as today; a new optional offset from the host's base; or a version-2 migrate, naming how a stored offsetV is re-read); upper-slab meeting (overlap per slab §2 a, or topOffset minus slab thickness); the roof datum (Level L02 or the height fallback); whether plans per level are authored by the fixture or by core.createContainer
- done-when: it rules which stored views show the storey (Level 00 Plan, Level 01 Plan, Level 01 Slab Plan, one elevation through both storeys) under D81 and slab §6 A, and what each draws after L01 is raised
- done-when: every option changing a [frozen_surface] watched file is marked owner-gated, and a D- is opened where D12, D52, D81 or the spec does not settle a point
- done-when: no file outside docs/ changes
- verify: pnpm docs:check
- depends-on: — · area: spec · machine: box · risk: normal
- milestone: M-bunyan-11

### T-109 — A two-storey house's walls, openings and upper slab are drawn by a plan per level and an elevation, redrawn when a Level is raised
- outcome: apps/web/src/scaffold/seed.ts gains seedStoreyHouse: Levels L00 (0), L01 (3000) and L02 (6000); four EXT walls on L00 spanning L00 to L01 and four on L01 spanning L01 to L02; a door on an L00 wall, a door and a window on L01 walls; a SLAB-280 slab on L01 with a stair void; views by core.createView 'Level 00 Plan' (1200), 'Level 01 Plan' (on L01, 1200), 'Level 01 Slab Plan' (on L01, -140) and one elevation through the house; a real-OCCT test shows what each view draws and that it follows a Level edit
- implements: docs/contracts/V1.0.0_spec.md §5.1, §5.2 · docs/contracts/core_logic.md §3.2, §3.10 · docs/decisions.md D52, D81 · docs/design/P5_step0b_design.md §6 · docs/design/P5_step0e_design.md §3.1 · docs/design/P5_step3_slab_design.md §2 a, §6 A · apps/web/src/scaffold/seed.ts seedSlabHouse, seedFrameHouse (the pattern)
- done-when: test-first, red at main: the test seeds seedStoreyHouse and projects each view; Level 00 Plan carries every L00 wall's and door's element id and no L01 element's; Level 01 Plan carries every L01 wall's and opening's id and no L00 element's; Level 01 Slab Plan carries the slab's outline and its void; the elevation carries walls of both storeys and the slab
- done-when: L00 wall z-bounds are 0..3000 and L01 wall z-bounds are 3000..6000, with no height param on any wall
- done-when: core.updateContainer raising L01 to 3300 gives L00 walls at 0..3300, L01 walls at 3300..6000 and the slab top at 3300; Level 01 Plan still carries every L01 wall; scene views deep-equal before and after; undo restores every bound
- done-when: revert-verified: authoring the L00 walls with the height fallback instead of topLevel L01 turns the raise assertion red
- done-when: no [frozen_surface] watched file and no [reseed] source changes; other seeds and every tools/browser-check script are byte-unchanged
- verify: pnpm verify
- depends-on: — · area: backend · machine: box · risk: normal
- milestone: M-bunyan-11

### T-110 — A column whose grid is deleted with acknowledge stands at its authored point, not at x or y = 0
- outcome: core.deleteGrid with acknowledge drops every grid binding of a whole-element-bound member that one of its grids loses, as T-106 does for a beam end, so gridPointOf falls back to the member's authored at instead of placing it at [0, y] or [x, 0]
- implements: docs/design/P5_step0e_design.md §2, §3.2 · docs/contracts/core_logic.md §3.5a · packages/document/src/commands.ts deleteGrid · packages/document/src/scene.ts gridPointOf · tests/beam-grid-ends-t106.test.ts (the beam-end pattern)
- done-when: test-first, real OCCT, red at main: a column bound to grids A and 1 with authored at [500, 10000]; core.deleteGrid A with acknowledge leaves the column with no grid binding and its built axis at [500, 10000], not [0, 10000]
- done-when: undo restores both bindings and the column's grid-placed axis
- done-when: revert-verified: keeping the surviving binding turns the placement assertion red
- done-when: beam-end behaviour from T-106 and every existing deleteGrid test are unchanged; no [frozen_surface] watched file changes
- verify: pnpm verify
- depends-on: T-106 · area: backend · machine: box · risk: normal
- milestone: M-bunyan-10
- from: disc:13

### T-111 — A grid deleted with retargetMap leaves every member still bound to one x and one y grid
- outcome: core.deleteGrid with retargetMap re-checks every member whose grid binding it repoints against requireMemberGrids, so a retarget that would bind a beam end or a hosted column to two grids on one axis is refused with INVALID_ARGS and the scene is left unchanged
- implements: docs/design/P5_step3_linear_member_design.md §2, §3 b · docs/design/P5_step0e_design.md §2, §3.2 · packages/document/src/commands.ts deleteGrid, requireMemberGrids, droppedGridBindings · tests/beam-grid-ends-t106.test.ts, tests/column-grid-delete-t110.test.ts (the patterns)
- done-when: test-first, real OCCT, red at main: a beam whose start is bound to grids A and 1, and grid 2 on the same axis as 1; core.deleteGrid 1 with retargetMap {1: '2'} keeps the start on A and 2, while core.deleteGrid A with retargetMap {A: '2'} is refused INVALID_ARGS, the scene and the undo stack unchanged
- done-when: the same refusal holds for a hosted column bound to A and 1
- done-when: revert-verified: removing the re-check turns the refusal assertion red
- done-when: every existing deleteGrid, T-106 and T-110 test is unchanged and green; no [frozen_surface] watched file changes
- verify: pnpm verify
- depends-on: T-110 · area: backend · machine: box · risk: normal
- milestone: M-bunyan-10
- from: disc:14

### T-112 — Repointing a grid constraint or changing a bound grid's axis leaves every member on one x and one y grid
- outcome: core.updateConstraint repointing a grid target and core.updateGrid changing a bound grid's axis both re-check every affected beam end and hosted column against requireMemberGrids, so an edit that would leave a member on two grids of one axis is refused with INVALID_ARGS and the scene is left unchanged
- implements: docs/design/P5_step3_linear_member_design.md §2, §3 b · docs/design/P5_step0e_design.md §2, §3.2 · packages/document/src/commands.ts updateConstraint, updateGrid, requireMemberGrids, requireRetargetedMemberGrids · tests/grid-retarget-t111.test.ts (the pattern)
- done-when: test-first, real OCCT, red at main: a beam whose start is bound to grids A (x) and 1 (y); core.updateConstraint repointing its x binding from A to y grid 2 is refused INVALID_ARGS, the scene and the undo stack unchanged, while repointing it to x grid B succeeds
- done-when: core.updateGrid changing grid A's axis to y while a beam end or hosted column is bound to A and 1 is refused INVALID_ARGS; changing the axis of a grid no member is bound to still succeeds
- done-when: the same refusals hold for a hosted column bound to A and 1
- done-when: revert-verified: removing either re-check turns its refusal assertion red
- done-when: every existing updateGrid, updateConstraint, T-106, T-110 and T-111 test is unchanged and green; no [frozen_surface] watched file changes
- verify: pnpm verify
- depends-on: T-111 · area: backend · machine: box · risk: normal
- milestone: M-bunyan-10
- from: disc:15

### T-113 — Removing one of a member's two grid bindings leaves it at its authored point, not at x or y = 0
- outcome: core.deleteConstraint removing one grid binding of a hosted column, or of one beam end, drops that member's or end's surviving grid binding in the same edit, as T-110 does for deleteGrid, so gridPointOf/gridPointsOf fall back to the authored placement instead of putting the missing coordinate at 0
- implements: docs/design/P5_step0e_design.md §2, §3.2 · docs/design/P5_step3_linear_member_design.md §2, §3 b · packages/document/src/commands.ts deleteConstraint, requireMemberGrids, droppedGridBindings · packages/document/src/scene.ts gridPointOf, gridPointsOf · tests/column-grid-delete-t110.test.ts (the pattern)
- done-when: test-first, real OCCT, red at main: a column bound to grids A and 1 with authored at [500, 10000]; core.deleteConstraint on its A binding leaves it with no grid binding and its built axis at [500, 10000], not [0, 10000]
- done-when: the same holds for a beam start bound to A and 1: removing one binding drops the other start binding, leaves the end's bindings intact, and the start stands at its authored point
- done-when: undo restores both bindings and the grid-placed position in one step
- done-when: revert-verified: keeping the surviving binding turns the placement assertion red
- done-when: removing a non-grid datum binding (base/top) is unchanged; every existing deleteConstraint, T-106, T-110, T-111 and T-112 test is unchanged and green; no [frozen_surface] watched file changes
- verify: pnpm verify
- depends-on: T-112 · area: backend · machine: box · risk: normal
- milestone: M-bunyan-10
- from: disc:16

### T-114 — A two-storey house fixture stands on Levels L00, L01 and L02, its walls following when L01 is raised, drawn by a plan per level, a slab plan and an elevation
- outcome: apps/web/src/scaffold/seed.ts gains seedStoreyHouse beside seedSlabHouse: Levels L00 0, L01 3000 and L02 6000 under one Building; four core.walls per storey round one outline, bound L00->L01 and L01->L02 by baseLevel/topLevel in one edit; a SLAB-280 core.slab on L01 with a fixed core.slabOpening stair void; and four stored views by core.createView (Level 00 Plan, Level 01 Plan, Level 01 Slab Plan cutHeight -140, one elevation whose origin lies inside the house); no openings yet; ?fixture=storey-house boots it
- implements: docs/design/P5_step3_upper_storey_design.md §1 a, §2 a, §3, §5 a and §0 M1, M2, M6-M9 (the measured counts) · docs/contracts/core_logic.md §3.2, §3.10 · docs/decisions.md D52, D81 · apps/web/src/scaffold/seed.ts seedSlabHouse (the pattern) · apps/web/src/App.tsx (the ?fixture= boot)
- done-when: test-first, real OCCT, red at main: a test seeds seedStoreyHouse and projects each stored view: Level 00 Plan cuts at z 1200 and draws only L00 walls, Level 01 Plan at z 4200 only L01 walls, Level 01 Slab Plan at z 2860 draws the slab outline, its void and the L00 walls running through the slab (design §0 M8 without doors), and the elevation draws both storeys and the slab
- done-when: the same test runs core.updateContainer {id: 'L01', elevation: 3300} and the L00 walls span 0..3300, the L01 walls 3300..6000, the slab 3020..3300, Level 01 Plan cuts at 4500 and Level 01 Slab Plan at 3160, brokenRefs() is empty, and no view is re-authored (scene views deep-equal before and after)
- done-when: revert-verified: binding the L01 walls' top by height instead of topLevel L02 turns the wall-span assertion red
- done-when: ?fixture=storey-house boots seedStoreyHouse, and every other ?fixture= boots exactly as at main; seedSlabHouse, seedPlanHouse, seedDoorWindowHouse and every tools/browser-check script are byte-unchanged
- done-when: no [frozen_surface] watched file and no [reseed] source changes
- verify: pnpm verify
- depends-on: T-108 · area: backend · machine: box · risk: normal
- milestone: M-bunyan-11
- from: D-20261224-01

### T-115 — An opening authored with a sill height keeps its sill when its wall's top Level is raised, and the storey house's doors stand on their floors
- outcome: core.opening gains an optional sillHeight (mm): the opening's bottom edge above its host face's lowest point (hostFace.bounds.min[2]); set, it governs and offsetV is not read; absent, the build is exactly today's, so stored files read unchanged; main's seedStoreyHouse (T-109) authors D1 and D2 with sillHeight 0 and W1 with sillHeight 1100 (its sill today, 1100..2300 above its Level)
- implements: docs/design/P5_step3_upper_storey_design.md §4 b (ruled base-offset, D-20261223-01) and §0 M3, M4 (the face-centre shift) · docs/contracts/core_logic.md §3.6 · docs/contracts/V1.0.0_spec.md §5.1 (Opening row) · packages/types/src/opening.ts faceBasis and its ParamSchema · packages/types/src/types.ts hostFace.bounds (read only) · apps/web/src/scaffold/seed.ts seedStoreyHouse and tests/storey-house-views-t109.test.ts (T-109, the fixture this changes)
- done-when: test-first, real OCCT, red at main: seedStoreyHouse's D1 hole spans z 0..2100, D2 3000..5100 and W1 4100..5300; after core.updateContainer {id: 'L01', elevation: 3300} D1 spans 0..2100, D2 3300..5400 and W1 4400..5600 (face-centre would give D1 600..2700 and D2 3600..5700, design §0 M3, M4)
- done-when: undo of the raise restores every opening's z-range; an opening with no sillHeight builds byte-identically to main: every existing opening, door-window-house and curtain-wall test is unchanged and green
- done-when: tests/storey-house-views-t109.test.ts changes only where it asserts an opening's position, and stays green
- done-when: revert-verified: making the build ignore sillHeight turns the D2 after-raise assertion red
- done-when: no [frozen_surface] watched file changes; the goldens are re-seeded by uv run --directory tools/oracle seed-goldens ../../tests/goldens and the re-seed gate is green
- verify: pnpm verify
- depends-on: T-109 · area: backend · machine: box · risk: normal
- note: re-cut 2026-12-25 (B-20261225-01): the design measured a throwaway 4000 x 3000 house at 74ad36e; T-109 had already shipped seedStoreyHouse (10 x 8 m, D1, D2, W1 centred), so the numbers are main's fixture's
- milestone: M-bunyan-11
- from: D-20261223-01
- command: uv run --directory tools/oracle seed-goldens ../../tests/goldens

### T-116 — A small practice's house gets its upper storey in desktop Chrome, a plan per level and an elevation redrawn when Level 01 is raised
- outcome: apps/web/src/scaffold/fixtures.ts registers 'storey-house' (seedStoreyHouse, T-109), and a new tools/browser-check/storey-house.mjs boots apps/web with ?fixture=storey-house in desktop Chrome and proves each level's plan draws only its storey, the slab plan draws the L01 slab and its void, the elevation draws both storeys, and all redraw after an agent raises L01, with no console error
- implements: docs/MILESTONES.toml M-bunyan-11 goal · docs/design/P5_step3_upper_storey_design.md §5 · docs/contracts/V1.0.0_spec.md §5.2 · apps/web/src/scaffold/fixtures.ts (the ?fixture= registry) and seed.ts seedStoreyHouse · tools/browser-check/slab-house.mjs and frame-house.mjs (the check pattern)
- done-when: ?fixture=storey-house boots seedStoreyHouse and every other ?fixture= name boots exactly as at main
- done-when: node tools/browser-check/storey-house.mjs --playwright <absolute playwright-core entry> --browser <chrome> picks Level 00 Plan and Level 01 Plan in turn and asserts each draws its own storey's walls' and openings' data-element-id and none of the other storey's; Level 01 Slab Plan carries the slab's and the void's; the elevation panel carries walls of both storeys
- done-when: through window.bunyan.execute it runs core.updateContainer {id: 'L01', elevation: 3300}: the elevation paths change, and the Level 01 Plan still draws only its own storey's walls and openings with paths identical to before the raise (P5_step3_upper_storey_design.md §5: plane follows to 4500, the same 32 curves), with no page reload and no view re-authored
- done-when: no console error or pageerror; the check exits 0 in 3 of 3 unmodified runs on box, and its JSON reports are in the PR body
- done-when: a defect the check exposes is fixed in apps/web/src with a vitest test that fails first; no [frozen_surface] watched file changes
- verify: pnpm verify && node tools/browser-check/storey-house.mjs --playwright /home/brahim/projects/Bunyan/node_modules/.t065-pw/node_modules/playwright-core/index.mjs --browser /home/brahim/.cache/ms-playwright/chromium-1223/chrome-linux/chrome
- depends-on: T-115 · area: frontend · machine: box · risk: normal
- note: re-cut 2026-12-25 (B-20261225-01): takes the ?fixture=storey-house boot from the retired T-114; done-when 3 re-cut 2026-12-25 to design §5 (B-20261225-03); branch task/T-116-a-small-practice-s-house-gets-its-upper at 0ac3c731 carries the fixture, its test and the check
- milestone: M-bunyan-11
- requires: browser

### T-117 — A house's flat or single-slope roof slab on Level L02, and how the upper walls' tops meet it, are ruled in a design
- outcome: docs/design/P5_step3_roof_design.md rules the v1.0.0 roof: what element it is, how a single slope is authored, how it hosts on L02 and follows when L02 is raised, how the upper walls' tops meet its underside, and how the stored plan and elevation views draw it, with the rows to cut against it
- implements: docs/MILESTONES.toml M-bunyan-12 goal · docs/contracts/V1.0.0_spec.md §5.1 (Slab / Floor, Wall rows), §5.2, §5.3 (roofs beyond a flat/single-slope slab deferred) · docs/contracts/core_logic.md §3.2, §3.10 · docs/decisions.md D12, D30, D52, D81 · docs/design/P5_step3_slab_design.md §1, §2, §6 · docs/design/P5_step3_upper_storey_design.md §1 a, §2, §5 · packages/types/src/wall.ts · apps/web/src/scaffold/seed.ts seedStoreyHouse
- done-when: the design records behaviour measured at main, citing the command: how core.slab places its body against its Level (slab §2), whether core.slab can author a slope today, and the z-spans of seedStoreyHouse's L01 walls against a SLAB-280-style slab hosted on L02 before and after core.updateContainer {id: 'L02', elevation: 6300}, measured with a real-OCCT run
- done-when: it rules, with options and one recommendation each: the roof as core.slab on L02 or a new element type; how a single slope is authored (a slope parameter, a rise edge, or a sloped outline) and how flat is its special case; whether the roof's top or underside sits at L02's elevation; and how the upper walls' tops meet its underside (topLevel L02 with a negative topOffset, or a datum on the roof slab)
- done-when: it rules what the stored plan and elevation views of seedStoreyHouse draw once the roof is added (D81, slab §6), and what each draws after L02 is raised
- done-when: every option changing a [frozen_surface] watched file is marked owner-gated, and a D- is opened where D12, D30, D52, D81 or the spec does not settle a point
- done-when: it ends with the rows to cut against it; no file outside docs/ changes
- verify: pnpm docs:check
- depends-on: — · area: spec · machine: box · risk: normal
- milestone: M-bunyan-12
- from: D-20261225-01

### T-118 — A .bnn file's Save As, same-session re-save and Open in desktop Chrome are ruled in a design
- outcome: docs/design/P7_bnn_file_design.md rules how Save As writes the named save's .bnn bytes to a real local file through showSaveFilePicker, how a second save in the same session reuses the stored handle with no picker, how Open reads a .bnn back to the same model, what the zip-download fallback does, and how a browser check proves each in desktop Chrome, with the rows to cut against it
- implements: docs/MILESTONES.toml M-bunyan-13 goal · docs/contracts/V1.0.0_spec.md §4.3, §6, §7 · docs/design/P5_step9_D29_bnn_cache_design.md · apps/web/src/storage/documentStorage.ts (namedSaveOptions, spawnBnnZipper, requestOpen) · tools/browser-check/named-save.mjs (the check pattern)
- done-when: the design records behaviour measured at main, citing the command: what a named save of seedStoreyHouse produces today (its .bnn entries and byte length), whether those bytes read back through the existing open path give a scene equal to the saved one, and whether headless desktop Chrome under Playwright can complete showSaveFilePicker and showOpenFilePicker or needs a handle supplied another way
- done-when: it rules, with options and one recommendation each: where Save As and Open live in the UI and the command layer (D19); what the stored FileSystemFileHandle is kept in and when a re-save skips the picker; what happens after a reload (spec §7 permission reality); and when the zip-blob download and <input type=file> fallback is used
- done-when: it rules how a browser check proves, in desktop Chrome on box, a Save As to a real file, a second save with no picker, and an Open of that file giving the same model, with no console error
- done-when: every option changing a [frozen_surface] watched file is marked owner-gated, and a D- is opened where the spec or docs/decisions.md does not settle a point
- done-when: it ends with the rows to cut against it; no file outside docs/ changes
- verify: pnpm docs:check
- depends-on: — · area: spec · machine: box · risk: normal
- milestone: M-bunyan-13
- from: D-20261226-03
- requires: browser

### T-119 — A core.roof element builds a layered flat or single-slope roof whose underside sits on its Level and follows it when the Level is raised
- outcome: packages/types/src/roof.ts registers core.roof beside core.slab: slab §1's layered body from the same builder, a boundary, heightOffset, slope (degrees, 0..60, default 0), slopeDirection [dx, dy] uphill and slopeOrigin [x, y] (required when slope is not 0); its underside sits at its Level's elevation + heightOffset (design §3 b), slope 0 builds the flat body, each layer is the outline lifted onto the sloped plane and swept vertically by its thickness (§2 a, §0 M10); defaultClassification IfcRoof; exposedRefs as slab §5 a
- implements: docs/design/P5_step3_roof_design.md §1 b, §2 a, §3 b, §0 M2, M10, M11 (ruled roof-type, D-20261226-02) · docs/design/P5_step3_slab_design.md §1, §5 a · docs/contracts/V1.0.0_spec.md §5.1 (Slab / Floor row), §5.3 · docs/contracts/core_logic.md §3.2 · docs/decisions.md D30, D32 · packages/types/src/slab.ts (the pattern) and packages/types/src/index.ts
- done-when: test-first, real OCCT, red at main: a flat core.roof of a SLAB-280-style style over 0..10000 x 0..8000 on a Level at 6000 spans z 6000..6280 (structure 6000..6250, finish 6250..6280, design §0 M2 offset 280); after core.updateContainer of that Level to 6300 it spans 6300..6580; brokenRefs() is empty
- done-when: the same test: a 5-degree roof with slopeDirection [1, 0] and slopeOrigin [0, 0] has its underside at 6000 along x = 0 and rising with x, its layers' plan outline equal to the boundary, and a horizontal sectionCut through it returns a band, not the full outline (§0 M11); core.createElement refuses slope 61, and slope not 0 with no slopeOrigin
- done-when: core.slab builds byte-identically to main: every existing slab, slab-house and storey-house test is unchanged and green; the new type's classification is IfcRoof
- done-when: revert-verified: building the roof below its Level (slab §2 a's datum) turns the z-span assertion red
- done-when: no [frozen_surface] watched file changes; the goldens are re-seeded by uv run --directory tools/oracle seed-goldens ../../tests/goldens and the re-seed gate is green
- verify: pnpm verify
- depends-on: — · area: backend · machine: box · risk: normal
- milestone: M-bunyan-12
- from: D-20261226-02
- command: uv run --directory tools/oracle seed-goldens ../../tests/goldens

### T-120 — A roof-house fixture carries a flat roof on Level L02 over the storey house, drawn by a Roof Plan and the elevation, and both follow when L02 is raised
- outcome: apps/web/src/scaffold/seed.ts gains seedRoofHouse beside seedStoreyHouse: seedStoreyHouse's house plus a flat SLAB-280-style core.roof (T-119) on L02 over the walls' outline, the upper walls unchanged (topLevel L02, no offset, design §4 a), and a fifth stored view Roof Plan (plan, L02, cutHeight +140) authored by core.createView; seedStoreyHouse is byte-unchanged
- implements: docs/design/P5_step3_roof_design.md §4 a, §5 and §0 M2, M3, M5, M6, M8 (the measured counts) · docs/contracts/core_logic.md §3.2, §3.10 · docs/decisions.md D52, D81 · apps/web/src/scaffold/seed.ts seedStoreyHouse (the pattern)
- done-when: test-first, real OCCT, red at main: a test seeds seedRoofHouse and projects each stored view: Level 00 Plan, Level 01 Plan and Level 01 Slab Plan draw no roof curve (§0 M5), Section A draws the roof's 8 curves (§0 M6), and Roof Plan draws the roof outline alone, 4 curves (§0 M8)
- done-when: the same test runs core.updateContainer {id: 'L02', elevation: 6300}: the roof spans 6300..6580, the L01 walls 3000..6300 so their tops meet its underside before and after (§0 M2, M3), Roof Plan's plane follows to 6440 and still draws 4 curves, Section A's roof curves rise 300, brokenRefs() is empty, and no view is re-authored
- done-when: revert-verified: binding the L01 walls' top by height instead of topLevel L02 turns the meet-after-raise assertion red
- done-when: seedStoreyHouse and every other seed and tools/browser-check script are byte-unchanged; no [frozen_surface] watched file and no [reseed] source changes
- verify: pnpm verify
- depends-on: T-119 · area: backend · machine: box · risk: normal
- milestone: M-bunyan-12
- from: D-20261226-02

### T-121 — A small practice's house gets its roof in desktop Chrome, the Roof Plan and the elevation redrawn when Level L02 is raised
- outcome: apps/web/src/scaffold/fixtures.ts registers 'roof-house' (seedRoofHouse, T-120), and a new tools/browser-check/roof-house.mjs boots apps/web with ?fixture=roof-house in desktop Chrome and proves the Roof Plan draws the roof, the elevation draws the roof over both storeys, the level plans draw none of it, and the Roof Plan and elevation redraw after an agent raises L02, with no console error
- implements: docs/MILESTONES.toml M-bunyan-12 goal · docs/design/P5_step3_roof_design.md §5 · docs/contracts/V1.0.0_spec.md §5.2 · apps/web/src/scaffold/fixtures.ts (the ?fixture= registry) and seed.ts seedRoofHouse · tools/browser-check/storey-house.mjs (the check pattern)
- done-when: ?fixture=roof-house boots seedRoofHouse and every other ?fixture= name boots exactly as at main
- done-when: node tools/browser-check/roof-house.mjs --playwright <absolute playwright-core entry> --browser <chrome> picks Roof Plan and asserts it carries the roof's data-element-id and no wall's; Level 00 Plan and Level 01 Plan carry no roof data-element-id; the elevation panel carries the roof's and walls of both storeys
- done-when: through window.bunyan.execute it runs core.updateContainer {id: 'L02', elevation: 6300}: the elevation paths change, Roof Plan still carries the roof's data-element-id alone, with no page reload and no view re-authored
- done-when: no console error or pageerror; the check exits 0 in 3 of 3 unmodified runs on box, and its JSON reports are in the PR body
- done-when: a defect the check exposes is fixed in apps/web/src with a vitest test that fails first; no [frozen_surface] watched file changes
- verify: pnpm verify && node tools/browser-check/roof-house.mjs --playwright /home/brahim/projects/Bunyan/node_modules/.t065-pw/node_modules/playwright-core/index.mjs --browser /home/brahim/.cache/ms-playwright/chromium-1223/chrome-linux/chrome
- depends-on: T-120 · area: frontend · machine: box · risk: normal
- milestone: M-bunyan-12
- from: D-20261226-02
- requires: browser

### T-122 — A sketched GenericSolid, extruded or revolved from a closed sketch on a Level, is ruled in a design
- outcome: docs/design/P7_generic_solid_design.md rules how a closed sketch of lines and arcs drawn on a Level is validated (refused when open or self-intersecting), extruded or revolved into a GenericSolid element, shown in the live plan and elevation cuts, and proved in desktop Chrome by a browser check, with the rows to cut against it
- implements: docs/MILESTONES.toml M-bunyan-14 goal · docs/contracts/V1.0.0_spec.md §5.1 (GenericSolid row), §5.2 (2D sketching, Extrude) · docs/decisions.md D26, D27, D50 · docs/design/P5_step0d_design.md · packages/document/src/sketch.ts and packages/sketch-solver/src · packages/types/src/slab.ts (the type pattern) · tools/browser-check/roof-house.mjs (the check pattern)
- done-when: the design records behaviour measured at main, citing the command: which sketch primitives, validation and sketch-constraint verbs exist today, whether any registered type builds a solid from a sketch param, and what the kernel's extrude and revolve return for a closed line-and-arc profile through the real OCCT kernel
- done-when: it rules, with options and one recommendation each: the element type and its params (where the sketch, its Level and the extrude depth or revolve axis live); how a sketch is refused when open or self-intersecting and by which layer; how an arc is represented so D26's segment naming holds; and the GenericSolid's classification and parts
- done-when: it rules how a browser check proves, in desktop Chrome on box, an extruded and a revolved GenericSolid drawn in the live plan and elevation, an open sketch refused, and no console error
- done-when: every option changing a [frozen_surface] watched file is marked owner-gated, and a D- is opened where the spec or docs/decisions.md does not settle a point
- done-when: it ends with the rows to cut against it; no file outside docs/ changes
- verify: pnpm docs:check
- depends-on: — · area: spec · machine: box · risk: normal
- milestone: M-bunyan-14
- from: D-20261229-02

### T-123 — Save, Save As and Open of a .bnn file run in the app through stored file handles, with the download fallback
- outcome: apps/web/src/storage gains saveToFile and openFromFile and a handles object store (DB_VERSION 2, keyed by docKey), and the FilesPanel in App.tsx gains Save, Save As… and Open…, as P7_bnn_file_design.md §1, §3 b and §4 rule
- implements: docs/MILESTONES.toml M-bunyan-13 goal · docs/design/P7_bnn_file_design.md §1, §3 b, §4 · docs/contracts/V1.0.0_spec.md §7 · apps/web/src/storage/documentStorage.ts, indexeddb.ts and apps/web/src/App.tsx (FilesPanel, deleteDoc)
- done-when: test-first node tests over fake handles, red at main: across Save As then Save the save picker is called once and both writes carry saveDocument's bytes; queryPermission prompt leads to requestPermission with no picker; denied, no handle or NotFoundError falls back to Save As; a user AbortError does nothing, with no banner and no fallback
- done-when: Open refuses a hostile file through loadBnn before anything is stored, shows a banner and stores nothing; an accepted file is written under docKey(name) with its handle, then requestOpen(key)
- done-when: with showSaveFilePicker absent, or a picker throwing SecurityError or NotAllowedError, Save As downloads the same bytes through an <a download> and Open reads a hidden <input type=file accept=.bnn>; deleteDoc removes the handle with the bytes
- done-when: a bunyan database at DB_VERSION 1 opens at 2 with its documents kept; no [frozen_surface] watched file changes
- verify: pnpm verify
- depends-on: — · area: frontend · machine: box · risk: normal
- milestone: M-bunyan-13
- from: D-20261229-01

### T-124 — An agent saves and opens a .bnn without the pickers through window.bunyan.toBnn and openBnn
- outcome: window.bunyan gains toBnn(): Promise<Uint8Array>, the bytes saveDocument produces for the current document, and openBnn(bytes), §1's Open row from the loadBnn check onward, as P7_bnn_file_design.md §2 surface (D-20261229-01) rules; no Command is registered
- implements: docs/MILESTONES.toml M-bunyan-13 goal · docs/design/P7_bnn_file_design.md §1 (Open row), §2 surface · docs/decisions.md D19 · apps/web/src/bootstrap.ts and apps/web/src/storage/documentStorage.ts
- done-when: test-first, red at main: toBnn() of seedStoreyHouse equals the bytes saveDocument writes for it, and saving the same document twice gives identical bytes
- done-when: openBnn of toBnn()'s bytes stores them under docKey and calls requestOpen; openBnn of a hostile archive rejects with loadBnn's refusal and stores nothing
- done-when: no command is added to the @bunyan/document registry and no [frozen_surface] watched file changes
- verify: pnpm verify
- depends-on: — · area: frontend · machine: box · risk: normal
- milestone: M-bunyan-13
- from: D-20261229-01

### T-125 — A browser check proves Save As, a picker-free re-save and Open of a .bnn file in desktop Chrome
- outcome: a new tools/browser-check/bnn-file.mjs boots apps/web with ?fixture=storey-house in desktop Chrome and runs P7_bnn_file_design.md §5 steps 1-5: stubbed OPFS pickers for Save As, re-save and Open, and the download and file-input fallback through a real file on disk
- implements: docs/MILESTONES.toml M-bunyan-13 goal · docs/design/P7_bnn_file_design.md §5 (option a plus the fallback leg) · tools/browser-check/named-save.mjs (the check pattern)
- done-when: node tools/browser-check/bnn-file.mjs --playwright <absolute playwright-core entry> --browser <chrome>: Save As calls the stubbed save picker once and the OPFS file's bytes equal window.bunyan.toBnn()'s; after core.setParams on a wall a Save leaves the picker at 1 call and the file's bytes equal the new toBnn()
- done-when: Open through the stubbed open picker reloads to a window.bunyan scene equal to the saved one with every element valid
- done-when: with showSaveFilePicker deleted, Save As fires a download saved to a real disk file whose bytes equal toBnn()'s, and Open of that path through filechooser.setFiles reaches the same model
- done-when: no console error or pageerror; the check exits 0 in 3 of 3 unmodified runs on box, and its JSON reports are in the PR body; a defect it exposes is fixed in apps/web/src with a vitest test that fails first
- verify: pnpm verify && node tools/browser-check/bnn-file.mjs --playwright /home/brahim/projects/Bunyan/node_modules/.t065-pw/node_modules/playwright-core/index.mjs --browser /home/brahim/.cache/ms-playwright/chromium-1223/chrome-linux/chrome
- depends-on: T-123, T-124 · area: frontend · machine: box · risk: normal
- milestone: M-bunyan-13
- requires: browser

### T-126 — The owner's Chrome saves, re-saves and opens a .bnn through the real system dialog
- outcome: one attended run on the pc confirms what the box check stubs: Chrome's own save and open dialogs write and read a real .bnn file, a second Save shows no dialog, and after a reload Resume saving writes through the kept handle, as P7_bnn_file_design.md §5 rules
- implements: docs/MILESTONES.toml M-bunyan-13 goal · docs/design/P7_bnn_file_design.md §3 (after a reload), §5 (the attended check) · docs/contracts/V1.0.0_spec.md §7
- done-when: in desktop Chrome on the pc, Save As shows the system dialog and writes a .bnn file to disk; an edit then Save writes that file again with no dialog
- done-when: Open of that file through the system dialog gives the same model; after a reload the panel offers Resume saving and one click saves with no picker
- done-when: the PR body records the Chrome version, the file's path and byte length after each save, and queryPermission's value after the reload
- verify: a browser run on the pc
- depends-on: T-125 · area: frontend · machine: pc · risk: normal
- note: steward 2026-12-29 (B-20261229-03): routes owner, gated by machine: pc and session: 10; requires: browser would route it box, whose headless Chromium cannot run the real system dialogs this row exists to check
- milestone: M-bunyan-13
- session: 10

### T-127 — A section cut through a full revolve's seam attributes every curve, so its elevation draws the whole solid
- outcome: sectionCut of a 360-degree revolve on a plane containing its seam returns every cut curve with its sub-shape ref, so projectView keeps them all and the elevation draws the whole solid, as off-seam cuts already do
- implements: disc:18 · docs/contracts/V1.0.0_spec.md §5.2 (section-cut-based 2D views) · docs/decisions.md D26, D27 · packages/kernel-occt/src (sectionCut's curve attribution) · packages/document/src/document.ts projectView (lines 1297-1302)
- done-when: test-first, real OCCT, red at main: a full revolve about z cut with normal [0,1,0] through y=0 returns 5 of 5 curves with a ref, and projectView of that cut keeps all 5
- done-when: every off-seam cut and every existing sectionCut, plan-view and elevation test is unchanged and green; revert-verified: removing the fix turns the 5-of-5 assertion red
- done-when: no [frozen_surface] watched file changes; goldens the fix touches are re-seeded by uv run --directory tools/oracle seed-goldens ../../tests/goldens and the re-seed gate is green
- verify: pnpm verify
- depends-on: — · area: backend · machine: box · risk: **high**
- milestone: M-bunyan-14
- from: disc:18
- command: uv run --directory tools/oracle seed-goldens ../../tests/goldens

### T-128 — A column or beam carries a fillet or chamfer on an edge named by its SubShapeRef, kept through a resize and refused when too large
- outcome: core.linearMember's parameterSchema gains an optional edgeTreatments param, an array of {edge: subShapeRef, op: fillet|chamfer, size: mm}, which buildGeometry applies in order to the member's body through the kernel's fillet and chamfer ops; core.setParams sets it, so it is an agent verb with no new command
- implements: docs/MILESTONES.toml M-bunyan-15 goal · docs/contracts/V1.0.0_spec.md §5.2 (fillet/chamfer edge, persisted via SubShapeRef), §4.5, §6.4 · docs/decisions.md D24 · packages/types/src/linearmember.ts buildGeometry (lines 116-177) · packages/document/src/types.ts (lines 128-150, the two-op discard rule)
- done-when: test-first, real OCCT, red at main: core.setParams adding a fillet of 20 mm on a named edge of a rectangular column rebuilds it valid with more faces than before, and the same with a 20 mm chamfer on a beam
- done-when: after core.setParams changes the column's height and section size, the treatment's stored edge token is unchanged and still resolves, and the rebuilt body is still filleted on that edge
- done-when: a fillet larger than the edge allows rejects the setParams with failure FILLET_RADIUS_TOO_LARGE, the document keeps its last good state and undo history, and no kernel handle leaks (the discard rule's test pattern)
- done-when: projectView of the plan and the elevation of a filleted column returns its cut curves with refs, the fillet's arc among them; no [frozen_surface] watched file changes
- verify: pnpm verify
- depends-on: — · area: backend · machine: box · risk: normal
- milestone: M-bunyan-15
- from: D-20261230-01

### T-129 — A slab carries a fillet or chamfer on an edge named by its SubShapeRef, kept through a resize and refused when too large
- outcome: core.slab's parameterSchema gains the same optional edgeTreatments param as core.linearMember, applied to the layer part that owns the named edge; an edit that moves the slab's boundary keeps each treatment on the same physical edge or refuses with a named failure, never silently re-targets it
- implements: docs/MILESTONES.toml M-bunyan-15 goal · docs/contracts/V1.0.0_spec.md §5.2 (fillet/chamfer edge, persisted via SubShapeRef), §4.5, §6.4 · docs/design/P5_step3_slab_design.md · packages/types/src/slab.ts buildLayers (lines 79-113; lateral.k naming at 97-98)
- done-when: test-first, real OCCT, red at main: core.setParams adding a 20 mm chamfer on a named top edge of a slab rebuilds the owning layer valid with more faces than before, the other layers unchanged
- done-when: moving one boundary vertex keeps the stored token resolving to the same physical edge; inserting a boundary vertex before that edge either keeps the treatment on that edge or rejects the edit with a named failure, and a test asserts which
- done-when: a chamfer larger than the edge allows rejects the setParams with failure FILLET_RADIUS_TOO_LARGE and the document keeps its last good state; no [frozen_surface] watched file changes
- verify: pnpm verify
- depends-on: T-128 · area: backend · machine: box · risk: normal
- milestone: M-bunyan-15
- from: D-20261230-01

### T-130 — In desktop Chrome a user picks an element edge and rounds or chamfers it, seen in the plan and elevation
- outcome: apps/web gains edge picking on the mesh's per-edge refs and a Fillet / Chamfer action with a size that calls core.setParams with edgeTreatments; a new tools/browser-check/edge-treatment.mjs proves it on ?fixture=frame-house in desktop Chrome
- implements: docs/MILESTONES.toml M-bunyan-15 goal · docs/contracts/V1.0.0_spec.md §5.2 · packages/protocol/src/mesh.ts (edge refs, lines 25-41) · apps/web/src/render/pick.ts, apps/web/src/Viewport.ts (lines 291-299) · tools/browser-check/frame-house.mjs (the check pattern)
- done-when: test-first, vitest red at main: the pick returns an edgeRef for a ray hitting a mesh edge within its tolerance, and the action dispatches core.setParams with that ref, the op and the size
- done-when: node tools/browser-check/edge-treatment.mjs --playwright <absolute playwright-core entry> --browser <chrome>: picking a column edge and applying a 50 mm fillet changes that column's plan and elevation paths (data-element-id); resizing the column keeps them rounded; a 5000 mm fillet shows the refusal and leaves the scene equal to before
- done-when: no console error or pageerror; the check exits 0 in 3 of 3 unmodified runs on box and its JSON reports are in the PR body; no [frozen_surface] watched file changes
- verify: pnpm verify && node tools/browser-check/edge-treatment.mjs --playwright /home/brahim/projects/Bunyan/node_modules/.t065-pw/node_modules/playwright-core/index.mjs --browser /home/brahim/.cache/ms-playwright/chromium-1223/chrome-linux/chrome
- depends-on: T-128, T-129 · area: frontend · machine: box · risk: normal
- milestone: M-bunyan-15
- from: D-20261230-01
- requires: browser

## Discovered

_(unplanned findings; never claimed in the same turn that found them, per `AGENTS.md §3`. Each line: the
finding, the fix shape where one is known, and its disposition.)_

**A finding becomes a task through a mechanism, not by hand** (R12): the steward runs
`$DIWAN/scripts/backlog.py add --after T-nnn …`, which allocates the id and refuses a row missing any
READY field, then deletes the finding. The provenance travels in `implements:`, as the rows below already do.

- **2026-10-12 — the freeze baseline cannot name the turn that authorised it** (T-033). `recordedAbstracts`
  resolves only `### ` headings (`scripts/docs-state.mjs` `NEW_HEADING`), but `docs/PHASE_LOG.md` entries
  are `## ` (diwan's shape), so `pnpm state --rebaseline` stamps §7's newest abstract
  (`STEWARD-x001 — 2026-09-04`) instead. Fix shape: accept `## ` in `recordedAbstracts`, key the rebaseline
  on it. Recorded, not claimed.
- **2026-10-20 — `pnpm state` reports a skipped test as FAILING** (T-050). §8 read "979/980 passing — 1
  FAILING" on a run whose `.vitest-summary.json` has `numFailedTests: 0`, `numPendingTests: 1`
  (`scripts/state.mjs:114` is `total - passed`). Fix shape: count `numFailedTests`. Recorded, not claimed.

- **2026-10-11 — a `requires: browser` row's check can need more than a browser** (PR #66). T-010's
  `tools/browser-check/two-doors.mjs` imports `playwright-core`, which is not a Bunyan dependency; both
  turns borrowed `Chantier_Manager`'s copy. `browser` probes green on a Chromium binary alone. Fix shape:
  a root devDependency, or a need. Recorded, not claimed.
- **2026-10-08 — a deferred element's broken `hostRef` surfaces only once it is built** (T-006). The
  keep-live set keeps an unregistered Type and a missing host live, both decidable from the recipe; a
  `hostRef` naming a face the host no longer has is measured by the build, so an out-of-view one is
  absent from the Problems panel until the camera reaches it (domain rule 3). Recorded, not claimed.
- **2026-10-08 — T-006 makes D-20261007-11 (Q23) reachable from the app.** An opened file now boots
  with only the keep-live set built, so `agent.query({discipline})` drops deferred elements in the
  shipped app, not only in a test. Recorded for the owner's answer; not claimed.
- **2026-10-06 — `tools/kernel-build/README.md` step 3 still links at `--memory=2g`** after T-027 set
  `docs/CURRENT_STATE-reference.md §6` to the measured 1 GB; the same unmeasured 2g caps `probe.sh` and
  README's probe/configure/compile steps, whose own footprints nobody has measured. Recorded, not claimed.
- **2026-09-04 — a GitHub Actions job's `runner_name` reads `""` even after it completes successfully**,
  so it is not evidence that nothing picked the job up. PR #47's run 33877624825 sat `queued` 55.6 min
  while the runner reported `online busy=false`; two readers diagnosed a wedged listener. It was queue
  latency. A null read as a negative (§1c-7). **The only sound liveness check is whether a job eventually
  starts.** Recorded, not claimed.
- **2026-09-04 — `REVIEW.md`'s "GitHub itself refuses the Entry 74 self-merge" is false, and
  `.github/workflows/ci.yml:91` names a test that does not exist.** GitHub refuses an approval from the
  PR's own author, not the _merge_, which is what Entry 74 did; what refuses it here is
  `agent-start.mjs`'s `identityGate` (T-013). ci.yml's comment describes `tests/prompt-sync.test.ts`,
  which no longer exists, so `HEAD_REF` is set for a gate that no longer runs. `diwan` ADR-0001 §8 names
  the `REVIEW.md` correction as Bunyan's; not part of `X-001`. Recorded, not claimed.
- **2026-08-30 — the re-seed gate's `Re-seed-unchanged:` trailer has no effect when zero goldens were
  touched.** A comment-only header on a `GEOMETRY_PATHS` file trips `check-reseed.mjs`'s FIRST branch
  (`touchedGoldens.length === 0` ⇒ exit 1, no trailer read); the trailer is consulted only in the SECOND.
  A genuinely no-op change to a watched path has no sanctioned way to pass short of running the seeder.
  Worked around for D90 by excluding the 14 affected files. Fix shape: a third branch — or the design may
  be intentional. Found by `khalihlna` on PR #44. Recorded, not claimed.
- **2026-08-22 — `ModelElement.hasParts` cannot be read without `state`, and nothing enforces that.** A
  `stale` element carries `hasParts: false` for the same reason a pure void does, so the field alone
  cannot separate _nothing to measure_ from _not measured yet_. Unreachable today because all five
  consumers test `state !== 'valid'` first — a convention, which §1c-8 calls a dirty rule that has not
  happened yet. Fix shape: make the field tri-state, or gate it in the enumeration's own test. Recorded,
  not claimed.
- **2026-08-22 — FORCE is whole-model where only the composite parents need it.** The only population the
  enumeration loses is a deferred parent's D59 children, so a schedule filtered to `core.wall` could
  build only the Types declaring `buildChildren`. Pure optimisation, no correctness content, unmeasured
  at the 10 000-element target. Recorded, not claimed.
- **2026-08-21 — `docs/CURRENT_STATE.md §6`'s relink recipe caps memory at `--memory=2g`, and the link
  fits in 1 GB** — 78 s, exit 0, output byte-identical to the committed pair under a hard 1 GB cgroup cap
  with swap off. The overstatement cost step 1 of the same PR its relink, recorded as an `unverified
here:`. **⇒ T-027.**
- **2026-08-21 — the shipped kernel glue now has a patch step, so relinking means running `link.sh`.**
  T-022 added `tools/kernel-build/postlink.mjs`; `em++` invoked by hand emits unpatched glue and
  reintroduces the growable-memory decode. §6's recipe already runs `link.sh`. Recorded, not claimed.
- **2026-08-21 — `frozen-surface.mjs`'s legacy half documents a skip that can no longer happen.** T-024
  pointed `abstracts` at `recordedAbstracts`, so the legacy set never empties (13 legacy headings in the
  record against 0 in §7), making the `:315` bound always live and `:252`'s "SKIPS once it rotates" false.
  Two edges follow: `:327` reports a disagreement as "in §7" for an entry resolved outside it, and
  `newestLegacy` is 88 while entries 89 and 90 carry no `### N |` heading. Unreachable through the
  writer. Recorded, not claimed.
- **2026-08-21 — `docs-budget.test.ts`'s collision gate asserts a tautology in its second half.** `key`
  _is_ `<id> — <date> — <seat>`, so grouping by it partitions by exactly those three fields and the three
  `size === 1` checks cannot fail; they would bite only on a legacy collision, of which there are 0. The
  half that measures, `collisions.length > 0`, is sound. Recorded, not claimed.
- **2026-08-21 — every count and line number written into `## Discovered` prose rots, and one row's has
  twice.** The uniqueness row's collision count moved 5 → 6 of 51 across 56 → 58 headings, and its line
  numbers for the T-015 duplicate moved twice. The code is immune because the tests measure; the prose is
  not. **⇒ Cite a heading, never a line number, and date any count.**
- **2026-08-21 — `frozen-surface.d.mts:44`'s "never the §7 parse alone" is overstated.**
  `state-risk-e2e.test.ts` passes the §7 parse alone, legitimately, on fixtures carrying no
  `docs/PHASE_LOG.md` where `recordedAbstracts` throws by design. A doc line, not a defect.
- **2026-08-19 — an abstract's stable key `<id> — <date> — <seat>` is not unique, and §7 is not the scope
  that decides.** Measured over §7 **plus `docs/PHASE_LOG.md`** — the population invariant 10 makes
  permanent. The generator is **any two turns by one seat on one task on one day**, with two live routes:
  D88's two review steps, and `--continue` returning a defect to its builder. T-024's fix does not depend
  on uniqueness: the date is in the key, so a reference resolves to a turn-PAIR carrying one date, which
  is the half `baselineEntryIssues` reads. **No uniqueness gate:** at §7 scope it would be green on most
  days and red on a _correct_ turn. Fix shape, if ever worth one: a step marker in the heading, which is
  a §7 schema change. Recorded, not claimed.
- **2026-08-19 — `docs/PHASE_LOG.md` §E holds `T-015 — review: the fix holds… — 2026-08-16 — seat:
hmdnah` TWICE** — same heading, same `FULL:` path, bodies differing only in the `REVIEW:` wording: a
  rotation that copied instead of moving, across two compactions. Invariant 10 makes the archive
  append-only, so it is not `zayd`'s to edit. It is the one colliding key in the record that is **not** a
  turn-pair, and it is why the collision gate asserts one task/seat/day rather than distinct headlines.
- **2026-08-19 — `reserved-classes.mjs` classes ANY diff to `tests/frozen-surface.snapshot.json` as
  `freeze`, including a metadata-only one.** T-024's own PR moved `_baselinedAtEntry` and 0 of 214
  declarations, so `state.mjs` returned `RISK: additive` while CI labelled it `needs-operator/freeze`.
  Third occurrence of the same cry-wolf shape, and the one the `_README` policy makes load-bearing after
  the freeze. Fix shape: class `freeze` on a `surface` diff and report an audit-field-only edit as a
  separate, non-gating class. Recorded, not claimed.
- **2026-08-17 — the pc's system Chrome (151) cannot boot the OCCT kernel** — `Failed to execute 'decode'
on 'TextDecoder': The provided ArrayBuffer value must not be resizable`, from `kernel-occt`'s boot
  path, pre-existing on unmodified `main`. A/B: 145 and 148 boot, 151 does not ⇒ the window is Chrome
  149–151. ⚠ **Worked around, not fixed**: `BUNYAN_BROWSER_CMD` is a persistent Windows user env var
  pinned to cached Chromium 148. The real fix is **T-022**, confirmed by **T-023**.
- **2026-08-17 — the orchestrator loop and its subagents contend for one working tree.** The loop's step
  2 runs `git checkout main` every cycle while a spawned subagent holds the same checkout on its task
  branch. Git refuses cleanly and it self-resolves, so it is an isolation/wording question (a worktree
  per subagent, or "skip step 2 while a subagent holds the tree"). ⚠ Step 2 currently calls a failed pull
  a stop-and-report, which would report a healthy state as a fault.
- **2026-08-17 — T-017's review left two `OWES: brahim` follow-ups**, recorded here so they outlive §7's
  rotation: `docs-state.mjs`'s "SYNTHETIC SORT KEYS" comment cites a gate that holds only to day
  granularity without saying so, and `frozen-surface.mjs:269` resolves `_baselinedAtEntry` through `.n`.
<n>` flag, or order candidates by review-pipeline position rather than `gh pr list` order.
- **2026-08-17 — ⚠⚠ `pnpm state` does not measure the suite; it reads `.vitest-summary.json`**, which is
  untracked, branch-agnostic and written by whichever `pnpm test` ran last anywhere in the worktree. §8's
  suite line therefore reports the last branch tested, as green. Measured: the same commit reads `915
green · 96 files` committed and `907 · 95` on an uncommitted regen, the latter being the **T-016**
  branch's suite left in the file. **This defeats `agent-start.mjs`'s measured-vs-claimed refusal** —
  both numbers come from the same stale file, so they agree while being wrong. Fix shape: refuse a
  summary whose mtime predates the newest source file, or record the commit the run measured. Recorded,
  not claimed.
- **2026-08-15 — `state.mjs --rebaseline` crashes when `tests/` does not exist** (`writeFileSync` with no
  `mkdir`). Only reachable from a bare fixture, so recorded rather than fixed.
- 2026-11-18 disc:1 closed PR #133 tests/docs-budget.test.ts:154 — pnpm verify on box main is red while CI is green: the docs-budget body check reads the gitignored, untracked handoff/zayd/2026-11-18-T-067-carried-by-name.md left by zayd's T-067 turn, so a local QUIET verify fails on a file git does not hold (harm: none, by brahim)
- 2026-11-18 disc:2 closed PR #133 tests/docs-budget.test.ts:155 — local pnpm verify is red on clean main: docs-budget's body check reads the gitignored, untracked handoff/zayd/2026-11-18-T-067-carried-by-name.md that a T-067 zayd turn left in the box checkout (cycle_end.py --seat brahim, verify at 2026-11-18T18:08:43Z, 1 failed of 1087), so every local verify on this box fails until that file is indexed or removed (harm: none, by brahim)
- 2026-11-20 disc:3 closed PR #133 tests/docs-budget.test.ts:37 — docs truth: tests/docs-budget.test.ts's body check walks the working tree, not git: entryBodies(ROOT) lists the gitignored handoff/zayd/2026-11-18-T-067-carried-by-name.md left on the box from T-067's turn, so pnpm verify on a clean main is red on this box (1 failed, 1082 passed, run by cycle_end.py at 2026-11-20T00:10Z) while main CI is green (run 44228748505); a builder's local gate on this box fails the same way until the body is indexed, committed or removed (harm: none, by brahim)
- 2026-11-22 disc:4 closed PR #147 tests/bnn-aggregate-ratio-t048.test.ts:96 — two T-048 tests exceed vitest's 30 s timeout under box load (32026 ms, 35410 ms; load avg 7.7) in pnpm verify at 4d17b64, which CI passes at the same sha (gh run list --branch main): a box-only red on any turn's verify gate (harm: none, by brahim)
- 2026-11-25 disc:5 closed PR #147 tests/bnn-aggregate-ratio-t048.test.ts — two cases hit the 30 s vitest timeout in a full pnpm verify on box during zayd's T-073 turn (2026-11-25) and passed run alone (pnpm vitest run on the file, 42 s); a load-dependent timeout can redden verify on an unrelated PR (harm: none, by brahim)
- 2026-11-26 disc:6 parked docs/contracts/V1.0.0_spec.md:816 — V1.0.0_spec.md:816's version table puts the schedule view in v1.0.x, against D58 (spec :366, decisions.md:66), which ships one schedule in v1.0.0 (harm: none, by hmdnah)
- 2026-11-26 disc:7 parked docs/design/P5_step6C_plan_section_design.md — the commit that last changed this file, 63f3326 (hmdnah's fix on PR #138), has author narutousomaki741 but committer Davidian-Abdo (git log -1 --format='%an %cn' 63f3326): a reviewer subagent spawned by the brahim loop commits with the loop's committer identity; the cause is outside this repo, likely the identity diwan's deploy/launch-loop.sh exports (harm: none, by brahim)
- 2026-11-28 disc:8 row T-078 tests/bnn-aggregate-ratio-t048.test.ts:90 — T-048's tests take 24-25 s each against vitest's 30000 ms default, so three of four full pnpm verify runs on box on 2026-11-28 failed one of them at 30276 ms or 30960 ms (Test timed out in 30000ms), which turns agent_finish red on any turn; the file alone passes in 40.21 s (pnpm vitest run tests/bnn-aggregate-ratio-t048.test.ts) (harm: none, by hmdnah)
- 2026-11-28 disc:9 parked .github/workflows/ci.yml:144 — reserved-class scan over-labels a PR whose branch is behind main: it diffs pull_request.base.sha (the stale merge-base) ...HEAD where HEAD is the merge commit, so main's own watched-file changes since the fork count as the PR's (PR #146 run 46111412352: base 5448c12, flagged T-076's ElevationView) (harm: none, by hmdnah)
- 2026-12-05 disc:10 parked packages/document/src/schedule.ts:501 — a schedule's count cell is the whole selection's row count on every row even under groupBy (cellFor gets rows.length at :501, groupRows reuses the cells), while documentation.ts:183 says it counts the (grouped) selection; tests/documentation-anchoring.test.ts:190 covers only the ungrouped case; no UI path groups a schedule yet (harm: none, by brahim)
- 2026-12-19 disc:11 parked packages/document/src/scene.ts:452 — gridPointOf places a grid-hosted element from axis+offset even when the Grid carries geometry, which entities.ts:265-267 calls a bug; no command authors a geometry grid today, so only a loaded file reaches it (harm: none, by zayd)
- 2026-12-21 disc:12 open packages/document/src/scene.ts:330 — core.deleteMaterial is not guarded for a material named in a style's params.materialId (core.linearMember) or an element's params.materialId (core.curtainwall): stylesUsingMaterial reads only style.layers, so deleting it succeeds silently and the part's mass goes absent (measured by a temp vitest probe in the T-101 review: deleteMaterial 'steel' -> ok, quantities mass undefined) (harm: user, by hmdnah)
- 2026-12-23 disc:13 row T-110 packages/document/src/commands.ts — An acknowledged core.deleteGrid of one of a column's two grids leaves the other binding, so gridPointOf places the column at [0, y] (or [x, 0]), not its authored at: probe gave [0,10000] for a member on A/1 after deleting A. T-106 drops a beam's broken end binding whole; whole-element bindings are not. (harm: user, by zayd)
- 2026-12-23 disc:14 row T-111 packages/document/src/commands.ts:2287 — Deleting a grid with retargetMap repoints a beam end's or hosted column's grid binding without re-running requireMemberGrids: retargetMap {1:'A'} on grid 1 leaves a beam end bound to two y grids (hmdnah review of PR #187, T-106) (harm: user, by brahim)
- 2026-12-24 disc:15 row T-112 packages/document/src/commands.ts:2259 — core.updateConstraint repoints a grid constraint's target without re-running requireMemberGrids, so repointing a beam end's or hosted column's x binding onto a y grid leaves it on two grids of one axis; core.updateGrid changing a bound grid's axis does the same (hmdnah review of PR #191, T-111) (harm: user, by hmdnah)
- 2026-12-24 disc:16 row T-113 packages/document/src/commands.ts:1783 — core.deleteConstraint removes one of a hosted column's (or a beam end's) two grid bindings without re-running requireMemberGrids, leaving a single-axis binding that gridPointOf/gridPointsOf place with the missing coordinate silently at 0 (hmdnah review of PR #192, T-112) (harm: user, by hmdnah)
- 2026-12-25 disc:17 parked docs/design/P5_step3_upper_storey_design.md — docs truth: §3 calls the storey fixture a new seed beside seedSlabHouse, but T-109 (01ff5ba) had already shipped seedStoreyHouse (10 x 8 m, D1, D2, W1); §0 Fixture S is a throwaway measurement house, not that seed. The rows were re-cut against main (B-20261225-01) (harm: none, by brahim)
- 2026-12-29 disc:18 row T-127 packages/protocol/src/ops.ts:669 — sectionCut of a full 360 revolve on a plane containing its seam (axis z, cut normal [0,1,0] through y=0) returns 2 of 5 cut curves with no ref; projectView drops ref-less curves (document.ts:1297-1302), so that elevation draws half the solid. Off-seam cuts attribute all. Measured T-122 probe. (harm: user, by zayd)
- 2026-12-29 disc:19 parked .prettierignore — handoff/ is excluded from git only by .git/info/exclude, which prettier does not read, so any local handoff not prettier-clean turns pnpm verify red in the primary checkout and refuses every finish (B-20261229-04/-05); add handoff/ to .prettierignore (harm: none, by brahim)
- 2027-01-02 disc:20 parked packages/types/src/linearmember.ts — edge treatments name their nodes by position (<part>~edge.<i>), so removing an earlier treatment renames the faces later ones created; nothing refers to them yet (hmdnah, PR #209 review) (harm: none, by brahim)
