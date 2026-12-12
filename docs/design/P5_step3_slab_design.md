# P5 step 3 — THE LAYERED FLOOR SLAB, THE OPENING THAT CUTS IT, AND HOW THE PLAN AND ELEVATION SHOW IT — DESIGN

T-085, M-bunyan-07. Design-first: this doc and its `D-` are the deliverable; the `core.slab` type row
(`packages/types/src`, a `[reseed]` source), the slab-house fixture row, the elevation panel row and the
Chrome check row are cut after the ruling. Implements `V1.0.0_spec.md` §4.1, §5.1 (Slab/Floor, Opening),
§5.2, §5.4; `core_logic.md` §3.6; D72, D81, D84; `P5_step0c_design.md` §1;
`P5_step6C_plan_section_design.md` §7 Q1 and §10.

## 0. Measured at main (`aebfbfb`)

**No shipped type models a slab.** `ls packages/types/src` lists `curtainwall.ts exposed.ts index.ts
opening.ts wall.ts`; `grep -rn slab packages/types/src` matches two comments only (`index.ts:7`, "Slab …
land here as the type phase proceeds"; `opening.ts:188`). The only slab is the test fixture
`core.slab.v1` (`tests/fixtures/bim-types.ts:110`), which extrudes each style layer UP from the level's
elevation (`:138`).

Fixture: level `L00` at elevation 0; a `core.slab.v1` on the 10 × 8 m outline with its corner at
(10000, 10000), style `SLAB-280` = `structure` 250 + `finish.floor` 30; one `core.wall` (200 thick, 2400
high) along its south edge. Run as a throwaway vitest file through `doc.execute('core.createView', …)` +
`doc.projectView(…)`, real OCCT (`pnpm vitest run tests/zz-t085-measure.test.ts --silent=false`, file not
kept):

| #   | Probe                                                                        | Measured                            |
| --- | ---------------------------------------------------------------------------- | ----------------------------------- |
| M1  | plan, no `cutHeight` ⇒ plane z                                               | **1200**                            |
| M1  | slab bounds z (`bounds` of both parts)                                       | **0..280**                          |
| M1  | `straddlesPlane(slab bounds, plane)`                                         | **false**                           |
| M1  | curves: slab / wall                                                          | **0** / 4                           |
| M2  | plan `cutHeight: 140` (inside `structure`): slab curves                      | 4                                   |
| M3  | plan `cutHeight: 265` (inside `finish.floor`): slab curves                   | 4                                   |
| M3b | plan `cutHeight: -100`: accepted by `core.createView`; slab curves           | 0 (plane below the slab)            |
| M4  | elevation `[1,0,0]`, `origin` [15000, 14000, 1200] (T-076): slab curves      | 8 (4 per layer)                     |
| M5  | `core.opening.v1` (void only) on `finish.floor` `cap-end`, `fixed`, offset 0 | plan@140 **6**, plan@265 6; 0 parts |
| M6  | shipped `core.opening` on the same face: plan@140 slab curves; its parts     | 8; `leaf`,`frame`, `IfcDoor`        |

So a plan at the default `cutHeight` 1200 draws no slab curve: `document.ts:1231-1235` drops every
element whose bounds fail `straddlesPlane` (`view.ts:306`) before the kernel is called, and D81 Q1(a)
draws nothing beyond the plane. M5 shows a void hosted on the top layer cuts the structure layer below
it (every part, D30); its 6 curves, against 8 for M6's centred hole, fit a notch at the face's bbox corner, where the fixture's
`fixed` offset 0 anchors. M6 shows
the shipped opening on a slab builds a door leaf and frame and classifies as `IfcDoor` (`opening.ts:55`).

## 1. The shape, fixed by the existing pattern

`core.slab` builds as `P5_step0c_design.md` §1's wall does: one `extrude` of the authored outline per
style layer, each its own part on its own DAG node (`<id>.<layer.name>`, D30), so `lateral.k` is the face
swept from outline segment k (D26) and `cap-start`/`cap-end` are its underside and top. Instance params:
`boundary` (closed polygon, ≥ 3 points, validated non-self-intersecting before `extrude`, §5.2) and
`heightOffset` (mm, default 0). Style: the layer stack, listed bottom → top. Classification `IfcSlab`,
`loadBearing: true`; each part's discipline comes from its layer (D45). Nothing here touches a
`[frozen_surface]` file: `BuildContext` already carries `elevation`, and `BuiltPart.exposedRefs` exists.

## 2. Vertical placement against the level and the walls' bases

| Option | Slab occupies                         | Consequence                                                                                                                                  |
| ------ | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| a      | `[elev − t, elev] + heightOffset`     | top of finish = the level datum (finished floor level); a wall on the level (base = `baseElevation ?? elevation`, `wall.ts:80`) stands on it |
| b      | `[elev, elev + t]` (the fixture)      | the wall's lowest `t` mm sit inside the slab and the finished floor is `t` above the datum                                                   |
| c      | (a) or (b) chosen per instance (enum) | one more parameter, and two slabs on one level disagree about what the datum means                                                           |

**Recommended: a.** A level's elevation is the finished-floor level in practice and in Revit's floor
default; the walls on the level then meet the slab's top with no overlap. A wall of the storey below whose
top is this level runs through the slab's thickness: two elements overlapping, never fused (§4.1's
anti-fuse rule holds), and the overlap volume counted in both. Resolving that is a slab-to-wall join,
a quantities concern of the same class as wall corner cleanup (§5.3), and not part of this unit.

