# P5 step 3 — THE BEAM AND THE COLUMN, THE GRID THAT HOSTS A COLUMN, AND HOW THE PLAN AND ELEVATION SHOW THEM — DESIGN

T-100, M-bunyan-10. Design-first: this doc and its `D-` are the deliverable; the `core.linearMember` type
row (`packages/types/src`, a `[reseed]` source), the frame-house fixture row, the plan grid row and the
Chrome check row are cut after the ruling. Implements `core_logic.md` §3.2a, §3.5a, §3.11a;
`V1.0.0_spec.md` §4.4b, §5.1 (LinearMember, Grid), D32, D33; imp plan P5 step 1a, step 3; D30–D33, D45,
D50, D52, D53, D81; `P5_step0b_design.md` §3, §5, §6; `P5_step6_clean_delta_design.md` §4;
`P5_step6C_plan_section_design.md` §10; the pattern is `P5_step3_slab_design.md`.

## 0. Measured at main (`48ddda8`)

**No shipped type is a LinearMember.** `ls packages/types/src` lists `curtainwall.ts exposed.ts index.ts
opening.ts slab.ts wall.ts`; `grep -rn -i "linearMember\|beam" packages/types/src` matches nothing (the
`column` hits are curtain-wall children). The only one is the test fixture `core.linearMember.v1`
(`tests/fixtures/bim-types.ts:175`): params `length` + `direction` (`x`|`y`|`z`), section from the style,
`IfcColumn` for every instance, built at `[0, 0, ctx.elevation]` (`:231`), never reading `ctx.gridPoint`.

Code facts (`grep`/read at the named lines):

- `registries.sections` is created empty (`registries.ts:243`) and nothing outside tests registers into
  it; the build resolves `ctx.section` from `scene.sections` only (`build.ts:604`), and the D29 cache key
  hashes `scene.sections` (`cachekey.ts:50`).
- `core.createStyle` copies `sectionId` unchecked (`commands.ts:1373`); `core.updateStyle` refuses an
  unknown one (`:996-999`). `core.createSection` checks no `dimensions` against its `shape`.
- `gridPointOf` returns `[x ?? 0, y ?? 0]` (`scene.ts:466`): a single-axis binding places the other
  coordinate at 0, and the type cannot tell that 0 from a real grid at 0. It reads `axis`+`offset` even
  on a `geometry`-bearing grid, which `entities.ts:265-267` calls a bug.

Fixture: levels `L00` (0) and `L01` (3000); sections `RECT-300x300`, `CHS-300` (radius 150), `IPE300`
(`i-beam`, `h b tw tf`); grids `A` (`axis: 'y'`, offset 10000) and `1` (`axis: 'x'`, offset 10000).
Run as a throwaway vitest file through `doc.execute` + `doc.projectView`, real OCCT
(`pnpm vitest run tests/zz-t100-measure.test.ts --silent=false --reporter=verbose`, file not kept):

| #   | Probe                                                                                   | Measured                                        |
| --- | --------------------------------------------------------------------------------------- | ----------------------------------------------- |
| M1  | `registries.sections.size` after `createRegistries()`                                   | **0**                                           |
| M2  | `core.createStyle` with `sectionId: 'nope'` · `core.updateStyle` with it                | **accepted** · `NOT_FOUND`                      |
| M3  | fixture column (`z`, 3000) with `gridRefs: ['A','1']`: `gridPointOf` · plan@1200 curves | [10000, 10000] · 4, at x, y ∈ ±150 (the origin) |
| M4  | `core.updateGrid` A → 12000: fixture column · `core.constrainedMember.v1` on A+1        | unmoved · moved 2000 mm                         |
| M5  | `gridPointOf` for a member bound to `A` only                                            | **[12000, 0]**                                  |
| M6  | plan@1200 on L00: `CHS-300` column · fixture beam (`x`, 6000) on L01                    | 1 · **0**                                       |
| M7  | plan on L01 `cutHeight: -100` (z 2900): beam · columns spanning 0..3000                 | 4 · 4 and 1                                     |
| M8  | elevation `[0,1,0]` `origin` [0, 0, 1500]: beam · square column · round column          | 4 · 4 · 3                                       |
| M9  | fixture on the `IPE300` style                                                           | `INVALID_PAYLOAD` (`profile.start` NaN)         |
| M10 | curves in any plan for `scene.grids`                                                    | **0** (a grid is not an element)                |

