# DECISIONS — Bunyan, rendered from `state.json` by scripts/state.py; never edited by hand

## D-20261006-01 T-028 and T-030 fix scripts no entrypoint runs
- opened: 2026-10-06T01:20Z
- by: brahim-loop
- item: T-028
- asks: whether to retire T-028 and T-030, which fix `scripts/agent-finish.mjs` and `scripts/agent-start.mjs` while the live start/finish are diwan's `agent_start.py`/`agent_finish.py` (PR #54 step-1 finding F1; outside tests those two files are named only in a `ci.yml` comment)
- options: retire | keep
- default-if-silent: retire
- expires: 2026-10-13
- ANSWER: retire
- answered: 2026-10-08T14:16Z

## D-20261006-02 T-029 fixes seats.mjs functions only the dead agent-\*.mjs call
- opened: 2026-10-06T02:00Z
- by: brahim-loop
- item: T-029
- asks: whether to retire T-029, whose `reviewerFor`/`builderFor` are imported only by `scripts/agent-start.mjs` and `agent-finish.mjs` (see D-20261006-01); the live scripts `reserved-classes.mjs` and `pr-ready.mjs` import only `ghSpawn` and `titleRoutes`
- options: retire | keep
- default-if-silent: retire
- expires: 2026-10-13
- ANSWER: retire
- answered: 2026-10-08T14:16Z

## D-20261007-02 Q5: who chooses the section-curve discretisation tolerance
- opened: 2026-10-07T19:25Z
- by: brahim
- item: Q5
- asks: The discretisation tolerance for section curves — mine to choose and document?
- context: When the editor draws a cut through the building (a section), a curved edge is drawn as many short
  straight pieces. The tolerance is how far those pieces may stray from the true curve. It only changes
  how the drawing looks; no quantity is ever computed from it, and the exact edge's identity travels beside it.
  builder: the builder picks one fixed value, writes it in the section design doc and checks it in a test.
  owner: you choose the value. The default (builder) is the builder's recommendation; waiting costs little.
- options: builder | owner
- default-if-silent: builder
- expires: 2026-10-15
- ANSWER: builder
- free-text: the builder choses it but he must be aware that bunyan is meant to comprete with revit
- answered: 2026-10-10T18:37Z