## 3. The penetration, and the face it hosts on

| Option | What                                                                       | Consequence                                                                                                                                            |
| ------ | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| a      | new shipped void-only type `core.slabOpening`, `IfcOpeningElement`         | `buildVoid` only, no parts, no discipline (D45, `core_logic.md` §3.6); its own params, so its anchor (§4) is not the wall's `offsetU`                  |
| b      | ship the fixture `core.opening.v1` as the generic void for walls and slabs | one void type for both hosts, but its `fixed` means the face's bbox corner (M5), which a slab outline edit moves (§4c)                                 |
| c      | a parameter on `core.opening` that skips the leaf                          | M6: it builds `leaf`+`frame` and is `IfcDoor`; a "door without a leaf" in a floor would export as a door, and its anchor reads a wall `start` it lacks |

**Recommended: a.** §5.1 defines the Opening as a void; a slab penetration is one, and a type of its own
keeps the door's wall-start anchoring and the slab's plan anchoring apart.

**Host face (D84):** the topmost layer's `cap-end`, a face of a base part, so the document-layer check
(`commands.ts:238`) admits it unchanged. The void starts 100 mm above that face and sweeps down the full
style thickness + 200, as `core.opening` does (`opening.ts:63-72`), so every layer is cut (M5). Removing or
renaming the top layer in the style breaks the ref: a broken ref, the slab still builds (domain rule 3),
fixed by `core.retargetReference`. A buried layer face is not offered: a void started 100 mm above it
would leave a thicker layer above uncut.

## 4. Anchoring under D12 when the outline is edited

