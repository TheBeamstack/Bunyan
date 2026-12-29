# P7 — A SKETCHED GENERICSOLID, EXTRUDED OR REVOLVED FROM A CLOSED SKETCH ON A LEVEL — DESIGN

T-122, M-bunyan-14. Design-first: this doc and **D-20261229-03** are the deliverable; the rows in §7 are cut against
it. Implements `MILESTONES.toml` M-bunyan-14's goal; `V1.0.0_spec.md` §5.1 (GenericSolid), §5.2 (2D sketching,
Extrude); D26, D27, D50; `P5_step0d_design.md`; the type pattern of `packages/types/src/slab.ts` and the check pattern
of `tools/browser-check/roof-house.mjs`.

## 0. Measured at main (`90b748c`)

**Sketch primitives.** A `Sketch` is `points` (`id`, `x`, `y`, `fixed?`) and an ordered `segments` loop of
`{from, to, arc?: {center, clockwise?}}` by point id (`entities.ts:414-438`). There is no rectangle or circle
primitive and no sketch-drawing verb; the only sketch verbs are `core.createSketchConstraint` and
`core.deleteSketchConstraint` (`commands.ts:2028`, `:2073`) over eight kinds (`entities.ts:444-452`), and they
validate operand arity and existence only (`commands.ts:1970-2015`). No document-layer code checks a sketch closed or
non-self-intersecting; an `object` param is checked only as an object unless its schema declares `fields`
(`schema.ts:245-253`).

**The solver.** `PlanegcsSolver` maps lines and seven kinds; an arc segment returns `status: 'failed'`, `arc segment
"seg-2" is not supported by this solver build (v1.0.x)` (S1 below, `planegcs-solver.ts:103`). The web app passes no
`sketchSolver`, so it runs `MockSketchSolver`, an identity solve (`document.ts:353`; `grep -rlin sketch apps/web/src`
finds no file).

**Types.** No shipped type reads a sketch: `grep -rn "readSketch\|solveSketch" packages/types/src` finds none, and
`SHIPPED_TYPES` (`apps/web/src/bootstrap.ts:69-80`) has no sketch type. The test-only `core.sketchProfile.v1`
(`tests/fixtures/bim-types.ts:554`) extrudes a solved sketch, emitting a line for every segment and reading no `from`.

**The kernel and the views**, run as a throwaway vitest file on real OCCT and planegcs
(`pnpm vitest run tests/zz-t122-measure.test.ts --silent=false --reporter=verbose`, file not kept):

| #   | Probe                                                                                                   | Measured                                                                                                                                          |
| --- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| K1  | `extrude`, plane z 3000, 4000 × 3000 whose top edge is an arc `via` [2000, 4000], height 3000           | volume 44 386 785 337.53, equal to rectangle + circular segment (r 2500); faces `cap-start`, `cap-end`, `lateral.0..3`, the arc's `lateral.2`     |
| K2  | `revolve` 360° about z, meridian (0,0)→(1500,0)→(1500,2000)→arc to (0,3500)→(0,0)                       | volume 21 205 750 411.731 = π(1500²·2000 + ⅔·1500³); faces `lateral.0` (the radial disc, D27), `lateral.1`, `lateral.2`; on-axis `lateral.3` none |
| K3  | `extrude` of three lines that do not close                                                              | `INVALID_PROFILE: the profile is not closed — the last segment must end where the first began`                                                    |
| K4  | `extrude` of a bow-tie; of an arc bulging across the opposite line                                      | `INVALID_PROFILE: the profile is self-intersecting`, both                                                                                         |
| K5  | `revolve` with the axis through the profile                                                             | `INVALID_PROFILE: the revolve could not be built — the axis must not cross the profile`                                                           |
| K6  | `extrude` of a circle r 1000 as three arcs, height 1000                                                 | volume 3 141 592 653.59 = π·10⁹, 5 faces                                                                                                          |
| K7  | a circle as one arc, or as two                                                                          | `INVALID_PAYLOAD: profile.segments must be an array of at least 3 segments` (`kernel-occt/src/kernel.ts:259`)                                     |
| C1  | horizontal `sectionCut` of K1 at z 4500                                                                 | 4 curves: `lateral.0/1/3` 2 points each, the arc's `lateral.2` 329 points                                                                         |
| C2  | horizontal cut of K2 at z 1000 / 2500                                                                   | 1 closed curve, `lateral.1` 862 points / `lateral.2` 837 points                                                                                   |
| C4  | vertical cut of K2 through its axis on its seam plane (normal [0, 1, 0])                                | 5 curves, **2 with no `ref`** (disc:18)                                                                                                           |
| C5  | vertical cut of K2 through its axis, normal [1, 0, 0]; and normal [0, 1, 0] at y 300                    | 5 and 4 curves, every one with a `ref`                                                                                                            |
| S1  | planegcs, the K1 outline as a `Sketch` with a centre arc                                                | `failed` (above); the mock returns `solved`                                                                                                       |
| S2  | `core.sketchProfile.v1` on L01 (3000), planegcs: an open sketch; segments out of chain order; a bow-tie | each `GEOMETRY_FAILED`, no element added; the open one says `not closed`, **the out-of-order one says `self-intersecting`**                       |
| S4  | the same type, a closed 4000 × 3000 sketch, thickness 2000                                              | z 3000..5000; plan at L01 + 1200: 4 curves `lateral.0..3`; elevation normal [1, 0, 0] at x 2000: 4 curves; `unprojected` empty                    |