## D-20261007-03 Q6: whether to wire the D29 `.bnn` half for v1.0.0
- opened: 2026-10-07T19:25Z
- by: brahim
- item: Q6
- asks: Is the D29 `.bnn` half worth wiring at the measured 2.07×? A scheduling call, not a contract one.
- context: A `.bnn` file is a saved Bunyan document. D29 is a cache of the built 3D shapes; its operations are
  built, but storing it inside the `.bnn` file is not. Measured payoff: 2.07x. Its price: every save costs
  6.64 ms per solid and about 61 MB at the 16,000-solid target, and a cold open of that model stays about
  3 minutes either way.
  no: not wired for v1.0.0; the effort goes to other speed work (instancing, lazy build, multithreading).
  yes: the builder wires it into the file now. It can be added later without breaking saved files, so the
  default (no, the builder's recommendation) closes nothing off.
- options: no | yes
- default-if-silent: no
- expires: 2026-10-15
- ANSWER: yes
- answered: 2026-10-10T18:37Z

## D-20261007-04 Q7: whether `core.copy` deep-copies a host's openings
- opened: 2026-10-07T19:25Z
- by: brahim
- item: Q7
- asks: Does `core.copy` deep-copy a host's openings?
- context: `core.copy` is the command that duplicates an element. Today it refuses to copy a wall that has a door
  or window in it: each opening names its wall by a token containing the wall's id, so copying the
  openings means giving them new identities, which is a ruling (D51) and not a coding detail.
  refuse: copy keeps refusing such walls in v1.0.0. deep-copy: copy also duplicates the openings and
  re-points them at the new wall.
  Why now: this command's arguments freeze at P5 step 6. The default (refuse) is the builder's recommendation.
- options: refuse | deep-copy
- default-if-silent: refuse
- expires: 2026-10-15
- ANSWER: deep-copy
- answered: 2026-10-10T18:37Z

## D-20261007-05 Q8: whether the BASELINE refusal is the right strictness
- opened: 2026-10-07T19:25Z
- by: brahim
- item: Q8
- asks: Is the BASELINE refusal the right strictness? A user sliding a D52 wall must `core.setParams` both endpoints.
- context: A wall is defined by its two end points (D52). The move command refuses to move a wall, because it would
  shift the drawn wall but not those end points, so corners and the billed length would go wrong. To slide
  a wall today, a user edits both end points (`core.setParams`). Measured: move refuses on every element in
  the demo scene, which is why its ribbon button only ever fails (D-20261007-08).
  keep: move keeps refusing walls. translate: move learns to shift a wall's end points itself, which puts
  wall-specific knowledge into the general command layer.
  Cheap to change either way. The default (keep) is the builder's recommendation, to revisit if the move
  tool proves awkward in use.
- options: keep | translate
- default-if-silent: keep
- expires: 2026-10-15
- ANSWER: translate
- free-text: a propre solution myst be found not limited to just either drop moving wals or make a general comand have wal specific knowledge in order to builde a bunyan that can rival Revit,Arhcicad and Rhino
- answered: 2026-10-10T18:37Z

## D-20261007-06 Q9: whether `FamilyDefinition` gets a way to declare billable faces
- opened: 2026-10-07T19:25Z
- by: brahim
- item: Q9
- asks: rule 8 — does `FamilyDefinition` get a way to declare billable faces? Without one, every D61 data-authored family reports the whole-solid area, which D72 measured 1.07×–3.03× wrong.
- context: A family is a reusable kind of object, such as a door type. D61 lets families be written as data instead
  of code. Quantities used for costing need to know which faces of an object count; a data family has no
  way to say so, so it reports the whole solid's area, measured 1.07x to 3.03x wrong (D72).
  reserve: add to the family format a way for data to name the faces that count. no: leave the format as
  it is; data families keep reporting the whole-solid area and could never bill correctly.
  Why now: the family format freezes at P5 step 6; after that this is an amendment across three products.
  The default (reserve) is the builder's recommendation.
- options: reserve | no
- default-if-silent: reserve
- expires: 2026-10-15
- ANSWER: reserve
- answered: 2026-10-10T18:37Z

## D-20261007-07 Q10: whether `Dimension.anchors` excludes the free `point` anchor
- opened: 2026-10-07T19:25Z
- by: brahim
- item: Q10
- asks: rule 17 — should `Dimension.anchors` exclude the free `point` anchor? Two paper anchors give a number no model edit will ever update — this rule's own _"drifts and lies"_, on the one annotation a builder reads AS a measurement.
- context: A dimension is the length label drawn on a plan. Each of its two ends is anchored either to part of the
  model or to a free point on the paper. With two free points the number never updates when the model
  changes, so it can show a wrong length while looking like a measurement.
  narrow: a dimension may only be anchored to the model. keep: free points stay allowed.
  Why now: a one-line change while the shape is a release candidate; after the P5 freeze it is an amendment
  across three products. The default (narrow) is the builder's recommendation.
- options: narrow | keep
- default-if-silent: narrow
- expires: 2026-10-15
- ANSWER: narrow
- answered: 2026-10-10T18:37Z

## D-20261007-08 Q20: which verbs get a button in the generated ribbon
- opened: 2026-10-07T19:25Z
- by: brahim
- item: Q20
- asks: Which verbs deserve a button in the GENERATED ribbon, given that some commands refuse by design? The ribbon is generated from `describeCommands` (D47: _"the ribbon rendered a FORM over `argsSchema` where it should have activated a TOOL"_), so every registered command becomes a control. Two already should not be: `core.array` refuses by design, and `core.move` refuses on every element the demo scene contains (Q8, measured). A button whose every press is a typed failure teaches a user that the ribbon lies.
- context: The ribbon is the row of buttons in the editor. It is generated from the list of commands, so every
  command gets a button. Two should not: `core.array` always refuses (its body comes in v1.0.x), and
  `core.move` refuses on every element of the demo scene (D-20261007-05). Today the app hides
  `core.array` with its own short list (`RIBBON_WITHHELD` in `apps/web/src/App.tsx`).
  app-list: keep that list in the app; cheap and reversible, but it can drift from the commands.
  descriptor-flag: each command declares whether it gets a button; this adds a field to a surface that
  freezes at P5 and that three products read.
  The default (app-list) is the builder's recommendation, to revisit if a third command needs hiding.
- options: app-list | descriptor-flag
- default-if-silent: app-list
- expires: 2026-10-15
- ANSWER:
- answered: 2026-10-18T03:10Z

## D-20261007-11 Q23: whether `agent.query`'s part-scoped filter forces, declares or stays recipe-only
- opened: 2026-10-07T19:25Z
- by: brahim
- item: Q23
- asks: Does `agent.query`'s part-scoped filter FORCE, DECLARE, or stay recipe-only? D66 §3c binds _every aggregate that quantifies over the model_, and T-005 ruled the five it enumerated. `QueryFilter.discipline`/`.materialId` are PART-scoped (D45), so they read built parts and a deferred element is dropped from the result with no signal — measured here: `query({discipline:'structural'})` returns the wall from a full document and 0 rows from a document that built nothing, while the same element is present with `state: 'stale'` in an unfiltered query.
- context: `agent.query` is how an AI agent asks the model questions such as "which elements are structural?".
  To stay fast, the model builds 3D shapes only when needed (D66). The discipline and material filters
  read built shapes, so an element not yet built is left out without any signal. Measured: the same query
  returns the wall from a fully built document and 0 rows from one that built nothing.
  recipe-only: queries never build; the filters are documented as depending on what is built, and narrowed
  to what they can answer. force: the query builds what it needs first, making a cheap call expensive.
  declare: the answer gains a field saying what it could not see.
  Why now: the agent surface freezes at P5; after that a new field is an amendment across three products.
  The default (recipe-only) is the reviewer's recommendation.
- options: recipe-only | force | declare
- default-if-silent: recipe-only
- expires: 2026-10-15
- ANSWER:
- answered: 2026-10-18T03:10Z

## D-20261011-01 whether to restore the §8 marker by hand once, so `main` goes green before diwan's fix
- opened: 2026-10-11T01:20Z
- by: brahim-loop
- item: B-20261011-02
- asks: whether a steward may restore the `scripts/state.mjs` BEGIN marker of `docs/CURRENT_STATE.md` §8 by hand, once, so `pnpm state` can regenerate the block
- context: `main` has been red since 401e22d: a diwan merge script rewrote §8, the state section that `pnpm state`
  owns, with its own marker (B-20261010-03). `pnpm state` now refuses to run because its marker is gone, and the
  protocol forbids hand-editing a script-written block, so no seat can claim work (B-20261011-02).
  restore: a steward puts the one marker line back by hand, runs `pnpm state`, and `main` goes green now;
  the next merge through `agent_merge.py` breaks it again until diwan's fix lands.
  wait: nothing changes until diwan's `agent_merge.py` fix lands; box building stays stopped until then.
  The default (wait) keeps the no-hand-edit rule without exception.
- options: restore | wait
- default-if-silent: wait
- expires: 2026-10-18
- ANSWER:
- answered: 2026-10-19T10:34Z

## D-20261011-02 whether to turn on secret scanning, push protection and Dependabot for public Bunyan
- opened: 2026-10-11T22:10Z
- by: brahim-loop
- item: H-20261011-13
- asks: whether to enable Dependabot alerts, Dependabot security updates, secret scanning and push protection on TheBeamstack/Bunyan
- context: Bunyan is public and all four are off (`docs/HANDOVERS.md#H-20261011-13` carries the measurement).
  With them off, a credential pushed here is neither blocked nor reported, and no vulnerable dependency is
  flagged. Each is a repository admin setting under Settings → Code security; no seat changes repository settings.
  enabled: you switch them on, then write `enabled` here; nothing else changes.
  decline: they stay off and this record closes it; the Custodianship lane will keep reporting it.
  If silent, nothing is enabled and the item becomes a blocker naming the owner action.
- options: enabled | decline
- default-if-silent: none
- expires: 2026-10-18
- ANSWER:
- answered: 2026-10-19T10:34Z

## D-20261012-01 PR #69 (T-033) changes the frozen surface and needs an owner merge
- opened: 2026-10-12T02:10Z
- by: brahim-loop
- item: PR#69
- asks: whether to merge PR #69, which narrows `Dimension.anchors` to model anchors and re-baselines `tests/frozen-surface.snapshot.json`
- context: PR #69 implements your D97 ruling (Q10): a dimension may anchor only to the model, so its number
  re-derives on every edit; other annotations keep the free `point` anchor. It changes a frozen-surface
  declaration (`interface Dimension`, plus a new `type ModelAnchor`), so it carries the
  `needs-operator/contract-touching` and `needs-operator/freeze` labels and no seat may merge it alone.
  The builder reports `pnpm verify` green; CI is green on the head. It is `risk: high`, so a dedicated
  `hmdnah` review still runs before any merge.
  merge: a reviewer checks it and merges it with your sign-off. changes: it stays open for a fix. close: it is dropped.
  The default (changes) merges nothing without you.
- options: merge | changes | close
- default-if-silent: changes
- expires: 2026-10-19
- ANSWER:
- answered: 2026-10-20T00:33Z

## D-20261012-02 PR #70 (T-034) changes the frozen surface and needs an owner merge
- opened: 2026-10-12T02:40Z
- by: brahim-loop
- item: PR#70
- asks: whether to merge PR #70, which adds an optional `FamilyPart.exposedFaces` and re-baselines `tests/frozen-surface.snapshot.json`
- context: PR #70 implements your `reserve` answer to D-20261007-06 (Q9): a family part can name its billable
  faces by their role on the part's base shape, never by area or index; absent means the whole solid, `[]`
  means none, and nothing reads it in v1.0.0. It changes a frozen-surface declaration (`interface FamilyPart`,
  plus a new `type FamilyFaceSelector`), so it carries the `needs-operator/contract-touching` and
  `needs-operator/freeze` labels. It and PR #69 both rewrite the snapshot, so whichever merges second is
  rebased and re-baselined first. It is `risk: high`, so a dedicated `hmdnah` review still runs before any merge.
  merge: a reviewer checks it and merges it with your sign-off. changes: it stays open for a fix. close: it is dropped.
  The default (changes) merges nothing without you.
- options: merge | changes | close
- default-if-silent: changes
- expires: 2026-10-19
- ANSWER:
- answered: 2026-10-20T00:33Z

## D-20261012-03 Q8 follow-up: which mechanism moves a D52 wall
- opened: 2026-10-12T01:45Z
- by: zayd
- item: Q8a
- asks: which mechanism lets `core.move`, `core.rotate` and `core.copy` move a D52 wall without wall knowledge in the verbs (`docs/design/P4.5_baseline_move_design.md` §5)
- context: You ruled that walls must move without the general commands knowing what a wall is (D95). Today
  every move, copy and rotate of a wall refuses (8 of 8 on the demo scene, design §1).
  annotation: each parameter declares whether it is a position, and the commands move every declared
  position; a wall marks its two end points. Works for data-authored families too. Mirroring a wall stays
  refused. hook: each object type supplies its own "apply this movement" function, like Revit; it can
  mirror a wall, but a data-authored family cannot supply one. both: reserve the two. fold: keep a separate
  placement and make the wall's other calculations read it; nothing frozen changes, but the end points
  shown to users and agents would no longer be where the wall is.
  annotation, hook and both each add a field to a contract that freezes at P5 step 6, so they must land
  before it. The default (annotation) is the builder's recommendation.
- options: annotation | hook | both | fold
- default-if-silent: annotation
- expires: 2026-10-19
- ANSWER:
- answered: 2026-10-20T00:33Z

## D-20261012-04 Q8 follow-up: whether moving a wall drags the walls joined to it
- opened: 2026-10-12T01:45Z
- by: zayd
- item: Q8b
- asks: whether `core.move` on a wall also moves the ends of the walls joined to it (`docs/design/P4.5_baseline_move_design.md` §7)
- context: When a wall moves, the walls meeting it at a corner can stay put (the corner opens) or stretch
  to follow it, which is what Revit does by default (unverified here).
  detach: the command moves only the wall asked for; the editor's drag gesture can still make neighbours
  follow, as its corner-drag does today, in one undo. follow: the command itself moves the neighbours'
  ends, which means the general command must know how walls join, the thing D95 ruled out.
  The default (detach) is the builder's recommendation; it changes no frozen contract either way.
- options: detach | follow
- default-if-silent: detach
- expires: 2026-10-19
- ANSWER:
- answered: 2026-10-20T00:33Z

## D-20261012-05 Q6 follow-up: whose saved geometry cache a file may restore
- opened: 2026-10-12T02:59Z
- by: zayd
- item: Q6a
- asks: which `.bnn` files may restore solids from their geometry cache (`docs/design/P5_step9_D29_bnn_cache_design.md` §2e)
- context: The cache stores built 3D shapes inside the saved file so it opens about twice as fast. Its check proves
  the shapes match their names, but anyone who writes a file can also write shapes that are not what the design
  would build, with a check that passes. A recipient would then see, and bill quantities from, a building that
  is not the one described.
  own: only files this browser installation wrote restore from the cache; a file someone sends you opens at
  today's speed, built from the design. any: every file's cache is used; fastest, and a sent file can show
  geometry its design does not describe. verify: every file's cache is used for the first view, then everything
  is rebuilt in the background and compared; correct, but the background rebuild competes with editing.
  The default (own) is the builder's recommendation; it changes no frozen contract either way.
- options: own | any | verify
- default-if-silent: own
- expires: 2026-10-19
- ANSWER:
- answered: 2026-10-20T00:33Z

## D-20261012-06 Q6 follow-up: what code change discards a saved geometry cache
- opened: 2026-10-12T02:59Z
- by: zayd
- item: Q6b
- asks: which identity of the app's code a geometry cache is tied to (`docs/design/P5_step9_D29_bnn_cache_design.md` §2d)
- context: A cached shape is only right if the code that built it is the code that would build it now. A fix to
  how a wall is built changes the shape without changing anything in the file.
  bundle: the cache records a fingerprint of the shipped app; every update discards every cache, so the first
  open after an update is today's full rebuild. version: the cache records each object type's version
  number; caches survive updates, but a fix shipped without a version bump keeps showing the old shape.
  The default (bundle) is the builder's recommendation; it changes no frozen contract either way.
- options: bundle | version
- default-if-silent: bundle
- expires: 2026-10-19
- ANSWER:
- answered: 2026-10-20T00:33Z

## D-20261012-07 Q6 follow-up: whether autosave snapshots carry the geometry cache
- opened: 2026-10-12T02:59Z
- by: zayd
- item: Q6c
- asks: whether autosave writes the geometry cache into its snapshots (spec §7; `docs/design/P5_step9_D29_bnn_cache_design.md` §5)
- context: Autosave keeps the last five snapshots of the open document in browser storage for crash recovery.
  At the 16,000-solid target the cache is about 61 MB uncompressed, so five snapshots carrying it are about
  305 MB of browser storage.
  omit: snapshots keep the design only; recovering after a crash rebuilds the model, as today. include:
  snapshots carry the cache, so a recovered session opens about twice as fast, at five times the storage.
  The default (omit) is the builder's recommendation; the spec says include today and is amended either way.
- options: omit | include
- default-if-silent: omit
- expires: 2026-10-19
- ANSWER:
- answered: 2026-10-20T00:33Z

## D-20261020-01 PR #69 (T-033) is merge-ready again and needs an owner merge
- opened: 2026-10-20T01:05Z
- by: brahim-loop
- item: PR#69
- asks: whether to merge PR #69 at head 7b089d0, which narrows `Dimension.anchors` to model anchors and re-baselines `tests/frozen-surface.snapshot.json`
- context: D-20261012-01 asked this and expired on its default `changes`, so the PR stayed open. Since then
  the builder merged `main` into it (it had conflicts, in docs only); `pnpm verify` is green on the new head
  and the frozen-surface snapshot did not need re-baselining. It still implements your D97 ruling (Q10) and
  still changes a frozen declaration, so it carries `needs-operator/contract-touching` and
  `needs-operator/freeze` and no seat may merge it without you. A dedicated `hmdnah` review runs either way.
  merge: a reviewer checks it and merges it with your sign-off. changes: it stays open for a fix. close: it is dropped.
  The default (changes) merges nothing without you.
- options: merge | changes | close
- default-if-silent: changes
- expires: 2026-10-27
- ANSWER: changes
- free-text: GitHub shows merge conflicts; resolve them and ask again when clean
- answered: 2026-10-20T20:53Z

## D-20261020-02 PR #70 (T-034) is merge-ready again and needs an owner merge
- opened: 2026-10-20T01:25Z
- by: brahim-loop
- item: PR#70
- asks: whether to merge PR #70 at head d31a985, which adds an optional `FamilyPart.exposedFaces` and re-baselines `tests/frozen-surface.snapshot.json`
- context: D-20261012-02 asked this and expired on its default `changes`, so the PR stayed open. Since then
  the builder merged `main` into it (it had conflicts, in docs only); `pnpm verify` is green on the new head
  and the frozen-surface snapshot did not need re-baselining. It still implements your `reserve` answer to
  D-20261007-06 (Q9) and still changes a frozen declaration, so it carries `needs-operator/contract-touching`
  and `needs-operator/freeze`. It and PR #69 (D-20261020-01) both rewrite the snapshot, so whichever merges
  second is re-baselined first. A dedicated `hmdnah` review runs either way.
  merge: a reviewer checks it and merges it with your sign-off. changes: it stays open for a fix. close: it is dropped.
  The default (changes) merges nothing without you.
- options: merge | changes | close
- default-if-silent: changes
- expires: 2026-10-27
- ANSWER: changes
- free-text: GitHub shows merge conflicts; resolve them and ask again when clean
- answered: 2026-10-20T20:53Z

## D-20261020-03 PR #93 (T-050) reserves the wall-motion field and needs an owner merge
- opened: 2026-10-20T04:52Z
- by: brahim-loop
- item: PR#93
- asks: whether to merge PR #93 at head 91ac825, which adds an optional `ParamField.motion` and re-baselines `tests/frozen-surface.snapshot.json`
- context: This is the first half of making walls movable, the mechanism your D95 ruling asked for and
  D-20261012-03 settled on its default `annotation`: each parameter may declare that it is a position, so the
  general move, rotate and copy commands can move it without knowing what a wall is. This PR only adds that
  optional field to a contract that freezes at P5 step 6; nothing sets or reads it yet (T-051 does, after it).
  It must land before the freeze, so it carries `needs-operator/contract-touching` and `needs-operator/freeze`.
  It, PR #69 and PR #70 all rewrite the snapshot, so whichever merges later is re-baselined first.
  A dedicated `hmdnah` review runs either way.
  merge: a reviewer checks it and merges it with your sign-off. changes: it stays open for a fix. close: it is dropped,
  and walls stay unmovable by the move commands. The default (changes) merges nothing without you.
- options: merge | changes | close
- default-if-silent: changes
- expires: 2026-10-27
- ANSWER: changes
- free-text: GitHub shows merge conflicts; resolve them and ask again when clean
- answered: 2026-10-20T20:53Z

## D-20261020-04 PR #69 (T-033) no longer conflicts and needs an owner merge
- opened: 2026-10-20T20:53Z
- by: brahim-loop
- item: PR#69
- asks: whether to merge PR #69 at head 4a6d4df, which narrows `Dimension.anchors` to model anchors and re-baselines `tests/frozen-surface.snapshot.json`
- context: You answered D-20261020-01 `changes`: resolve the conflicts and ask again. A builder turn merged `main`
  into it; the conflicts were in docs only, and the frozen-surface snapshot did not need re-baselining again.
  GitHub now reports it mergeable with no conflicts, `pnpm verify` is green on the new head, and both CI checks pass.
  It still implements your D97 ruling (Q10) and changes a frozen declaration, so it carries
  `needs-operator/contract-touching` and `needs-operator/freeze`. PR #69, #70 and #93 each rewrite the snapshot,
  so whichever merges later is re-baselined first. A dedicated `hmdnah` review runs either way.
  merge: a reviewer checks it and merges it with your sign-off. changes: it stays open for a fix. close: it is dropped.
  The default (changes) merges nothing without you.
- options: merge | changes | close
- default-if-silent: changes
- expires: 2026-10-27
- ANSWER:
- answered: 2026-10-28T04:02Z

## D-20261020-05 PR #70 (T-034) no longer conflicts and needs an owner merge
- opened: 2026-10-20T20:53Z
- by: brahim-loop
- item: PR#70
- asks: whether to merge PR #70 at head 25c8f8d, which adds an optional `FamilyPart.exposedFaces` and re-baselines `tests/frozen-surface.snapshot.json`
- context: You answered D-20261020-02 `changes`: resolve the conflicts and ask again. A builder turn merged `main`
  into it; the conflicts were in docs only, and the frozen-surface snapshot did not need re-baselining again.
  GitHub now reports it mergeable with no conflicts, `pnpm verify` is green on the new head, and both CI checks pass.
  It still implements your `reserve` answer to D-20261007-06 (Q9) and changes a frozen declaration, so it carries
  `needs-operator/contract-touching` and `needs-operator/freeze`. PR #69, #70 and #93 each rewrite the snapshot,
  so whichever merges later is re-baselined first. A dedicated `hmdnah` review runs either way.
  merge: a reviewer checks it and merges it with your sign-off. changes: it stays open for a fix. close: it is dropped.
  The default (changes) merges nothing without you.
- options: merge | changes | close
- default-if-silent: changes
- expires: 2026-10-27
- ANSWER:
- answered: 2026-10-28T04:02Z

## D-20261020-06 PR #93 (T-050) no longer conflicts and needs an owner merge
- opened: 2026-10-20T20:53Z
- by: brahim-loop
- item: PR#93
- asks: whether to merge PR #93 at head fb7638e, which adds an optional `ParamField.motion` and re-baselines `tests/frozen-surface.snapshot.json`
- context: You answered D-20261020-03 `changes`: resolve the conflicts and ask again. A builder turn merged `main`
  into it; the conflicts were in docs only, and the frozen-surface snapshot did not need re-baselining again.
  GitHub now reports it mergeable with no conflicts and `pnpm verify` is green on the new head; its main CI
  check was still queued when this was written, and the merge entrypoint refuses a red PR whatever you answer.
  It is the first half of making walls movable (D95, D-20261012-03): an optional field nothing reads yet, which
  must land before the P5 freeze, so it carries `needs-operator/contract-touching` and `needs-operator/freeze`.
  PR #69, #70 and #93 each rewrite the snapshot, so whichever merges later is re-baselined first.
  A dedicated `hmdnah` review runs either way.
  merge: a reviewer checks it and merges it with your sign-off. changes: it stays open for a fix. close: it is dropped,
  and walls stay unmovable by the move commands. The default (changes) merges nothing without you.
- options: merge | changes | close
- default-if-silent: changes
- expires: 2026-10-27
- ANSWER:
- answered: 2026-10-28T04:02Z

## D-20261021-01 zayd's 7-day-old claim on T-037 has had no commit since 2026-10-14
- opened: 2026-10-21T16:50Z
- by: brahim-loop
- item: T-037
- asks: whether to release zayd's claim on T-037 so a later builder resumes it from its existing branch
- context: T-037 (Q5, the section chord tolerance) is PR #72; its branch's newest commit is the claim of
  2026-10-14. It is stuck because the box builder may not run the golden seeder (B-20261012-03), and PR #72
  conflicts with `main`. release frees the claim and keeps the branch, so whichever builder can run the seeder
  (a pc seat, or the box once allowed) carries on from that work; keep leaves it with zayd. Either way the
  blocker still holds T-037 until the seeder runs.
- options: release | keep
- default-if-silent: keep
- expires: 2026-10-28
- ANSWER:
- answered: 2026-10-29T07:02Z

## D-20261023-01 zayd's claim on T-025 has had no commit since 2026-10-06
- opened: 2026-10-23T19:14Z
- by: brahim-loop
- item: T-025
- asks: whether to release zayd's claim on T-025 so its branch stops reading as live work
- context: T-025 fixed the old node turn engine, which was retired on your answer to D-20261006-01; its
  PR #54 was closed unmerged on 2026-10-08 and the row is `blocked` as superseded. The claim on
  `task/T-025-review-keeps-an-owner-gated-row-at-revie` still shows on every cycle sheet as live. release
  frees the claim and keeps the branch; keep leaves it with zayd. Neither changes any code or unblocks the row.
- options: release | keep
- default-if-silent: keep
- expires: 2026-10-30
- ANSWER:
- answered: 2026-10-31T02:02Z

## D-20261028-01 PR #69 (T-033) is conflict-free again and needs an owner merge
- opened: 2026-10-28T05:40Z
- by: brahim-loop
- item: PR#69
- asks: whether to merge PR #69 at head 6930c96, which narrows `Dimension.anchors` to model anchors and re-baselines `tests/frozen-surface.snapshot.json`
- context: D-20261020-04 expired unanswered on 2026-10-27, so its default `changes` applied and the PR stayed open.
  It then conflicted with `main` again; a zayd turn on 2026-10-28 merged `main` into it (docs-only conflicts,
  snapshot untouched). GitHub reports it MERGEABLE and both CI checks pass. It implements your D97 ruling (Q10)
  and changes a frozen declaration, so it carries `needs-operator/contract-touching` and `needs-operator/freeze`.
  PR #69, #70 and #93 each rewrite the snapshot, so whichever merges later is re-baselined first.
  merge: a dedicated `hmdnah` review checks it and merges it with your sign-off. changes: it stays open.
  close: it is dropped. The default (changes) merges nothing without you.
- options: merge | changes | close
- default-if-silent: changes
- expires: 2026-11-04
- ANSWER: merge
- free-text: owner 2026-11-02 in the coordinator session: "Merge all three (Recommended)"
- answered: 2026-11-06T02:05Z

## D-20261028-02 PR #70 (T-034) is conflict-free again and needs an owner merge
- opened: 2026-10-28T05:40Z
- by: brahim-loop
- item: PR#70
- asks: whether to merge PR #70 at head 7760e34, which adds an optional `FamilyPart.exposedFaces` and re-baselines `tests/frozen-surface.snapshot.json`
- context: D-20261020-05 expired unanswered on 2026-10-27, so its default `changes` applied and the PR stayed open.
  It then conflicted with `main` again; a zayd turn on 2026-10-28 merged `main` into it (docs-only conflicts,
  snapshot untouched). GitHub reports it MERGEABLE and both CI checks pass. It implements your `reserve` answer
  to D-20261007-06 (Q9) and changes a frozen declaration, so it carries `needs-operator/contract-touching` and
  `needs-operator/freeze`. PR #69, #70 and #93 each rewrite the snapshot, so whichever merges later is re-baselined first.
  merge: a dedicated `hmdnah` review checks it and merges it with your sign-off. changes: it stays open.
  close: it is dropped. The default (changes) merges nothing without you.
- options: merge | changes | close
- default-if-silent: changes
- expires: 2026-11-04
- ANSWER: merge
- free-text: owner 2026-11-02 in the coordinator session: "Merge all three (Recommended)"
- answered: 2026-11-05T06:57Z

## D-20261028-03 PR #93 (T-050) is conflict-free again and needs an owner merge
- opened: 2026-10-28T05:40Z
- by: brahim-loop
- item: PR#93
- asks: whether to merge PR #93 at head ae868a6, which adds an optional `ParamField.motion` and re-baselines `tests/frozen-surface.snapshot.json`
- context: D-20261020-06 expired unanswered on 2026-10-27, so its default `changes` applied and the PR stayed open.
  It then conflicted with `main` again; a zayd turn on 2026-10-28 merged `main` into it (docs-only conflicts,
  snapshot untouched). GitHub reports it MERGEABLE; its `PR shape` check passes and its main CI check was still
  running when this was written, and the merge entrypoint refuses a red PR whatever you answer. It is the first
  half of making walls movable (D95, D-20261012-03): an optional field nothing reads yet, which must land before
  the P5 freeze, so it carries `needs-operator/contract-touching` and `needs-operator/freeze`.
  PR #69, #70 and #93 each rewrite the snapshot, so whichever merges later is re-baselined first.
  merge: a dedicated `hmdnah` review checks it and merges it with your sign-off. changes: it stays open.
  close: it is dropped, and walls stay unmovable by the move commands. The default (changes) merges nothing without you.
- options: merge | changes | close
- default-if-silent: changes
- expires: 2026-11-04
- ANSWER: merge
- free-text: owner 2026-11-02 in the coordinator session: "Merge all three (Recommended)"
- answered: 2026-11-05T06:55Z

## D-20261029-01 [public] the public repository description carries a stray `**`, and only you can change it
- opened: 2026-10-29T19:10Z
- by: brahim-loop
- item: PR#65
- asks: whether to set Bunyan's GitHub description to `browser-native, serverless parametric BIM/CAD authoring platform for building design`
- context: `gh api repos/TheBeamstack/Bunyan --jq .description` reads
  `browser-native, serverless parametric **BIM/CAD authoring platform for building design`, with an unpaired `**`.
  The Custodianship lane reported it as handover
  H-20261011-15 in PR #65, which can never merge (it now conflicts with `main`, and the merge entrypoint misreads its
  `custodianship/T-007` branch, B-20261011-06), so PR #65 is closed and this record replaces it.
  set: a loop sets the description to the text above, the current one with the `**` removed and nothing else changed.
  leave: the description stays as it is. A repository's public text is an owner-only class, so nothing changes without you.
