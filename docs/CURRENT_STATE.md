# Bunyan — `docs/CURRENT_STATE.md`

Where the build is now: phase, capabilities, gaps, what is next. Read in full every session.
Bunyan is a browser-native parametric BIM/CAD authoring platform on an exact B-Rep kernel (OCCT in
WebAssembly); its invariants and owner-gated classes are `docs/INVARIANTS.md`.

| If you need… | Go to |
| --- | --- |
| claims, rows, blockers, the owner's open questions | `python3 $DIWAN/scripts/state.py show` (the `diwan-state` branch) |
| the turn protocol, and how to review a PR | `$DIWAN/AGENTS.md` · `$DIWAN/docs/REVIEW-PROMPT.md` |
| who may claim what | `docs/seats/README.md` |
| the full text of a ruling | `docs/decisions.md` |
| what the domain means · how it is built · what ships first · the phases and the freeze gate | `docs/contracts/core_logic.md` · `architecture.md` · `V1.0.0_spec.md` · `v1.0.0_imp_plan.md` |
| milestones and releases | `docs/MILESTONES.toml` |
| the GitHub-side controls (labels, credentials, runner) | `docs/RUNBOOK.md` |
| traps, scale numbers, environment and box discipline | `docs/CURRENT_STATE-reference.md` — reference tier; open on lookup only |
| older history | `docs/README.md` `## Archived` |

## Phase

Pre-freeze v1.0.0 build. The kernel protocol is frozen (v1); the document contracts freeze at P5 step 6,
the owner's act (release R-bunyan-01). Until then `tests/freeze-boundary.test.ts` holds the frozen surface
and every change to it is owner-merged. The active milestone is M-bunyan-07 (floor slabs).

## What works

- The OCCT kernel in WASM behind a transport-agnostic `KernelHost`, with persistent sub-shape naming (D1).
- A protocol-conformant mock kernel that emits refs byte-identical to the real one.
- The parametric document: `scene.json`, the Command layer, staged all-or-nothing rebuild, undo and the dependency graph.
- Walls with auto-joins, openings that cut every layer, curtain walls, and move/rotate/copy through motion tags.
- `.bnn` save and open: byte-identical output, hostile-archive caps, and the D29 geometry cache carried and verified.
- Named saves zip, sign and key the geometry cache in workers, holding the main thread under the 200 ms bar.
- Plan and elevation views as real section cuts in float64; the web app draws the plan and re-projects it on edit.
- Door and window schedules counted live off the model and redrawn on change, proved in desktop Chrome.
- `pnpm verify`: typecheck, lint, format, the full suite on real OCCT, the re-seed gate and the docs gates.

## What is broken or absent

- No floor slab type yet: M-bunyan-07 is ruled (`docs/design/P5_step3_slab_design.md`, slab shown by its own plan cut) and unbuilt.
- The kernel booting on the pc's system Chrome is unconfirmed; it waits for the owner's pc session.
- The web app draws no elevation panel and has no view picker.
- Named rooms (M-bunyan-08): no Space with a name, number and live floor area.
- No IFC import, service worker/PWA, WebGPU or File System Access adapter.

## What is next

- M-bunyan-07: the slab type, its fixture house, plan and elevation panels for it, then the desktop-Chrome proof.
- M-bunyan-08 (named rooms), then the P5 step 6 freeze when the owner makes it.