So the engine already moves a grid-hosted member (M4, the constrained fixture); the LinearMember fixture
does not use it. A column straddles every floor plan's cut (M3, M6); a beam under the floor above
straddles none (M6) and is cut by a plan inside its depth (M7) or an elevation through it (M8).

## 1. The shape, fixed by the existing pattern

One shipped type, `core.linearMember` (D32: one concept, never two types to reconcile). One part
`structure` on its own DAG node (`<id>.structure`, D30), discipline from `defaultDiscipline: 'structural'`
(D45: no layer stack), material from the style. Style schema: `sectionId` (`refTo: 'section'`, required)
and `materialId` (`refTo: 'material'`, required). `loadBearing: true`. The solid is one `extrude` of the
section profile along the axis (rectangle, i-beam) or `makeCylinder` (circle), so `lateral.k` is the face
swept from profile segment k (D26) and `cap-start`/`cap-end` are the axis's two ends. The type row also
makes `core.createStyle` refuse an unknown `sectionId` as `updateStyle` does (M2).

## 2. The axis parameters

| Option | Params                                                                                    | Consequence                                                                                                                        |
| ------ | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| a      | `length` + `direction` (the fixture)                                                      | axis-aligned from the world origin only; places nothing where it is drawn (M3)                                                     |
| b      | `start` + `end`, 3D points, for both                                                      | sloped beams and raking columns; a column's height is a param, so moving a level leaves it short or long, against D52              |
| c      | `role: column` ⇒ `at` [x, y] + base/top level span; `role: beam` ⇒ `start` + `end` [x, y] | a column is hosted as D52 hosts a wall: `gridPoint ?? at` in plan, `baseElevation ?? elevation` to `topElevation ?? base + height` |

**Recommended: c.** Each role is parameterised by the gesture that authors it (imp plan P4.5 step 4): a
column is a click at a grid intersection with a storey span, a beam a two-click line in the level plane.
A beam sits at `baseElevation ?? elevation` plus `zOffset` (mm, default 0). `relevantWhen` (D54) hides
the other role's fields. Sloped beams are not in v1.0.0; option b is the later additive `role`. Every
constraint used already exists (`base`, `top`, `grid`, `entities.ts:345`); nothing here is gated.

