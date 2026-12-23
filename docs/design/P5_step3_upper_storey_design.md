# P5 step 3 — A HOUSE'S SECOND STOREY, AND HOW AN OPENING HOLDS ITS HEIGHT WHEN ITS WALL GROWS — DESIGN

T-108, M-bunyan-11. Design-first: this doc and **D-20261223-01** are the deliverable; the storey-house
fixture row, the opening row and the Chrome row are cut against it. Implements `core_logic.md` §3.2, §3.6,
§3.10; `V1.0.0_spec.md` §5.1 (Wall, Opening, Site → Building → Level → Space), §5.2; D12, D50, D52, D81,
D84; `P5_step0b_design.md` §3.1, §6; `P5_step0e_design.md` §3.1; `P5_step3_slab_design.md` §2, §6;
`P5_step6C_plan_section_design.md` §10.

## 0. Measured at main (`74ad36e`)

**Walls derive their extent from datums.** `wall.ts:80-81` reads `base = ctx.baseElevation ?? ctx.elevation`
and `top = ctx.topElevation ?? base + height`; `build.ts:611-612` folds the element's `base`/`top`
constraints into those two scalars (0b §6), and `core.createElement`'s `baseLevel`/`topLevel` args mint the
constraints (`commands.ts:968-984`). A `core.updateContainer` elevation change re-stages every wall bound
to that Level, inherited elevations included: `pnpm vitest run tests/datum-inherited-level-restage.test.ts`
passes 3/3.

**A plan cuts at the Level's elevation + `cutHeight`** (`view.ts:263`, `origin: [0, 0, elevation + height]`,
default 1200, `view.ts:245`).

**Fixture S.** Levels `L00` 0, `L01` 3000, `L02` 6000; four `core.wall`s per storey round a 4000 × 3000 box
at the origin, 200 thick, bound `L00→L01` and `L01→L02` by `baseLevel`/`topLevel`; a `SLAB-280` `core.slab`
on `L01` (outline −100..4100 × −100..3100) with a `fixed` 1000 × 2000 `core.slabOpening` at [3000, 1500];
on each storey's south wall `lateral.1`, a `core.opening` 900 × 2100, `offsetU` 2000, `offsetV` −450 (sill at
the wall base); four stored views. Then `core.updateContainer {id: 'L01', elevation: 3300}`. Run as a
throwaway vitest file, real OCCT (`pnpm vitest run tests/zz-t108-measure.test.ts`, file not kept). The door
frame's outer box is the hole's rectangle (`opening.ts:67-71`, `:106-111`), so its z-range is the hole's.

| #   | Probe                                                    | L01 at 3000          | L01 at 3300          |
| --- | -------------------------------------------------------- | -------------------- | -------------------- |
| M1  | L00 south wall z / L01 south wall z                      | 0..3000 / 3000..6000 | 0..3300 / 3300..6000 |
| M2  | L01 slab z (`structure` .. `finish.floor` top)           | 2720..3000           | 3020..3300           |
| M3  | L00 door hole z                                          | **0..2100**          | **150..2250**        |
| M4  | L01 door hole z                                          | **3000..5100**       | **3150..5250**       |
| M5  | `brokenRefs()`                                           | 0                    | 0                    |
| M6  | `Level 00 Plan` (`cutHeight` 1200): plane z; curves      | 1200; 32             | 1200; 32             |
| M7  | `Level 01 Plan` (`cutHeight` 1200): plane z; curves      | 4200; 32             | 4500; 32             |
| M8  | `Level 01 Slab Plan` (`cutHeight` −140): plane z; curves | 2860; 24             | 3160; **28**         |
| M9  | elevation `[1,0,0]`, `origin` [2000, 1500, 1500]: curves | 48                   | **52**               |

**An opening moves by half its host's growth.** `faceBasis` places the opening's centre `offsetV` above
the host face's parametric centre (`opening.ts:212`), and that centre sits at mid-height, so raising the
top Level by 300 lifts both doors by 150 (M3, M4). The L01 door's base moved 300 and its sill 150, so its
sill now lies 150 below its own floor, inside the L01 slab (M2): the L01 slab plan picks up 4 curves of the
door (M8). The elevation gains 4 curves for the 150 mm wall strip now under the L00 door's sill (M9). This
contradicts §3.6 and §5.1: a `fixed` opening holds an offset from a datum edge, and "growing the wall does
not move the opening". The 2026-07-21 ruling anchored `offsetU` to the wall start (`opening.ts:183-188`);
`offsetV` kept the face centre.

M8's 24 curves are the four L00 walls (4 each, their tops running through the slab, §2 below) and the slab's
outline + void (8). M6 and M7 draw only their own storey: `document.ts`'s `straddlesPlane` pre-filter drops
every element the plane misses (`P5_step3_slab_design.md` §0).

## 1. The Level set and the roof datum

`L00` 0 and `L01` 3000 under one Building (§3.2's tree; a Level's identity is its `levelId`), plus a roof
datum for the upper walls' top.

| Option | Upper walls' top                         | When `L01` is raised                                                    |
| ------ | ---------------------------------------- | ----------------------------------------------------------------------- |
| a      | `topLevel: 'L02'` (6000)                 | the walls shorten; the roof line stays (M1)                             |
| b      | no top constraint; the `height` fallback | the walls keep 3000 and the roof line rises 300; nothing names the roof |