- options: set | leave
- default-if-silent: leave
- expires: 2026-11-05
- ANSWER: set
- free-text: owner 2026-11-02 in the coordinator session: "Set (Recommended)"
- answered: 2026-11-03T22:33Z

## D-20261102-01 zayd's claim on T-067 has had no commit since 2026-10-26
- opened: 2026-11-02T07:34Z
- by: brahim-loop
- item: T-067
- asks: whether to release zayd's claim on T-067 so its branch stops reading as live work
- context: T-067 takes the 16k entries clone off the named save's main thread, the row that unblocks PR #116
  (B-20261025-02) and PR #120 (B-20261026-01). zayd's claim on `task/T-067-a-named-save-names-its-carried-cache-ent`
  last committed `2aee811` on 2026-10-26 and has no PR; start cannot hand it back to zayd (B-20261026-02,
  B-20261027-01, both waiting on a diwan `agent_start.py` fix). release frees the claim and keeps the branch for
  the next builder; keep leaves it with zayd. Neither changes code, and neither clears those blockers.
- options: release | keep
- default-if-silent: keep
- expires: 2026-11-09
- ANSWER: keep
- free-text: coordinator correction 2026-11-18: the 11-02 technical answer "release" was never acted on (no tool releases a claim and keeps its branch); keep, so zayd resumes T-067
- answered: 2026-11-18T06:48Z