A view selects elements by Level scope and plane straddle, never by type (`view.ts:306-393`), so a new type is drawn
by every stored view with no view change (S4). `projectView` drops a curve with no `ref` (`document.ts:1297-1302`), so
an elevation on a full revolve's seam plane draws half its outline (C4, filed `disc:18`, `harm: user`).

## 1. The element type and its params

| Option | What                                                                                                                       | Consequence                                                                                                                    |
| ------ | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| a      | one type `core.genericSolid`: `sketch` (0d Q1 = A), `operation` `extrude`\|`revolve`, `baseOffset`, and per operation §1.1 | one registration and one query for every generic shape, as §5.1 lists one row; the schema validates the operation's own fields |
| b      | two types, `core.genericExtrusion` and `core.genericRevolution`, sharing one sketch reader                                 | each schema holds only its own fields; a filter or schedule of generic shapes names two type ids                               |
| c      | the sketch in a `scene.sketches` collection the element references                                                         | **owner-gated** (`scene.ts`, a schema bump); 0d Q1 already ruled A                                                             |

**Recommended: a.** The sketch's (x, y) are world plan mm, as a slab boundary is (`slab.ts:42-44`), so moving the element is
a sketch edit and a Level raise moves it with the Level, as `ctx.elevation` already does for every type.

### 1.1 Where each operation puts the solid

- **Extrude:** the sketch lies in the plane z = Level + `baseOffset`, swept up by `depth` (mm, min 1). This is
  `core.sketchProfile.v1`'s build with arcs (K1, S4).
- **Revolve** — where the axis lives:

| Option | What                                                                                                                                                                                                                | Consequence                                                                                                                      |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| a      | the sketch is a meridian: a vertical plane through plan point `axisAt`, its x-axis the plan direction `facing` (default [1, 0]); sketch y is height above Level + `baseOffset`; the axis is the vertical line x = 0 | a column, dome, baluster or tank (K2); the seam is the sketch plane, so `facing` places it; a horizontal axis is not expressible |
| b      | the sketch on the Level plane in plan (x, y), the axis a plan line through two points                                                                                                                               | a barrel vault on its side; a 360° turn puts half the solid below the Level, and a dome is not expressible                       |
| c      | a free sketch plane and axis as params (`origin`, `normal`, `xAxis`, axis origin and direction)                                                                                                                     | expresses both; the sketch is no longer on its Level, and every field must be kept consistent by the author                      |

**Recommended: a**, with `angle` in (0, 360], default 360. The kernel already refuses a profile that crosses the
axis (K5), so the type needs no check of its own for it.

## 2. How a sketch is refused when open or self-intersecting, and by which layer

| Option | Layer                                                                             | Consequence                                                                                                                                |
| ------ | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| a      | the kernel only, as today                                                         | refused and rejected as `GEOMETRY_FAILED` at last-good (S2); a chain out of order is reported as self-intersecting, the wrong defect (S2)  |
| b      | the type checks **topology** before any kernel op, the kernel checks **geometry** | the slab's precedent (`slab.ts:62-63`); the message names the segment; self-intersection stays in the one exact test, arcs included (K4)   |
| c      | a document-layer 2D validator on `createElement` and `updateElement`              | refused before any build, by a second self-intersection test in TypeScript that must agree with OCCT's on arcs, or the two layers disagree |

**Recommended: b.** The type refuses, naming the segment: a segment that does not start where segment k − 1 ended, a
last segment that does not end at the first's start (both by point id, so closure is a fact of the data, not a
tolerance), an unknown point id, fewer than 3 segments (K7), or an arc whose two radii differ (§3). The kernel
refuses self-intersection, a degenerate arc and a non-planar loop (K3–K5). Both reach the author as the command's
`GEOMETRY_FAILED` rejection with no element added (D42).

