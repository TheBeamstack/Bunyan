# P5 step 3 — A HOUSE'S FLAT OR SINGLE-SLOPE ROOF ON L02, AND HOW THE UPPER WALLS' TOPS MEET IT — DESIGN

T-117, M-bunyan-12. Design-first: this doc and **D-20261226-01** are the deliverable; the roof type row, the roof-house
fixture row and the Chrome row are cut against it. Implements `MILESTONES.toml` M-bunyan-12's goal;
`V1.0.0_spec.md` §5.1 (Slab / Floor, Wall), §5.2, §5.3; `core_logic.md` §3.2, §3.10; D12, D30, D52, D81;
`P5_step3_slab_design.md` §1, §2, §6; `P5_step3_upper_storey_design.md` §1 a, §2, §5.

## 0. Measured at main (`27a54ec`)

**`core.slab` places its body below its Level** (`slab.ts:68-69`, slab §2 a): z from `elevation + heightOffset − t`
to `elevation + heightOffset`. **It cannot author a slope:** its schema is `boundary` and `heightOffset` only
(`slab.ts:38-54`), and `core.createElement` refuses `{slope: 5}` and `{riseEdge: 0, rise: 500}` with
`invalid params for type "core.slab"` (M1).

Fixture: `seedStoreyHouse` (`seed.ts:516`) plus a `SLAB-280` `core.slab` on `L02` over the walls' baseline
outline 0..10000 × 0..8000, then `core.updateContainer {id: 'L02', elevation: 6300}`. Run as a throwaway
vitest file, real OCCT (`pnpm vitest run tests/zz-t117-measure.test.ts --silent=false --reporter=verbose`,
file not kept), once with `heightOffset` 0 (top at L02, slab §2 a) and once with 280 (underside at L02):

| #   | Probe                                                                | L02 at 6000                          | L02 at 6300                          |
| --- | -------------------------------------------------------------------- | ------------------------------------ | ------------------------------------ |
| M2  | roof z, `heightOffset` 0 (`structure` / `finish.floor`)              | 5720..5970 / 5970..6000              | 6020..6270 / 6270..6300              |
| M2  | roof z, `heightOffset` 280                                           | 6000..6250 / 6250..6280              | 6300..6550 / 6550..6580              |
| M3  | L01 walls z (`topLevel` L02) / L00 walls z                           | 3000..6000 / 0..3000                 | 3000..6300 / 0..3000                 |
| M4  | L01 walls z with `topOffset` −280 (`core.updateConstraint`)          | 3000..5720                           | 3000..6020                           |
| M5  | stored views, either offset: L00 plan / L01 plan / L01 slab plan     | 72 / 96 / 56 curves, none the roof's | 72 / 96 / 56 curves, none the roof's |
| M6  | stored elevation (`[1,0,0]`, x = 5000), either offset: curves (roof) | 64 (8)                               | 64 (8)                               |
| M7  | `plan` on L02, `cutHeight` −140, offset 0: curves (roof, L01 walls)  | 52 (4, 48)                           | 52 (4, 48)                           |
| M8  | `plan` on L02, `cutHeight` +140, offset 280: curves (roof)           | 4 (4)                                | 4 (4)                                |
| M9  | M7 with M4's walls: curves (roof)                                    | —                                    | 4 (4)                                |

`brokenRefs()` is 0 throughout. No stored view of the house draws the roof in plan: the L01 plan cuts at 4200.
The upper walls follow L02 (M3) and the roof follows it in both placements (M2), so each pair meets again after the
raise; with the top at L02 the walls run the full 280 through the roof and the roof plan draws them (M7).

**A single slope needs no kernel change.** An `extrude` of the 10 × 8 m outline lifted onto a 5 % plane through
z 6000 (profile `normal` [−0.05c, 0, c], `xAxis` [c, 0, 0.05c], c = 1/√1.0025, the x run scaled by 1/c), swept
`direction` [0, 0, 1] by 250, bounds z 6000..6750 with 18 refs (M10). Horizontal `sectionCut`s of it at z 6140 and
6400 each return 4 curves spanning x 0..2800 and 3000..8000; a vertical cut at y 4000 returns 4 (M11).

## 1. What element the roof is

| Option | What                                                                                       | Consequence                                                                                                                   |
| ------ | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| a      | `core.slab` on L02, reclassified `IfcRoof` by `core.setClassification`                     | no new type; a roof and a floor share slab §2 a's datum, so the roof's top is L02 (§3 a)                                      |
| b      | a new type `core.roof`: slab §1's layered body from the same builder, its own registration | one shape, two registrations, as D32 makes Beam and Column; its own datum (§3) and `IfcRoof`; floors keep slab §2 a untouched |
| c      | `core.slab` with a per-instance `datum` enum                                               | slab §2 c, rejected there: two slabs on one Level disagree about what the datum means                                         |

**Recommended: b**, because §3 b is: the roof's Level means something a floor's does not. The spec names the roof a
"flat/single-slope slab" (§5.3), which b honours as a body; `packages/types` is not watched, `slab.ts` is a
`[reseed]` source, so the type row re-seeds the goldens.

## 2. How a single slope is authored; flat is slope 0