## D-20261118-01 T-067's 200 ms named-save bar still fails; whether to cut scene.json assembly into the zip worker as its own row
- opened: 2026-11-18T15:10Z
- by: brahim
- item: T-067
- asks: whether to add a row that moves scene.json assembly off the main thread into the zip worker, so T-067 can meet its 200 ms bar
- context: When you save a named file in Bunyan, the browser's main thread freezes while the file is built. T-067's acceptance test needs that freeze to stay under 200 ms on a 16k-element model. zayd's turn on 2026-11-18 measured 89.5-300 ms (B-20261118-01), so the test passes in some runs and fails in others. The largest remaining step is assembling scene.json on the main thread (48.7-122.8 ms). The candidate fix named in T-067's own note is to do that assembly inside the zip worker. cut-row: the steward adds that as a new ready box row, and T-067 waits on it, then re-runs its bar. hold: T-067 stays blocked and nothing is cut. T-065, T-064 and T-066 queue behind T-067 either way.
- options: cut-row | hold
- default-if-silent: cut-row
- expires: 2026-11-25
- directions-read: none in force
- derived: cut-row from P-20261118-01 — T-067 missed its 200 ms bar (B-20261118-01); the design names scene.json assembly in the zip worker as the next cut, the bar unchanged
- ANSWER:
- answered: 2026-11-22T00:35Z

## D-20261118-02 Nothing is ready for the box builder; whether the steward proposes the next milestone
- opened: 2026-11-18T16:04Z
- by: brahim
- item: queue
- asks: whether the steward proposes M-bunyan-02 from the next spec phase while every box row waits
- context: Bunyan's box lane has no row a builder can take. M-bunyan-01 (T-033, T-034, T-050) is done. T-067 waits on your answer to D-20261118-01, and T-064, T-065 and T-066 queue behind it. T-069 waits on B-20261106-01, a permission only you can grant (docker and the OCCT install in the loop's settings). T-023 needs the pc. propose: the steward drafts M-bunyan-02 from the spec's next phase in docs/MILESTONES.toml with approved left empty, and cuts no row from it until you approve it. wait: the lane idles until D-20261118-01 or B-20261106-01 moves.
- options: propose | wait
- default-if-silent: propose
- expires: 2026-11-25
- directions-read: none in force
- derived: propose from P-20261118-02 — no box row is claimable; the steward drafts the next milestone unapproved and cuts no row from it
- ANSWER:
- answered: 2026-11-22T00:37Z

## D-20261120-01 zayd's claim on T-069 has had no commit since 2026-11-06
- opened: 2026-11-20T00:04Z
- by: brahim
- item: T-069
- asks: whether to release zayd's claim on T-069 so its branch stops reading as live work
- context: T-069 carries section points across the wasm boundary, which needs a kernel relink. zayd's claim on task/T-069-section-points-cross-the-wasm-boundary-a last committed on 2026-11-06 and has no PR, because the relink needs docker and the OCCT install, which the box loop's permissions refuse (B-20261106-01, a permission only you can grant). release frees the claim and keeps the branch for the next builder; keep leaves it with zayd. Neither grants the permission, so T-069 stays stopped until B-20261106-01 is performed either way.
- options: release | keep
- default-if-silent: keep
- expires: 2026-11-27
- directions-read: none in force
- derived: release from P-20261118-03 — zayd's T-069 claim has had no commit since 2026-11-06, past P-03's 7 days
- ANSWER:
- answered: 2026-11-22T03:07Z

## D-20261123-01 Nothing is ready for the box builder; every Bunyan row waits on a diwan fix or an owner permission
- opened: 2026-11-23T15:07Z
- by: brahim
- item: queue
- asks: whether the steward treats T-067's blocker B-20261122-01 as moot, now that T-070 is merged, so the T-067 chain can move before diwan's state.py fix
- context: No Bunyan row can be claimed on the box. T-067, and T-064, T-065 and T-066 behind it, are held by B-20261122-01. That blocker only exists so T-067 waits on T-070, and T-070 merged in PR #134. T-069 and T-072 need two owner permissions: B-20261122-09 (podman and the OCCT install in the session) and B-20261123-03 (cgroup cpu and memory delegation, so podman can cap the build). T-023 needs the pc. The next-milestone proposal that P-20261118-02 calls for is held by B-20261122-07, a diwan fix. moot: the steward releases zayd's stale T-067 claim and makes T-067 ready again with T-070 done, then the next box builder resumes its branch. B-20261122-01 stays open for diwan. wait: the lane idles until diwan fixes state.py or you grant a permission.
- options: moot | wait
- default-if-silent: wait
- expires: 2026-11-30
- directions-read: P-20261118-01, P-20261118-02, P-20261118-03, P-20261118-04, P-20261118-05 — none answers this
- ANSWER: moot
- answered: 2026-11-24T13:04Z

## D-20261124-01 Nothing is ready for the box builder; T-067 and the M-bunyan-04 proposal wait on blockers whose work is already done
- opened: 2026-11-24T13:05Z
- by: brahim
- item: queue
- asks: whether the steward clears B-20261122-01 and B-20261122-02 on the performers' behalf, since the work each needs is already done, so T-067 and the M-bunyan-04 proposal can move
- context: After your moot answer on D-20261123-01 the steward released T-067 and set its depends-on to T-062, T-063, T-070, which is what B-20261122-01 asked diwan to allow. T-067 still cannot be claimed: start skips it for B-20261122-01, and state.py holds it for B-20261118-02 (a diwan fix to agent_finish.py --incomplete). B-20261122-02's need, a builder fix, was done by T-071 (PR #133 merged), but state.py would not let zayd clear it (B-20261122-07), so the next-milestone proposal P-20261118-02 calls for is also held. The loop rule is that a seat never clears a blocker whose need it did not perform. clear: the steward clears B-20261122-01 and B-20261122-02, naming the edit and PR #133 as evidence, then proposes M-bunyan-04; T-067 still waits for diwan on B-20261118-02. wait: both stay open until diwan ships its state.py fixes, and the lane idles.
- options: clear | wait
- default-if-silent: wait
- expires: 2026-12-01
- directions-read: P-20261118-01, P-20261118-02, P-20261118-03, P-20261118-04, P-20261118-05 — none answers this
- ANSWER: clear
- answered: 2026-11-25T12:03Z