## 3. How an arc is represented so D26's segment naming holds

D26's profile arc is three-point (`via`); the frozen sketch arc is `{center, clockwise?}` (`entities.ts:428-432`).

| Option | What                                                                                                                                              | Consequence                                                                                                                                     |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| a      | keep the centre arc; the type emits one profile arc per sketch arc, `via` the arc's midpoint at radius \|center − from\|, on the `clockwise` side | segment k stays `lateral.k` (K1); no frozen change; refused when \|center − to\| differs from the radius by more than OCCT's confusion, 1e-7 mm |
| b      | add a `via` point id to `SketchSegment.arc`                                                                                                       | **owner-gated** (`entities.ts`); D26's own form, but two arc encodings, and the solver still needs the centre                                   |
| c      | approximate each arc by chord lines                                                                                                               | one face per chord, the arc's identity lost, and the volume no longer exact (D16)                                                               |

**Recommended: a.** A circle is three or more arcs (K6, K7); spec §5.2's rectangle and circle are drawing-tool macros
that author points and segments, not stored primitives. planegcs refuses arcs today (S1), so the solver must map them
(`arc` plus its arc rules, and `tangent`) before planegcs is wired into the app; the app's mock solves them as
authored meanwhile.

## 4. Classification and parts

| Option | What                                                                                                   | Consequence                                                                                                                    |
| ------ | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| a      | `IfcBuildingElementProxy`, `loadBearing` false, one part `body`, `defaultDiscipline` `other`, no style | IFC's own class for a shape no named class fits; `other` claims no trade it cannot know; `core.setClassification` reclassifies |
| b      | as a, but a one-layer style supplies `body`'s material and discipline                                  | a style per material for one-off shapes, and a GenericSolid with no style still needs a default                                |
| c      | as a, `defaultDiscipline` `architectural`                                                              | most generic shapes a practice draws are architectural, but a sketched plinth or pile cap would be stamped wrong (D45)         |

**Recommended: a**, with an optional `materialId` param for `body`. `exposedRefs` is empty, as a column's is: only the
type knows which faces bill (D72), and a shape of unknown kind bills none.

## 5. How a browser check proves it in desktop Chrome on box

`tools/browser-check/generic-solid.mjs`, the roof check's shape, run as
`node tools/browser-check/generic-solid.mjs --playwright <playwright-core> --browser <chrome>`. A fixture
`?fixture=generic-solid` adds to the roof house an extruded arc-fronted bay on L00 (K1's outline) and a revolved
column with a domed cap on L00 (K2's meridian), both crossing `Level 00 Plan`'s cut and the elevation's plane, the
column's `facing` off that plane (C4). It exits 0 only when:

1. the page boots with no console error and one load, and `query({typeId: 'core.genericSolid'})` returns both;
2. `Level 00 Plan` draws both elements' `data-element-id`, the bay with an arc path of ≥ 100 points (C1) and the
   column with one closed path (C2);
3. the elevation panel draws both elements;
4. `execute('core.createElement', …)` with an open sketch, and again with a self-intersecting one, each rejects
   `GEOMETRY_FAILED`, caught inside `page.evaluate`, with the element count and the change feed unchanged.

## 6. The frozen surface

No recommended option changes a `[frozen_surface]` watched file: the type is new in `packages/types` (a `[reseed]`
source), the solver change is in `packages/sketch-solver`. The owner-gated options are §1 c (`scene.ts`) and §3 b
(`entities.ts`).

## 7. The ruling, and the rows cut against it

- **D-20261229-03** (by zayd, T-122): `one-type` (§1 a + §1.1 a + §2 b + §3 a + §4 a), `two-types` (§1 b, the rest as
  `one-type`) or `via-arc` (`one-type` with §3 b, owner-gated); default `one-type`. §5.1 names the GenericSolid and
  D26/D27/D50 settle its ops, naming and sketch; none says whether it is one type, where a revolve's axis lives, or
  how a sketch arc reaches a three-point profile arc.
- The solver row: `PlanegcsSolver` maps centre arcs and `tangent`, tested on real planegcs.
- The type row: `core.genericSolid` (§1, §2 b, §3 a, §4 a) in `SHIPPED_TYPES`, tested on real OCCT against K1, K2 and
  S2's three refusals with the type's own messages; re-seeds the goldens.
- The fixture row: `seedGenericSolidHouse` and `?fixture=generic-solid` (§5), checked headless against C1, C2 and S4.
- The Chrome row: `generic-solid.mjs` (§5) on box.