| Option | The opening's position is…                                               | When the outline is edited                                                                                                         |
| ------ | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| a      | `at: [x, y]`, world mm in the level plane (`fixed`)                      | never moves; an outline that no longer covers it gives no hole, as `decisions.md:33` (D12) records for an off-host `fixed` opening |
| b      | an offset from `boundary[k]`                                             | moves with vertex k; inserting a vertex before k silently re-anchors it (a positional index, what D1 forbids)                      |
| c      | an offset from the top face's bbox min corner (the fixture's `fixed`)    | moves whenever the outline's min x or min y changes, including edits on the far side of the slab                                   |
| d      | the face centre (`opening.ts:188`'s fallback for a host with no `start`) | moves on every outline edit; that is `centered`, not `fixed`                                                                       |

**Recommended: a**, with `centered` (d) as the enum's second value. A shaft, riser or stair void is placed
to line up with the storeys above and below, so its plan position is the fact to hold; it is a recipe value
a host rebuild never touches, the property the wall's `start` anchor was ruled for (2026-07-21). This
reads §3.6's "datum" as the level's plan origin rather than a corner of the host; the type row cites it.

## 5. `exposedRefs` under D72

| Option | Declared billable faces                                                                    | Consequence                                                                                  |
| ------ | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| a      | top layer `[cap-end]`, bottom layer `[cap-start]`, a single layer both, middle layers `[]` | the floor finish bills its top, the soffit its underside; edges are not billed               |
| b      | (a) plus every layer's `lateral.k`                                                         | bills the slab edge, which is buried against walls or the next slab along most of its length |
| c      | absent                                                                                     | the whole-solid surface, the number D72 measured 6.3× wrong on a wall                        |

**Recommended: a.** A middle layer declares `[]`, never absent (D72's caught bug). A penetration shrinks
the cap it cuts and its reveals are new faces, so areas come out net of openings with reveals excluded,
as D72 rules for walls. A slab-edge quantity, if wanted, is a separate measured quantity later.

## 6. How the live plan and elevation show a slab under D81

| Option | What                                                                                                    | Gate                                                                                                                                 |
| ------ | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| A      | a slab plan: a second `PlanView` whose `cutHeight` lies inside the slab (−140 for `SLAB-280` under §2a) | none; works at main (M2/M3, M3b accepted); outline and penetrations with full identity; walls absent                                 |
| B      | `cut+projection` for plans, so the floor plan draws the slab below its cut                              | **owner-gated**: reverses D81 Q1; kernel projection half; anonymous curves (`nodeId` only); ≈ N^1.5                                  |
| C      | the elevation is the slab drawing; the floor plan shows no slab                                         | none; works at main (M4); does not show the slab in the plan, which M-bunyan-07's goal names                                         |
| D      | every plan also cuts a second plane just below its level                                                | `view.ts` with a fixed ε changes every plan's output; a `floorCut?` on `PlanView` is **owner-gated** (`documentation.ts` is watched) |

**Recommended: A for the plan, with the elevation through the house (T-076 `origin` inside it, M4) as
the vertical view.** Both stay cut-only, move no frozen byte and attribute every curve. D81 does not
settle whether a separate slab plan meets the milestone's "shown in the live plan", so that is
**D-20261208-01** (§8), default A.

**apps/web.** `App.tsx:589-593` draws only the first stored plan view in `PlanPanel` (`:947`); no
elevation is shown. `PlanPanel` takes any `ViewResult`.

| Option | What                                                                                    | Consequence                                                         |
| ------ | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| a      | one panel with a picker over every stored non-`3d` view                                 | one view visible at a time                                          |
| b      | the plan panel gains a picker over plan views; a second panel draws the first elevation | plan and elevation visible together, both re-projected on each edit |

**Recommended: b**, reusing `PlanPanel` and the same `dispatchView` effect; `apps/web` is not watched.

## 7. The frozen surface

No recommended option changes a `[frozen_surface]` watched file (`.agent.toml`). The owner-gated ones are
§6 B (reverses D81 Q1) and §6 D with a `PlanView` field (`packages/document/src/documentation.ts`). The
type row touches `packages/types/src`, a `[reseed]` source: its PR re-seeds the goldens.

## 8. Open decision, and the rows cut after it

- **D-20261208-01** on T-085: whether the live plan shows the slab as a separate slab plan (§6 A), by reversing D81
  Q1 for plans (§6 B), or by a second floor cut in every plan (§6 D); default `slab-plan`.
- Rows (steward): `core.slab` + `core.slabOpening` types (§1–§5); the slab-house fixture with a floor plan,
  a slab plan and an elevation (§6); the apps/web elevation panel and plan picker (§6 b); the Chrome check.