**Recommended: a.** D52 rules a wall's height derived from its base/top Levels, and `height` is the
un-constrained fallback only (`wall.ts:56-58`); a roof slab row later hosts on `L02`. D52 settles it.

## 2. Walls by `baseLevel`/`topLevel`, and how they meet the L01 slab

Each storey's walls are `baseLevel` = its Level, `topLevel` = the next one, created in one edit with their
constraints (0b §6.1). Under slab §2 a the L01 slab occupies `[L01 − 280, L01]` (M2).

| Option | Lower walls' top             | Consequence                                                                                                         |
| ------ | ---------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| a      | `L01` (overlap, slab §2 a)   | the walls run through the slab thickness, two elements overlapping, never fused (D50); drawn in M8                  |
| b      | `L01` with `topOffset: −280` | they stop at the soffit; the slab's thickness is copied into every wall, and a style change leaves a gap or overlap |

**Recommended: a.** Slab §2 a ruled this overlap, its join a quantities concern deferred there; b stores one
fact (the slab thickness) twice. Slab §2 settles it.

## 3. The L01 slab and its void

A `SLAB-280` `core.slab` on `L01` with the storey's outline, hosted voids on its top layer's `cap-end`
(D84, slab §3). The stair void is a `core.slabOpening` `fixed` at the plan position of the void below, so
the stair lines up through both slabs (slab §4 a's reason). The fixture is a new seed beside
`seedSlabHouse` (`apps/web/src/scaffold/seed.ts:266`), so T-087's test and views stay as they are.

## 4. `core.opening`'s vertical datum when its host's height changes

| Option          | What                                                                                                                     | Consequence                                                                                                                                                                                                                                                                     |
| --------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| a `face-centre` | today: `offsetV` from the face centre                                                                                    | moves by half the host's growth (M3, M4); breaks §3.6 `fixed`                                                                                                                                                                                                                   |
| b `base-offset` | a new optional `sillHeight` (mm): the opening's bottom edge above the host face's lowest point, `hostFace.bounds.min[2]` | absent ⇒ today's build, so stored files read unchanged; present ⇒ the sill holds when the top Level moves, and moves with a base Level, as a storey's floor does. Set, it governs and `offsetV` is not read. `hostFace.bounds` exists (`types.ts:259-264`): no frozen file      |
| c `v2-migrate`  | `core.opening` version 2: `offsetV` re-read from the host's base                                                         | `migrate(params, fromVersion)` (`types.ts:401`) receives no host, so it cannot convert a stored `offsetV`: either the number is kept and every stored opening moves by (host height − opening height) / 2, or `migrate` gains the host (**owner-gated**, `types.ts` is watched) |

**Recommended: b.** It meets §3.6 for every opening authored with it, moves no stored byte and no frozen
file; `opening.ts` is a `[reseed]` source, so its PR re-seeds the goldens. D12 rules only an off-host
`fixed` opening, and neither D52 nor the spec names the vertical datum's field, so this is
**D-20261223-01** (default `base-offset`; held by the weekly cap to 2027-01-04).

## 5. The stored views, and who authors them

Cut-only under D81 Q1, the slab drawn by a slab plan (slab §6 A, D-20261209-01):

| View                 | Descriptor                                                       | After `L01` +300 (M6–M9)                                                                        |
| -------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `Level 00 Plan`      | `plan`, `L00`, `cutHeight` 1200                                  | unchanged: plane 1200, the L00 walls and door                                                   |
| `Level 01 Plan`      | `plan`, `L01`, `cutHeight` 1200                                  | plane follows to 4500; the same 32 curves                                                       |
| `Level 01 Slab Plan` | `plan`, `L01`, `cutHeight` −140                                  | plane follows to 3160; the slab, its void, the L00 walls through it, and under (a) the L01 door |
| one elevation        | `elevation`, `[1,0,0]`, `origin` inside the house, any z (T-076) | both storeys and the slab; the L00 door's hole now has a strip under it                         |

Under §4 b the slab plan loses the door's 4 curves and the elevation keeps 48: the opening row's check.

| Option | Who authors a Level's plans                 | Consequence                                                                                                                                   |
| ------ | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| a      | the fixture, by `core.createView`           | as every seed does today (`seed.ts:338-360`); a Level with no plan is legal                                                                   |
| b      | `core.createContainer`, for every new Level | its edit spans two collections; every seed that creates a Level gains views; an undo of the Level must remove views an author may have edited |

**Recommended: a.** §3.10 registers views independently of what they show, and 6C §4.3 gives them their
own CRUD; §3.10 settles it. `commands.ts` is not watched, so b would not be owner-gated either.

## 6. The frozen surface

No recommended option changes a `[frozen_surface]` watched file. The one owner-gated option is §4 c with a
host-aware `migrate` (`packages/document/src/types.ts`).

## 7. Rows cut against this

- The opening row: `sillHeight` on `core.opening` (§4 b), once D-20261223-01 is answered.
- The storey-house fixture: §1 a, §2 a, §3, its doors on `sillHeight`, the four views of §5 a.
- The Chrome check of the storey house's views.