**Hosting.** A column on grids A and 1 gets `gridPoint` from the engine and follows a `core.updateGrid`
(M4's mechanism). `at` is what the tool writes at creation and the fallback once `core.deleteGrid` with
`acknowledge` drops the binding. A one-axis binding gives `[x, 0]` (M5):

| Option | What                                                                                                    | Gate                                                                      |
| ------ | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| a      | accept it: the column jumps to y = 0                                                                    | none; a silent mis-placement                                              |
| b      | `gridPointOf` returns `undefined` per unbound coordinate                                                | **owner-gated** (`scene.ts`, `types.ts` watched); changes the 0b contract |
| c      | `core.createElement`/`core.createConstraint` refuse a column bound to anything but one x and one y grid | none; `commands.ts` is not watched                                        |

**Recommended: c**, the refusal at the door, the `containerId` lesson. The `geometry`-grid read
(§0) is filed as a discovery, not fixed here: no command authors a `geometry` grid.

## 3. Whether a beam's ends follow grids

| Option | What                                                                                  | Gate                                                                                                  |
| ------ | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| a      | the ends are authored points; moving a grid moves columns, not beams                  | none; meets M-bunyan-10's goal, which names only the column                                           |
| b      | a `grid` constraint gains `end: 'start' \| 'end'`, `BuildContext` gains `gridPoints?` | **owner-gated**: `DatumConstraint` (`entities.ts`) and `BuildContext` (`types.ts`) are watched        |
| c      | a beam is hosted on two column elements (`ConstraintTarget kind: 'element'`)          | **owner-gated**: the reserved `element` target (`entities.ts:327`) plus the same `BuildContext` field |

**Ruled: b**, the owner's answer to **D-20261219-02** (`grid-ends`, 2026-12-21), over the design's
recommendation a. The shape:

- `DatumConstraint` gains `end?: 'start' | 'end'` (`entities.ts`); absent binds the whole element as
  today, so no existing scene or golden changes. `core.createConstraint` takes it (`commands.ts:1588`).
- `gridPointOf` skips a constraint carrying `end` (`scene.ts`); `BuildContext` gains
  `gridPoints?: { start?: [x, y]; end?: [x, y] }` (`types.ts`), resolved by the engine beside `gridPoint`
  (`build.ts:594-611`) from the end-scoped constraints by the same axis rule.
- The D29 cache key digests `gridPoints` beside `gridPoint` (`cachekey.ts:80-87`) and bumps
  `CACHE_SCHEME` (`cachekey.ts:19`): it digests constraints only as resolved, so without this, adding or
  dropping an end binding leaves the beam's key unchanged and a save carries its stale geometry.
- A beam builds from `gridPoints.start ?? start` to `gridPoints.end ?? end`; the authored point is the
  fallback once `core.deleteGrid` with `acknowledge` drops the binding, as `at` is for a column (§2).
- §2's refusal at the door extends: a column's `grid` constraints carry no `end`, a beam's all carry one,
  and each bound end has one x and one y grid. A beam with a bound end is refused a move as a column is
  (`commands.ts:3175`).

The field sits on `DatumConstraint`, not a new union member (`entities.ts:370`): an end bound to a grid
is still a datum binding.

## 4. Which sections are swept, and what "catalogued" means

| Option | Shapes                                                         | Consequence                                                                                                            |
| ------ | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| a      | `rectangle` (`width`, `depth`), `circle` (`radius`)            | what the fixture builds; no steel section, though `IPE300`/`HEA200` are imp plan step 1a's examples                    |
| b      | (a) + `i-beam` (`h`, `b`, `tw`, `tf`) as a 12-line profile     | one more profile function; no root fillet, so the swept area is below the catalogue's `properties.area` by the fillets |
| c      | (b) with root radius `r` as four `arc` segments (`ops.ts:154`) | the true EN 10365 area; four arcs add faces whose `lateral.k` numbering differs from (b) (D26)                         |

**Recommended: c**, `r` optional (absent ⇒ b), so the swept area equals the catalogue's and the
schedule's mass is exact (`core_logic.md` §3.15). `custom` refuses at build with a typed error; the
authored Profile stays the escape hatch (§3.11a). `core.createSection` validates `dimensions` per shape.

| Option | Catalogue                                                                                    | Consequence                                                                                                                           |
| ------ | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| a      | document sections only (`core.createSection`, today)                                         | every file carries its sections; nothing is discoverable before one is authored (M1)                                                  |
| b      | a shipped library in `registries.sections`, resolved at build                                | a `.bnn` names a section it does not carry; the cache key (`cachekey.ts:50`) misses a library edit; a build without it fails the file |
| c      | a shipped library in `registries.sections`, **copied** into `scene.sections` when first used | discoverable (D21) and the file self-contained; the build and cache key are unchanged                                                 |

**Recommended: c.** The library (`IPE300`, `HEA200`, `RECT-300x600`, a circle, `standard: 'EN 10365'`
on the steel ones) ships in `packages/types/src`; the tool and the agent copy an entry by
`core.createSection` with its id, name and dimensions, so "all IPE300" schedules by id across files.

## 5. Cardinal point and rotation

| Option | What                                                                     | Consequence                                                     |
| ------ | ------------------------------------------------------------------------ | --------------------------------------------------------------- |
| a      | centroid only                                                            | a beam set at the floor datum sits half its depth into the slab |
| b      | `cardinal`: IFC's nine bounding-box points (`IfcCardinalPointReference`) | the axis runs through any of them; maps 1:1 to IFC on export    |
| c      | a free `[dx, dy]` offset of the profile                                  | expressive, but not what IFC or Miqdar reads                    |

**Recommended: b**, an instance param, default `top-center` for a beam (top of steel on the axis, the
datum) and `center` for a column; `rotation` (degrees about the axis, default 0) beside it. Both move the
profile in its own plane before the sweep, so face tokens are unchanged by either.

## 6. Classification, beam against column

| Option | What                                                                                  | Gate                                                                                         |
| ------ | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| a      | `IfcColumn` default; the tool calls `core.setClassification` for a beam               | none; a beam is `IfcColumn` between two commands and in any agent call that omits the second |
| b      | `core.createElement` gains `ifcClass?`, beside its `loadBearing?` (`commands.ts:758`) | none; the tool passes it from `role`; `role` and `ifcClass` can be authored to disagree      |
| c      | `BimObjectType.classify?(params)`, read by `createElement`                            | **owner-gated** (`types.ts` watched); one source of truth                                    |

**Recommended: b**, with the type row's `createElement` refusing an `ifcClass` other than `IfcBeam` or
`IfcColumn` for `core.linearMember`. IFC `predefined_type` stays exporter-derived (`P5_step6_clean_delta_design.md` §4b).

## 7. How the live plan and elevation show columns, beams and grids under D81

| Option | What                                                                                              | Gate                                                        |
| ------ | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| A      | a beam plan: a second `PlanView` on the level above, `cutHeight` inside the beam depth (−100, M7) | none; works at main; beams and columns with full identity   |
| B      | `cut+projection` for plans                                                                        | **owner-gated**: reverses D81 Q1; anonymous curves; ≈ N^1.5 |
| C      | the elevation is the beam drawing (M8); floor plans show columns only                             | none; no plan shows a beam                                  |

**Ruled: A**, the owner's answer to **D-20261219-01** (`beam-plan`, 2026-12-21), the slab plan's
pattern (D-20261209-01). Columns draw in every floor plan at 1200 (M3, M6). The elevation's `origin`
sits on a grid axis, so the frame on it is cut (M8).

**Grid axes on the plan** (M10: a cut draws none):

| Option | What                                                                                                               | Consequence                                                      |
| ------ | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| a      | `apps/web` draws each `scene.grids` line and its name in `ViewResult.plane`'s frame, `planDimensions.ts`'s pattern | not watched; redrawn on every edit; an agent reads `scene.grids` |
| b      | `projectView` returns grid lines beside its curves                                                                 | `view.ts` only; a second home for a fact `scene.grids` holds     |
| c      | no grid on the plan                                                                                                | a column at B-3 cannot be read as at B-3                         |

**Recommended: a**, the line drawn across the plan's curve extent (or its `clip`), its name in a bubble at
both ends; a `geometry` grid is drawn from `geometry`, never `axis`+`offset` (`entities.ts:265`).

## 8. The frozen surface

One ruled option changes `[frozen_surface]` watched files (`.agent.toml`): §3 b, in `entities.ts`,
`scene.ts` and `types.ts`, so its row's PR merges only on the owner's signature. The owner-gated options
not taken are §2 hosting b, §3 c, §6 c and §7 B. The type and library rows touch `packages/types/src`, a
`[reseed]` source: their PRs re-seed the goldens.

## 9. The ruling, and the rows cut against it

- **D-20261219-01** on T-100, answered `beam-plan`: §7 A.
- **D-20261219-02** on M-bunyan-10, answered `grid-ends`: §3 b.
- Rows (steward): the `core.linearMember` type, the section library and the `createStyle`/`createSection`
  checks (§1, §2, §4–§6), beam ends as authored points; the frame-house fixture on grids with a floor
  plan, a beam plan and an elevation on a grid axis (§7); the apps/web grid overlay (§7 a); the Chrome check.
- Grid-ends rows (steward):
  - **the end-scoped grid binding**, its PR merged by the owner (§8): `DatumConstraint.end`,
    `gridPointOf` skipping it, `BuildContext.gridPoints` resolved by the engine and digested by the
    cache key, `core.createConstraint` taking `end` (§3 b).
  - **beam ends follow grids**: `core.linearMember` reads `gridPoints`, the §3 refusals, and the
    frame-house fixture proving a beam's end moves with a `core.updateGrid`; depends on the first row
    and the type row.