| Option | Parameters                                                                  | Consequence                                                                                                                                  |
| ------ | --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| a      | `slope` (degrees) + `slopeDirection` [dx, dy] uphill + `slopeOrigin` [x, y] | the datum line passes through a world plan point, which no outline edit moves (slab §4 a's reason); an eave overhang is an outline edit only |
| b      | a rise edge: outline segment index k + `rise` (mm)                          | a positional index: inserting a vertex before k re-anchors the slope silently (D1, slab §4 b)                                                |
| c      | a sloped outline: a z per boundary point                                    | ≥ 4 points must stay coplanar, a validation with no meaning to the author; the slope is stored n times                                       |
| d      | (a) with the datum line through the outline's lowest point                  | an overhang added at the eave lowers the whole roof plane against the walls                                                                  |

**Recommended: a.** `slope` defaults to 0, which builds today's flat body byte for byte and reads neither other
field; `slopeOrigin` is required when `slope` ≠ 0, and `slope` is bounded 0..60. Each layer is the outline lifted
onto the sloped plane and swept vertically by its thickness (M10), so the plan outline is exact and a layer's
volume is plan area × thickness; the thickness normal to the slope is t·cos θ (0.1 % less at 5 %). Nothing here
touches a `[frozen_surface]` file: `extrude` already takes a tilted profile plane and a `direction`.

## 3. Which face sits at L02

| Option | Roof occupies (flat)              | Consequence                                                                                                                         |
| ------ | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| a      | `[L02 − t, L02]` (slab §2 a)      | L02 is the roof's finished top; the walls must stop at the soffit (§4 b) or run through the roof (§4 a)                             |
| b      | `[L02, L02 + t]` (M2, offset 280) | L02 is the bearing level, the wall plate a roof sits on, as Revit's roof base level is; walls topped at L02 meet the underside (M3) |

**Recommended: b.** It is the only option in §3 and §4 that stores the roof's thickness once and leaves no overlap
(§4); sloped, the underside passes through `slopeOrigin` at L02 + `heightOffset`.

## 4. How the upper walls' tops meet the roof's underside

| Option | Upper walls' top                                  | Consequence                                                                                                                                            |
| ------ | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| a      | `topLevel` L02, no offset                         | with §3 b they meet the underside, before and after a raise (M2, M3); with §3 a they run 280 through the roof, drawn in its plan (M7)                  |
| b      | `topLevel` L02, `topOffset` −t                    | with §3 a they meet the soffit (M4, M2); the thickness is stored in every wall, so a style change leaves a gap or overlap (upper-storey §2 b's reason) |
| c      | a datum on the roof: `ConstraintTarget` `element` | **owner-gated**: the member is reserved but unbuilt (`entities.ts:320-326`, watched); a scalar top still cannot follow a slope                         |

**Recommended: a, with §3 b.** D52 settles the binding (height from base/top Levels). A Wall is "constant-height"
(§5.1) and `BuildContext.topElevation` is one number (`types.ts:83-84`), so under a slope a wall meets the
underside only where its top line crosses the datum line; uphill walls need `topOffset` = their rise (a stored
copy), and the gable walls leave a wedge open under the roof. A sloped wall top changes §5.1 and is not a v1 row.

## 5. The stored views, before and after L02 is raised

Cut-only under D81 Q1; a slab drawn by its own plan (slab §6 A, D-20261209-01). With the roof added:

| View                    | Descriptor                              | Draws (L02 at 6000 → 6300, M5–M8)                                           |
| ----------------------- | --------------------------------------- | --------------------------------------------------------------------------- |
| `Level 00 Plan`         | `plan`, `L00`, 1200                     | unchanged; no roof                                                          |
| `Level 01 Plan`         | `plan`, `L01`, 1200                     | unchanged, plane 4200; no roof                                              |
| `Level 01 Slab Plan`    | `plan`, `L01`, −140                     | unchanged; no roof                                                          |
| `Section A`             | `elevation`, `[1,0,0]`, x = 5000        | the roof's 8 curves (4 per layer) over both storeys; they rise 300 with L02 |
| `Roof Plan` (new, flat) | `plan`, `L02`, `cutHeight` + t/2 (+140) | the roof outline alone (M8); its plane follows L02 to 6440                  |

**A sloped roof has no plan drawing of its outline.** A horizontal cut crosses a sloped layer in a band, 2800 mm
wide at 5 % (M11), and the projection that would draw the rest is D81 Q1's deferred half (slab §6 B,
**owner-gated**). The elevation is the sloped roof's drawing, as slab §6 C put it, and a sloped fixture's roof plan
draws that band. Who authors the roof plan: the fixture, by `core.createView` (upper-storey §5 a, §3.10).

## 6. The frozen surface

No recommended option changes a `[frozen_surface]` watched file. The owner-gated ones are §4 c
(`packages/document/src/entities.ts`) and drawing a sloped roof's outline in plan (D81 Q1's projection).

## 7. The ruling, and the rows cut against it

- **D-20261226-01** (by zayd, T-117): `roof-type` (§1 b + §3 b + §4 a), `slab-top` (§1 a + §3 a + §4 a) or
  `slab-offset` (§1 a + §3 a + §4 b); default `roof-type`. D30, D52, D81 and §5.3 settle §2's body, §4's binding
  and §5's views; none says which face of a roof is its Level, nor whether it is a type of its own.
- The roof type row: `core.roof` (§1 b, §2 a, §3 b), `IfcRoof`, `exposedRefs` as slab §5 a; re-seeds the goldens.
- The roof-house fixture: a new seed beside `seedStoreyHouse`, a flat `SLAB-280`-style roof on L02 over its outline,
  the upper walls as they are (§4 a), its five views (§5), and the L02 raise to 6300 checked against M2, M3, M8.
- The Chrome check of the roof house's views.