## D-20261125-01 M-bunyan-04's elevation: a section stands in, or a kind elevation view is built
- opened: 2026-11-25T16:06Z
- by: zayd
- item: T-074
- asks: whether M-bunyan-04's vertical view ships as a SectionView or needs a kind elevation view, and if the latter which placement
- context: Under the cut-only ruling (D81) an elevation draws only what its plane cuts, and that plane sits at the world origin, so a house away from the origin gets an empty elevation (measured: 0 curves on four directions; a section through the same house gives 8). D58 ships one plan and one section, which outranks the imp plan's 'one elevation'; the approved milestone names an elevation. section: a SectionView is the vertical view, no code or frozen change. clip-plane: the elevation's plane passes through its clip box, view.ts only, still a section in effect. origin-field: add an origin to the frozen ElevationView, owner-gated. projection: reopen D81 for elevations so they draw the exterior, owner-gated and costly. Full table: docs/design/P5_step6C_plan_section_design.md section 10.
- options: section | clip-plane | origin-field | projection
- default-if-silent: section
- expires: 2026-12-02
- ANSWER: origin-field
- answered: 2026-11-26T16:05Z

## D-20261125-02 M-bunyan-04's elevation: a section stands in, or a true elevation view is built
- opened: 2026-11-25T16:32Z
- by: brahim
- item: M-bunyan-04
- asks: whether the vertical drawing M-bunyan-04 ships is a section through the house or a true outside elevation, and if an elevation which way it is built
- context: The milestone you approved promises a plan and an elevation. Today's elevation only draws what a flat plane through the world origin cuts, so a house placed anywhere else gets a blank drawing (measured: 0 lines on all four sides; a section through the same house draws 8). section: ship a section through the house as the vertical view; works now, no code and no frozen-contract change, but it is a cut, not an outside face. clip-plane: move the elevation's plane through the house; small code change, still looks like a section. origin-field: add a position to the frozen elevation contract so the plane can be placed; needs your sign-off on a frozen file. projection: build a real outside elevation drawing the exterior; reopens ruling D81, the most work. Full table: docs/design/P5_step6C_plan_section_design.md section 10 (on PR #138).
- options: section | clip-plane | origin-field | projection
- default-if-silent: section
- expires: 2026-12-09
- sends: 2026-11-30
- refiles: D-20261125-01
- directions-read: P-20261118-01, P-20261118-02, P-20261118-03, P-20261118-04, P-20261118-05 — none answers this
- ANSWER: origin-field
- answered: 2026-11-26T16:05Z

## D-20261126-01 Nothing is ready for the box builder; T-065 is held by a stale holder only a diwan fix can clear
- opened: 2026-11-26T02:33Z
- by: brahim
- item: queue
- asks: whether the steward re-cuts T-065 as a new row with the same done-when, so the T-064, T-065, T-066 chain can move before diwan fixes state.py
- context: No Bunyan row can be claimed on the box. T-065 is ready but still names zayd as holder, and no steward command can free it (B-20261126-01, B-20261126-02, a diwan fix). T-064 and T-066 wait on T-065. T-074 (PR #138) and the rest of M-bunyan-04 wait on your answer to D-20261125-02. M-bunyan-05 is already proposed and awaits your approval. T-023 needs the pc. recut: the steward adds a new row carrying T-065's exact done-when and spec sections, points T-064 and T-066 at it, and parks T-065 with a reason; the next box builder takes the new row. wait: the chain idles until diwan ships the state.py fix.
- options: recut | wait
- default-if-silent: wait
- expires: 2026-12-10
- sends: 2026-11-30
- directions-read: P-20261118-01, P-20261118-02, P-20261118-03, P-20261118-04, P-20261118-05 — none answers this
- ANSWER: wait
- free-text: moot: T-065 merged 2026-11-28 (#148) and the cache chain is an approved milestone (owner 2026-11-28)
- answered: 2026-12-03T10:04Z

## D-20261126-02 PR #145 changes the frozen elevation contract and needs your merge sign-off
- opened: 2026-11-26T17:36Z
- by: brahim
- item: PR#145
- asks: whether to merge PR #145, which adds an optional origin to the frozen ElevationView so a house away from the world origin gets an elevation
- context: You chose origin-field on D-20261125-02; T-076 builds it and PR #145 is that build. It changes one frozen contract file: ElevationView in packages/document/src/documentation.ts gains an optional origin, and the frozen-surface snapshot moves by that one hash. An elevation with no origin draws exactly as before. The builder measured the off-origin house drawing curves on all four sides where it drew none before, and the full gate green (1114 passed). Choosing the option was not the sign-off on the frozen file; this is. merge: hmdnah reviews it and merges it on your signature. changes: it goes back to the builder with your note. close: the PR is closed and the elevation stays as it is.
- options: merge | changes | close
- default-if-silent: changes
- expires: 2026-12-14
- sends: 2026-11-30
- directions-read: P-20261118-01, P-20261118-02, P-20261118-03, P-20261118-04, P-20261118-05 — none answers this
- ANSWER: merge
- answered: 2026-11-28T03:36Z

## D-20261126-03 Is a door and window schedule two ifcClass-filtered tables, or must it be one table
- opened: 2026-11-26T20:02Z
- by: zayd
- item: T-077
- asks: whether D58's one schedule is met by two ifcClass-filtered tables (doors, windows) or needs one table with a per-row IFC class column
- context: v1.0.0 has a door type and no window type. The recommended model (design P5_step6B section 11) makes a window a door-type opening reclassified IfcWindow, which needs no code. A schedule can already filter by IFC class, so doors and windows come out as two separate tables. To get them in ONE table with a column saying which is which, the frozen schedule column shape must gain an ifcClass column, an owner-gated change that is cheap only before the P5 freeze. two-tables ships with no code change; ifc-column adds the column before the freeze.
- options: two-tables | ifc-column
- default-if-silent: two-tables
- expires: 2026-12-17
- sends: 2026-12-07
- ANSWER: two-tables
- answered: 2026-11-28T03:35Z

## D-20261126-04 M-bunyan-05's door and window schedule: two tables split by IFC class, or one table with a class column
- opened: 2026-11-26T20:21Z
- by: brahim
- item: M-bunyan-05
- asks: whether v1.0.0's one schedule (D58) may be two tables, doors and windows, or must be one table with a column naming each row's IFC class
- context: v1.0.0 has a door type and no window type. T-077 (PR #146) recommends that a window be a door-type opening relabelled IfcWindow, which needs no code. A schedule can already filter by IFC class, so doors and windows come out as two tables. Putting them in one table, with a column saying which row is a door and which a window, needs a new column kind on the schedule contract, which is frozen at P5; that is a change you sign at merge, and cheap only before the freeze. two-tables: the next rows build the fixture counts and the Chrome panel with no contract change. ifc-column: one extra row adds the column first, risk high, and the panel shows one table.
- options: two-tables | ifc-column
- default-if-silent: two-tables
- expires: 2026-12-31
- sends: 2026-12-07
- refiles: D-20261126-03
- directions-read: P-20261118-01, P-20261118-02, P-20261118-03, P-20261118-04, P-20261118-05 — none answers this
- ANSWER: two-tables
- answered: 2026-11-28T03:35Z

## D-20261208-01 How the live plan shows a floor slab under cut-only drawing (D81)
- opened: 2026-12-08T11:38Z
- by: zayd
- item: T-085
- asks: whether M-bunyan-07's slab is shown in the live plan by a separate slab plan cut through the slab, by reversing D81 Q1 so the floor plan also projects what lies below its cut, or by every plan taking a second cut just below its level
- context: Under D81 a plan draws only what its horizontal cut plane passes through. The normal floor plan cuts 1200 mm above the level, so a floor slab (at the level, 280 mm thick) never appears in it: measured 0 slab curves at main (docs/design/P5_step3_slab_design.md section 0, M1). slab-plan adds a second plan whose cut lies inside the slab; it works today with no code, shows the slab outline and its holes, and every line stays clickable, but walls do not appear in that drawing. projection reverses D81 for plans so the floor plan also draws the slab below the cut; those lines cannot be clicked or dimensioned and cost grows faster than the model. floor-cut makes every plan also cut just below its level; it changes every existing plan or needs a new field on a frozen descriptor. The design recommends slab-plan.
- options: slab-plan | projection | floor-cut
- default-if-silent: slab-plan
- expires: 2026-12-15
- ANSWER:
- answered: 2026-12-09T02:03Z refiled: D-20261209-01

## D-20261209-01 How the live plan shows a floor slab under cut-only drawing (D81)
- opened: 2026-12-09T02:03Z
- by: brahim
- item: T-085
- asks: whether M-bunyan-07's floor slab appears in the live plan as a separate slab plan cut through the slab, by reversing D81 so the floor plan also draws what lies below its cut, or by every plan taking a second cut just below its level
- context: Re-files the builder's D-20261208-01 (T-085, PR #159). Under D81 a plan draws only what its cut plane passes through; the floor plan cuts 1200 mm above the level, so a slab at the level never appears (measured 0 slab curves at main, docs/design/P5_step3_slab_design.md section 0). slab-plan: a second plan cut inside the slab shows its outline and holes, works with no code and keeps every line clickable, but walls do not appear in it. projection: reverses D81 for plans; the floor plan also shows the slab below, but those lines cannot be clicked or dimensioned and cost grows faster than the model. floor-cut: every plan also cuts just below its level; it changes every existing plan or adds a field to a frozen descriptor. The design recommends slab-plan.
- options: slab-plan | projection | floor-cut
- default-if-silent: slab-plan
- expires: 2026-12-16
- refiles: D-20261208-01
- directions-read: P-20261118-01, P-20261118-02, P-20261118-03, P-20261118-04, P-20261118-05 — none answers this
- ANSWER: slab-plan
- answered: 2026-12-12T23:34Z

## D-20261209-02 Nothing is ready for the box builder while M-bunyan-07 waits on D-20261209-01
- opened: 2026-12-09T04:03Z
- by: brahim
- item: queue
- asks: whether the steward cuts M-bunyan-07's slab rows that do not depend on how the plan shows a slab now, or the box builder idles until D-20261209-01 is answered
- context: No Bunyan row can be claimed on the box. M-bunyan-06 (the geometry cache) is done. M-bunyan-07's floor slab has one design, T-085 in PR #159, held for your answer to D-20261209-01 (how the plan shows a slab, expires 2026-12-16). M-bunyan-08 (named rooms) is proposed and waits on your approval in docs/MILESTONES.toml. T-023 needs the pc. split-now: the steward cuts rows for the parts of PR #159's design that D-20261209-01 does not touch (the slab type, its layers, openings that cut it, the elevation) and the box builder starts on them, at the risk of rework if the design changes in review. wait: the box builder idles until D-20261209-01 is answered or applies its default on 2026-12-16.
- options: split-now | wait
- default-if-silent: wait
- expires: 2026-12-23
- sends: 2026-12-14
- directions-read: P-20261118-01, P-20261118-02, P-20261118-03, P-20261118-04, P-20261118-05 — none answers this
- ANSWER: wait
- free-text: D-20261209-01 is answered (slab-plan) in the same relay, so the wait ends at once.
- answered: 2026-12-12T23:34Z

## D-20261215-01 how a small practice's house shows its named rooms in the app
- opened: 2026-12-15T07:01Z
- by: brahim
- item: M-bunyan-08
- asks: whether M-bunyan-08 shows each room as a rooms list beside the plan, as a name, number and area label drawn on the plan, or both
- context: M-bunyan-08 gives each room (a Space) a name, a number and a floor area measured live from its walls. The measuring is already built; T-090 and T-091 make it work on a seeded house and need no answer.
    The last two rows, the app's display and its desktop-Chrome check, depend on how rooms are shown.
    list: a rooms panel beside the plan, one line per room (number, name, area), the same shape as the door and window schedule; the cheapest option.
    plan-label: each room's name, number and area drawn inside the room on the plan, drawn by the app only, so the frozen document contract is unchanged.
    both: the panel and the labels, about one more builder turn.
    Either way, area is shown in m2 to two decimals and a room the walls do not close reads 'not enclosed', never 0; say otherwise in free-text.
- options: list | plan-label | both
- default-if-silent: list
- expires: 2026-12-22
- directions-read: P-20261118-01, P-20261118-02, P-20261118-03, P-20261118-04, P-20261118-05 — none answers this
- ANSWER: both
- answered: 2026-12-15T17:10Z

## D-20261216-01 how a plan dimension shows its measured length
- opened: 2026-12-16T06:11Z
- by: brahim
- item: T-098
- asks: whether a plan dimension's number reads in whole millimetres, millimetres to one decimal, or metres to two decimals
- context: M-bunyan-09 draws a dimension on the plan between two wall faces, its number measured live from the model. In the test house the Living room's clear width is 3802.5 mm, and 4802.5 mm after the partition moves.
    mm-whole: reads 3803, then 4803 (Revit's metric default; halves round up).
    mm-one-decimal: reads 3802.5, then 4802.5.
    m-two-decimals: reads 3.80, then 4.80, like the room areas in m2 (D-20261215-01).
    Whatever you choose, a dimension whose wall is deleted reads 'unresolved', never 0 and never its old number, as a room reads 'not enclosed'; say otherwise in free-text. T-098 and T-099 wait on this; T-095 to T-097 do not.
- options: mm-whole | mm-one-decimal | m-two-decimals
- default-if-silent: mm-whole
- expires: 2026-12-23
- directions-read: P-20261118-01, P-20261118-02, P-20261118-03, P-20261118-04, P-20261118-05 — none answers this
- ANSWER: mm-whole
- answered: 2026-12-16T18:34Z

## D-20261216-02 PR #172 (T-095) stores plan dimensions in the document and needs an owner merge
- opened: 2026-12-16T18:35Z
- by: brahim
- item: PR#172
- asks: whether to merge PR #172 at head 78d487e, which adds scene.annotations with create/delete dimension commands and re-baselines tests/frozen-surface.snapshot.json
- context: PR #172 is the first build row of M-bunyan-09, which you approved today. It lets an agent create and delete a dimension between two wall faces through execute; the dimension is stored in a new scene.annotations collection and undone like any other edit. It stores only what the dimension is tied to, never a number. A file with no dimensions saves byte-for-byte as before. Only one line of the frozen-surface snapshot moves (type SceneCollection), so it carries needs-operator/contract-touching and needs-operator/freeze (docs/INVARIANTS.md §2.1). GitHub reports it MERGEABLE and both CI checks pass. Two gaps the PR states openly: it does not check that a face token belongs to its wall, and deleting a wall that a dimension is tied to is not guarded (the drawing will show 'unresolved' per D-20261216-01). merge: a dedicated hmdnah review checks it and merges it with your sign-off. changes: it stays open. close: it is dropped, and T-096 to T-099 cannot follow. The default (changes) merges nothing without you.
- options: merge | changes | close
- default-if-silent: changes
- expires: 2026-12-30
- sends: 2026-12-21
- directions-read: P-20261118-01, P-20261118-02, P-20261118-03, P-20261118-04, P-20261118-05 — none answers this
- ANSWER: merge
- free-text: The PR conflicts with main since T-096 merged: zayd merges main in first, hmdnah reviews that head, then it merges with this sign-off.
- answered: 2026-12-17T12:03Z

## D-20261217-01 Nothing is ready for the box builder until M-bunyan-10 is approved
- opened: 2026-12-17T17:01Z
- by: brahim
- item: queue
- asks: whether the box builder starts on M-bunyan-10 (columns and beams) now, or the lane idles until you approve it in docs/MILESTONES.toml
- context: No Bunyan row can be claimed on the box: every approved milestone through M-bunyan-09 (dimensions, T-099 merged as PR #177 today) is done, and T-023 needs the pc. M-bunyan-10, a small practice's house gets its columns and beams in desktop Chrome, was proposed on 2026-12-16 with approved left empty, and under P-20261118-02 the steward cuts no row from it until you approve it. start: this answer is your approval of M-bunyan-10; the steward decomposes it into rows next cycle and the box builder starts on them. idle: the lane builds nothing until you approve M-bunyan-10 or another milestone.
- options: start | idle
- default-if-silent: idle
- expires: 2026-12-31
- sends: 2026-12-21
- directions-read: P-20261118-01, P-20261118-02, P-20261118-03, P-20261118-04, P-20261118-05 — P-20261118-02 says propose and cut no row before approval, which is done; none answers this
- ANSWER: start
- free-text: Owner 2026-12-18 in the coordinator session: M-bunyan-10 (columns and beams) is approved as proposed.
- answered: 2026-12-18T11:05Z

## D-20261219-01 how the plan shows a small practice's beams
- opened: 2026-12-19T14:16Z
- by: zayd
- item: T-100
- asks: whether M-bunyan-10's beams are shown in a separate beam plan, only in the elevation, or in every floor plan by reopening the cut-only drawing ruling
- context: M-bunyan-10 gives the house columns and beams. A floor plan is a horizontal cut 1200 mm above its level, and v1.0.0 draws only what that cut passes through (D81). A column runs floor to floor, so every floor plan cuts it and draws its outline (measured: 4 lines for a square column, 1 for a round one). A beam hangs just under the floor above, so no floor plan cuts it (measured: 0 lines).
      beam-plan: a second plan of the level above, cut 100 mm below it through the beams, the way you chose to show the slab (D-20261209-01); beams and columns drawn with full identity (measured: 4 lines each); no contract change.
      elevation-only: beams show only in the elevation through the frame; the floor plan shows columns and grid lines.
      projection: every plan also draws what lies above or below its cut, as Revit does; it reverses D81, adds kernel work, its lines cannot be clicked or dimensioned, and its PR needs your merge.
      In all three the grid lines and their names are drawn on the plan by the app only; say otherwise in free-text.
- options: beam-plan | elevation-only | projection
- default-if-silent: beam-plan
- expires: 2027-01-05
- sends: 2026-12-21
- directions-read: P-20261118-01, P-20261118-02, P-20261118-03, P-20261118-04, P-20261118-05 — none answers this
- ANSWER: beam-plan
- answered: 2026-12-21T15:05Z

## D-20261219-02 whether a beam's ends follow the grid lines it spans
- opened: 2026-12-19T14:16Z
- by: zayd
- item: M-bunyan-10
- asks: whether a v1.0.0 beam keeps its ends where they were drawn when a grid line moves, or follows the grid intersections its ends are tied to
- context: M-bunyan-10's columns sit on a grid intersection and follow it when a grid line moves; that already works at main (measured: a column on grids A and 1 moved 2000 mm with A). A beam is drawn from one point to another. This is separate from D-20261219-01, which asks how beams are drawn on the plan.
      fixed-ends: a beam's ends are points it keeps; moving a grid line moves the columns but not the beams between them, which are then moved by hand; no contract change; meets M-bunyan-10 as you approved it.
      grid-ends: each beam end may also be tied to a grid intersection and follows it like a column; it adds a new kind of constraint to the document contract that freezes at P5, so its PR waits on your merge, and costs about two more builder turns.
      Either way a beam's height follows its level, and a column's span follows its base and top levels.
- options: fixed-ends | grid-ends
- default-if-silent: fixed-ends
- expires: 2027-01-12
- sends: 2026-12-28
- directions-read: P-20261118-01, P-20261118-02, P-20261118-03, P-20261118-04, P-20261118-05 — none answers this
- ANSWER: grid-ends
- answered: 2026-12-21T15:05Z

## D-20261219-03 Nothing is ready for the box builder until D-20261219-01 is answered
- opened: 2026-12-19T14:29Z
- by: brahim
- item: queue
- asks: whether the box builder waits for your answer to D-20261219-01 and D-20261219-02 (M-bunyan-10's beam-plan and beam-end questions), or the steward proposes the next milestone so the builder has other work meanwhile
- context: M-bunyan-10 (columns and beams) is cut design-first: T-100's design is PR #178, held by D-20261219-01 (how beams appear on the plan, default beam-plan) and D-20261219-02 (whether beam ends follow grids, default fixed-ends). Its four build rows are cut only after that design merges. T-023 needs the pc. wait: the box builds nothing until those answers or their defaults land. propose-next: the steward proposes M-bunyan-11 in docs/MILESTONES.toml with approved left empty, for your approval; no row is cut from it before you approve it.
- options: wait | propose-next
- default-if-silent: wait
- expires: 2027-01-16
- sends: 2026-12-28
- directions-read: P-20261118-01, P-20261118-02, P-20261118-03, P-20261118-04, P-20261118-05 — P-20261118-02 says propose and cut no row before approval; none answers this
- ANSWER: propose-next
- free-text: D-20261219-01 (beam-plan) and D-20261219-02 (grid-ends) are answered in the same relay, so T-100's design proceeds too; propose M-bunyan-11 with approved left empty for the owner.
- answered: 2026-12-21T15:49Z

## D-20261222-01 PR #182 (T-103) lets a grid binding name one end of an element and needs an owner merge
- opened: 2026-12-22T03:41Z
- by: brahim
- item: PR#182
- asks: whether to merge PR #182 at head 04c4d88, which adds an optional end to DatumConstraint and an optional gridPoints to BuildContext, and re-baselines tests/frozen-surface.snapshot.json
- context: PR #182 is T-103, a row of M-bunyan-10 (columns and beams). It lets a grid binding name one end of an element ('start' or 'end'), so a later row (T-106) can make a beam follow the grid intersections its ends are tied to. Three frozen declarations move: DatumConstraint (entities.ts) gains an optional end, BuildContext (types.ts) gains an optional gridPoints, and gridPointOf (scene.ts) skips end-scoped constraints. So it carries needs-operator/contract-touching and needs-operator/freeze (docs/INVARIANTS.md 2.1). The geometry cache scheme moves from bnnc1 to bnnc2, so every saved .bnn cache is ignored and rebuilt once. core.createConstraint refuses end on a base/top constraint with INVALID_ARGS. The builder reports pnpm verify passed (1209 tests). GitHub reports it MERGEABLE; the PR-shape check passed and the geometry-harness check was still running when this was filed. Gaps the PR states: nothing reads gridPoints yet (T-106), and requireColumnGrids still counts an end-scoped constraint on a column. merge: a dedicated hmdnah review checks it and merges it with your sign-off. changes: it stays open. close: it is dropped, and T-106 cannot follow. The default (changes) merges nothing without you.
- options: merge | changes | close
- default-if-silent: changes
- expires: 2027-01-07
- sends: 2026-12-28
- directions-read: P-20261118-01, P-20261118-02, P-20261118-03, P-20261118-04, P-20261118-05 — none answers this
- ANSWER: merge
- free-text: Owner sign-off: merge PR #182 (grid-ends, as answered in D-20261219-02).
- answered: 2026-12-23T16:20Z

## D-20261222-02 Nothing is ready for the box builder until M-bunyan-11 is approved or PR #182 is answered
- opened: 2026-12-22T07:03Z
- by: brahim
- item: queue
- asks: whether the box builder starts on M-bunyan-11 (the upper storey) now, or the lane idles until your answer to D-20261222-01 frees T-106; a follow-up to D-20261217-01, which approved M-bunyan-10 the same way
- context: No Bunyan row can be claimed on the box: T-107 merged today as PR #185, M-bunyan-10's last row T-106 depends on T-103, whose PR #182 waits on your merge answer in D-20261222-01, and T-023 needs the pc. M-bunyan-11, a small practice's house gets its upper storey in desktop Chrome, is proposed in docs/MILESTONES.toml with approved left empty, and under P-20261118-02 the steward cuts no row from it until you approve it. start: this answer is your approval of M-bunyan-11; the steward decomposes it into rows next cycle and the box builder starts on them. idle: the box builds nothing until D-20261222-01 is answered or you approve M-bunyan-11.
- options: start | idle
- default-if-silent: idle
- expires: 2027-01-28
- sends: 2027-01-04
- directions-read: P-20261118-01, P-20261118-02, P-20261118-03, P-20261118-04, P-20261118-05 — P-20261118-02 says propose and cut no row before approval, which is done; none answers this
- ANSWER: start
- free-text: M-bunyan-11 is approved (2026-12-23).
- answered: 2026-12-23T16:19Z

## D-20261223-01 How a door holds its height when its wall grows
- opened: 2026-12-23T22:43Z
- by: zayd
- item: T-108
- asks: Which vertical datum should core.opening use so a door stays put when its wall's top Level moves?
- context: Today a door's height is measured from the middle of its wall face, so raising the floor above a wall by 300 mm lifts every door in it by 150 mm, and a door on the upper storey sinks 150 mm below its own floor into the slab (measured on real OCCT, docs/design/P5_step3_upper_storey_design.md section 0). The spec says a fixed opening does not move when its host grows. face-centre keeps today's behaviour. base-offset adds an optional sill height measured from the bottom of the wall; files already saved read exactly as before and no frozen file changes. v2-migrate redefines the existing offset as measured from the bottom; a saved door either moves or the upgrade step needs the wall's height, which needs a frozen-file change the owner must sign.
- options: face-centre | base-offset | v2-migrate
- default-if-silent: base-offset
- expires: 2027-01-13
- sends: 2027-01-04
- ANSWER: base-offset
- answered: 2026-12-25T11:05Z

## D-20261224-01 What the box builder builds while M-bunyan-11's opening datum waits on you
- opened: 2026-12-24T06:14Z
- by: brahim
- item: queue
- asks: whether the steward cuts the M-bunyan-11 rows that do not depend on the opening datum now, or the box builder idles until you answer D-20261223-01; a follow-up to D-20261222-02, which started M-bunyan-11
- context: No Bunyan row can be claimed on the box: T-113 merged today as PR #193, M-bunyan-11's design row T-108 (PR #188) waits on your choice in D-20261223-01 of how a door's height is measured, and T-023 needs the pc. Much of the upper storey does not depend on that choice: a second Level carrying its own walls, a plan for each level, and walls whose height follows a raised Level. cut-independent: the steward cuts those rows from the design next cycle and the box builder starts on them; rows about openings wait for your answer. wait: the box builds nothing until D-20261223-01 is answered.
- options: cut-independent | wait
- default-if-silent: cut-independent
- expires: 2027-01-28
- sends: 2027-01-04
- directions-read: P-20261118-01, P-20261118-02, P-20261118-03, P-20261118-04, P-20261118-05 — P-20261118-02 covers proposing an unapproved milestone, and M-bunyan-11 is already approved; none answers this
- ANSWER: cut-independent
- answered: 2026-12-25T11:05Z

## D-20261225-01 start M-bunyan-12 (the roof) or idle
- opened: 2026-12-25T17:38Z
- by: brahim
- item: queue
- asks: whether the box builder starts on M-bunyan-12 (the roof) now, or the lane idles until you approve it in docs/MILESTONES.toml; a follow-up to D-20261222-02, which started M-bunyan-11 the same way
- context: No Bunyan row can be claimed on the box. M-bunyan-11 (the upper storey) is done: its three rows T-114, T-115 and T-116 merged, the last as PR #195. T-023 needs the pc. The steward proposed M-bunyan-12 in commit 36e958c: a flat or single-slope roof slab on the roof Level L02, which the upper walls' tops follow, shown in the plan and elevation cuts. The spec allows exactly this roof in v1.0.0 (docs/contracts/V1.0.0_spec.md §5.3 defers only roofs beyond a flat/single-slope slab). start: you approve M-bunyan-12 as proposed, the steward cuts its rows next cycle and the box builder builds them. idle: the box builder does nothing until you approve or change the milestone.
- options: start | idle
- default-if-silent: idle
- expires: 2027-01-29
- sends: 2027-01-11
- directions-read: P-20261118-01, P-20261118-02, P-20261118-03, P-20261118-04, P-20261118-05 — P-20261118-02 says propose and cut no row before approval, which is done; none answers this
- ANSWER: start
- answered: 2026-12-26T17:35Z

## D-20261226-01 Where a house's roof sits on its roof Level, and whether it is a floor slab or its own element
- opened: 2026-12-26T17:40Z
- by: zayd
- item: T-117
- asks: Should the roof be its own element whose underside sits on the roof Level, or the existing floor slab whose top sits there?
- context: The house needs a roof on its roof Level (L02), and the upper walls' tops must meet the roof's underside when L02 is raised. Today the floor slab hangs below its Level, so its top is the Level (measured on real OCCT, docs/design/P5_step3_roof_design.md section 0). roof-type: a new roof element built like the slab, whose underside sits on L02; the upper walls topped at L02 meet it exactly, before and after a raise, and floors are unchanged. slab-top: the roof is the floor slab, its top at L02; the upper walls run through its 280 mm thickness, the two overlapping (never merged) and both drawn in the roof plan. slab-offset: the roof is the floor slab, its top at L02; every upper wall stops 280 mm below L02, so the roof's thickness is copied into each wall and a change to the roof's layers leaves a gap or an overlap. No option changes a frozen file.
- options: roof-type | slab-top | slab-offset
- default-if-silent: roof-type
- expires: 2027-01-23
- sends: 2027-01-11
- ANSWER:
- answered: 2026-12-26T18:09Z refiled: D-20261226-02

## D-20261226-02 Whether a house's roof is a new roof element under Level L02 or the floor slab on top of it
- opened: 2026-12-26T18:09Z
- by: brahim
- item: T-117
- asks: whether the roof is a new roof element whose underside sits on the roof Level L02, or the existing floor slab whose top sits on L02; re-files D-20261226-01 from the builder
- context: M-bunyan-12 puts a flat or single-slope roof on Level L02, and the upper walls' tops must meet its underside when L02 is raised. The design (docs/design/P5_step3_roof_design.md, PR #196) measured on real OCCT that today's floor slab hangs below its Level, so its top is the Level. roof-type: a new roof element built like the slab, its underside on L02; upper walls topped at L02 meet it exactly before and after a raise, and floors are unchanged; but the spec lists Roof as a new element type for v1.0.x (V1.0.0_spec.md §8) and allows v1.0.0 only a flat or single-slope slab (§5.3), so this brings that type forward. slab-top: the roof is the floor slab, its top on L02; the upper walls run through its 280 mm thickness, overlapping it (never merged) and both drawn in the roof plan. slab-offset: the roof is the floor slab, its top on L02; each upper wall stops 280 mm below L02, so a change to the roof's layers leaves a gap or an overlap. No option changes a frozen file. Until you answer, PR #196 waits and no roof row is cut.
- options: roof-type | slab-top | slab-offset
- default-if-silent: roof-type
- expires: 2027-02-15
- sends: 2027-01-11
- refiles: D-20261226-01
- directions-read: P-20261118-01, P-20261118-02, P-20261118-03, P-20261118-04, P-20261118-05 — none answers this
- ANSWER: roof-type
- answered: 2026-12-28T04:36Z

## D-20261226-03 start M-bunyan-13 (Save As and Open of a .bnn file) or idle
- opened: 2026-12-26T19:34Z
- by: brahim
- item: queue
- asks: whether the box builder starts on M-bunyan-13 (a .bnn file saved and opened in desktop Chrome) now, or the lane idles until you approve it in docs/MILESTONES.toml; a follow-up to D-20261225-01, which started M-bunyan-12 the same way
- context: No Bunyan row can be claimed on the box. M-bunyan-12's roof design, T-117 (PR #196), waits on your choice in D-20261226-02 of whether the roof is its own element or the floor slab, and no roof row is cut until then. T-023 needs the pc. The steward proposed M-bunyan-13 in commit d966d63 (merged as PR #197): Save As writes a real local .bnn file through the browser's File System Access API, a second save in the same session needs no file picker, and Open reads a .bnn back to the same model, per V1.0.0_spec.md §7. It does not depend on the roof choice. start: you approve M-bunyan-13 as proposed, the steward cuts its rows next cycle and the box builder builds them. idle: the box builder does nothing until you answer D-20261226-02 or approve the milestone.
- options: start | idle
- default-if-silent: idle
- expires: 2027-02-20
- sends: 2027-01-11
- directions-read: P-20261118-01, P-20261118-02, P-20261118-03, P-20261118-04, P-20261118-05 — P-20261118-02 says propose and cut no row before approval, which is done; none answers this
- ANSWER: start
- answered: 2026-12-28T04:36Z

## D-20261229-01 Where a .bnn Save As and Open live under D19
- opened: 2026-12-29T00:09Z
- by: zayd
- item: T-118
- asks: Do Save, Save As and Open to a local .bnn file stay app-shell actions, or does the command layer carry them for every actor
- context: D19 (spec 4.6.1) says every action from every actor is a Command, but a Command edits the Document and Save and Open do not; they move bytes to and from a disk file, and the browser's file pickers need a click that an agent cannot make. shell: the app's File panel calls the pickers and saveBnn/loadBnn, and window.bunyan gains nothing, so an agent cannot save a file. surface: the same, plus window.bunyan gets toBnn() returning the bytes and openBnn(bytes) reopening them, so an agent can save and open without the pickers; this is an app change only. command: register core.saveAs/core.open in @bunyan/document, which knows nothing of browser files, so the pickers still sit in the app and the Command would only produce or take bytes. Design: docs/design/P7_bnn_file_design.md section 2.
- options: shell|surface|command
- default-if-silent: surface
- expires: 2027-01-26
- sends: 2027-01-18
- ANSWER: surface
- answered: 2026-12-29T17:04Z

## D-20261229-02 start M-bunyan-14 (a sketched GenericSolid) or idle
- opened: 2026-12-29T06:34Z
- by: brahim
- item: queue
- asks: whether the box builder starts on M-bunyan-14 (a closed sketch extruded or revolved into a GenericSolid in desktop Chrome) now, or the lane idles until you approve it in docs/MILESTONES.toml; a follow-up to D-20261226-03, which started M-bunyan-13 the same way
- context: No Bunyan row can be claimed on the box. M-bunyan-13's first row, T-118 (PR #198), waits on your choice in D-20261229-01 of where Save As and Open live under D19, and no further .bnn row is cut until then. T-023 needs the pc. The steward proposed M-bunyan-14 (merged as PR #202): a closed sketch of lines and arcs drawn on a Level, refused when open or self-intersecting, extruded or revolved into a GenericSolid shown in the live plan and elevation cuts, per V1.0.0_spec.md §5.1 and §5.2. It does not depend on the .bnn choice. start: you approve M-bunyan-14 as proposed, the steward cuts its rows next cycle and the box builder builds them. idle: the box builder does nothing until you answer D-20261229-01 or approve the milestone.
- options: start | idle
- default-if-silent: idle
- expires: 2027-03-19
- sends: 2027-01-18
- directions-read: P-20261118-01, P-20261118-02, P-20261118-03, P-20261118-04, P-20261118-05 — P-20261118-02 says propose and cut no row before approval, which is done; none answers this
- ANSWER: start
- answered: 2026-12-29T17:05Z

## D-20261229-03 Whether a sketched GenericSolid is one element type, and how its sketch arcs reach the kernel
- opened: 2026-12-29T17:53Z
- by: zayd
- item: T-122
- asks: Should the sketched GenericSolid be one element type that extrudes or revolves, with its sketch arcs kept in today's centre form, or two types, or one type with a new three-point arc field?
- context: M-bunyan-14 lets an architect draw a closed sketch of lines and arcs on a Level and extrude or revolve it into a shape no named type models. Measured on real OCCT (docs/design/P7_generic_solid_design.md section 0): both operations build exact solids from a line-and-arc outline, and open or self-intersecting outlines are refused. one-type: a single GenericSolid element with an extrude-or-revolve choice; a revolve spins a vertical section about a vertical axis at a plan point (columns, domes, tanks); arcs stay as stored today (a centre point) and are converted for the kernel; no frozen file changes. two-types: the same, split into an extruded and a revolved element type, so each has only its own fields but a list of generic shapes must name both. via-arc: one-type, but each sketch arc also stores a point it passes through, the kernel's own form; this changes a frozen document file and so needs your signature on that change.
- options: one-type | two-types | via-arc
- default-if-silent: one-type
- expires: 2027-02-16
- sends: 2027-01-18
- ANSWER:
- answered: -

## D-20261230-01 start M-bunyan-15 (fillet and chamfer on an element edge) or idle
- opened: 2026-12-30T02:34Z
- by: brahim
- item: queue
- asks: whether the box builder starts on M-bunyan-15 (a fillet or chamfer on a column, beam or slab edge in desktop Chrome) now, or the lane idles until you approve it in docs/MILESTONES.toml; a follow-up to D-20261229-02, which started M-bunyan-14 the same way
- context: No Bunyan row can be claimed on the box. M-bunyan-14's design row T-122 (PR #203) waits on your choice in D-20261229-03 of whether a sketched GenericSolid is one element type and how its arcs reach the kernel, and no further GenericSolid row is cut until then. M-bunyan-13's last row T-126 and T-023 need the owner's pc session. The steward proposed M-bunyan-15 (merged as PR #208): a fillet or chamfer on a column, beam or slab edge, named by its SubShapeRef so it holds when the element is resized, refused when the radius is larger than the edge allows, shown in the live plan and elevation cuts, per V1.0.0_spec.md section 5.2. It does not depend on the GenericSolid choice. start: you approve M-bunyan-15 as proposed, the steward cuts its rows next cycle and the box builder builds them. idle: the box builder does nothing until you answer D-20261229-03 or approve the milestone.
- options: start | idle
- default-if-silent: idle
- expires: 2027-02-27
- sends: 2027-01-25
- directions-read: P-20261118-01, P-20261118-02, P-20261118-03, P-20261118-04, P-20261118-05 — P-20261118-02 says propose and cut no row before approval, which is done; none answers this
- ANSWER: start
- answered: 2027-01-02T17:37Z

## P-20261118-01 what the steward does when a measured performance bar fails
- opened: 2026-11-18T16:35Z
- by: brahim
- item: direction/perf-bars
- asks: whether a failed timing bar in a done-when is met by cutting the next optimisation as its own row, or held for you each time
- context: Bunyan's rows carry timing bars, such as T-067's 200 ms limit on how long a named save may freeze the page. When a builder measures a miss, the steward today asks you a D- each time (D-20261118-01). cut-row: the steward adds the next optimisation the design names as a ready row and the failing row waits on it; the bar itself is never lowered. ask: every miss comes to you as a D-.
- options: cut-row | ask
- default-if-silent: cut-row
- expires: 2026-11-25
- ANSWER: cut-row
- answered: 2026-11-22T00:34Z

## P-20261118-02 what the steward does when the box builder has nothing ready
- opened: 2026-11-18T16:35Z
- by: brahim
- item: direction/empty-queue
- asks: whether the steward proposes the next milestone from the spec's next phase whenever the box queue is empty, or lets the lane idle
- context: Every approved Bunyan milestone's rows are done or waiting on something only you can move, so the box builder has nothing to take (D-20261118-02). propose: the steward drafts the next milestone in docs/MILESTONES.toml with approved left empty and cuts no row from it until you approve it, so nothing is built that you did not approve. idle: the lane waits until a blocker or decision moves.
- options: propose | idle
- default-if-silent: propose
- expires: 2026-11-25
- ANSWER: propose
- answered: 2026-11-22T00:34Z

## P-20261118-03 what happens to a builder's claim that has not moved in 7 days
- opened: 2026-11-18T16:35Z
- by: brahim
- item: direction/stale-claims
- asks: whether a claim whose branch has had no commit for 7 days is released, or kept, without a D- each time
- context: A builder holds a row while it works; a stalled claim makes the row read as live work and nobody else takes it. You have been asked this per claim (T-025 on 2026-10-23, T-067 on 2026-11-02). release: the claim is freed and the branch kept, so the next builder continues from it. keep: the claim stays until the builder returns.
- options: release | keep
- default-if-silent: keep
- expires: 2026-11-25
- ANSWER: release
- answered: 2026-11-22T00:34Z

## P-20261118-04 which browsers and devices v1.0.0 must work on
- opened: 2026-11-18T16:35Z
- by: brahim
- item: direction/platform
- asks: which platforms a done-when may treat as the v1.0.0 target: desktop Chromium only, every major desktop browser, or desktop plus tablets
- context: Bunyan runs the OCCT kernel as WebAssembly in the browser, and its browser checks run today on Chromium (the pc's Chrome, T-023). desktop-chromium: only Chrome and Edge on a desktop must pass, the cheapest to test. desktop-all: Firefox and Safari must pass too, which adds a browser row per check. desktop-and-tablet: also an iPad-class device, which adds touch input and a memory limit to the design.
- options: desktop-chromium | desktop-all | desktop-and-tablet | other
- default-if-silent: desktop-chromium
- expires: 2026-11-25
- ANSWER: desktop-chromium
- answered: 2026-11-22T00:34Z

## P-20261118-05 who v1.0.0 is built for first
- opened: 2026-11-18T16:36Z
- by: brahim
- item: direction/users
- asks: which user's building-design task v1.0.0 must complete end to end first
- context: The spec says v1.0.0 must be usable for a real, if simple, building-design task, without saying whose. small-practice: an architect in a small office drawing a house or small building to permit-set level. student: architecture students and hobbyists, who need ease over completeness. engineering: a bureau d'etudes checking and quantifying a design, which puts schedules and quantities first. The answer orders which tools and drawings are built first.
- options: small-practice | student | engineering | other
- default-if-silent: small-practice
- expires: 2026-11-25
- ANSWER: small-practice
- answered: 2026-11-22T00:34Z
