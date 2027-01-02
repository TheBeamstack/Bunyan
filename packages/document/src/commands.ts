// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * THE COMMAND LAYER — and there is only one (decision D19, domain rule 9).
 *
 * ⚠⚠ THE RULING, IN ONE LINE: **every action — a button, a drag, an agent verb — is a `Command`, and
 * no actor has a private path to the kernel.**
 *
 *     button / drag ─┐
 *     agent verb ────┼──►  Command registry ──► DocumentContext ──► KernelClient ──► OCCT
 *     MCP [v1.0.x] ──┘         the only door
 *
 * **Every capability reachable only through the UI is a capability an agent can never have** — and
 * nobody discovers the gap until an agent is asked to use it, a year later. So there is no second API,
 * and this file is not "the agent's API": it is *the* API, and the agent is simply another actor at
 * the same door.
 *
 * ⚠ AND THE TWO PROPERTIES THAT MAKE IT WORK (D21, D23):
 *   - **`argsSchema`** — so the agent's tool list is GENERATED from the registry, never maintained
 *     beside it (a hand-written one drifts within weeks; a derived one cannot).
 *   - **`execute` RETURNS its `UndoableEdit`** — so the diff an actor verifies against and the delta
 *     undo reverses are the same object, and verification costs nothing extra.
 */

import type {
  BrokenReference,
  Classification,
  ConstraintTarget,
  DatumConstraint,
  Element,
  ElementId,
  ElementStyle,
  Grid,
  JoinConstraint,
  Material,
  ParamValue,
  Params,
  Section,
  SketchConstraint,
  SketchConstraintKind,
  SketchOperands,
  SpatialContainer,
} from './entities.js';
import { isDatumConstraint, isJoinConstraint } from './entities.js';
import type {
  Dimension,
  ModelAnchor,
  ScheduleColumn,
  ScheduleDefinition,
  ScheduleFilter,
  ViewDescriptor,
} from './documentation.js';
import { dimensionIssues } from './dimension.js';
import { joinOverridesOf, wallsMeet } from './joins.js';
import type { MotionField } from './placement.js';
import {
  applyMotions,
  frameOriginOf,
  motionCentroid,
  motionFieldsOf,
  motionIssues,
  moveParams,
  positioningOf,
  positioningRefusal,
  reorients,
  withRotation,
  withTranslation,
} from './placement.js';
import type { DesignOption } from './designoptions.js';
import { unresolvedDesignOptions, wouldCloseBelongsToCycle } from './designoptions.js';
import { scheduleDefinitionIssues } from './schedule.js';
import { viewDescriptorIssues } from './view.js';
import { readSketch } from './sketch.js';
import type { Registries } from './registries.js';
import type { Scene, SceneChange } from './scene.js';
import {
  constraintsOf,
  hostedBy,
  instancesOfStyle,
  sketchConstraintsOf,
  stylesUsingMaterial,
  stylesUsingSection,
} from './scene.js';
import type { ParamField, ParamSchema } from './schema.js';
import { validateParams, withDefaults } from './schema.js';
import type { UndoableEdit } from './undo.js';
import type { ModelRevision } from './revision.js';
import type { RigidMotion, Vec3 } from '@bunyan/protocol';
import { decodeSubShapeRef, encodeSubShapeRef } from '@bunyan/protocol';
import { partNodeId } from './geometry.js';
import { nextRevision } from './revision.js';

/**
 * A typed command failure. **Reject + keep last-good** (domain rule 4, spec §6.4): a failed command
 * produces NO `UndoableEdit` and the document remains at its last valid state.
 */
export class CommandFailure extends Error {
  readonly code: 'INVALID_ARGS' | 'NOT_FOUND' | 'REFUSED' | 'GEOMETRY_FAILED';
  readonly details: readonly string[];

  constructor(code: CommandFailure['code'], message: string, details: readonly string[] = []) {
    super(message);
    this.name = 'CommandFailure';
    this.code = code;
    this.details = details;
  }
}

/**
 * What a command may do. Note what is ABSENT: the kernel (D19), the undo stack, and any way to mutate
 * the scene directly. **A command PROPOSES a state delta; it does not apply one.** That is what keeps
 * "reject + keep last-good" true by construction rather than by discipline — a command that fails
 * cannot have half-changed anything, because it never had the power to change anything.
 */
export interface CommandContext {
  readonly scene: Scene;
  readonly registries: Registries;
  /**
   * Mint a new element id — its **PEI** (D44). A prefixed ULID (`wall-01J8Z3K7Q2`), never a counter:
   * a counter reuses the ids of deleted elements, and it forecloses co-editing (see `ulid.ts`).
   */
  readonly mintId: (prefix: string) => string;
  /** The revision this document was last ISSUED at (D34). `undefined` ⇒ never issued. */
  readonly revision: ModelRevision | undefined;
  /** The journal `seq` this command's edit will carry (D40) — what `issued_at_seq` anchors to. */
  readonly seq: number;
  /** Build the `UndoableEdit` this command returns. `rebuilt` = the elements whose geometry is stale. */
  readonly edit: (
    label: string,
    changes: readonly SceneChange[],
    rebuilt: readonly ElementId[],
    extra?: { readonly revision?: ModelRevision },
  ) => UndoableEdit;
}

export interface Command {
  /** `core.createElement`. The verb an agent calls, and the id the ribbon binds a button to. */
  readonly id: string;
  readonly label: string;
  readonly description?: string;
  /** ⚠ The field that makes capability discovery generated rather than maintained (D21). */
  readonly argsSchema: ParamSchema;
  /** ⚠ Returns the delta (D23). The thing undo reverses and the thing an actor verifies with. */
  readonly execute: (ctx: CommandContext, args: Params) => Promise<UndoableEdit> | UndoableEdit;
}

/* ================================================================================================
 * Helpers
 * ============================================================================================= */

function requireElement(scene: Scene, id: unknown): Element {
  if (typeof id !== 'string' || scene.elements[id] === undefined) {
    throw new CommandFailure('NOT_FOUND', `no element "${String(id)}" in this document`);
  }
  return scene.elements[id];
}

function checkArgs(command: Command, args: Params): Params {
  const issues = validateParams(command.argsSchema, args);
  if (issues.length > 0) {
    throw new CommandFailure(
      'INVALID_ARGS',
      `invalid arguments for "${command.id}"`,
      issues.map((i) => i.message),
    );
  }
  return withDefaults(command.argsSchema, args);
}

/**
 * Narrow a validated `ParamValue` to a string / number.
 *
 * ⚠ NOT `String(value)`. A `ParamValue` may be an object, and `String({})` is `"[object Object]"` — a
 * value that would sail through every id check in this file and then name a style, a material or a
 * DAG node. The schema has already proven the type (`validateParams` walked every field); these
 * narrow to it rather than coercing, so a bug in the schema surfaces as a refusal, not as an element
 * called `[object Object]`.
 */
function text(value: ParamValue | undefined, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}
function num(value: ParamValue | undefined, fallback = 0): number {
  return typeof value === 'number' ? value : fallback;
}

/**
 * The layer stack, out of a validated `ParamValue` bag. The schema has already proven the shape
 * (`validateParams` walked every field), so this narrows rather than trusts.
 */
function asLayers(raw: unknown): ElementStyle['layers'] | undefined {
  if (raw === undefined) return undefined;
  return raw as ElementStyle['layers'];
}

/**
 * ⚠ `/` and `#` are the `SubShapeRef` token separators — a string containing one could forge a ref.
 *
 * ⚠⚠ **AND NOTE WHAT THIS MUST BE CALLED ON.** It used to be called only on a **minted** id — which is
 * a ULID and *can never contain a separator*, so the guard was on the one path that never needed it,
 * while the strings that actually reach a `nodeId` — **the style's layer names, which an agent
 * authors** — went unchecked. A guard on the safe path is not a guard.
 */
function checkNameSafe(name: string, what: string): void {
  // ⚠ `/` and `#` separate a `SubShapeRef`'s parts (`node/face/y-min#0`); `~` separates a cut's node
  // (`wall-1.structure~window-2`). A name carrying one could forge a token naming another solid's face.
  //
  // ⚠ **`.` is deliberately ALLOWED** — `finish.interior` is the established part-name convention, and
  // it is unambiguous: a part's node is `${elementId}.${partName}`, and an element id is a prefixed
  // ULID that **contains no dot**. So the first dot always separates the id from the name, however many
  // follow it. (Ban it and you break every layer stack in the product for no safety at all.)
  if (/[/#~]/.test(name)) {
    throw new CommandFailure(
      'REFUSED',
      `${what} "${name}" contains one of "/", "#" or "~" — these are SubShapeRef / DAG-node ` +
        `separators, and a name carrying one could forge a reference to another element's face`,
    );
  }
}

/**
 * ⚠⚠ D84 — A HOSTED VOID MAY ONLY HOST ON ITS HOST'S OWN BASE PART, never a face a cut already created
 * or modified. `hostedBy`'s resolution (`build.ts`) matches `hostRef` against the host's BASE parts —
 * built BEFORE any of its voids are cut — so a ref naming a face THE CUT ITSELF produced or touched can
 * never resolve there; it is a silent `broken-ref`, discovered only at the next rebuild.
 *
 * ⚠ **Why this belongs here, not in `apps/web`:** `checkNameSafe` above already refuses `~` in every
 * authored name, and `cutNodeId` (`geometry.ts`) is the ONLY code that ever writes one into a `nodeId`
 * — so `~`'s presence is a STRUCTURAL fact this package owns and guarantees, not a parse of an opaque
 * id. `apps/web` has no such guarantee about a string it did not mint; *ids are opaque — never parse
 * them* stays standing there. `role` carries the same signal one operation later — `derivedRole`
 * (`kernel-occt/naming.ts`) always writes `cut(...)` for a hosted void's own cut op — so both are
 * checked; either is sufficient on its own to prove the face is not a base-part face.
 */
function requireHostFaceIsBasePart(hostId: ElementId, hostRef: string): void {
  const decoded = decodeSubShapeRef(hostRef);
  if (decoded === undefined) return; // an undecodable ref is a different concern — resolved as broken-ref at build.
  if (decoded.nodeId.includes('~') || decoded.role.startsWith('cut(')) {
    throw new CommandFailure(
      'REFUSED',
      `host face "${hostRef}" is not on "${hostId}"'s own base part — it was created or modified by ` +
        `an existing cut through it (its ${decoded.nodeId.includes('~') ? 'node' : 'role'} carries the ` +
        `cut's own marker). Pick a face of the host as it exists before any hosted void cuts it.`,
    );
  }
}

/**
 * ⚠⚠ THE LAYER STACK IS AN IDENTITY-BEARING STRUCTURE, AND THESE ARE IDENTITY CHECKS.
 *
 * A layer becomes a **Part**, and a Part's DAG node is `${elementId}.${layerName}` — so:
 *
 *   - **two layers with the same name mint BYTE-IDENTICAL `SubShapeRef` tokens** for different faces of
 *     different solids. Measured: two layers called `structure` produced 6 colliding ref tokens. A
 *     window hosted on one of them is hosted on both, or on neither, and nothing downstream can recover
 *     which was meant. *(`core_logic.md` §5: an identity that cannot be derived structurally is a
 *     refusal, never an invention.)*
 *   - a layer naming a **material that does not exist** yields a part whose mass cannot be computed —
 *     and `updateStyle` checked this while `createStyle` did not, so the *first* way anyone creates a
 *     style was the unguarded one.
 */
function checkLayers(scene: Scene, layers: ElementStyle['layers']): void {
  const names = new Set<string>();
  for (const layer of layers ?? []) {
    checkNameSafe(layer.name, 'layer name');
    if (names.has(layer.name)) {
      throw new CommandFailure(
        'REFUSED',
        `two layers are both named "${layer.name}" — their parts would share a DAG node and mint ` +
          `identical SubShapeRefs for different faces. Layer names must be unique within a style.`,
      );
    }
    names.add(layer.name);
    if (scene.materials[layer.materialId] === undefined) {
      throw new CommandFailure('NOT_FOUND', `unknown material "${layer.materialId}"`);
    }
  }
}

/* ================================================================================================
 * THE REFUSE-OR-RETARGET GUARD (D50 step 0f, D51 generalised — Freeze-Gate row ⓓ)
 *
 * ⚠⚠ THE RULE, IN ONE LINE: **a command never silently changes what a reference points at.** A destructive
 * or repointing edit computes what it would break; if anything, it REFUSES with a typed failure that NAMES
 * the references — unless the caller passes `retargetMap` (redirect them) or `acknowledge` (proceed, let
 * them break, first-class). Modelled on a database foreign key: RESTRICT | SET | (acknowledged) CASCADE.
 *
 * ⚠ WHY ONE HELPER, NOT A CHECK PER COMMAND. D51 was WRITTEN as a rule ("a command must never do it
 * silently", D26) and NEVER BUILT — `updateStyle` renamed a layer and orphaned every opening hosted on it,
 * `brokenRefs` 0→1, no warning. The rule existed; the single place to enforce it did not. This is that place.
 * ============================================================================================= */

/** One thing that references the entity a command is about to remove or repoint. */
interface Referrer {
  /** Named in the refusal, so the UI/agent sees exactly what is at stake. */
  readonly describe: string;
  /** The `retargetMap` key that resolves this referrer — the OLD id/token being removed or renamed. */
  readonly retargetKey: string;
  /**
   * The change that repoints this referrer to `to` (used when `retargetMap` supplies a replacement).
   *
   * ⚠ OPTIONAL, because D51's ladder (RESTRICT | SET | acknowledged CASCADE) has a rung that is not always
   * available: a reference living in a collection **no command can write yet** can be refused or broken,
   * but it cannot be SET. Entry 68 found the first one — a `Sheet.viewports` entry placing a schedule,
   * where `sheets` is still a pure reservation with no CRUD. Absent ⇒ `retargetMap` REFUSES with the
   * reason instead of pretending; the alternative was a redirect that emits a `SceneChange` on a
   * collection the invalidator would reject at runtime, i.e. a guard that lies.
   */
  readonly redirect?: (to: string) => SceneChange;
}

/** The two args every guarded command carries. ⚠ THIS SHAPE FREEZES at P5 (row ⓓ). */
const GUARD_ARGS: ParamSchema = {
  acknowledge: {
    kind: 'boolean',
    label: 'Acknowledge',
    description: 'Proceed even though it breaks references — they become first-class broken refs.',
  },
  retargetMap: {
    kind: 'object',
    label: 'Retarget map',
    description: 'old id/token → new — redirect each reference instead of breaking it.',
  },
};

/**
 * Refuse-or-retarget. Returns the extra `SceneChange`s that repoint the redirected referrers (folded into
 * the command's own edit, so it is one atomic, undoable unit). Throws `REFUSED` — naming every reference —
 * if any would break and the caller neither retargeted nor acknowledged it.
 */
function guardReferences(
  subject: string,
  referrers: readonly Referrer[],
  args: Params,
): readonly SceneChange[] {
  if (referrers.length === 0) return [];
  const acknowledge = args['acknowledge'] === true;
  const map = (args['retargetMap'] ?? {}) as Record<string, string>;
  const extra: SceneChange[] = [];
  const blocked: string[] = [];
  for (const r of referrers) {
    const to = map[r.retargetKey];
    if (to !== undefined) {
      if (r.redirect === undefined) {
        throw new CommandFailure(
          'REFUSED',
          `${r.describe} — this reference cannot be retargeted (no command authors that collection ` +
            `yet), so it can only be kept or broken. Drop it from retargetMap and pass acknowledge:true ` +
            `to proceed and let it break.`,
        );
      }
      extra.push(r.redirect(to));
    } else if (!acknowledge) blocked.push(r.describe);
  }
  if (blocked.length > 0) {
    throw new CommandFailure(
      'REFUSED',
      `${subject} is still referenced — refusing to break ${blocked.length} reference(s) silently. ` +
        `Pass retargetMap to redirect them, or acknowledge:true to proceed and let them break.`,
      blocked,
    );
  }
  return extra;
}

/* ---- Reference finders: who points AT a library entity (the §1 taxonomy of the 0e design) -------- */

/** Styles with a layer built of this material → redirect swaps the material in every matching layer. */
function materialReferrers(scene: Scene, materialId: string): readonly Referrer[] {
  return stylesUsingMaterial(scene, materialId).map((style) => ({
    describe: `style "${style.id}" has a layer of material "${materialId}"`,
    retargetKey: materialId,
    redirect: (to) =>
      bumpStyle(style, {
        layers: (style.layers ?? []).map((l) =>
          l.materialId === materialId ? { ...l, materialId: to } : l,
        ),
      }),
  }));
}

/** Styles that name this section → redirect swaps the `sectionId`. */
function sectionReferrers(scene: Scene, sectionId: string): readonly Referrer[] {
  return stylesUsingSection(scene, sectionId).map((style) => ({
    describe: `style "${style.id}" is swept from section "${sectionId}"`,
    retargetKey: sectionId,
    redirect: (to) => bumpStyle(style, { sectionId: to }),
  }));
}

/** Elements wearing this style → redirect swaps the `styleId`. */
function styleReferrers(scene: Scene, styleId: string): readonly Referrer[] {
  return instancesOfStyle(scene, styleId).map((el) => ({
    describe: `element "${el.id}" wears style "${styleId}"`,
    retargetKey: styleId,
    redirect: (to) => elementChange(el, { ...el, styleId: to }),
  }));
}

/** Everything anchored to a container: elements on it, base/top constraints, and child containers. */
function containerReferrers(scene: Scene, containerId: string): readonly Referrer[] {
  const out: Referrer[] = [];
  for (const el of Object.values(scene.elements)) {
    if (el.containerId === containerId) {
      out.push({
        describe: `element "${el.id}" is on container "${containerId}"`,
        retargetKey: containerId,
        redirect: (to) => elementChange(el, { ...el, containerId: to }),
      });
    }
  }
  for (const c of Object.values(scene.constraints)) {
    if (isDatumConstraint(c) && c.target.kind === 'level' && c.target.id === containerId) {
      out.push({
        describe: `constraint "${c.id}" (${c.kind}) targets level "${containerId}"`,
        retargetKey: containerId,
        redirect: (to) => constraintChange(c, { ...c, target: { kind: 'level', id: to } }),
      });
    }
  }
  for (const child of Object.values(scene.containers)) {
    if (child.parentId === containerId) {
      out.push({
        describe: `container "${child.id}" is a child of "${containerId}"`,
        retargetKey: containerId,
        redirect: (to) => ({
          collection: 'containers',
          id: child.id,
          before: child,
          after: { ...child, parentId: to },
        }),
      });
    }
  }
  return out;
}

/** Grid constraints that place an element on this axis → redirect swaps the axis. */
function gridReferrers(scene: Scene, gridId: string): readonly Referrer[] {
  return Object.values(scene.constraints)
    .filter(
      (c): c is DatumConstraint =>
        isDatumConstraint(c) && c.target.kind === 'grid' && c.target.id === gridId,
    )
    .map((c) => ({
      describe: `constraint "${c.id}" places element "${c.element}" on grid "${gridId}"`,
      retargetKey: gridId,
      redirect: (to) => constraintChange(c, { ...c, target: { kind: 'grid', id: to } }),
    }));
}

/**
 * ⚠⚠ THE ORIGINAL D51 CASE. Openings hosted on a style layer whose NAME is disappearing (renamed or
 * removed). The layer name is INSIDE the `SubShapeRef` token (`wall-1.finish.interior/face/y-min#0`), so a
 * rename re-mints identities across every wall wearing the style. `retargetMap` maps the OLD layer name to
 * the NEW one, and the redirect rewrites the token's node segment; `acknowledge` lets the openings orphan.
 */
function layerRenameReferrers(
  scene: Scene,
  style: ElementStyle,
  newLayers: ElementStyle['layers'],
): readonly Referrer[] {
  const kept = new Set((newLayers ?? []).map((l) => l.name));
  const lost = new Set((style.layers ?? []).map((l) => l.name).filter((n) => !kept.has(n)));
  if (lost.size === 0) return [];
  const instances = new Set(instancesOfStyle(scene, style.id).map((e) => e.id));
  const out: Referrer[] = [];
  for (const el of Object.values(scene.elements)) {
    if (el.hostId === undefined || el.hostRef === undefined || !instances.has(el.hostId)) continue;
    const layer = layerNameOfRef(el.hostId, el.hostRef);
    if (layer === undefined || !lost.has(layer)) continue;
    out.push({
      describe: `opening "${el.id}" is hosted on layer "${layer}"`,
      retargetKey: layer,
      redirect: (to) =>
        elementChange(el, { ...el, hostRef: rewriteLayerInRef(el.hostId!, el.hostRef!, to) }),
    });
  }
  return out;
}

/**
 * D51 for dimensions (T-095): a dimension anchored to a face of a disappearing layer. One referrer per
 * (dimension, lost layer); each `redirect` rewrites EVERY mapped lost-layer anchor of that dimension, so
 * the redirects for one dimension are identical changes and `updateStyle` keeps one of them.
 */
function dimensionLayerReferrers(
  scene: Scene,
  style: ElementStyle,
  newLayers: ElementStyle['layers'],
  retargetMap: Readonly<Record<string, string>>,
): readonly Referrer[] {
  const kept = new Set((newLayers ?? []).map((l) => l.name));
  const lost = new Set((style.layers ?? []).map((l) => l.name).filter((n) => !kept.has(n)));
  if (lost.size === 0) return [];
  const instances = new Set(instancesOfStyle(scene, style.id).map((e) => e.id));
  const lostLayerOf = (a: ModelAnchor): string | undefined => {
    if (a.kind === 'element' || !instances.has(a.elementId)) return undefined;
    const layer = layerNameOfRef(a.elementId, a.token);
    return layer !== undefined && lost.has(layer) ? layer : undefined;
  };
  const out: Referrer[] = [];
  for (const annotation of Object.values(scene.annotations ?? {})) {
    if (annotation.kind !== 'dimension') continue;
    const dim = annotation;
    const layers = new Set(dim.anchors.map(lostLayerOf).filter((l) => l !== undefined));
    for (const layer of layers) {
      out.push({
        describe: `dimension "${dim.id}" is anchored to layer "${layer}"`,
        retargetKey: layer,
        redirect: () => ({
          collection: 'annotations',
          id: dim.id,
          before: dim,
          after: {
            ...dim,
            anchors: dim.anchors.map((a) => {
              const from = lostLayerOf(a);
              const to = from === undefined ? undefined : retargetMap[from];
              return to === undefined || a.kind === 'element'
                ? a
                : { ...a, token: rewriteLayerInRef(a.elementId, a.token, to) };
            }),
          },
        }),
      });
    }
  }
  return out;
}

/** The layer name inside a hosted opening's `SubShapeRef` — `<hostId>.<layerName>/face/…` → `layerName`. */
function layerNameOfRef(hostId: ElementId, ref: string): string | undefined {
  const slash = ref.indexOf('/');
  const node = slash === -1 ? ref : ref.slice(0, slash);
  return node.startsWith(`${hostId}.`) ? node.slice(hostId.length + 1) : undefined;
}

/** Rewrite the layer-name segment of a hosted opening's `SubShapeRef` to `newName`. */
function rewriteLayerInRef(hostId: ElementId, ref: string, newName: string): string {
  const slash = ref.indexOf('/');
  return `${hostId}.${newName}${slash === -1 ? '' : ref.slice(slash)}`;
}

/** The first change per `collection`/`id` — for referrers whose redirects for one entity are identical. */
function uniqueChanges(changes: readonly SceneChange[]): readonly SceneChange[] {
  const seen = new Set<string>();
  return changes.filter((c) => {
    const key = JSON.stringify([c.collection, c.id]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function bumpStyle(style: ElementStyle, patch: Partial<ElementStyle>): SceneChange {
  return {
    collection: 'styles',
    id: style.id,
    before: style,
    after: { ...style, ...patch, version: style.version + 1 },
  };
}
function elementChange(before: Element, after: Element): SceneChange {
  return { collection: 'elements', id: after.id, before, after };
}
function constraintChange(before: DatumConstraint, after: DatumConstraint): SceneChange {
  return { collection: 'constraints', id: after.id, before, after };
}

/* ================================================================================================
 * THE CORE COMMANDS
 * ============================================================================================= */

/**
 * ⚠ TYPE-DRIVEN VERBS, AND PRIMITIVES ARE THE ESCAPE HATCH (D20).
 * `createElement('core.wall.v1', {...})` — **not** "draw a rectangle then extrude it". It is free,
 * because a BIM Object Type already *is* the recipe from params to geometry. An agent asked to place a
 * wall should say "wall", and the kernel's primitives should not be its vocabulary.
 */
export const createElementCommand: Command = {
  id: 'core.createElement',
  label: 'Create element',
  description:
    "Create a BIM element of a registered type. Params are validated against the type's parameterSchema.",
  argsSchema: {
    typeId: { kind: 'string', label: 'Type', required: true, description: 'e.g. core.wall.v1' },
    params: { kind: 'object', label: 'Parameters', required: true },
    styleId: {
      kind: 'ref',
      refTo: 'style',
      label: 'Style',
      description: 'The shared parameter set',
    },
    name: { kind: 'string', label: 'Name' },
    containerId: { kind: 'ref', refTo: 'container', label: 'Level / Space' },
    // ⚠ ACTIVE-DATUM BINDINGS (D50 step 0b). These fold the element and its `Constraint`s into ONE edit
    // (owner decision, one atomic undo). `baseLevel`/`topLevel` span a wall between two Levels — height
    // is DERIVED (D52); `*Offset` lifts/drops the extent (a parapet, a footing — Finding 1). `gridRefs`
    // places the element on grid axes (its intersection). All are stored as constraints, never on the
    // element (owner decision A). Standalone `createConstraint`/`deleteConstraint` edit them afterward.
    baseLevel: { kind: 'ref', refTo: 'container', label: 'Base level' },
    baseOffset: { kind: 'number', label: 'Base offset', unit: 'mm' },
    topLevel: {
      kind: 'ref',
      refTo: 'container',
      label: 'Top level',
      description: 'Height is derived',
    },
    topOffset: { kind: 'number', label: 'Top offset', unit: 'mm' },
    gridRefs: {
      kind: 'array',
      label: 'Grid axes',
      description: 'Grid axes to place on — their intersection is the placement point',
      items: { kind: 'ref', refTo: 'grid', label: 'Grid' },
    },
    startGridRefs: {
      kind: 'array',
      label: 'Start grid axes',
      description: "Grid axes whose intersection places the element's start (a beam's)",
      items: { kind: 'ref', refTo: 'grid', label: 'Grid' },
    },
    endGridRefs: {
      kind: 'array',
      label: 'End grid axes',
      description: "Grid axes whose intersection places the element's end (a beam's)",
      items: { kind: 'ref', refTo: 'grid', label: 'Grid' },
    },
    hostId: { kind: 'ref', refTo: 'element', label: 'Host', description: 'For a hosted void' },
    hostRef: { kind: 'subShapeRef', label: 'Host face', description: 'The face it is hosted on' },
    placement: {
      kind: 'array',
      label: 'Placement',
      description:
        'Rigid motions putting the element in the world. Applied AFTER its openings are cut.',
      items: { kind: 'object', label: 'Motion' },
    },
    loadBearing: {
      kind: 'boolean',
      label: 'Load-bearing',
      description: 'D36 — Miqdar must not guess',
    },
    ifcClass: {
      kind: 'string',
      label: 'IFC class',
      description: "Overrides the type's default — IfcBeam for a core.linearMember beam",
    },
    // ⚠ NO `discipline` ARG (D45). It is a property of a PART, authored on the style's layer — an RC
    // wall is a structural core with architectural plaster on it, and an element-level value says
    // something false about exactly the parts that matter.
    //
    // ⚠⚠ RESERVED-AT-FREEZE METADATA (0g.2, Freeze-Gate ⓣ). 0g (Entry 37) reserved these SHAPES on
    // `Element`; `Command.argsSchema` freezes at the SAME step 6, so the AUTHORING slot must be reserved
    // WITH them — else a later body (P6 writes `properties`; 2D writes `mark`; Planitor writes `phase*`)
    // amends a frozen contract + the agent tool-list. All optional; an element can be BORN with them in
    // ONE atomic edit. Post-create editing is `core.setElementMetadata` (below). No body reads them yet.
    mark: {
      kind: 'string',
      label: 'Mark',
      description: 'Schedule / drawing-tag identifier — W-01, C12 (ⓡ)',
    },
    phaseCreated: {
      kind: 'string',
      label: 'Phase created',
      description: 'Construction phase this element appears in (ⓛ)',
    },
    phaseDemolished: {
      kind: 'string',
      label: 'Phase demolished',
      description: 'Construction phase this element is removed in (ⓛ)',
    },
    parentElementId: {
      kind: 'ref',
      refTo: 'element',
      label: 'Parent element',
      description: 'Nesting — a curtain-wall panel/mullion, an assembly member (ⓝ)',
    },
    properties: {
      kind: 'object',
      label: 'Properties',
      description: 'IFC / agent property sets — pset name → { property → value } (ⓟ)',
    },
    classifications: {
      kind: 'object',
      label: 'Classifications',
      description: 'Classification-system codes — system → code, e.g. Uniclass2015 → EF_25_10 (ⓠ)',
    },
    // ⚠⚠ ROW Ⓕ RESERVED ARGS (2026-07-24, owner-ruled Q1 "full reserve" — `P5_step5F_reservations_
    // design.md`). The SAME ⓣ lesson 0g.2 learned the hard way: `Element.systemId`/`connectors`/
    // `designOptionId` are reserved element fields, and `argsSchema` freezes at the SAME step 6 — so a
    // reserved noun WITHOUT an authoring slot forces a later body to amend a frozen contract *and* the
    // generated agent tool-list. Reserved here so Parity-C/F are a BUILD, not an amendment. No body reads
    // them in v1.0.0; an element can be BORN with them in one atomic edit.
    systemId: {
      kind: 'ref',
      refTo: 'system',
      label: 'MEP system',
      description: 'The network this element belongs to — SA-1, CWS (D62, reserved)',
    },
    connectors: {
      kind: 'array',
      label: 'Connectors',
      description:
        "MEP ports where other components join — position/direction in the element's OWN BUILD FRAME (D62, reserved)",
      items: { kind: 'object', label: 'Connector' },
    },
    designOptionId: {
      kind: 'ref',
      refTo: 'designOption',
      label: 'Design option',
      description:
        'The design alternative this element belongs to; absent ⇒ main model (D65, reserved). ⚠ Consumers must exclude non-active options',
    },
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(createElementCommand, rawArgs);
    const typeId = text(args['typeId']);
    const type = ctx.registries.types.get(typeId);
    if (type === undefined) throw new CommandFailure('NOT_FOUND', `unknown type "${typeId}"`);

    const params = (args['params'] ?? {}) as Params;
    const issues = validateParams(type.parameterSchema, params);
    if (issues.length > 0) {
      throw new CommandFailure(
        'INVALID_ARGS',
        `invalid params for type "${typeId}"`,
        issues.map((i) => i.message),
      );
    }

    const styleId = args['styleId'] as string | undefined;
    if (styleId !== undefined) {
      const style = ctx.scene.styles[styleId];
      if (style === undefined) throw new CommandFailure('NOT_FOUND', `unknown style "${styleId}"`);
      // ⚠ A Wall style cannot be worn by a Slab. The style names the type it is FOR, and that is not
      // bureaucracy: a layer stack means something different to each, and a silent mismatch would
      // build a plausible, wrong solid.
      if (style.typeId !== typeId) {
        throw new CommandFailure(
          'REFUSED',
          `style "${styleId}" is for type "${style.typeId}", not "${typeId}"`,
        );
      }
    }

    const hostId = args['hostId'] as string | undefined;
    if (hostId !== undefined) requireElement(ctx.scene, hostId);
    const hostRefArg = args['hostRef'] as string | undefined;
    if (hostId !== undefined && hostRefArg !== undefined) {
      requireHostFaceIsBasePart(hostId, hostRefArg);
    }

    // ⚠ THE LBS ADDRESS, AND IT WAS UNVALIDATED. `containerId` is the element's place in the spatial
    // tree (D35) — which IS Planitor's Location Breakdown Structure. A typo did not fail: `elevationOf`
    // returns 0 for an unknown container, so the wall was silently built **on the ground floor** (z-min
    // 9000 → 0, measured). A wrong building AND a wrong work package, from one mistyped string.
    const containerId = args['containerId'] as string | undefined;
    if (containerId !== undefined && ctx.scene.containers[containerId] === undefined) {
      throw new CommandFailure('NOT_FOUND', `unknown container "${containerId}"`);
    }

    // ⚠ RESERVED FIELD, but a REF is still validated (a dangling ref is the silent breakage this project
    // refuses — the `containerId` lesson). Nesting semantics land in a later phase; the id must resolve.
    const parentElementId = args['parentElementId'] as string | undefined;
    if (parentElementId !== undefined) requireElement(ctx.scene, parentElementId);

    const id = ctx.mintId(typeId.split('.')[1] ?? 'element');

    // ⚠ THE DATUM BINDINGS become `Constraint`s in the SAME edit (D50 step 0b) — one atomic, one-undo
    // "create a wall from L1 to L2". `datumConstraintsFor` validates every target exists (a typo refuses,
    // it never silently places on the ground floor — the LBS lesson, one level up).
    const constraints = datumConstraintsFor(ctx, id, args);

    const ifcClass = args['ifcClass'] as string | undefined;
    if (
      typeId === LINEAR_MEMBER &&
      ifcClass !== undefined &&
      !LINEAR_MEMBER_CLASSES.includes(ifcClass)
    ) {
      throw new CommandFailure(
        'INVALID_ARGS',
        `a ${LINEAR_MEMBER} is IfcColumn or IfcBeam, not "${ifcClass}"`,
      );
    }
    if (typeId === LINEAR_MEMBER && constraints.length > 0) {
      requireMemberGrids(ctx.scene, id, params['role'], constraints);
    }

    const classification: Classification = {
      ifcClass: ifcClass ?? type.defaultClassification.ifcClass,
      loadBearing:
        (args['loadBearing'] as boolean | undefined) ?? type.defaultClassification.loadBearing,
    };

    const element: Element = {
      id,
      typeId,
      typeVersion: type.version,
      params,
      classification,
      ...(styleId === undefined ? {} : { styleId }),
      ...(args['name'] === undefined ? {} : { name: text(args['name']) }),
      ...(containerId === undefined ? {} : { containerId }),
      ...(hostId === undefined ? {} : { hostId }),
      ...(args['hostRef'] === undefined ? {} : { hostRef: text(args['hostRef']) }),
      ...(args['placement'] === undefined
        ? {}
        : { placement: args['placement'] as NonNullable<Element['placement']> }),
      // ⚠ 0g.2 (ⓣ) — the reserved metadata, born WITH the element in this one atomic edit.
      ...(args['mark'] === undefined ? {} : { mark: text(args['mark']) }),
      ...(args['phaseCreated'] === undefined ? {} : { phaseCreated: text(args['phaseCreated']) }),
      ...(args['phaseDemolished'] === undefined
        ? {}
        : { phaseDemolished: text(args['phaseDemolished']) }),
      ...(parentElementId === undefined ? {} : { parentElementId }),
      ...(args['properties'] === undefined
        ? {}
        : { properties: args['properties'] as NonNullable<Element['properties']> }),
      ...(args['classifications'] === undefined
        ? {}
        : { classifications: args['classifications'] as NonNullable<Element['classifications']> }),
      // ⚠ ROW Ⓕ (D62/D65) — the reserved MEP/design-option state, born WITH the element in this one edit.
      // `systemId` is shape-validated only: v1.0.0 has no `scene.systems` CRUD to check it against, and
      // inventing referential validation against a collection nothing can author yet would refuse every
      // legitimate call.
      //
      // ⚠⚠ THIS COMMENT USED TO END *"the integrity check lands WITH those bodies (Parity-C/F), like
      // `parentElementId`'s"*, AND THAT ANALOGY WAS BACKWARDS — against code forty lines above it (Entry
      // 83's sweep). `parentElementId` is a reserved field whose body has NOT landed either, and it is
      // validated RIGHT NOW (`requireElement`, above) for the stated reason: *"a dangling ref is the
      // silent breakage this project refuses — the `containerId` lesson."* It is the COUNTER-EXAMPLE,
      // not the precedent. Nor are the two refs below alike; the sweep separated them:
      //   • `systemId` — genuinely DORMANT. Zero readers: declared in `entities.ts`/`systems.ts`, written
      //     here, read by NOTHING that excludes, aggregates or publishes. Skipping its check costs nothing.
      //   • `designOptionId` — NOT dormant, and skipping its check WAS the 50.0% silent under-report
      //     Entry 82 measured. `scene.designOptions` has a CRUD now (T-011/D85), but this door still does
      //     not check against it — owner-ruled (Q17b, `open_rulings.md`): D86 surfaces the dangling case
      //     in `brokenRefs()` instead, so refusing here would pre-empt nothing Q17b did not already settle.
      ...(args['systemId'] === undefined ? {} : { systemId: text(args['systemId']) }),
      // ⚠ Cast via `unknown`: a `Connector`'s `at`/`direction` are fixed-length TUPLES, which do not
      // structurally overlap `ParamValue`'s open array — unlike `placement`, whose motions are plain
      // objects. The arg is shape-checked by `checkArgs` as an array; the per-item schema lands with
      // Parity-C's body (there is no `scene.systems` CRUD to validate against yet).
      ...(args['connectors'] === undefined
        ? {}
        : { connectors: args['connectors'] as unknown as NonNullable<Element['connectors']> }),
      ...(args['designOptionId'] === undefined
        ? {}
        : { designOptionId: text(args['designOptionId']) }),
    };

    // ⚠⚠ THE PLACEMENT GUARD ON THE **OTHER** DOOR (P4.5 row ⓑ). `core.createElement` has always been able
    // to write `placement`, and it is the same field, on the same elements, with the same consequence:
    // a baseline wall born with a placement has its solid in one place and its joins, its room bounding
    // and its billed axis length derived at another. Guarding only the move verbs would be
    // `checkNameSafe`'s own lesson repeated — **a guard on one path is not a guard.**
    //
    // ⚠ AUTHORING ONLY, never the load path: `rebuildAll` does not come through here, so a `.bnn` written
    // before this guard still opens and still builds (D43's discipline, and D79's *"the verbs carry the
    // refusal the body deliberately will not"*).
    //
    // ⚠ The datum constraints are passed EXPLICITLY because they are minted in this very edit and are not
    // in `ctx.scene` yet.
    if (element.placement !== undefined) {
      const motions = motionIssues(element.placement);
      if (motions.length > 0) {
        throw new CommandFailure('INVALID_ARGS', `invalid placement for "${id}"`, motions);
      }
      const to = frameOriginAfter(element.placement, id);
      const refusal = positioningRefusal(
        positioningOf(ctx.scene, element, type.parameterSchema, constraints),
        [0, 0, 0],
        to,
        reorients(undefined, element.placement),
        element.placement.some((m) => m.kind === 'mirror'),
      );
      if (refusal !== undefined) {
        throw new CommandFailure(
          'REFUSED',
          `cannot create "${id}" with that placement: ${refusal}`,
        );
      }
    }

    return ctx.edit(
      `Create ${type.label}`,
      [
        { collection: 'elements', id, after: element },
        ...constraints.map((c): SceneChange => ({ collection: 'constraints', id: c.id, after: c })),
      ],
      // A new void invalidates its HOST's geometry — the wall now has a hole in it.
      hostId === undefined ? [id] : [hostId],
    );
  },
};

const LINEAR_MEMBER = 'core.linearMember';
const LINEAR_MEMBER_CLASSES: readonly string[] = ['IfcColumn', 'IfcBeam'];

/**
 * A grid-hosted column, or a beam's bound end, must be bound to exactly one x and one y grid (linear-member
 * design §2 hosting c): `gridPointOf`/`gridPointsOf` read a missing axis as 0, so a one-grid or
 * two-parallel-grid binding would build at a wrong place silently. No grid binding at all is fine — the
 * member stands at its authored point.
 */
function requireOneXOneY(
  scene: Scene,
  what: string,
  constraints: readonly DatumConstraint[],
): void {
  const axes = constraints.map((c) => scene.grids[c.target.id]?.axis);
  if (axes.length === 0) return;
  if (axes.length !== 2 || !axes.includes('x') || !axes.includes('y')) {
    throw new CommandFailure(
      'INVALID_ARGS',
      `${what} must be bound to one x and one y grid, not ${axes.length} grid(s) on axes [${axes.join(', ')}]`,
    );
  }
}

/**
 * §2's refusal extended by §3 b (linear-member design): a column's `grid` constraints carry no `end`, a
 * beam's all carry one, and each bound end has one x and one y grid, as a hosted column has.
 */
function requireMemberGrids(
  scene: Scene,
  element: ElementId,
  role: unknown,
  constraints: readonly DatumConstraint[],
): void {
  const grids = constraints.filter((c) => c.kind === 'grid' && c.target.kind === 'grid');
  if (role === 'column') {
    if (grids.some((c) => c.end !== undefined)) {
      throw new CommandFailure(
        'INVALID_ARGS',
        `column "${element}" is placed by whole-element grid bindings; a grid binding with an end is a beam's`,
      );
    }
    requireOneXOneY(scene, `column "${element}"`, grids);
  } else if (role === 'beam') {
    if (grids.some((c) => c.end === undefined)) {
      throw new CommandFailure(
        'INVALID_ARGS',
        `beam "${element}" binds each end to grids, never the whole beam: give the grid binding an end`,
      );
    }
    for (const end of ['start', 'end'] as const) {
      requireOneXOneY(
        scene,
        `the ${end} of beam "${element}"`,
        grids.filter((c) => c.end === end),
      );
    }
  }
}

/**
 * Build the `base`/`top`/`grid` `Constraint`s a `createElement` requested, validating every target exists.
 * A datum binding is first-class (D53) — never a param, never an element field — so it is minted here and
 * emitted in the create's edit. Offsets are folded onto base/top (Finding 1: a parapet is `top` + 1100).
 */
function datumConstraintsFor(
  ctx: CommandContext,
  element: ElementId,
  args: Params,
): readonly DatumConstraint[] {
  const out: DatumConstraint[] = [];
  const level = (kind: 'base' | 'top', levelArg: string, offsetArg: string): void => {
    const target = args[levelArg] as string | undefined;
    if (target === undefined) return;
    if (ctx.scene.containers[target] === undefined) {
      throw new CommandFailure('NOT_FOUND', `unknown ${kind} level "${target}"`);
    }
    const offset = args[offsetArg] as number | undefined;
    out.push({
      id: ctx.mintId('constraint'),
      element,
      kind,
      target: { kind: 'level', id: target },
      ...(offset === undefined ? {} : { offset }),
    });
  };
  level('base', 'baseLevel', 'baseOffset');
  level('top', 'topLevel', 'topOffset');
  const grid = (refsArg: string, end?: 'start' | 'end'): void => {
    for (const gridId of (args[refsArg] as readonly string[] | undefined) ?? []) {
      if (ctx.scene.grids[gridId] === undefined) {
        throw new CommandFailure('NOT_FOUND', `unknown grid "${gridId}"`);
      }
      out.push({
        id: ctx.mintId('constraint'),
        element,
        kind: 'grid',
        target: { kind: 'grid', id: gridId },
        ...(end === undefined ? {} : { end }),
      });
    }
  };
  grid('gridRefs');
  grid('startGridRefs', 'start');
  grid('endGridRefs', 'end');
  return out;
}

export const setParamsCommand: Command = {
  id: 'core.setParams',
  label: 'Change parameters',
  description:
    "Change an element's instance parameters. The geometry is rebuilt from the new recipe.",
  argsSchema: {
    elementId: { kind: 'ref', refTo: 'element', label: 'Element', required: true },
    params: {
      kind: 'object',
      label: 'Parameters',
      required: true,
      description: 'Merged over existing',
    },
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(setParamsCommand, rawArgs);
    const element = requireElement(ctx.scene, args['elementId']);
    const type = ctx.registries.types.require(element.typeId);

    const params: Params = { ...element.params, ...((args['params'] ?? {}) as Params) };
    const issues = validateParams(type.parameterSchema, params);
    if (issues.length > 0) {
      throw new CommandFailure(
        'INVALID_ARGS',
        `invalid params for "${element.id}"`,
        issues.map((i) => i.message),
      );
    }

    refuseRenumberedEdgeTreatments(element, (args['params'] ?? {}) as Params);

    const after: Element = { ...element, params };
    return ctx.edit(
      `Edit ${type.label}`,
      [{ collection: 'elements', id: element.id, before: element, after }],
      // ⚠ Its hosted openings rebuild WITH it: they are anchored to its faces, and the faces moved.
      [element.id, ...hostedBy(ctx.scene, element.id).map((o) => o.id)],
    );
  },
};

/**
 * A polygon element's edge token names its boundary segment by index (D26 `lateral.k`), so a `boundary`
 * edit that changes the vertex count would move a stored edge treatment onto another edge (D1 forbids).
 * Refused unless the same edit restates `edgeTreatments`; an edit that keeps the count (a vertex move)
 * keeps every segment index, and so every treatment on its edge.
 */
function refuseRenumberedEdgeTreatments(element: Element, patch: Params): void {
  const stored = element.params['edgeTreatments'];
  const before = element.params['boundary'];
  const next = patch['boundary'];
  if (!Array.isArray(stored) || stored.length === 0 || 'edgeTreatments' in patch) return;
  if (!Array.isArray(before) || !Array.isArray(next) || next.length === before.length) return;
  throw new CommandFailure(
    'REFUSED',
    `EDGE_TREATMENT_RENUMBERED: "${element.id}"'s boundary goes from ${String(before.length)} to ` +
      `${String(next.length)} points, which renumbers the edges its edge treatments name; restate ` +
      '`edgeTreatments` in the same edit',
  );
}

/**
 * ⚠⚠ THE MOST-USED OPERATION IN REVIT, AND BUNYAN COULD NOT EXPRESS IT UNTIL D31.
 * Edit `EXT-200-Concrete` and **four hundred walls rebuild.** That is the point of a Style, and it is
 * also the hook Miqdar's `DesignGroup` writes into (one section, assigned to a GROUP of columns).
 */
export const updateStyleCommand: Command = {
  id: 'core.updateStyle',
  label: 'Edit style',
  description:
    'Edit a shared style. EVERY element referencing it rebuilds — this is "change one wall type, update 400 walls".',
  argsSchema: {
    styleId: { kind: 'ref', refTo: 'style', label: 'Style', required: true },
    name: { kind: 'string', label: 'Name' },
    layers: {
      kind: 'array',
      label: 'Layer stack',
      description: 'Ordered. Each layer becomes a PART of every instance (D30).',
      items: {
        kind: 'object',
        label: 'Layer',
        fields: {
          name: { kind: 'string', label: 'Part name', required: true },
          materialId: { kind: 'ref', refTo: 'material', label: 'Material', required: true },
          thickness: { kind: 'number', label: 'Thickness', unit: 'mm', required: true, min: 0 },
          // ⚠ D45 — whose trade builds this layer. Required: the concreter and the plasterer are routed
          // to different work packages **on the same wall**, and nothing else in the model can say so.
          discipline: {
            kind: 'enum',
            label: 'Discipline',
            required: true,
            options: ['architectural', 'structural', 'mep', 'other'],
          },
        },
      },
    },
    sectionId: { kind: 'ref', refTo: 'section', label: 'Section' },
    params: { kind: 'object', label: 'Shared parameters' },
    // ⚠⚠ THE D51 GUARD (row ⓓ). Renaming or removing a layer whose NAME is inside a hosted opening's
    // `SubShapeRef` re-mints identities across every wall wearing the style — it is REFUSED unless the
    // caller redirects the openings (`retargetMap` old-layer-name → new) or accepts the break.
    ...GUARD_ARGS,
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(updateStyleCommand, rawArgs);
    const styleId = text(args['styleId']);
    const style = ctx.scene.styles[styleId];
    if (style === undefined) throw new CommandFailure('NOT_FOUND', `unknown style "${styleId}"`);

    const layers = asLayers(args['layers']);
    checkLayers(ctx.scene, layers);
    const sectionId = args['sectionId'] as string | undefined;
    if (sectionId !== undefined && ctx.scene.sections[sectionId] === undefined) {
      throw new CommandFailure('NOT_FOUND', `unknown section "${sectionId}"`);
    }

    // ⚠⚠ D51: a layer rename/removal that orphans openings is REFUSED here (the guard that was written as
    // a rule and never built), unless retargeted or acknowledged. Only relevant when `layers` is edited.
    const orphanRetargets =
      layers === undefined
        ? []
        : uniqueChanges(
            guardReferences(
              `style "${styleId}" layer rename`,
              [
                ...layerRenameReferrers(ctx.scene, style, layers),
                ...dimensionLayerReferrers(
                  ctx.scene,
                  style,
                  layers,
                  (args['retargetMap'] ?? {}) as Record<string, string>,
                ),
              ],
              args,
            ),
          );

    const after: ElementStyle = {
      ...style,
      version: style.version + 1,
      ...(args['name'] === undefined ? {} : { name: text(args['name']) }),
      ...(layers === undefined ? {} : { layers }),
      ...(sectionId === undefined ? {} : { sectionId }),
      ...(args['params'] === undefined ? {} : { params: args['params'] as Params }),
    };

    const instances = Object.values(ctx.scene.elements).filter((e) => e.styleId === styleId);
    return ctx.edit(
      `Edit style ${style.name}`,
      [{ collection: 'styles', id: styleId, before: style, after }, ...orphanRetargets],
      instances.flatMap((e) => [e.id, ...hostedBy(ctx.scene, e.id).map((o) => o.id)]),
    );
  },
};

/**
 * ⚠⚠ CASCADE-DELETE. **OWNER RULING (D39), 2026-07-13.**
 *
 * **Deleting a wall deletes the windows hosted in it — in ONE undoable edit, so undo restores both.**
 *
 * The question this settles: P3's exit criteria demanded that "deleting a wall that hosts a window has
 * a defined, tested outcome", and **no document said which outcome.** Domain rule 3 ("a broken
 * reference is a first-class state awaiting manual retargeting, never auto-healed") plainly governs a
 * ref whose SUB-SHAPE vanished — the face a window sat on disappearing when the wall is re-authored.
 * It does not settle what happens when the HOST ITSELF is deleted, and reading it as though it did
 * would make "broken" the normal state of the document after any delete.
 *
 * **The ruling, and the reasoning the owner accepted:** an Opening is DEFINED BY its host — a window
 * floating in space is not a thing, and its geometry is a boolean against a solid that no longer
 * exists. Revit and ArchiCAD both cascade (with a warning). So:
 *   - **cascade**, in one edit, undoably;
 *   - the caller **warns first** — ⚠ **and as of D42 that is `execute(…, { dryRun: true })`, NOT a
 *     `planDelete()`**, which is **deleted**. The dry run's would-be `UndoableEdit` already lists the
 *     entire cascade, because the *real command* computed it. A hand-written `plan…()` beside every
 *     verb is a second description of one behaviour, and a second description drifts (D21: **generated,
 *     never maintained**);
 *   - **broken-ref stays reserved for its real case**, which keeps domain rule 3 sharp instead of
 *     making it the routine outcome of a routine action.
 */
export const deleteElementCommand: Command = {
  id: 'core.deleteElement',
  label: 'Delete element',
  description:
    'Delete an element AND everything that belongs to it — hosted in it or a member of it (D39/D83) — as one undoable edit. To see what will go BEFORE acting, run it with { dryRun: true } — the returned edit already lists the whole cascade (D42).',
  argsSchema: {
    elementId: { kind: 'ref', refTo: 'element', label: 'Element', required: true },
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(deleteElementCommand, rawArgs);
    const element = requireElement(ctx.scene, args['elementId']);
    const type = ctx.registries.types.require(element.typeId);

    const doomed = [element, ...cascadeOf(ctx.scene, element.id)];
    const changes: SceneChange[] = doomed.map((e) => ({
      collection: 'elements' as const,
      id: e.id,
      before: e,
    }));

    // ⚠ CLEAN UP JOIN OVERRIDES that name a doomed wall (0c) — else a stored override would dangle in
    // `scene.json`, referencing an element that no longer exists. The corner's other wall re-stages to a
    // plain cap automatically: the invalidator's join edge sees the doomed wall's before-endpoints (§4).
    const clearedJoins = new Set<string>();
    for (const e of doomed) {
      for (const o of joinOverridesOf(ctx.scene, e.id)) {
        if (clearedJoins.has(o.id)) continue;
        clearedJoins.add(o.id);
        changes.push({ collection: 'constraints', id: o.id, before: o });
      }
    }

    // ⚠ Broken refs are NOT in the delta: they are DERIVED by the rebuild, not authored state. Deleting
    // the wall a complaint was about therefore retires the complaint automatically, on the next
    // rebuild — rather than leaving the document grumbling about an element nobody can see any more.

    // If the element was itself hosted, its HOST must rebuild — the hole is gone.
    const rebuilt = element.hostId === undefined ? [] : [element.hostId];

    return ctx.edit(
      doomed.length === 1
        ? `Delete ${type.label}`
        : `Delete ${type.label} and ${doomed.length - 1} other element(s)`,
      changes,
      rebuilt,
    );
  },
};

/**
 * Everything that dies WITH this element (D39). Transitive: a window in a wall, a vent in the window.
 *
 * ⚠⚠ **IT WALKS BOTH BELONGS-TO EDGES, AND THE EDGE SET IS THE EXCLUSION RULE'S** (D83, owner-ruled
 * 2026-08-15). D39 cascaded `hostId` while `isElementActive` (D67) excludes over `hostId` **and**
 * `parentElementId`, so a member outlived its parent in `scene.elements` while leaving every
 * enumerating consumer: measured on two walls, `modelElements()` 0 of 1 and a whole-model schedule of
 * 0 rows and 0 mm³ wearing `basis: 'exact'`, with `brokenRefs()` and `unbuildable()` both empty.
 * Whichever edge a cascade misses is the edge on which a row survives that nothing can see.
 */
export function cascadeOf(scene: Scene, id: ElementId): readonly Element[] {
  const doomed: Element[] = [];
  const queue = [id];
  const seen = new Set<ElementId>([id]);
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const member of belongsTo(scene, current)) {
      if (seen.has(member.id)) continue;
      seen.add(member.id);
      doomed.push(member);
      queue.push(member.id);
    }
  }
  return doomed;
}

/**
 * Every element hanging off this one by either belongs-to edge — hosted in it, or a member of it.
 *
 * ⚠ `hostedBy` stays the ASSEMBLY question (which voids does this root cut?), which is `hostId` alone:
 * a group member has no geometric relationship to its parent, so it is not part of its build.
 */
function belongsTo(scene: Scene, ancestorId: ElementId): readonly Element[] {
  return Object.values(scene.elements).filter(
    (e) => e.hostId === ancestorId || e.parentElementId === ancestorId,
  );
}

/**
 * ⚠ MANUAL RETARGETING OF A BROKEN REFERENCE — and it is **itself an `UndoableEdit`** (spec §6.1).
 *
 * This is the other half of domain rule 3, and the half that is easy to leave unbuilt: a broken
 * reference that can be *seen* but not *fixed* is a document in a state the user cannot leave. The
 * fix is an ordinary command, so it undoes like everything else.
 */
export const retargetReferenceCommand: Command = {
  id: 'core.retargetReference',
  label: 'Retarget reference',
  description:
    'Point a broken hosted element at a new host face. The ONLY way a broken reference is ever repaired — it is never auto-healed (domain rule 3).',
  argsSchema: {
    elementId: { kind: 'ref', refTo: 'element', label: 'Element', required: true },
    hostId: { kind: 'ref', refTo: 'element', label: 'New host', required: true },
    hostRef: { kind: 'subShapeRef', label: 'New host face', required: true },
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(retargetReferenceCommand, rawArgs);
    const element = requireElement(ctx.scene, args['elementId']);
    const host = requireElement(ctx.scene, args['hostId']);
    // ⚠⚠ `requireElement` proves the host EXISTS. It does not prove the host is not the element itself,
    // or something hosted on it — and a hosting CYCLE is not a broken reference, it is an erased element:
    // `isElementActive` excludes every member, so the wall leaves every schedule, roll-up, Clean Delta and
    // view with `brokenRefs()` and `unbuildable()` both EMPTY. Refused at the door (Entry 87).
    if (wouldCloseBelongsToCycle(ctx.scene, element.id, host.id)) {
      throw new CommandFailure(
        'REFUSED',
        `"${host.id}" already belongs to "${element.id}" (directly or through a host/parent chain), so ` +
          `hosting "${element.id}" on it would close a cycle. An element in a belongs-to cycle is ` +
          `excluded from every consumer — it would vanish from the model with no broken reference to ` +
          `show for it. Retarget onto an element outside that chain.`,
      );
    }
    // D84, generalised (D51): retargeting a broken reference is the OTHER door onto a host face, and it
    // is bound by the same rule createElement is — a new host face is refused if it is not the host's
    // own base part, for exactly the reason above `requireHostFaceIsBasePart` explains.
    requireHostFaceIsBasePart(host.id, text(args['hostRef']));

    const after: Element = { ...element, hostId: host.id, hostRef: text(args['hostRef']) };
    const rebuilt = [host.id];
    if (element.hostId !== undefined && element.hostId !== host.id) rebuilt.push(element.hostId);

    return ctx.edit(
      `Retarget ${element.name ?? element.id}`,
      [{ collection: 'elements', id: element.id, before: element, after }],
      rebuilt,
    );
  },
};

/**
 * D36 — a Wall may be a shear wall or a partition. **Miqdar must never guess**; it must be told.
 *
 * ⚠ **`discipline` IS NOT SETTABLE HERE ANY MORE (D45).** It is a property of a PART, authored on the
 * style's layer. Miqdar filters on **`loadBearing`**, which is what this command is actually for.
 */
export const setClassificationCommand: Command = {
  id: 'core.setClassification',
  label: 'Set classification',
  description:
    'Set loadBearing / IFC class. D36 — this is what tells Miqdar which elements are structural, and it must never be inferred. (Discipline lives on the PART — D45.)',
  argsSchema: {
    elementId: { kind: 'ref', refTo: 'element', label: 'Element', required: true },
    loadBearing: { kind: 'boolean', label: 'Load-bearing' },
    ifcClass: { kind: 'string', label: 'IFC class' },
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(setClassificationCommand, rawArgs);
    const element = requireElement(ctx.scene, args['elementId']);
    const classification: Classification = {
      ifcClass: (args['ifcClass'] as string | undefined) ?? element.classification.ifcClass,
      loadBearing:
        (args['loadBearing'] as boolean | undefined) ?? element.classification.loadBearing,
    };
    const after: Element = { ...element, classification };
    // Classification is metadata: it changes what the element MEANS, not what it looks like. No rebuild.
    return ctx.edit(
      `Classify ${element.name ?? element.id}`,
      [{ collection: 'elements', id: element.id, before: element, after }],
      [],
    );
  },
};

/**
 * ⚠ 0g.2 (Freeze-Gate ⓣ) — THE POST-CREATE AUTHORING PATH for the metadata reserved at freeze.
 *
 * `createElement` lets an element be BORN with a mark / phase / property; this edits them afterward — the
 * verb P6 (IFC `properties`/`classifications`), 2D documentation (`mark`) and Planitor (`phase*`) will
 * drive. Its `argsSchema` freezes at step 6 WITH those fields, so it is reserved now even though no body
 * reads them yet — the same "reserve the shape, not the body" pattern as the 0g data fields.
 *
 * ⚠ SEMANTICS: a PROVIDED arg SETS the field; an ABSENT one leaves it UNCHANGED. Clearing a field is a
 * future ADDITIVE arg (e.g. a `clear: string[]`), never an overload of `null` — baking a value-vs-cleared
 * ambiguity into a frozen contract is exactly what this project reserves shapes to avoid.
 *
 * ⚠ NO GUARD, NO REBUILD: none of these fields feeds the build, so it re-stages nothing (`rebuilt: []`,
 * like `setClassification`).
 *
 * ⚠⚠ **THIS BLOCK USED TO CLAIM "none of these fields is identity- or quantity-bearing … so no
 * refuse-or-retarget guard applies", AND `parentElementId` IS QUANTITY-BEARING** (Entry 83's sweep).
 * `isElementActive` walks it as a belongs-to edge and treats a missing ancestor as EXCLUSION, so an
 * element whose parent has gone contributes to no schedule, no roll-up and no Clean Delta. The id is
 * validated here on the way IN (below); the parent's DELETION takes the member with it (D83), and a
 * parent missing for any other reason is a broken reference (`danglingAncestorRefs`).
 */
export const setElementMetadataCommand: Command = {
  id: 'core.setElementMetadata',
  label: 'Set element metadata',
  description:
    'Set the non-geometric metadata reserved at freeze — mark, construction phases, nesting parent, IFC/agent property sets, classification codes. Absent args are left unchanged. No geometry rebuild.',
  argsSchema: {
    elementId: { kind: 'ref', refTo: 'element', label: 'Element', required: true },
    mark: { kind: 'string', label: 'Mark' },
    phaseCreated: { kind: 'string', label: 'Phase created' },
    phaseDemolished: { kind: 'string', label: 'Phase demolished' },
    parentElementId: { kind: 'ref', refTo: 'element', label: 'Parent element' },
    properties: { kind: 'object', label: 'Properties' },
    classifications: { kind: 'object', label: 'Classifications' },
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(setElementMetadataCommand, rawArgs);
    const element = requireElement(ctx.scene, args['elementId']);

    const parentElementId = args['parentElementId'] as string | undefined;
    if (parentElementId !== undefined) {
      requireElement(ctx.scene, parentElementId);
      // ⚠⚠ THE SAME HOLE ON THE OTHER EDGE — and this one erases with NO diagnostic at all (the hosting
      // cycle at least leaves an `unbuildable()` row when the geometry needs the loop). Measured:
      // `parentElementId = own id` ⇒ `modelElements()` 0 of 1, `projectQuantities()` 0 rows carrying
      // `basis: 'exact'`, `brokenRefs()` [] and `unbuildable()` [] (Entry 87).
      if (wouldCloseBelongsToCycle(ctx.scene, element.id, parentElementId)) {
        throw new CommandFailure(
          'REFUSED',
          `"${parentElementId}" already belongs to "${element.id}" (directly or through a host/parent ` +
            `chain), so making it the parent would close a cycle. An element in a belongs-to cycle is ` +
            `excluded from every consumer — it would vanish from the model with no broken reference to ` +
            `show for it. Choose a parent outside that chain.`,
        );
      }
    }

    const after: Element = {
      ...element,
      ...(args['mark'] === undefined ? {} : { mark: text(args['mark']) }),
      ...(args['phaseCreated'] === undefined ? {} : { phaseCreated: text(args['phaseCreated']) }),
      ...(args['phaseDemolished'] === undefined
        ? {}
        : { phaseDemolished: text(args['phaseDemolished']) }),
      ...(parentElementId === undefined ? {} : { parentElementId }),
      ...(args['properties'] === undefined
        ? {}
        : { properties: args['properties'] as NonNullable<Element['properties']> }),
      ...(args['classifications'] === undefined
        ? {}
        : { classifications: args['classifications'] as NonNullable<Element['classifications']> }),
    };
    // Metadata changes what the element MEANS, not what it looks like. No rebuild (like setClassification).
    return ctx.edit(
      `Set metadata on ${element.name ?? element.id}`,
      [{ collection: 'elements', id: element.id, before: element, after }],
      [],
    );
  },
};

/* ---- The library commands: styles, materials, sections, containers, grids ---------------------- */

export const createStyleCommand: Command = {
  id: 'core.createStyle',
  label: 'Create style',
  description:
    'Create a shared, named parameter set (D31) — a layer stack, a section, shared params.',
  argsSchema: {
    id: { kind: 'string', label: 'Id', required: true },
    name: { kind: 'string', label: 'Name', required: true },
    typeId: { kind: 'string', label: 'For type', required: true },
    layers: {
      kind: 'array',
      label: 'Layer stack',
      items: {
        kind: 'object',
        label: 'Layer',
        fields: {
          name: { kind: 'string', label: 'Part name', required: true },
          materialId: { kind: 'ref', refTo: 'material', label: 'Material', required: true },
          thickness: { kind: 'number', label: 'Thickness', unit: 'mm', required: true, min: 0 },
          // ⚠ D45 — whose trade builds this layer. Required: the concreter and the plasterer are routed
          // to different work packages **on the same wall**, and nothing else in the model can say so.
          discipline: {
            kind: 'enum',
            label: 'Discipline',
            required: true,
            options: ['architectural', 'structural', 'mep', 'other'],
          },
        },
      },
    },
    sectionId: { kind: 'ref', refTo: 'section', label: 'Section' },
    params: { kind: 'object', label: 'Shared parameters' },
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(createStyleCommand, rawArgs);
    const id = text(args['id']);
    if (ctx.scene.styles[id] !== undefined) {
      throw new CommandFailure('REFUSED', `style "${id}" already exists`);
    }
    if (!ctx.registries.types.has(text(args['typeId']))) {
      throw new CommandFailure('NOT_FOUND', `unknown type "${text(args['typeId'])}"`);
    }
    const layers = asLayers(args['layers']);
    // ⚠ `updateStyle` validated its materials and `createStyle` did not — so the FIRST way anyone
    // creates a style was the unguarded one, and a dangling materialId reached `quantities()` as
    // `0 kg, basis: 'exact'`. Both now go through the same check.
    checkLayers(ctx.scene, layers);
    const sectionId = args['sectionId'] as string | undefined;
    if (sectionId !== undefined && ctx.scene.sections[sectionId] === undefined) {
      throw new CommandFailure('NOT_FOUND', `unknown section "${sectionId}"`);
    }
    const style: ElementStyle = {
      id,
      name: text(args['name']),
      typeId: text(args['typeId']),
      version: 1,
      ...(layers === undefined ? {} : { layers }),
      ...(args['sectionId'] === undefined ? {} : { sectionId: text(args['sectionId']) }),
      ...(args['params'] === undefined ? {} : { params: args['params'] as Params }),
    };
    return ctx.edit(`Create style ${style.name}`, [{ collection: 'styles', id, after: style }], []);
  },
};

/**
 * ⚠ A Material is an ENTITY, not a string (D33) — `density` is REQUIRED because a material that
 * cannot answer a weight cannot do half of what it exists for, and because it is the number that
 * collapses Planitor's quantity fallback ladder (which hardcodes 7850 for steel, since IFC will
 * so often not say) into a lookup.
 */
export const createMaterialCommand: Command = {
  id: 'core.createMaterial',
  label: 'Create material',
  description: 'Add a material to the document (D33). Carries density and structural properties.',
  argsSchema: {
    id: { kind: 'string', label: 'Id', required: true },
    name: { kind: 'string', label: 'Name', required: true },
    category: {
      kind: 'enum',
      label: 'Category',
      required: true,
      options: ['concrete', 'steel', 'timber', 'masonry', 'insulation', 'finish', 'other'],
    },
    density: { kind: 'number', label: 'Density', unit: 'kg/m³', required: true, min: 0 },
    structural: {
      kind: 'object',
      label: 'Structural properties',
      description: 'f_ck, E, f_y — Miqdar reads these',
    },
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(createMaterialCommand, rawArgs);
    const id = text(args['id']);
    if (ctx.scene.materials[id] !== undefined) {
      throw new CommandFailure('REFUSED', `material "${id}" already exists`);
    }
    const material: Material = {
      id,
      name: text(args['name']),
      category: args['category'] as Material['category'],
      density: num(args['density']),
      ...(args['structural'] === undefined
        ? {}
        : { structural: args['structural'] as Record<string, number> }),
    };
    return ctx.edit(
      `Create material ${material.name}`,
      [{ collection: 'materials', id, after: material }],
      [],
    );
  },
};

/** The dimensions each swept shape needs (`core.linearMember`); `r`, an i-beam's root radius, is optional. */
const SECTION_DIMENSIONS: Readonly<Record<string, readonly string[]>> = {
  rectangle: ['width', 'depth'],
  circle: ['radius'],
  'i-beam': ['h', 'b', 'tw', 'tf'],
};

/** Refuses a section its shape cannot be swept from (design §4): a `custom` one carries no dimensions to check. */
function checkSectionDimensions(
  id: string,
  shape: string,
  dimensions: Readonly<Record<string, unknown>>,
): void {
  const problems: string[] = [];
  const positive = (name: string): boolean => {
    const v = dimensions[name];
    return typeof v === 'number' && Number.isFinite(v) && v > 0;
  };
  for (const name of SECTION_DIMENSIONS[shape] ?? []) {
    if (!positive(name)) problems.push(`${shape} section needs a positive ${name}`);
  }
  if (shape === 'i-beam' && problems.length === 0) {
    const r = dimensions['r'] ?? 0;
    const [h, b, tw, tf] = ['h', 'b', 'tw', 'tf'].map((n) => dimensions[n] as number) as [
      number,
      number,
      number,
      number,
    ];
    if (typeof r !== 'number' || !Number.isFinite(r) || r < 0) {
      problems.push('i-beam root radius r must be zero or positive');
    } else if (tw / 2 + r >= b / 2 || 2 * (tf + r) >= h) {
      problems.push('i-beam web, flanges and root radius do not fit h × b');
    }
  }
  if (problems.length > 0) {
    throw new CommandFailure('INVALID_ARGS', `section "${id}": ${problems.join('; ')}`, problems);
  }
}

export const createSectionCommand: Command = {
  id: 'core.createSection',
  label: 'Create section',
  description: 'Add a section to the document catalogue (D33) — IPE300, RECT-300x600.',
  argsSchema: {
    id: { kind: 'string', label: 'Id', required: true },
    name: { kind: 'string', label: 'Name', required: true },
    shape: {
      kind: 'enum',
      label: 'Shape',
      required: true,
      options: ['rectangle', 'circle', 'i-beam', 'custom'],
    },
    dimensions: { kind: 'object', label: 'Dimensions', required: true, description: 'mm' },
    standard: { kind: 'string', label: 'Standard' },
    properties: {
      kind: 'object',
      label: 'Section properties',
      description: 'area, Iy, Iz — Miqdar reads these',
    },
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(createSectionCommand, rawArgs);
    const id = text(args['id']);
    if (ctx.scene.sections[id] !== undefined) {
      throw new CommandFailure('REFUSED', `section "${id}" already exists`);
    }
    const shape = args['shape'] as Section['shape'];
    const dimensions = args['dimensions'] as Record<string, unknown>;
    checkSectionDimensions(id, shape, dimensions);
    const section: Section = {
      id,
      name: text(args['name']),
      shape,
      dimensions: dimensions as Record<string, number>,
      ...(args['standard'] === undefined ? {} : { standard: text(args['standard']) }),
      ...(args['properties'] === undefined
        ? {}
        : { properties: args['properties'] as Record<string, number> }),
    };
    return ctx.edit(
      `Create section ${section.name}`,
      [{ collection: 'sections', id, after: section }],
      [],
    );
  },
};

/** A Space's seed point (D55): `'array'` checks each item is finite; `seedLocation` checks there are two. */
const SEED_LOCATION_ARG: ParamField = {
  kind: 'array',
  label: 'Seed point',
  unit: 'mm',
  description: "For a space — [x, y] in its Level's plane, inside the room it names",
  items: { kind: 'number', label: 'Coordinate', unit: 'mm' },
};

function seedLocation(raw: ParamValue | undefined): readonly [number, number] | undefined {
  if (raw === undefined) return undefined;
  const xy = raw as readonly number[];
  if (xy.length !== 2) {
    throw new CommandFailure('INVALID_ARGS', 'location must be [x, y] in mm', [
      `"location" must have 2 numbers, got ${xy.length}`,
    ]);
  }
  return [xy[0]!, xy[1]!];
}

/** D35 — `Site → Building → Level → Space`. ⚠ A two-tower project was unmodellable without this. */
export const createContainerCommand: Command = {
  id: 'core.createContainer',
  label: 'Create spatial container',
  description:
    'Create a Site, Building, Level or Space (D35). This tree IS the downstream Location Breakdown Structure.',
  argsSchema: {
    id: { kind: 'string', label: 'Id', required: true },
    kind: {
      kind: 'enum',
      label: 'Kind',
      required: true,
      options: ['site', 'building', 'level', 'space'],
    },
    name: { kind: 'string', label: 'Name', required: true },
    parentId: { kind: 'ref', refTo: 'container', label: 'Parent' },
    elevation: { kind: 'number', label: 'Elevation', unit: 'mm', description: 'For a level' },
    number: { kind: 'string', label: 'Number', description: 'For a space — "214"' },
    location: SEED_LOCATION_ARG,
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(createContainerCommand, rawArgs);
    const location = seedLocation(args['location']);
    const id = text(args['id']);
    if (ctx.scene.containers[id] !== undefined) {
      throw new CommandFailure('REFUSED', `container "${id}" already exists`);
    }
    const parentId = args['parentId'] as string | undefined;
    if (parentId !== undefined && ctx.scene.containers[parentId] === undefined) {
      throw new CommandFailure('NOT_FOUND', `unknown parent container "${parentId}"`);
    }
    const container: SpatialContainer = {
      id,
      kind: args['kind'] as SpatialContainer['kind'],
      name: text(args['name']),
      ...(parentId === undefined ? {} : { parentId }),
      ...(args['elevation'] === undefined ? {} : { elevation: num(args['elevation']) }),
      ...(args['number'] === undefined ? {} : { number: text(args['number']) }),
      ...(location === undefined ? {} : { location }),
    };
    return ctx.edit(
      `Create ${container.kind} ${container.name}`,
      [{ collection: 'containers', id, after: container }],
      [],
    );
  },
};

/** D32 — Level's missing twin. A column sits at B-3, and it STAYS at B-3 when the spacing changes. */
export const createGridCommand: Command = {
  id: 'core.createGrid',
  label: 'Create grid',
  description:
    'Create a named structural axis (D32). Level organizes vertically; Grid horizontally.',
  argsSchema: {
    id: { kind: 'string', label: 'Id', required: true },
    name: { kind: 'string', label: 'Name', required: true },
    axis: { kind: 'enum', label: 'Axis', required: true, options: ['x', 'y'] },
    offset: { kind: 'number', label: 'Offset', unit: 'mm', required: true },
    buildingId: { kind: 'ref', refTo: 'container', label: 'Building' },
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(createGridCommand, rawArgs);
    const id = text(args['id']);
    if (ctx.scene.grids[id] !== undefined) {
      throw new CommandFailure('REFUSED', `grid "${id}" already exists`);
    }
    const grid: Grid = {
      id,
      name: text(args['name']),
      axis: args['axis'] as Grid['axis'],
      offset: num(args['offset']),
      ...(args['buildingId'] === undefined ? {} : { buildingId: text(args['buildingId']) }),
    };
    return ctx.edit(`Create grid ${grid.name}`, [{ collection: 'grids', id, after: grid }], []);
  },
};

/* ================================================================================================
 * CONSTRAINTS — the active-datum bindings, editable on their own (D50 step 0b, D53)
 * ============================================================================================= */

/**
 * Bind an existing element to a datum — a `base`/`top` Level (with an optional offset) or a `grid` axis.
 * The create-time path folds these into `createElement`; this edits them afterward (attach a wall top to a
 * newly-drawn level, move a column onto a grid). The re-stage is the element the constraint drives.
 */
export const createConstraintCommand: Command = {
  id: 'core.createConstraint',
  label: 'Add constraint',
  description:
    'Bind an element to a datum: base/top to a Level (height derived, offset optional) or grid to an axis.',
  argsSchema: {
    element: { kind: 'ref', refTo: 'element', label: 'Element', required: true },
    kind: { kind: 'enum', label: 'Kind', required: true, options: ['base', 'top', 'grid'] },
    target: {
      kind: 'string',
      label: 'Target',
      required: true,
      description: 'A container id for base/top, a grid id for grid',
    },
    offset: { kind: 'number', label: 'Offset', unit: 'mm', description: 'base/top only' },
    end: {
      kind: 'enum',
      label: 'End',
      options: ['start', 'end'],
      description: 'grid only: bind one end of the element, not the whole element',
    },
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(createConstraintCommand, rawArgs);
    const element = requireElement(ctx.scene, args['element']);
    const kind = args['kind'] as DatumConstraint['kind'];
    const targetId = text(args['target']);
    const end = args['end'] as DatumConstraint['end'];
    if (end !== undefined && kind !== 'grid') {
      throw new CommandFailure('INVALID_ARGS', `end binds a grid constraint only, not ${kind}`);
    }
    const target = constraintTarget(ctx, kind, targetId);
    const offset = args['offset'] as number | undefined;
    const constraint: DatumConstraint = {
      id: ctx.mintId('constraint'),
      element: element.id,
      kind,
      target,
      ...(offset === undefined ? {} : { offset }),
      ...(end === undefined ? {} : { end }),
    };
    if (kind === 'grid' && element.typeId === LINEAR_MEMBER) {
      requireMemberGrids(ctx.scene, element.id, element.params['role'], [
        ...constraintsOf(ctx.scene, element.id),
        constraint,
      ]);
    }
    return ctx.edit(
      `Constrain ${element.id} (${kind})`,
      [{ collection: 'constraints', id: constraint.id, after: constraint }],
      [element.id],
    );
  },
};

/**
 * Remove a datum binding. The element it drove re-stages (it falls back to its own params); a grid binding
 * takes its sibling on the same end with it, so the member stands at its authored point (T-113).
 */
export const deleteConstraintCommand: Command = {
  id: 'core.deleteConstraint',
  label: 'Remove constraint',
  description: 'Remove an active-datum binding; the element rebuilds without it.',
  argsSchema: {
    id: { kind: 'string', label: 'Constraint id', required: true },
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(deleteConstraintCommand, rawArgs);
    const id = text(args['id']);
    const constraint = ctx.scene.constraints[id];
    if (constraint === undefined) {
      throw new CommandFailure('NOT_FOUND', `no constraint "${id}" in this document`);
    }
    if (!isDatumConstraint(constraint)) {
      throw new CommandFailure(
        'REFUSED',
        `"${id}" is a sketch constraint — remove it with deleteSketchConstraint`,
      );
    }
    const dropped =
      constraint.kind === 'grid' ? wholeGridBindings(ctx.scene, [constraint]) : [constraint];
    return ctx.edit(
      `Remove constraint ${id}`,
      dropped.map((c): SceneChange => ({ collection: 'constraints', id: c.id, before: c })),
      [constraint.element],
    );
  },
};

/** Resolve a constraint's target id to a validated, typed `ConstraintTarget` (base/top→Level, grid→Grid). */
function constraintTarget(
  ctx: CommandContext,
  kind: DatumConstraint['kind'],
  targetId: string,
): ConstraintTarget {
  if (kind === 'grid') {
    if (ctx.scene.grids[targetId] === undefined) {
      throw new CommandFailure('NOT_FOUND', `unknown grid "${targetId}"`);
    }
    return { kind: 'grid', id: targetId };
  }
  if (ctx.scene.containers[targetId] === undefined) {
    throw new CommandFailure('NOT_FOUND', `unknown ${kind} level "${targetId}"`);
  }
  return { kind: 'level', id: targetId };
}

/* ================================================================================================
 * WALL-TO-WALL JOIN OVERRIDES (D50 step 0c, `P5_step0c_design.md` §6). ⚠ THERE IS NO create-a-join
 * verb — corners auto-miter on proximity (owner-ruled Q3). These verbs only DEVIATE a corner from the
 * auto-default: `setJoin` forces butt / explicit mitre / none (Disallow Join); `clearJoin` restores the
 * auto-miter. Both freeze WITH their `argsSchema` at step 6.
 *
 * ⚠⚠ A join is a DISPLAY/QUANTITIES cleanup, NEVER a fuse (§4h). Setting it re-stages both walls of the
 * corner (the 0c dependency edge); it re-owns no face — a wall's side faces keep their tokens (D26).
 * ============================================================================================= */

/** The existing override for the {a, b} corner, whichever order it was stored in — or `undefined`. */
function existingJoinOverride(
  scene: Scene,
  a: ElementId,
  b: ElementId,
): JoinConstraint | undefined {
  return joinOverridesOf(scene, a).find((o) => o.element === b || o.other === b);
}

export const setJoinCommand: Command = {
  id: 'core.setJoin',
  label: 'Set wall join',
  description:
    'Override a wall corner: butt (element into other), an explicit mitre, or none (Disallow Join). Corners auto-mitre by default — this only deviates one. The two walls must meet at a shared endpoint.',
  argsSchema: {
    element: { kind: 'ref', refTo: 'element', label: 'Wall', required: true },
    other: { kind: 'ref', refTo: 'element', label: 'Joined wall', required: true },
    resolution: {
      kind: 'enum',
      label: 'Resolution',
      required: true,
      options: ['butt', 'mitre', 'none'],
      description:
        'butt ⇒ element butts into other; mitre ⇒ symmetric; none ⇒ walls stay separate boxes',
    },
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(setJoinCommand, rawArgs);
    const element = requireElement(ctx.scene, args['element']);
    const other = requireElement(ctx.scene, args['other']);
    if (element.id === other.id) {
      throw new CommandFailure('INVALID_ARGS', 'a wall cannot be joined to itself');
    }
    if (!wallsMeet(element, other)) {
      throw new CommandFailure(
        'REFUSED',
        `"${element.id}" and "${other.id}" do not meet — nothing to join`,
      );
    }
    const resolution = text(args['resolution']) as JoinConstraint['resolution'];
    // ⚠ ONE OVERRIDE PER CORNER. If the pair already carries one, REPLACE it in place (same id, undoable
    // before→after) so a document never accumulates two contradictory overrides for one corner.
    const prior = existingJoinOverride(ctx.scene, element.id, other.id);
    const id = prior?.id ?? ctx.mintId('join');
    const join: JoinConstraint = {
      id,
      element: element.id,
      other: other.id,
      kind: 'join',
      resolution,
    };
    return ctx.edit(
      `Join ${element.id}↔${other.id} (${resolution})`,
      [{ collection: 'constraints', id, before: prior, after: join }],
      // Both walls of the corner re-stage — the dependency graph would derive this from the constraint
      // change too, but naming it makes the intent explicit and covers the butt-direction flip.
      [element.id, other.id],
    );
  },
};

export const clearJoinCommand: Command = {
  id: 'core.clearJoin',
  label: 'Clear wall join',
  description:
    'Remove a join override; the corner returns to the auto-mitre default. Takes the override id, or both wall ids.',
  argsSchema: {
    id: {
      kind: 'string',
      label: 'Override id',
      description: 'The JoinConstraint id (or pass element+other)',
    },
    element: { kind: 'ref', refTo: 'element', label: 'Wall' },
    other: { kind: 'ref', refTo: 'element', label: 'Joined wall' },
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(clearJoinCommand, rawArgs);
    const explicit = text(args['id']);
    const override =
      explicit !== ''
        ? ctx.scene.constraints[explicit]
        : existingJoinOverride(ctx.scene, text(args['element']), text(args['other']));
    if (override === undefined) {
      throw new CommandFailure('NOT_FOUND', 'no join override matches these arguments');
    }
    if (!isJoinConstraint(override)) {
      throw new CommandFailure(
        'REFUSED',
        `"${override.id}" is not a wall join — use deleteConstraint / deleteSketchConstraint`,
      );
    }
    return ctx.edit(
      `Clear join ${override.id}`,
      [{ collection: 'constraints', id: override.id, before: override }],
      [override.element, override.other],
    );
  },
};

/* ================================================================================================
 * SKETCH CONSTRAINTS — the 2D solver's rules, as first-class union members (D50 §0d, Q2 owner-ruled:
 * DEDICATED verbs, not folded into createConstraint). A sketch constraint relates geometry WITHIN one
 * element's profile (two points coincident, two segments perpendicular, |p1 p2| = 3000) — sketch-local
 * operands, never a scene datum.
 *
 * ⚠ THE OVER-CONSTRAINED REFUSAL IS NOT HERE — IT IS AT BUILD TIME. Adding a conflicting constraint makes
 * the element's `buildGeometry` solve fail; that surfaces as a `geometry` failure, and D42 rejects the whole
 * command and keeps last-good (`document.ts`). So this command only validates the OPERAND SHAPE; the solver
 * (via the staged rebuild) is what proves the constraint is satisfiable. One refusal path, not two.
 * ============================================================================================= */

/** How many points / segments each sketch-constraint kind takes — validated before it can be minted. */
const SKETCH_OPERAND_ARITY: Record<SketchConstraintKind, { points: number; segments: number }> = {
  coincident: { points: 2, segments: 0 },
  distance: { points: 2, segments: 0 },
  horizontal: { points: 0, segments: 1 },
  vertical: { points: 0, segments: 1 },
  parallel: { points: 0, segments: 2 },
  perpendicular: { points: 0, segments: 2 },
  equal: { points: 0, segments: 2 },
  tangent: { points: 0, segments: 2 },
};

const SKETCH_CONSTRAINT_KINDS = Object.keys(
  SKETCH_OPERAND_ARITY,
) as readonly SketchConstraintKind[];

/** Validate operand arity + that every referenced point id / segment index exists in the element's sketch. */
function checkSketchOperands(
  element: Element,
  kind: SketchConstraintKind,
  operands: SketchOperands,
  value: number | undefined,
): void {
  const want = SKETCH_OPERAND_ARITY[kind];
  const points = operands.points ?? [];
  const segments = operands.segments ?? [];
  if (points.length !== want.points || segments.length !== want.segments) {
    throw new CommandFailure(
      'INVALID_ARGS',
      `sketch constraint "${kind}" takes ${String(want.points)} point(s) and ${String(want.segments)} segment(s), ` +
        `got ${String(points.length)} and ${String(segments.length)}`,
    );
  }
  if (kind === 'distance' && typeof value !== 'number') {
    throw new CommandFailure(
      'INVALID_ARGS',
      `sketch constraint "distance" needs a numeric value (mm)`,
    );
  }
  const sketch = readSketch(element.params);
  if (sketch === undefined) {
    throw new CommandFailure('REFUSED', `element "${element.id}" has no sketch to constrain`);
  }
  const pointIds = new Set(sketch.points.map((p) => p.id));
  for (const id of points) {
    if (!pointIds.has(id)) {
      throw new CommandFailure(
        'NOT_FOUND',
        `sketch point "${id}" is not in element "${element.id}"`,
      );
    }
  }
  for (const index of segments) {
    if (!Number.isInteger(index) || index < 0 || index >= sketch.segments.length) {
      throw new CommandFailure(
        'NOT_FOUND',
        `sketch segment index ${String(index)} is out of range for element "${element.id}" ` +
          `(${String(sketch.segments.length)} segments)`,
      );
    }
  }
}

/** Read the operand arrays out of a validated args bag — the schema proved they are arrays of the right kind. */
function sketchOperandsFrom(args: Params): SketchOperands {
  const points = (args['points'] as readonly ParamValue[] | undefined) ?? [];
  const segments = (args['segments'] as readonly ParamValue[] | undefined) ?? [];
  return {
    points: points.map((p) => text(p)),
    segments: segments.map((s) => num(s)),
  };
}

export const createSketchConstraintCommand: Command = {
  id: 'core.createSketchConstraint',
  label: 'Add sketch constraint',
  description:
    'Constrain an element sketch: coincident/distance take two point ids; horizontal/vertical one segment index; parallel/perpendicular/equal/tangent two.',
  argsSchema: {
    element: { kind: 'ref', refTo: 'element', label: 'Element', required: true },
    kind: { kind: 'enum', label: 'Kind', required: true, options: [...SKETCH_CONSTRAINT_KINDS] },
    points: {
      kind: 'array',
      label: 'Point ids',
      description: 'Sketch point ids (coincident/distance).',
      items: { kind: 'string', label: 'Point id' },
    },
    segments: {
      kind: 'array',
      label: 'Segment indices',
      description:
        'Sketch segment indices, 0-based authored order (horizontal/vertical/parallel/…).',
      items: { kind: 'number', label: 'Segment index' },
    },
    value: { kind: 'number', label: 'Value', unit: 'mm', description: 'distance only' },
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(createSketchConstraintCommand, rawArgs);
    const element = requireElement(ctx.scene, args['element']);
    const kind = args['kind'] as SketchConstraintKind;
    const operands = sketchOperandsFrom(args);
    const value = args['value'] as number | undefined;
    checkSketchOperands(element, kind, operands, value);
    const constraint: SketchConstraint = {
      id: ctx.mintId('sketchc'),
      element: element.id,
      kind,
      operands,
      ...(value === undefined ? {} : { value }),
    };
    return ctx.edit(
      `Sketch-constrain ${element.id} (${kind})`,
      [{ collection: 'constraints', id: constraint.id, after: constraint }],
      [element.id],
    );
  },
};

export const deleteSketchConstraintCommand: Command = {
  id: 'core.deleteSketchConstraint',
  label: 'Remove sketch constraint',
  description: 'Remove a sketch constraint; the element re-solves and rebuilds without it.',
  argsSchema: {
    id: { kind: 'string', label: 'Constraint id', required: true },
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(deleteSketchConstraintCommand, rawArgs);
    const id = text(args['id']);
    const constraint = ctx.scene.constraints[id];
    if (constraint === undefined) {
      throw new CommandFailure('NOT_FOUND', `no constraint "${id}" in this document`);
    }
    if (isDatumConstraint(constraint)) {
      throw new CommandFailure(
        'REFUSED',
        `"${id}" is a datum binding, not a sketch constraint — remove it with deleteConstraint`,
      );
    }
    return ctx.edit(
      `Remove sketch constraint ${id}`,
      [{ collection: 'constraints', id, before: constraint }],
      [constraint.element],
    );
  },
};

/* ================================================================================================
 * THE MISSING CRUD — updates & guarded deletes (D50 step 0e/0f). The registries were CREATE-ONLY:
 * a density typo could not be fixed, a Level could not be moved, an unused style could not be removed.
 *
 * ⚠ NOTE THE RE-STAGE ARG IS `[]` ON EVERY ONE. The typed dependency graph (step 0a/0b) derives what
 * rebuilds from the emitted `SceneChange`s — a container change re-stages the elements on it, a section
 * change their instances, a constraint retarget its element. The command emits the change; the invalidator
 * does the cascade. (This is the payoff of 0a: correctness by construction, not by each command remembering.)
 * ============================================================================================= */

/**
 * ⚠⚠ EDIT A LEVEL — AND THE BUILDING FOLLOWS. Changing a Level's `elevation` re-stages every element on it
 * (the 0a container→element edge). This is the verb that makes "move a Level, the building follows" true
 * END TO END — 0b proved the datum path by rebinding; this edits the number, the real user action.
 */
export const updateContainerCommand: Command = {
  id: 'core.updateContainer',
  label: 'Edit container',
  description:
    "Edit a Level/Space (elevation, name, number, seed location). Changing a Level's elevation re-stages every element on it — the building follows.",
  argsSchema: {
    id: { kind: 'ref', refTo: 'container', label: 'Container', required: true },
    name: { kind: 'string', label: 'Name' },
    elevation: { kind: 'number', label: 'Elevation', unit: 'mm' },
    number: { kind: 'string', label: 'Number' },
    location: SEED_LOCATION_ARG,
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(updateContainerCommand, rawArgs);
    const location = seedLocation(args['location']);
    const id = text(args['id']);
    const before = ctx.scene.containers[id];
    if (before === undefined) throw new CommandFailure('NOT_FOUND', `unknown container "${id}"`);
    const after: SpatialContainer = {
      ...before,
      ...(args['name'] === undefined ? {} : { name: text(args['name']) }),
      ...(args['elevation'] === undefined ? {} : { elevation: num(args['elevation']) }),
      ...(args['number'] === undefined ? {} : { number: text(args['number']) }),
      ...(location === undefined ? {} : { location }),
    };
    return ctx.edit(
      `Edit ${before.kind} ${after.name}`,
      [{ collection: 'containers', id, before, after }],
      [],
    );
  },
};

/** ⚠ EDIT A GRID — nudge its `offset` and every grid-hosted element follows (the 0b grid edge). */
export const updateGridCommand: Command = {
  id: 'core.updateGrid',
  label: 'Edit grid',
  description:
    'Edit a grid axis (offset/axis/name). Moving the offset re-stages the columns on it.',
  argsSchema: {
    id: { kind: 'ref', refTo: 'grid', label: 'Grid', required: true },
    name: { kind: 'string', label: 'Name' },
    axis: { kind: 'enum', label: 'Axis', options: ['x', 'y'] },
    offset: { kind: 'number', label: 'Offset', unit: 'mm' },
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(updateGridCommand, rawArgs);
    const id = text(args['id']);
    const before = ctx.scene.grids[id];
    if (before === undefined) throw new CommandFailure('NOT_FOUND', `unknown grid "${id}"`);
    const after: Grid = {
      ...before,
      ...(args['name'] === undefined ? {} : { name: text(args['name']) }),
      ...(args['axis'] === undefined ? {} : { axis: args['axis'] as Grid['axis'] }),
      ...(args['offset'] === undefined ? {} : { offset: num(args['offset']) }),
    };
    if (after.axis !== before.axis) requireRegriddedMemberGrids(ctx.scene, after);
    return ctx.edit(`Edit grid ${after.name}`, [{ collection: 'grids', id, before, after }], []);
  },
};

/**
 * Fix a density typo. ⚠ Re-stages NOTHING geometric (a solid's shape never depends on density — D30) —
 * the change is picked up lazily by `quantities()`. That non-rebuild is the point of the material→"nothing"
 * dependency edge, not a bug.
 */
export const updateMaterialCommand: Command = {
  id: 'core.updateMaterial',
  label: 'Edit material',
  description:
    'Edit a material (density, category, structural props). Quantities update; no rebuild.',
  argsSchema: {
    id: { kind: 'ref', refTo: 'material', label: 'Material', required: true },
    name: { kind: 'string', label: 'Name' },
    density: { kind: 'number', label: 'Density', unit: 'kg/m³', min: 0 },
    category: { kind: 'string', label: 'Category' },
    structural: { kind: 'object', label: 'Structural properties' },
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(updateMaterialCommand, rawArgs);
    const id = text(args['id']);
    const before = ctx.scene.materials[id];
    if (before === undefined) throw new CommandFailure('NOT_FOUND', `unknown material "${id}"`);
    const after: Material = {
      ...before,
      ...(args['name'] === undefined ? {} : { name: text(args['name']) }),
      ...(args['density'] === undefined ? {} : { density: num(args['density']) }),
      ...(args['category'] === undefined
        ? {}
        : { category: text(args['category']) as Material['category'] }),
      ...(args['structural'] === undefined
        ? {}
        : { structural: args['structural'] as NonNullable<Material['structural']> }),
    };
    return ctx.edit(
      `Edit material ${after.name}`,
      [{ collection: 'materials', id, before, after }],
      [],
    );
  },
};

/**
 * ⚠ EDIT A SECTION — and this is why the `sections` dependency edge stopped being "nothing" (step 0e). A
 * Section is swept into a LinearMember's PROFILE, so changing its dimensions re-stages every element whose
 * style names it.
 */
export const updateSectionCommand: Command = {
  id: 'core.updateSection',
  label: 'Edit section',
  description: 'Edit a section (shape/dimensions/standard). Re-stages every member swept from it.',
  argsSchema: {
    id: { kind: 'ref', refTo: 'section', label: 'Section', required: true },
    name: { kind: 'string', label: 'Name' },
    shape: { kind: 'string', label: 'Shape' },
    dimensions: { kind: 'object', label: 'Dimensions' },
    standard: { kind: 'string', label: 'Standard' },
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(updateSectionCommand, rawArgs);
    const id = text(args['id']);
    const before = ctx.scene.sections[id];
    if (before === undefined) throw new CommandFailure('NOT_FOUND', `unknown section "${id}"`);
    const after: Section = {
      ...before,
      ...(args['name'] === undefined ? {} : { name: text(args['name']) }),
      ...(args['shape'] === undefined ? {} : { shape: args['shape'] as Section['shape'] }),
      ...(args['dimensions'] === undefined
        ? {}
        : { dimensions: args['dimensions'] as Record<string, number> }),
      ...(args['standard'] === undefined ? {} : { standard: text(args['standard']) }),
    };
    return ctx.edit(
      `Edit section ${after.name}`,
      [{ collection: 'sections', id, before, after }],
      [],
    );
  },
};

/** Edit a constraint — move a parapet's offset, or repoint the datum it follows. */
export const updateConstraintCommand: Command = {
  id: 'core.updateConstraint',
  label: 'Edit constraint',
  description: "Edit a datum binding's offset or target; the element it drives re-stages.",
  argsSchema: {
    id: { kind: 'string', label: 'Constraint id', required: true },
    offset: { kind: 'number', label: 'Offset', unit: 'mm' },
    target: { kind: 'string', label: 'New target', description: 'Repoint to another Level/Grid' },
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(updateConstraintCommand, rawArgs);
    const id = text(args['id']);
    const before = ctx.scene.constraints[id];
    if (before === undefined) throw new CommandFailure('NOT_FOUND', `no constraint "${id}"`);
    if (!isDatumConstraint(before)) {
      throw new CommandFailure(
        'REFUSED',
        `"${id}" is a sketch constraint, not a datum binding — edit it via deleteSketchConstraint + createSketchConstraint`,
      );
    }
    const target =
      args['target'] === undefined
        ? before.target
        : constraintTarget(ctx, before.kind, text(args['target']));
    const after: DatumConstraint = {
      ...before,
      target,
      ...(args['offset'] === undefined ? {} : { offset: num(args['offset']) }),
    };
    const change: SceneChange = { collection: 'constraints', id, before, after };
    if (before.kind === 'grid') requireRetargetedMemberGrids(ctx.scene, [change]);
    return ctx.edit(`Edit constraint ${id}`, [change], [before.element]);
  },
};

/* ---- Guarded deletes: RESTRICT by default, retargetMap to redirect, acknowledge to break (0f) ------ */

export const deleteStyleCommand: Command = {
  id: 'core.deleteStyle',
  label: 'Delete style',
  description:
    'Delete a shared style. REFUSED if any element wears it, unless retargetMap redirects them or acknowledge:true.',
  argsSchema: {
    id: { kind: 'ref', refTo: 'style', label: 'Style', required: true },
    ...GUARD_ARGS,
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(deleteStyleCommand, rawArgs);
    const id = text(args['id']);
    const before = ctx.scene.styles[id];
    if (before === undefined) throw new CommandFailure('NOT_FOUND', `unknown style "${id}"`);
    const extra = guardReferences(`style "${id}"`, styleReferrers(ctx.scene, id), args);
    return ctx.edit(
      `Delete style ${before.name}`,
      [...extra, { collection: 'styles', id, before }],
      [],
    );
  },
};

export const deleteMaterialCommand: Command = {
  id: 'core.deleteMaterial',
  label: 'Delete material',
  description:
    'Delete a material. REFUSED if a style layer uses it, unless retargetMap redirects them or acknowledge:true.',
  argsSchema: {
    id: { kind: 'ref', refTo: 'material', label: 'Material', required: true },
    ...GUARD_ARGS,
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(deleteMaterialCommand, rawArgs);
    const id = text(args['id']);
    const before = ctx.scene.materials[id];
    if (before === undefined) throw new CommandFailure('NOT_FOUND', `unknown material "${id}"`);
    const extra = guardReferences(`material "${id}"`, materialReferrers(ctx.scene, id), args);
    return ctx.edit(
      `Delete material ${before.name}`,
      [...extra, { collection: 'materials', id, before }],
      [],
    );
  },
};

export const deleteSectionCommand: Command = {
  id: 'core.deleteSection',
  label: 'Delete section',
  description:
    'Delete a section. REFUSED if a style is swept from it, unless retargetMap redirects them or acknowledge:true.',
  argsSchema: {
    id: { kind: 'ref', refTo: 'section', label: 'Section', required: true },
    ...GUARD_ARGS,
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(deleteSectionCommand, rawArgs);
    const id = text(args['id']);
    const before = ctx.scene.sections[id];
    if (before === undefined) throw new CommandFailure('NOT_FOUND', `unknown section "${id}"`);
    const extra = guardReferences(`section "${id}"`, sectionReferrers(ctx.scene, id), args);
    return ctx.edit(
      `Delete section ${before.name}`,
      [...extra, { collection: 'sections', id, before }],
      [],
    );
  },
};

export const deleteContainerCommand: Command = {
  id: 'core.deleteContainer',
  label: 'Delete container',
  description:
    'Delete a Level/Space. REFUSED if elements/constraints/child containers reference it, unless retargetMap or acknowledge:true.',
  argsSchema: {
    id: { kind: 'ref', refTo: 'container', label: 'Container', required: true },
    ...GUARD_ARGS,
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(deleteContainerCommand, rawArgs);
    const id = text(args['id']);
    const before = ctx.scene.containers[id];
    if (before === undefined) throw new CommandFailure('NOT_FOUND', `unknown container "${id}"`);
    const extra = guardReferences(`container "${id}"`, containerReferrers(ctx.scene, id), args);
    return ctx.edit(
      `Delete ${before.kind} ${before.name}`,
      [...extra, { collection: 'containers', id, before }],
      [],
    );
  },
};

/**
 * An acknowledged `deleteGrid` drops every binding it breaks whole: each grid constraint on the grid and
 * its sibling on the same end, or on the whole element when unscoped. Kept, the sibling alone would
 * resolve the point to its own axis and 0 (`gridPointsOf`, `gridPointOf`); dropped, the end or member
 * falls back to its authored point (linear-member design §3 b, T-110).
 */
function droppedGridBindings(scene: Scene, gridId: string): readonly DatumConstraint[] {
  return wholeGridBindings(
    scene,
    Object.values(scene.constraints).filter(
      (c): c is DatumConstraint =>
        isDatumConstraint(c) &&
        c.kind === 'grid' &&
        c.target.kind === 'grid' &&
        c.target.id === gridId,
    ),
  );
}

/** Every grid binding sharing an element and an end with one of `broken`, `broken` included. */
function wholeGridBindings(
  scene: Scene,
  broken: readonly DatumConstraint[],
): readonly DatumConstraint[] {
  return Object.values(scene.constraints).filter(
    (c): c is DatumConstraint =>
      isDatumConstraint(c) &&
      c.kind === 'grid' &&
      broken.some((b) => b.element === c.element && b.end === c.end),
  );
}

/**
 * A retargeted `deleteGrid` or an `updateConstraint` repoints grid constraints, so each linear member it
 * touches is re-checked as it will stand: a repoint onto a grid parallel to the member's other one is
 * refused (T-111, T-112).
 */
function requireRetargetedMemberGrids(scene: Scene, repoints: readonly SceneChange[]): void {
  const after = new Map(
    repoints.flatMap((r) => (r.after === undefined ? [] : [[r.id, r.after as DatumConstraint]])),
  );
  const elements = new Set([...after.values()].map((c) => c.element));
  for (const elementId of elements) {
    const element = scene.elements[elementId];
    if (element?.typeId !== LINEAR_MEMBER) continue;
    requireMemberGrids(
      scene,
      elementId,
      element.params['role'],
      constraintsOf(scene, elementId).map((c) => after.get(c.id) ?? c),
    );
  }
}

/** An `updateGrid` turning `grid`'s axis re-checks every linear member bound to it against its new axis (T-112). */
function requireRegriddedMemberGrids(scene: Scene, grid: Grid): void {
  const regridded: Scene = { ...scene, grids: { ...scene.grids, [grid.id]: grid } };
  const elements = new Set(
    Object.values(scene.constraints)
      .filter(
        (c) =>
          isDatumConstraint(c) &&
          c.kind === 'grid' &&
          c.target.kind === 'grid' &&
          c.target.id === grid.id,
      )
      .map((c) => c.element),
  );
  for (const elementId of elements) {
    const element = scene.elements[elementId];
    if (element?.typeId !== LINEAR_MEMBER) continue;
    requireMemberGrids(
      regridded,
      elementId,
      element.params['role'],
      constraintsOf(scene, elementId),
    );
  }
}

export const deleteGridCommand: Command = {
  id: 'core.deleteGrid',
  label: 'Delete grid',
  description:
    'Delete a grid axis. REFUSED if a constraint places an element on it, unless retargetMap or acknowledge:true.',
  argsSchema: {
    id: { kind: 'ref', refTo: 'grid', label: 'Grid', required: true },
    ...GUARD_ARGS,
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(deleteGridCommand, rawArgs);
    const id = text(args['id']);
    const before = ctx.scene.grids[id];
    if (before === undefined) throw new CommandFailure('NOT_FOUND', `unknown grid "${id}"`);
    const extra = guardReferences(`grid "${id}"`, gridReferrers(ctx.scene, id), args);
    requireRetargetedMemberGrids(ctx.scene, extra);
    const dropped = extra.length === 0 ? droppedGridBindings(ctx.scene, id) : [];
    return ctx.edit(
      `Delete grid ${before.name}`,
      [
        ...extra,
        ...dropped.map((c): SceneChange => ({ collection: 'constraints', id: c.id, before: c })),
        { collection: 'grids', id, before },
      ],
      [...new Set(dropped.map((c) => c.element))],
    );
  },
};

/* ================================================================================================
 * THE SCHEDULE CRUD (Entry 68 — D58 row Ⓐ's second unit, owner Q4's deliberate separation)
 *
 * ⚠⚠ WHY IT IS A UNIT OF ITS OWN AND WHY IT IS NOT FREEZE-SENSITIVE. Entry 65 shipped the schedules
 * BODY — `ScheduleDefinition` → rows — and `scene.schedules` still had no authoring verb, so v1.0.0's
 * "one schedule" (D58) could be evaluated but never CREATED, renamed or deleted: **the reserved shape had
 * a reader and no writer.** Row Ⓐ's design settled the freeze question in advance (§7): documentation
 * entities are NOT elements, so their CRUD is *new commands*, and a new command is an ordinary additive
 * registry entry (D19, domain rule 5) — no `argsSchema` slot is owed on any frozen shape.
 *
 * ⚠⚠ THE PART WITH REAL DESIGN SURFACE IS THE PROMOTION, NOT THE VERBS. Authoring makes `scene.schedules`
 * a full `SceneCollection` (undo + a declared dependency edge), which Entry 47 §5-6 had already designed
 * as additive and which the exhaustive switch in `dependency.ts` enforces — see `scene.ts`.
 *
 * ⚠⚠ AND THE VERBS CARRY THE ONE THING THE BODY DELIBERATELY WILL NOT: A REFUSAL. `projectSchedule`
 * degrades rather than refuses, because a projection must never deny a builder his table (rule 17). That
 * makes the authoring door the ONLY place a malformed definition can be stopped, and until this entry
 * there was no authoring door — so every defect `scheduleDefinitionIssues` names was, measured, reachable
 * and silent (`schedule.ts`, and the numbers are in Entry 68).
 * ============================================================================================= */

/** The `filter` arg, declared so `validateParams` refuses an unknown filter key rather than ignoring it. */
const SCHEDULE_FILTER_ARG: ParamField = {
  kind: 'object',
  label: 'Filter',
  description: 'Which elements are rows — AND-combined. Absent ⇒ every element in the model.',
  fields: {
    typeId: { kind: 'string', label: 'Type', description: 'e.g. core.wall' },
    ifcClass: { kind: 'string', label: 'IFC class', description: 'e.g. IfcDoor' },
    loadBearing: { kind: 'boolean', label: 'Load-bearing' },
    containerId: { kind: 'ref', refTo: 'container', label: 'Within container' },
  },
};

/**
 * The `columns` arg. ⚠ `source` is an ENUM, so an unknown source is refused by the schema itself — the
 * probe measured an unknown source reaching the evaluator as a raw `TypeError`, and a generated agent
 * tool-list (D21) now shows the four legal sources without anyone maintaining a second list.
 */
const SCHEDULE_COLUMNS_ARG: ParamField = {
  kind: 'array',
  label: 'Columns',
  required: true,
  description: 'In order. Each is a stable KEY into the frozen model; the cell value derives.',
  items: {
    kind: 'object',
    label: 'Column',
    fields: {
      source: {
        kind: 'enum',
        label: 'Source',
        required: true,
        options: ['field', 'param', 'quantity', 'count'],
      },
      key: {
        kind: 'string',
        label: 'Key',
        description:
          'field: mark|name|id|type|level · param: a params key · quantity: volume|area|mass',
      },
      part: {
        kind: 'string',
        label: 'Part',
        description: 'quantity only — scope to one part name',
      },
      heading: {
        kind: 'string',
        label: 'Heading',
        description: 'Display only. NEVER an identity.',
      },
    },
  },
};

const SCHEDULE_GROUP_BY_ARG: ParamField = {
  kind: 'array',
  label: 'Group by',
  description:
    'STABLE COLUMN KEYS (field:mark, quantity:volume:structure) — never headings (owner Q1).',
  items: { kind: 'string', label: 'Column key' },
};

const SCHEDULE_OPTIONS_ARG: ParamField = {
  kind: 'array',
  label: 'Design options',
  description: 'Which design alternatives this schedule shows. Absent ⇒ each set’s primary.',
  items: { kind: 'ref', refTo: 'designOption', label: 'Design option' },
};

/** Narrow a validated `array` arg to strings — the same discipline as `text`/`num` (never coerce). */
function stringList(value: ParamValue | undefined): readonly string[] | undefined {
  return Array.isArray(value) ? (value as readonly ParamValue[]).map((v) => text(v)) : undefined;
}

/**
 * Build the definition an edit would store, then refuse it as ONE typed failure naming every problem.
 *
 * ⚠ IT VALIDATES THE MERGED RESULT, NOT THE ARGS. `updateSchedule` that replaces `columns` and mentions
 * no `groupBy` can strand the STORED grouping on columns that no longer exist — a defect visible only in
 * the merged definition, and the exact shape of the silent re-key Q1 was ruled to prevent.
 */
function checkScheduleDefinition(definition: ScheduleDefinition): ScheduleDefinition {
  const issues = scheduleDefinitionIssues(definition);
  if (issues.length > 0) {
    throw new CommandFailure(
      'REFUSED',
      `this schedule definition would not read correctly — refusing to store it`,
      issues,
    );
  }
  return definition;
}

/**
 * Every design option named by a schedule must exist — a selection nobody can resolve is not a selection.
 *
 * ⚠ THE LOOKUP ITSELF NOW LIVES ONCE, in `designoptions.ts` (`unresolvedDesignOptions`), because the view
 * door had a second copy of it. **This function is the schedule door's THROW, not the rule** — it keeps
 * `NOT_FOUND` on the first unresolved id, which is agent-visible surface; the view door keeps `REFUSED`
 * over all of them. Share the predicate, never the throw.
 */
function checkDesignOptions(scene: Scene, ids: readonly string[] | undefined): void {
  const missing = unresolvedDesignOptions(scene, ids);
  if (missing[0] !== undefined) {
    throw new CommandFailure('NOT_FOUND', `unknown design option "${missing[0]}"`);
  }
}

/**
 * Sheets that PLACE this schedule. ⚠ A `Viewport.viewId` addresses a `views` OR a `schedules` entry
 * (`documentation.ts` says so), so deleting a scheduled table out from under the sheet it is drawn on is
 * an ordinary D51 broken reference — measured before the guard existed: **1 dangling viewport, and
 * `scene.brokenRefs` stayed empty**, i.e. nothing in the document recorded that the sheet had lost its
 * table, and the drawing set would simply print short.
 *
 * ⚠⚠ NO `redirect`, DELIBERATELY. Repointing the viewport means writing `scene.sheets`, and `sheets` is
 * still a pure reservation — not a `SceneCollection`, no CRUD, no undo. A `sheets` change here would be an
 * edit the dependency graph rejects at runtime, so the guard would crash exactly when a caller took its
 * advice. This referrer is therefore RESTRICT-or-break: refused by default (naming the sheet), or
 * `acknowledge:true` to let the viewport dangle. **The missing rung of D51's ladder is missing HONESTLY,
 * in the type** — the sheet CRUD adds it by supplying a `redirect`, and nothing else changes.
 */
function scheduleReferrers(scene: Scene, scheduleId: string): readonly Referrer[] {
  const out: Referrer[] = [];
  for (const sheet of Object.values(scene.sheets ?? {})) {
    if (!sheet.viewports.some((v) => v.viewId === scheduleId)) continue;
    out.push({
      describe: `sheet "${sheet.number}" places schedule "${scheduleId}"`,
      retargetKey: scheduleId,
    });
  }
  return out;
}

export const createScheduleCommand: Command = {
  id: 'core.createSchedule',
  label: 'Create schedule',
  description:
    'Create a schedule — a filter (which elements are rows) + columns (stable keys into the frozen model). The rows and every cell are DERIVED on evaluation; nothing tabular is stored (D58, rule 17).',
  argsSchema: {
    name: { kind: 'string', label: 'Name', required: true },
    filter: SCHEDULE_FILTER_ARG,
    columns: SCHEDULE_COLUMNS_ARG,
    groupBy: SCHEDULE_GROUP_BY_ARG,
    designOptionIds: SCHEDULE_OPTIONS_ARG,
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(createScheduleCommand, rawArgs);
    // ⚠ MINTED, never caller-supplied (D44): a schedule has a NAME the user owns and no natural key, so
    // an id is machine identity — and a caller-chosen one re-opens id reuse, which is what D44 abolished.
    // (Materials/sections take explicit ids because `C25/30` and `IPE300` ARE the catalogue's own names.)
    const id = ctx.mintId('schedule');
    const designOptionIds = stringList(args['designOptionIds']);
    checkDesignOptions(ctx.scene, designOptionIds);
    const definition = checkScheduleDefinition({
      id,
      name: text(args['name']),
      filter: (args['filter'] ?? {}) as ScheduleFilter,
      columns: (args['columns'] ?? []) as readonly ScheduleColumn[],
      ...(stringList(args['groupBy']) === undefined
        ? {}
        : { groupBy: stringList(args['groupBy'])! }),
      ...(designOptionIds === undefined ? {} : { designOptionIds }),
    });
    return ctx.edit(
      `Create schedule ${definition.name}`,
      [{ collection: 'schedules', id, after: definition }],
      // ⚠ NOTHING REBUILDS. A schedule reads the model; the model does not read the schedule
      // (`dependency.ts` declares that edge as a deliberate "nothing").
      [],
    );
  },
};

export const updateScheduleCommand: Command = {
  id: 'core.updateSchedule',
  label: 'Edit schedule',
  description:
    'Rename a schedule or change its filter/columns/grouping. Absent args are left unchanged. No geometry rebuild — a schedule is a projection.',
  argsSchema: {
    id: { kind: 'ref', refTo: 'schedule', label: 'Schedule', required: true },
    name: { kind: 'string', label: 'Name' },
    filter: SCHEDULE_FILTER_ARG,
    columns: { ...SCHEDULE_COLUMNS_ARG, required: false },
    groupBy: SCHEDULE_GROUP_BY_ARG,
    designOptionIds: SCHEDULE_OPTIONS_ARG,
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(updateScheduleCommand, rawArgs);
    const id = text(args['id']);
    const before = ctx.scene.schedules?.[id];
    if (before === undefined) throw new CommandFailure('NOT_FOUND', `unknown schedule "${id}"`);
    const designOptionIds = stringList(args['designOptionIds']);
    checkDesignOptions(ctx.scene, designOptionIds);
    const groupBy = stringList(args['groupBy']);
    const after = checkScheduleDefinition({
      ...before,
      ...(args['name'] === undefined ? {} : { name: text(args['name']) }),
      ...(args['filter'] === undefined ? {} : { filter: args['filter'] as ScheduleFilter }),
      ...(args['columns'] === undefined
        ? {}
        : { columns: args['columns'] as readonly ScheduleColumn[] }),
      ...(groupBy === undefined ? {} : { groupBy }),
      ...(designOptionIds === undefined ? {} : { designOptionIds }),
    });
    return ctx.edit(
      `Edit schedule ${after.name}`,
      [{ collection: 'schedules', id, before, after }],
      [],
    );
  },
};

export const deleteScheduleCommand: Command = {
  id: 'core.deleteSchedule',
  label: 'Delete schedule',
  description:
    'Delete a schedule. REFUSED if a sheet places it, unless retargetMap redirects the viewport or acknowledge:true.',
  argsSchema: {
    id: { kind: 'ref', refTo: 'schedule', label: 'Schedule', required: true },
    ...GUARD_ARGS,
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(deleteScheduleCommand, rawArgs);
    const id = text(args['id']);
    const before = ctx.scene.schedules?.[id];
    if (before === undefined) throw new CommandFailure('NOT_FOUND', `unknown schedule "${id}"`);
    const extra = guardReferences(`schedule "${id}"`, scheduleReferrers(ctx.scene, id), args);
    return ctx.edit(
      `Delete schedule ${before.name}`,
      [...extra, { collection: 'schedules', id, before }],
      [],
    );
  },
};

/* ================================================================================================
 * THE VIEW CRUD (D58 row Ⓐ's third unit — `P5_step6C_plan_section_design.md` §4.3, D81)
 *
 * ⚠⚠ THE VERBS CARRY THE REFUSAL THE BODY WILL NOT, AND THAT ASYMMETRY IS THE DESIGN. A projection must
 * never deny a builder his drawing (rule 17), so `projectView` DEGRADES — it draws what it can and
 * reports what it could not in `unprojected[]`. That makes the AUTHORING DOOR the only place a
 * malformed descriptor can be stopped, which is why every refusal lives here and none lives there.
 *
 * ⚠ The grammar itself lives in `view.ts` beside the thing it validates (`viewDescriptorIssues`),
 * never here — Entry 68's Q1 discipline. `commands.ts` only turns issues into a typed `CommandFailure`.
 * A validator in the command layer is a second home for the grammar, and two homes drift.
 * ============================================================================================= */

const VIEW_KIND_ARG: ParamField = {
  kind: 'enum',
  label: 'Kind',
  required: true,
  description: 'plan (cut at a Level) · section (a cut plane) · elevation · 3d.',
  options: ['plan', 'section', 'elevation', '3d'],
};

const VIEW_CLIP_ARG: ParamField = {
  kind: 'array',
  label: 'Clip',
  description: 'World-mm [[minX,minY,minZ],[maxX,maxY,maxZ]]. Absent ⇒ the whole model.',
  items: { kind: 'array', label: 'Corner', items: { kind: 'number', label: 'mm' } },
};

const VIEW_OPTIONS_ARG: ParamField = {
  kind: 'array',
  label: 'Design options',
  description: 'Which design alternatives this view shows. Absent ⇒ each set’s primary.',
  items: { kind: 'ref', refTo: 'designOption', label: 'Design option' },
};

/**
 * Build the descriptor an edit would store, then refuse it as ONE typed failure naming every problem.
 *
 * ⚠ IT VALIDATES THE MERGED RESULT, NOT THE ARGS — Entry 68's finding, which generalises directly and
 * bites harder here: `updateView` changing `kind` from `plan` to `section` while mentioning no `normal`
 * leaves a section with NO CUT DIRECTION. Each half is legal on its own; only the merged descriptor is
 * degenerate, and it draws an empty plan that reads as "nothing is on this line".
 */
function checkViewDescriptor(descriptor: ViewDescriptor, scene: Scene): ViewDescriptor {
  const issues = viewDescriptorIssues(descriptor, scene);
  if (issues.length > 0) {
    throw new CommandFailure(
      'REFUSED',
      `this view descriptor would not draw correctly — refusing to store it`,
      issues,
    );
  }
  return descriptor;
}

/**
 * Who would break if this view were deleted.
 *
 * ⚠ IT REUSES ENTRY 68's REFERRER MACHINERY UNCHANGED, and the reuse is the argument. A `Sheet.viewports`
 * entry may place a view, `sheets` is still a collection NOTHING CAN AUTHOR, so this is RESTRICT-or-break
 * with `redirect` ABSENT — which is exactly why Entry 68 made `Referrer.redirect` optional. **That
 * optionality is now load-bearing for a second consumer**, which is the evidence it was the right shape
 * rather than a convenience.
 */
function viewReferrers(scene: Scene, viewId: string): readonly Referrer[] {
  const out: Referrer[] = [];
  for (const sheet of Object.values(scene.sheets ?? {})) {
    if (!sheet.viewports.some((v) => v.viewId === viewId)) continue;
    out.push({
      describe: `sheet "${sheet.number}" places view "${viewId}"`,
      retargetKey: viewId,
    });
  }
  // A dimension drawn in this view (T-095); `annotations` is authorable, so this one can be redirected.
  for (const annotation of Object.values(scene.annotations ?? {})) {
    if (annotation.kind !== 'dimension' || annotation.viewId !== viewId) continue;
    const dim = annotation;
    out.push({
      describe: `dimension "${dim.id}" is drawn in view "${viewId}"`,
      retargetKey: viewId,
      redirect: (to) => ({
        collection: 'annotations',
        id: dim.id,
        before: dim,
        after: { ...dim, viewId: to },
      }),
    });
  }
  return out;
}

/** Narrow a validated nested `array` arg to a clip box. Never coerces — an unusable shape is absent. */
function clipBox(value: ParamValue | undefined): ViewDescriptor['clip'] | undefined {
  if (!Array.isArray(value) || value.length !== 2) return undefined;
  const corner = (v: unknown): readonly [number, number, number] | undefined => {
    if (!Array.isArray(v) || v.length !== 3) return undefined;
    if (!v.every((n) => typeof n === 'number' && Number.isFinite(n))) return undefined;
    return v as unknown as readonly [number, number, number];
  };
  const min = corner(value[0]);
  const max = corner(value[1]);
  if (min === undefined || max === undefined) return undefined;
  return [min, max];
}

/** Assemble the kind-specific half of a descriptor from args, leaving absent args absent. */
function viewKindFields(
  kind: string,
  args: Readonly<Record<string, ParamValue | undefined>>,
): Record<string, unknown> {
  switch (kind) {
    case 'plan':
      return {
        ...(args['levelId'] === undefined ? {} : { levelId: text(args['levelId']) }),
        ...(args['cutHeight'] === undefined ? {} : { cutHeight: num(args['cutHeight']) }),
      };
    case 'section':
      return {
        ...(vec3(args['origin']) === undefined ? {} : { origin: vec3(args['origin']) }),
        ...(vec3(args['normal']) === undefined ? {} : { normal: vec3(args['normal']) }),
      };
    case 'elevation':
      return {
        ...(vec3(args['direction']) === undefined ? {} : { direction: vec3(args['direction']) }),
        ...(vec3(args['origin']) === undefined ? {} : { origin: vec3(args['origin']) }),
      };
    case '3d':
      return {
        ...(vec3(args['direction']) === undefined ? {} : { direction: vec3(args['direction']) }),
      };
    default:
      return {};
  }
}

const VIEW_GEOMETRY_ARGS: ParamSchema = {
  levelId: { kind: 'ref', refTo: 'container', label: 'Level', description: 'plan only.' },
  cutHeight: {
    kind: 'number',
    label: 'Cut height',
    unit: 'mm',
    description: 'plan only — mm above the Level datum. Absent ⇒ 1200.',
  },
  origin: {
    kind: 'point',
    label: 'Origin',
    description:
      'section / elevation — a point on the cut plane, world mm. Absent on an elevation ⇒ the world origin.',
  },
  normal: {
    kind: 'point',
    label: 'Normal',
    description: 'section only — the view direction. MUST be non-zero.',
  },
  direction: {
    kind: 'point',
    label: 'Direction',
    description: 'elevation / 3d — the look direction.',
  },
};

export const createViewCommand: Command = {
  id: 'core.createView',
  label: 'Create view',
  description:
    'Create a view — a plane, a scale, an optional clip. The CURVES are DERIVED on projection; no drawn geometry is stored (D58, rule 17). v1.0.0 draws the cut only (D81).',
  argsSchema: {
    kind: VIEW_KIND_ARG,
    name: { kind: 'string', label: 'Name', required: true },
    scale: { kind: 'number', label: 'Scale', required: true, description: '100 ⇒ 1:100.' },
    clip: VIEW_CLIP_ARG,
    designOptionIds: VIEW_OPTIONS_ARG,
    ...VIEW_GEOMETRY_ARGS,
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(createViewCommand, rawArgs);
    // ⚠ MINTED, never caller-supplied (D44) — same argument as a schedule: a view has a NAME the user
    // owns and no natural key, so its id is machine identity, and a caller-chosen one re-opens id reuse.
    const id = ctx.mintId('view');
    const kind = text(args['kind']);
    const clip = clipBox(args['clip']);
    const designOptionIds = stringList(args['designOptionIds']);
    const descriptor = checkViewDescriptor(
      {
        id,
        kind,
        name: text(args['name']),
        scale: num(args['scale']),
        ...(clip === undefined ? {} : { clip }),
        ...(designOptionIds === undefined ? {} : { designOptionIds }),
        ...viewKindFields(kind, args),
      } as ViewDescriptor,
      ctx.scene,
    );
    return ctx.edit(
      `Create view ${descriptor.name}`,
      [{ collection: 'views', id, after: descriptor }],
      // ⚠ NOTHING REBUILDS. A view reads the model; the model does not read the view
      // (`dependency.ts` declares that edge as a deliberate "nothing", for the schedules reason).
      [],
    );
  },
};

export const updateViewCommand: Command = {
  id: 'core.updateView',
  label: 'Edit view',
  description:
    'Rename a view or change its scale/clip/plane/options. Absent args are left unchanged. No geometry rebuild — a view is a projection.',
  argsSchema: {
    id: { kind: 'ref', refTo: 'view', label: 'View', required: true },
    kind: { ...VIEW_KIND_ARG, required: false },
    name: { kind: 'string', label: 'Name' },
    scale: { kind: 'number', label: 'Scale' },
    clip: VIEW_CLIP_ARG,
    designOptionIds: VIEW_OPTIONS_ARG,
    ...VIEW_GEOMETRY_ARGS,
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(updateViewCommand, rawArgs);
    const id = text(args['id']);
    const before = ctx.scene.views?.[id];
    if (before === undefined) throw new CommandFailure('NOT_FOUND', `unknown view "${id}"`);
    const kind = args['kind'] === undefined ? before.kind : text(args['kind']);
    const clip = clipBox(args['clip']);
    const designOptionIds = stringList(args['designOptionIds']);
    const after = checkViewDescriptor(
      {
        ...before,
        kind,
        ...(args['name'] === undefined ? {} : { name: text(args['name']) }),
        ...(args['scale'] === undefined ? {} : { scale: num(args['scale']) }),
        ...(clip === undefined ? {} : { clip }),
        ...(designOptionIds === undefined ? {} : { designOptionIds }),
        ...viewKindFields(kind, args),
      } as ViewDescriptor,
      ctx.scene,
    );
    return ctx.edit(`Edit view ${after.name}`, [{ collection: 'views', id, before, after }], []);
  },
};

export const deleteViewCommand: Command = {
  id: 'core.deleteView',
  label: 'Delete view',
  description:
    'Delete a view. REFUSED if a sheet places it or a dimension is drawn in it, unless retargetMap redirects them or acknowledge:true.',
  argsSchema: {
    id: { kind: 'ref', refTo: 'view', label: 'View', required: true },
    ...GUARD_ARGS,
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(deleteViewCommand, rawArgs);
    const id = text(args['id']);
    const before = ctx.scene.views?.[id];
    if (before === undefined) throw new CommandFailure('NOT_FOUND', `unknown view "${id}"`);
    const extra = guardReferences(`view "${id}"`, viewReferrers(ctx.scene, id), args);
    return ctx.edit(
      `Delete view ${before.name}`,
      [...extra, { collection: 'views', id, before }],
      [],
    );
  },
};

/* ================================================================================================
 * THE DIMENSION CRUD (T-095 — `P5_step5A_documentation_anchoring_design.md` §6–§7, D97)
 *
 * The stored definition is anchors + a kind, never a value (rule 17); the grammar lives in
 * `dimension.ts`, and nothing rebuilds (`dependency.ts` declares `annotations` as "nothing").
 * ============================================================================================= */

const DIMENSION_ANCHOR_ARG: ParamField = {
  kind: 'object',
  label: 'Anchor',
  fields: {
    kind: {
      kind: 'enum',
      label: 'Anchor kind',
      required: true,
      options: ['ref', 'vertex', 'element'],
      description: 'A model anchor; a free paper point is not one (D97).',
    },
    elementId: { kind: 'ref', refTo: 'element', label: 'Element', required: true },
    token: {
      kind: 'subShapeRef',
      label: 'Face / edge / vertex',
      description: 'ref / vertex only.',
    },
  },
};

export const createDimensionCommand: Command = {
  id: 'core.createDimension',
  label: 'Create dimension',
  description:
    'Create a dimension over ≥ 2 model anchors. The number is DERIVED from live geometry on draw; no value is stored (D58, rule 17).',
  argsSchema: {
    dimensionKind: {
      kind: 'enum',
      label: 'Kind',
      required: true,
      options: ['linear', 'angular', 'radial'],
    },
    anchors: {
      kind: 'array',
      label: 'Anchors',
      required: true,
      description: 'At least 2.',
      items: DIMENSION_ANCHOR_ARG,
    },
    viewId: { kind: 'ref', refTo: 'view', label: 'View', description: 'The view it is drawn in.' },
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(createDimensionCommand, rawArgs);
    const id = ctx.mintId('dimension');
    const anchors = (args['anchors'] as readonly Record<string, ParamValue>[]).map(
      (a) =>
        ({
          kind: text(a['kind']),
          elementId: text(a['elementId']),
          ...(a['token'] === undefined ? {} : { token: text(a['token']) }),
        }) as ModelAnchor,
    );
    const dimension = {
      id,
      kind: 'dimension',
      dimensionKind: text(args['dimensionKind']),
      ...(args['viewId'] === undefined ? {} : { viewId: text(args['viewId']) }),
      anchors,
    } as Dimension;
    const issues = dimensionIssues(dimension, ctx.scene);
    if (issues.length > 0) {
      throw new CommandFailure('INVALID_ARGS', 'this dimension cannot be stored', issues);
    }
    return ctx.edit('Create dimension', [{ collection: 'annotations', id, after: dimension }], []);
  },
};

export const deleteDimensionCommand: Command = {
  id: 'core.deleteDimension',
  label: 'Delete dimension',
  description: 'Delete a dimension. Nothing references one, so nothing is guarded or rebuilt.',
  argsSchema: {
    id: { kind: 'ref', refTo: 'annotation', label: 'Dimension', required: true },
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(deleteDimensionCommand, rawArgs);
    const id = text(args['id']);
    const before = ctx.scene.annotations?.[id];
    if (before?.kind !== 'dimension') {
      throw new CommandFailure('NOT_FOUND', `unknown dimension "${id}"`);
    }
    return ctx.edit('Delete dimension', [{ collection: 'annotations', id, before }], []);
  },
};

/* ================================================================================================
 * THE DESIGN-OPTION CRUD (D85/Q17a — `P5_step6D_design_options_crud_design.md` §4)
 *
 * ⚠⚠ 0 OF 40 COMMANDS COULD AUTHOR AN OPTION BEFORE THIS. `core.createElement` has accepted a
 * `designOptionId` since row Ⓕ (D65), and the schedule/view doors have refused an unresolvable one
 * since the same row — but nothing could ever make one resolvable, so a document any user can build
 * measured a **50.0% silent under-report** with `basis: 'exact'` and every diagnostic empty (design
 * doc §1.4). This closes the gap the reservation left open.
 *
 * ⚠ THE PRIMARY INVARIANT IS ENFORCED HERE, NOT LEFT FOR A CONSUMER TO PAPER OVER
 * (`designoptions.ts`'s own comment on `DesignOption.isPrimary`) — see `checkPrimaryInvariant` below.
 * ============================================================================================= */

const DESIGN_OPTION_SET_ARG: ParamField = {
  kind: 'string',
  label: 'Option set',
  required: true,
  description:
    'The set this option belongs to — "Lobby scheme". Options sharing a set are mutually exclusive.',
};

/**
 * Refuse a state where this option's `setName` would end up with anything other than exactly one
 * primary. ⚠ VALIDATES THE MERGED RESULT (the `checkScheduleDefinition`/`checkViewDescriptor`
 * discipline) — `candidate` is what THIS option would look like after the edit, `undefined` for a
 * delete. `excludeId` drops the option's OWN prior row out of the sibling count, so it is not counted
 * twice.
 */
function checkPrimaryInvariant(
  scene: Scene,
  setName: string,
  excludeId: string,
  candidate: DesignOption | undefined,
): void {
  const siblings = Object.values(scene.designOptions ?? {}).filter(
    (o) => o.setName === setName && o.id !== excludeId,
  );
  const merged = candidate === undefined ? siblings : [...siblings, candidate];
  if (merged.length === 0) return; // the last option in a set leaving — no primary left to keep
  const primaries = merged.filter((o) => o.isPrimary).length;
  if (primaries !== 1) {
    throw new CommandFailure(
      'REFUSED',
      `option set "${setName}" would have ${primaries} primary option(s) — exactly one is required. ` +
        (primaries === 0
          ? 'core.updateDesignOption another one to isPrimary:true first.'
          : 'demote the existing primary (isPrimary:false) first, or omit isPrimary to join non-primary.'),
    );
  }
}

/**
 * Who would break if this design option were deleted — the D51 ladder (§4.2's second refusal).
 *
 * ⚠ EVERY RUNG IS REAL HERE, unlike D79's sheet case: `elements`, `views` and `schedules` are all
 * writable, so `redirect` never has to refuse because nothing can retarget the collection it lives in.
 */
function designOptionReferrers(scene: Scene, optionId: string): readonly Referrer[] {
  const out: Referrer[] = [];
  for (const el of Object.values(scene.elements)) {
    if (el.designOptionId !== optionId) continue;
    out.push({
      describe: `element "${el.id}" is tagged with design option "${optionId}"`,
      retargetKey: optionId,
      redirect: (to) => elementChange(el, { ...el, designOptionId: to }),
    });
  }
  for (const view of Object.values(scene.views ?? {})) {
    if (!(view.designOptionIds ?? []).includes(optionId)) continue;
    out.push({
      describe: `view "${view.id}" shows design option "${optionId}"`,
      retargetKey: optionId,
      redirect: (to) => ({
        collection: 'views',
        id: view.id,
        before: view,
        after: {
          ...view,
          designOptionIds: (view.designOptionIds ?? []).map((oid) => (oid === optionId ? to : oid)),
        },
      }),
    });
  }
  for (const schedule of Object.values(scene.schedules ?? {})) {
    if (!(schedule.designOptionIds ?? []).includes(optionId)) continue;
    out.push({
      describe: `schedule "${schedule.id}" shows design option "${optionId}"`,
      retargetKey: optionId,
      redirect: (to) => ({
        collection: 'schedules',
        id: schedule.id,
        before: schedule,
        after: {
          ...schedule,
          designOptionIds: (schedule.designOptionIds ?? []).map((oid) =>
            oid === optionId ? to : oid,
          ),
        },
      }),
    });
  }
  return out;
}

export const createDesignOptionCommand: Command = {
  id: 'core.createDesignOption',
  label: 'Create design option',
  description:
    'Create a design alternative within a named set. The first option in a new set is primary by default; a later one joins non-primary unless told otherwise.',
  argsSchema: {
    setName: DESIGN_OPTION_SET_ARG,
    name: { kind: 'string', label: 'Name', required: true },
    isPrimary: {
      kind: 'boolean',
      label: 'Primary',
      description:
        "The set's default option. Absent ⇒ true for the set's first option, false otherwise.",
    },
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(createDesignOptionCommand, rawArgs);
    // ⚠ MINTED, never caller-supplied (D44) — the schedule/view precedent verbatim: a name the user
    // owns, no natural key.
    const id = ctx.mintId('option');
    const setName = text(args['setName']);
    const existing = Object.values(ctx.scene.designOptions ?? {}).filter(
      (o) => o.setName === setName,
    );
    const isPrimary =
      args['isPrimary'] === undefined ? existing.length === 0 : args['isPrimary'] === true;
    const option: DesignOption = { id, setName, name: text(args['name']), isPrimary };
    checkPrimaryInvariant(ctx.scene, setName, id, option);
    return ctx.edit(
      `Create design option ${option.name}`,
      [{ collection: 'designOptions', id, after: option }],
      [],
    );
  },
};

export const updateDesignOptionCommand: Command = {
  id: 'core.updateDesignOption',
  label: 'Edit design option',
  description:
    'Rename a design option, or make it the primary one in its set (demoting whichever option was primary before). Absent args are left unchanged.',
  argsSchema: {
    id: { kind: 'ref', refTo: 'designOption', label: 'Design option', required: true },
    name: { kind: 'string', label: 'Name' },
    isPrimary: { kind: 'boolean', label: 'Primary' },
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(updateDesignOptionCommand, rawArgs);
    const id = text(args['id']);
    const before = ctx.scene.designOptions?.[id];
    if (before === undefined) {
      throw new CommandFailure('NOT_FOUND', `unknown design option "${id}"`);
    }
    const after: DesignOption = {
      ...before,
      ...(args['name'] === undefined ? {} : { name: text(args['name']) }),
      ...(args['isPrimary'] === undefined ? {} : { isPrimary: args['isPrimary'] === true }),
    };
    const changes: SceneChange[] = [];
    if (after.isPrimary && !before.isPrimary) {
      // ⚠⚠ PROMOTING TO PRIMARY DEMOTES THE SET'S OTHER PRIMARY, ATOMICALLY, AND THIS IS THE ONE PLACE
      // THE CRUD DOES NOT JUST REFUSE. Without it, swapping a set's primary deadlocks: demoting the old
      // one first leaves the set at zero primaries (refused), and promoting the new one first leaves it
      // at two (also refused) — neither call is individually valid, and there is no single-option verb
      // that could get there. Folded into ONE undoable edit, so "make B primary" is one call, one undo
      // step, exactly the radio-button gesture a user or agent actually reaches for.
      for (const sibling of Object.values(ctx.scene.designOptions ?? {})) {
        if (sibling.id !== id && sibling.setName === before.setName && sibling.isPrimary) {
          changes.push({
            collection: 'designOptions',
            id: sibling.id,
            before: sibling,
            after: { ...sibling, isPrimary: false },
          });
        }
      }
    } else {
      // Every other transition (rename, explicit demotion, no-op) is refused rather than auto-fixed —
      // demoting the sole primary with nothing promoted in the same call is an authoring defect, not a
      // shape this verb should paper over (`designoptions.ts`'s own comment on `isPrimary`).
      checkPrimaryInvariant(ctx.scene, before.setName, id, after);
    }
    changes.push({ collection: 'designOptions', id, before, after });
    return ctx.edit(`Edit design option ${after.name}`, changes, []);
  },
};

export const deleteDesignOptionCommand: Command = {
  id: 'core.deleteDesignOption',
  label: 'Delete design option',
  description:
    'Delete a design option. REFUSED if an element/view/schedule references it, unless retargetMap redirects the reference or acknowledge:true; also REFUSED if it is the set’s sole primary and other options remain (promote one first).',
  argsSchema: {
    id: { kind: 'ref', refTo: 'designOption', label: 'Design option', required: true },
    ...GUARD_ARGS,
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(deleteDesignOptionCommand, rawArgs);
    const id = text(args['id']);
    const before = ctx.scene.designOptions?.[id];
    if (before === undefined) {
      throw new CommandFailure('NOT_FOUND', `unknown design option "${id}"`);
    }
    checkPrimaryInvariant(ctx.scene, before.setName, id, undefined);
    const extra = guardReferences(
      `design option "${id}"`,
      designOptionReferrers(ctx.scene, id),
      args,
    );
    return ctx.edit(
      `Delete design option ${before.name}`,
      [...extra, { collection: 'designOptions', id, before }],
      [],
    );
  },
};

/* ================================================================================================
 * THE FIVE MOVE VERBS (P4.5 row ⓑ, owner-ruled Q4 2026-07-30 — `P4.5_interaction_model_design.md` §9)
 *
 * ⚠⚠ THE RULED SPLIT IS THE WHOLE UNIT, AND IT IS COUNTER-INTUITIVE: **an element whose position lives in
 * its PARAMS moves by `core.setParams`; only an element whose position lives in its `placement` moves by
 * these.** So the commonest "move" in the product — dragging a wall — never calls them, and that is
 * correct rather than a gap. `placement.ts` holds the algebra and the refusal that enforces it; read its
 * header before changing anything here, because building this measured the ruling's own example wrong (an
 * Opening is params-positioned, and its own `placement` is never read by the engine at all).
 *
 * ⚠ All four live verbs are ordinary additive registry entries (D19, domain rule 5). None of them touches
 * a frozen shape: `Element.placement` has existed since Entry 18 and `createElement` has always been able
 * to write it — what did not exist was any verb that could CHANGE it after creation.
 * ============================================================================================= */

/** A validated `point` arg, narrowed. The schema has already proven the shape (`checkArgs`). */
function vec3(value: ParamValue | undefined): Vec3 | undefined {
  if (!Array.isArray(value) || value.length !== 3) return undefined;
  if (!value.every((n) => typeof n === 'number' && Number.isFinite(n))) return undefined;
  return value as unknown as Vec3;
}

/**
 * The element a placement verb is about to move, plus where its own frame origin is now.
 *
 * ⚠ A placement that is already degenerate (a zero-length rotation axis, which only a hand-edited
 * `scene.json` or a pre-guard document can hold) is REFUSED here rather than treated as the identity: the
 * verb cannot say where the element is, so it cannot say where the move would put it.
 */
function movableElement(ctx: CommandContext, elementId: unknown): { element: Element; from: Vec3 } {
  const element = requireElement(ctx.scene, elementId);
  const from = frameOriginOf(element);
  if (from === undefined) {
    throw new CommandFailure(
      'REFUSED',
      `element "${element.id}" already carries a degenerate placement (a zero-length rotation axis or ` +
        `mirror normal), so this verb cannot say where it is, let alone where the move would put it. ` +
        `Repair it with core.setPlacement.`,
    );
  }
  return { element, from };
}

/**
 * Refuse the move when the RECIPE — not the placement — is what decides where this element is.
 *
 * ⚠ `reorients` is passed rather than inferred: a pure translation's frame-origin delta IS the solid's
 * displacement (provably), and a reorientation's is not (see `placement.ts`).
 */
function checkPositioning(
  ctx: CommandContext,
  element: Element,
  from: Vec3,
  placement: readonly RigidMotion[],
): void {
  const to = frameOriginAfter(placement, element.id);
  const refusal = positioningRefusal(
    positioningOf(ctx.scene, element, ctx.registries.types.get(element.typeId)?.parameterSchema),
    from,
    to,
    reorients(element.placement, placement),
    placement.some((m) => m.kind === 'mirror'),
  );
  if (refusal !== undefined) {
    throw new CommandFailure('REFUSED', `cannot move "${element.id}": ${refusal}`);
  }
}

/**
 * The element's `motion`-tagged params when the PARAMS carry its position (D95), else `undefined` and the
 * verb moves its `placement`. A hosted element is never params-positioned here: its rung outranks this
 * one, and `checkPositioning` refuses it with its own reason.
 */
function paramsPositioned(
  ctx: CommandContext,
  element: Element,
): readonly MotionField[] | undefined {
  if (element.hostId !== undefined) return undefined;
  const fields = motionFieldsOf(ctx.registries.types.get(element.typeId)?.parameterSchema);
  return fields.length > 0 ? fields : undefined;
}

/**
 * Apply `motion` to the tagged params, refusing by name what cannot be represented (`moveParams`). The
 * `placement` is left untouched: the params are where the element is.
 *
 * ⚠ A `grid` constraint still derives an element's XY (the datum rung), so a params-positioned element
 * bound to one refuses any motion that moves a tagged point in plan, exactly as a placed one does.
 */
function movedParams(
  ctx: CommandContext,
  element: Element,
  fields: readonly MotionField[],
  motion: RigidMotion,
): Params {
  const moved = moveParams(element.params, fields, motion);
  if ('refused' in moved) {
    throw new CommandFailure('REFUSED', `cannot move "${element.id}": ${moved.refused}`);
  }
  const gridBound = constraintsOf(ctx.scene, element.id).some((c) => c.kind === 'grid');
  const shifted = fields.some(
    (f) => JSON.stringify(element.params[f.name]) !== JSON.stringify(moved.params[f.name]),
  );
  if (gridBound && shifted) {
    throw new CommandFailure(
      'REFUSED',
      `cannot move "${element.id}": ${positioningRefusal({ kind: 'datum', plan: true, vertical: false }, [0, 0, 0], [1, 0, 0])!}`,
    );
  }
  return moved.params;
}

function paramsMotionEdit(
  ctx: CommandContext,
  element: Element,
  fields: readonly MotionField[],
  motion: RigidMotion,
  label: string,
): UndoableEdit {
  const after: Element = { ...element, params: movedParams(ctx, element, fields, motion) };
  return ctx.edit(
    label,
    [{ collection: 'elements', id: element.id, before: element, after }],
    movedWithHosted(ctx, element),
  );
}

/** The new placement's own frame origin, or a typed refusal if a motion in it is degenerate. */
function frameOriginAfter(placement: readonly RigidMotion[], elementId: ElementId): Vec3 {
  const to = applyMotions([0, 0, 0], placement);
  if (to === undefined) {
    throw new CommandFailure(
      'INVALID_ARGS',
      `the resulting placement for "${elementId}" contains a degenerate motion`,
    );
  }
  return to;
}

/**
 * ⚠ WHAT REBUILDS WHEN AN ELEMENT MOVES, AND WHY IT IS NOT JUST THE ELEMENT: a hosted opening's leaf is
 * built in the HOST's local frame and rides the HOST's placement out into the world (`build.ts`). Move the
 * wall and the door must move with it — so the hosted set rebuilds too, exactly as `core.setParams` does.
 */
function movedWithHosted(ctx: CommandContext, element: Element): readonly ElementId[] {
  return [element.id, ...hostedBy(ctx.scene, element.id).map((o) => o.id)];
}

function placementEdit(
  ctx: CommandContext,
  element: Element,
  placement: readonly RigidMotion[],
  label: string,
): UndoableEdit {
  const after: Element = { ...element, placement };
  return ctx.edit(
    label,
    [{ collection: 'elements', id: element.id, before: element, after }],
    movedWithHosted(ctx, element),
  );
}

/**
 * ⚠ ABSOLUTE. The gizmo's "set it exactly here" case and paste-in-place; idempotent by construction.
 * The other three verbs are DELTAS over this one field.
 */
export const setPlacementCommand: Command = {
  id: 'core.setPlacement',
  label: 'Set placement',
  description:
    "Replace an element's placement outright — the rigid motions that put it in the world, applied after its openings are cut. Absolute; idempotent. ⚠ An element positioned by its `motion`-tagged params is moved with core.move / core.rotate, one positioned by a datum by moving the datum, and both are REFUSED here (P4.5 §9, D95).",
  argsSchema: {
    elementId: { kind: 'ref', refTo: 'element', label: 'Element', required: true },
    placement: {
      kind: 'array',
      label: 'Placement',
      required: true,
      description:
        'Rigid motions, applied IN ORDER. Empty ⇒ the element sits in its own build frame.',
      items: { kind: 'object', label: 'Motion' },
    },
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(setPlacementCommand, rawArgs);
    const { element, from } = movableElement(ctx, args['elementId']);
    const raw = args['placement'];
    const issues = motionIssues(raw);
    if (issues.length > 0) {
      throw new CommandFailure('INVALID_ARGS', `invalid placement for "${element.id}"`, issues);
    }
    const placement = raw as unknown as readonly RigidMotion[];
    // ⚠ Refused outright on a params-positioned element (`positioningRefusal`'s `params` rung names
    // `core.move`), whatever the motion: an absolute placement means nothing there.
    checkPositioning(ctx, element, from, placement);
    return placementEdit(ctx, element, placement, 'Place');
  },
};

/**
 * ⚠ THE DRAG VERB. A `by` delta composes cleanly under undo and is what a gizmo produces frame to frame —
 * and consecutive translations MERGE (`withTranslation`), so a hundred committed drag frames leave one
 * motion in `scene.json` rather than a hundred.
 */
export const moveCommand: Command = {
  id: 'core.move',
  label: 'Move',
  description:
    'Translate an element by a delta, in mm. An element whose schema tags params with `motion` (D95) moves those params and keeps its placement; a plan point refuses dz ≠ 0. A hosted opening moves by its own offset params and is REFUSED here.',
  argsSchema: {
    elementId: { kind: 'ref', refTo: 'element', label: 'Element', required: true },
    by: { kind: 'point', label: 'By', unit: 'mm', required: true, description: '[dx, dy, dz]' },
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(moveCommand, rawArgs);
    const { element, from } = movableElement(ctx, args['elementId']);
    const by = vec3(args['by'])!;
    const fields = paramsPositioned(ctx, element);
    if (fields !== undefined) {
      return paramsMotionEdit(ctx, element, fields, { kind: 'translate', by }, 'Move');
    }
    const placement = withTranslation(element.placement, by);
    checkPositioning(ctx, element, from, placement);
    return placementEdit(ctx, element, placement, 'Move');
  },
};

/**
 * ⚠⚠ `about` DEFAULTS TO THE ELEMENT'S OWN FRAME ORIGIN, AND THAT DEFAULT IS THE WHOLE COMMAND. Omit it
 * and the element spins in place; get it wrong (i.e. let the motion default to the WORLD origin, which is
 * what the protocol's `RigidMotion` does) and an element placed 5 m out **orbits across the site**. The
 * test that pins it measures the frame origin before and after, because that failure produces a perfectly
 * valid solid in a perfectly wrong place.
 */
export const rotateCommand: Command = {
  id: 'core.rotate',
  label: 'Rotate',
  description:
    "Rotate an element about an axis, in DEGREES. `about` defaults to the element's own frame origin — i.e. it spins in place — or, for an element whose params carry `motion` tags, to the centroid of its tagged points. A plan point refuses a non-vertical axis. Same placement-vs-params rule as core.move.",
  argsSchema: {
    elementId: { kind: 'ref', refTo: 'element', label: 'Element', required: true },
    axis: {
      kind: 'point',
      label: 'Axis',
      required: true,
      description:
        'Direction of the rotation axis; need not be normalised, must not be zero-length',
    },
    angle: {
      kind: 'number',
      label: 'Angle',
      unit: 'degrees',
      required: true,
      description: 'DEGREES — 90, 45, 30 are exact in degrees and irrational in radians',
    },
    about: {
      kind: 'point',
      label: 'About',
      unit: 'mm',
      description:
        "A point on the axis. Defaults to the element's own frame origin (spin in place).",
    },
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(rotateCommand, rawArgs);
    const { element, from } = movableElement(ctx, args['elementId']);
    const axis = vec3(args['axis'])!;
    const fields = paramsPositioned(ctx, element);
    // ⚠ A params-positioned element's frame origin is the WORLD origin (its placement is empty), so D80's
    // default would orbit it across the site; its own default is the centroid of its tagged points.
    const own = fields === undefined ? from : (motionCentroid(element.params, fields) ?? from);
    const about = args['about'] === undefined ? own : vec3(args['about'])!;
    if (fields !== undefined) {
      const issues = motionIssues([{ kind: 'rotate', axis, degrees: num(args['angle']) }]);
      if (issues.length > 0) {
        throw new CommandFailure('INVALID_ARGS', `invalid rotation for "${element.id}"`, issues);
      }
      const motion: RigidMotion = {
        kind: 'rotate',
        axis,
        degrees: num(args['angle']),
        origin: about,
      };
      return paramsMotionEdit(ctx, element, fields, motion, 'Rotate');
    }
    const placement = withRotation(element.placement, axis, num(args['angle']), about);
    const issues = motionIssues(placement);
    if (issues.length > 0) {
      throw new CommandFailure('INVALID_ARGS', `invalid rotation for "${element.id}"`, issues);
    }
    checkPositioning(ctx, element, from, placement);
    return placementEdit(ctx, element, placement, 'Rotate');
  },
};

/**
 * ⚠⚠ A COPY IS EXACT OR IT IS REFUSED, and that rule is the command. The copy carries the source's params,
 * style, container, classification and reserved metadata verbatim, **plus its datum constraints** (a copy
 * of a Level-spanning column that did not span the Level would be a different kind of thing wearing the
 * same recipe). A sketch constraint or join override pointing AT the source makes the copy inexact, so it
 * refuses and names what it found.
 *
 * ⚠ A HOST IS DEEP-COPIED (D94, owner-ruled): each hosted element is copied with it under a fresh PEI
 * (D44), its `hostRef` re-pointed at the copy by `copiedHostRef` — the owner-ruled re-identification D51
 * requires, in the same edit, never a silent one.
 */
export const copyCommand: Command = {
  id: 'core.copy',
  label: 'Copy',
  description:
    "Copy an element, offset by a delta in mm. The new element id is in the returned edit. Exact or refused: datum constraints come with it, a host's hosted openings are copied with it onto the copy (D94), and a source that a sketch constraint or join override points at is REFUSED rather than half-copied.",
  argsSchema: {
    elementId: { kind: 'ref', refTo: 'element', label: 'Element', required: true },
    by: {
      kind: 'point',
      label: 'By',
      unit: 'mm',
      required: true,
      description: '[dx, dy, dz] — [0,0,0] is a copy in place',
    },
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(copyCommand, rawArgs);
    const { element, from } = movableElement(ctx, args['elementId']);
    const by = vec3(args['by'])!;
    // A params-positioned copy moves its tagged params and keeps the source's placement (D95).
    const fields = paramsPositioned(ctx, element);
    const placement =
      fields === undefined ? withTranslation(element.placement, by) : element.placement;
    const params =
      fields === undefined
        ? element.params
        : movedParams(ctx, element, fields, { kind: 'translate', by });
    if (fields === undefined) checkPositioning(ctx, element, from, placement!);

    // The hosted elements are deep-copied (D94); what else points at the source, or at one of them, refuses.
    const hosted = hostedBy(ctx.scene, element.id);
    const pointing = [element, ...hosted].flatMap((e) => [
      ...(e === element ? [] : hostedBy(ctx.scene, e.id).map((h) => `hosted element "${h.id}"`)),
      ...sketchConstraintsOf(ctx.scene, e.id).map((c) => `sketch constraint "${c.id}"`),
      ...joinOverridesOf(ctx.scene, e.id).map((c) => `join override "${c.id}"`),
    ]);
    if (pointing.length > 0) {
      throw new CommandFailure(
        'REFUSED',
        `"${element.id}" cannot be copied exactly: ${pointing.join(', ')} ${pointing.length === 1 ? 'points' : 'point'} at it ` +
          `or at an element it hosts. A copy carrying that reference would share it with the source, and ` +
          `one dropping it would be a different design.`,
        pointing,
      );
    }

    const type = ctx.registries.types.require(element.typeId);
    const id = ctx.mintId(element.typeId.split('.')[1] ?? 'element');
    const copy: Element = {
      ...element,
      id,
      params,
      ...(placement === undefined ? {} : { placement }),
    };
    // Each hosted element rides its host's frame (`build.ts`), so its params and placement copy verbatim.
    const copies = hosted.map((h): Element => ({
      ...h,
      id: ctx.mintId(h.typeId.split('.')[1] ?? 'element'),
      hostId: id,
      ...(h.hostRef === undefined ? {} : { hostRef: copiedHostRef(h, id) }),
    }));
    // The datum constraints come WITH it — same kinds, same targets, same offsets, fresh ids.
    const constraints = [
      [element, copy],
      ...hosted.map((h, i) => [h, copies[i]!] as const),
    ].flatMap(([from, to]) =>
      constraintsOf(ctx.scene, from.id).map((c): DatumConstraint => ({
        ...c,
        id: ctx.mintId('constraint'),
        element: to.id,
      })),
    );

    return ctx.edit(
      `Copy ${type.label}`,
      [
        { collection: 'elements', id, after: copy },
        ...copies.map((c): SceneChange => ({ collection: 'elements', id: c.id, after: c })),
        ...constraints.map((c): SceneChange => ({ collection: 'constraints', id: c.id, after: c })),
      ],
      [id, ...copies.map((c) => c.id)],
    );
  },
};

/**
 * A hosted element's `hostRef`, re-pointed at the host's copy (D94, D1): decoded into its structure, the
 * part's node re-derived by `partNodeId` for the copy, `kind`/`role`/`occurrence` kept — the face the
 * copy's own build mints for the same part, role and occurrence. A ref that is not on one of the host's
 * own parts cannot be re-derived, so it refuses rather than guess (D51).
 */
function copiedHostRef(hosted: Element, copyId: ElementId): string {
  const ref = decodeSubShapeRef(hosted.hostRef!);
  const hostId = hosted.hostId!;
  const partName =
    ref !== undefined && ref.nodeId.startsWith(`${hostId}.`)
      ? ref.nodeId.slice(hostId.length + 1)
      : undefined;
  if (ref === undefined || partName === undefined) {
    throw new CommandFailure(
      'REFUSED',
      `"${hostId}" cannot be copied exactly: hosted element "${hosted.id}"'s hostRef "${hosted.hostRef!}" ` +
        `is not a face of one of its host's parts, so its face on the copy cannot be derived (D1, D51).`,
      [hosted.id],
    );
  }
  return encodeSubShapeRef({ ...ref, nodeId: partNodeId(copyId, partName) });
}

/**
 * ⚠⚠ RESERVED SHAPE, NO BODY — owner-ruled (Q4): *"`core.array`: SHAPE ONLY — body is v1.0.x."*
 *
 * It is REGISTERED rather than merely written down because **`Command.argsSchema` freezes at P5 step 6**:
 * an array verb that is not in the registry when the contract freezes has no reserved arg shape, and
 * adding one afterwards is an amendment across three products plus the generated agent tool-list (the ⓣ
 * trap, and row Ⓕ's precedent for pre-widening). So the shape freezes now and the body lands in v1.0.x.
 *
 * ⚠ It REFUSES loudly and says exactly that. The alternative — a plausible body written in the same hour
 * as its shape — is what row ⓑ exists to prevent: *"do not design `move` in the same phase that freezes
 * it."* A verb that refuses with a reason is honest; one that half-works is the thing this project keeps
 * finding in its own history.
 */
export const arrayCommand: Command = {
  id: 'core.array',
  label: 'Array',
  description:
    '⚠ RESERVED SHAPE, NOT BUILT IN v1.0.0 — the arg shape freezes with the contract (P5 step 6) and the body ships in v1.0.x. Calling it REFUSES. Linear: count copies stepped by `step`. Grid: also `count2` rows stepped by `step2`.',
  argsSchema: {
    elementId: { kind: 'ref', refTo: 'element', label: 'Element', required: true },
    mode: {
      kind: 'enum',
      label: 'Mode',
      required: true,
      options: ['linear', 'grid'],
    },
    count: {
      kind: 'integer',
      label: 'Count',
      required: true,
      min: 2,
      description: 'Total instances INCLUDING the original',
    },
    step: { kind: 'point', label: 'Step', unit: 'mm', required: true },
    count2: {
      kind: 'integer',
      label: 'Second count',
      min: 2,
      description: "For mode 'grid' — instances along the second direction",
    },
    step2: {
      kind: 'point',
      label: 'Second step',
      unit: 'mm',
      description: "For mode 'grid' — the second direction's step",
    },
  },
  execute(_ctx, rawArgs) {
    // ⚠ The args are still VALIDATED before the refusal, deliberately: an agent reading the generated tool
    // list gets told its call was well-formed and the verb is not built, which is a different fact from
    // "your arguments were wrong", and only one of them is worth waiting for v1.0.x over.
    checkArgs(arrayCommand, rawArgs);
    throw new CommandFailure(
      'REFUSED',
      'core.array is a RESERVED SHAPE with no body in v1.0.0 (owner-ruled, P4.5 §9 Q4): its argsSchema ' +
        'freezes with the contract at P5 step 6 so that the body can land additively in v1.0.x. Until ' +
        'then, dispatch core.copy once per instance — the same result, one undoable edit each.',
    );
  },
};

/* ================================================================================================
 * ISSUING A REVISION — a COMMAND, not a file operation (decision D41)
 * ============================================================================================= */

/**
 * ⚠⚠ **ISSUE THE MODEL** — *"this is the version I am handing downstream"* (D34, D40, **D41**).
 *
 * **SAVING IS NOT ISSUING.** Save ten times and no revision is minted; none of those saves was a
 * statement about what you are handing to anyone. A revision is a **deliberate act**, and it is the
 * anchor every downstream delta is computed against.
 *
 * ⚠ **WHY IT IS A COMMAND, AND WHY THAT WAS A RULING.** It was a free function in the persistence codec
 * (`bnn.ts`), which meant **an agent could author a building but could not release one** — the single
 * new concept the entire ecosystem rests on was reachable only from a file menu, and `listCommands()`
 * never mentioned it. Domain rule 9 admits **no second path**: anything an actor can do to the Document
 * is a Command. It also makes D40's anchor fall out for free — the document knows its own journal
 * position, so `issued_at_seq` is simply *the seq of this edit*.
 *
 * ⚠ **It changes no scene state, and it is deliberately NOT undoable.** Its `changes` are empty: what
 * it produces is a *revision*, which is document state, not scene state. And you cannot recall a
 * revision you have already handed to the contractor — an "undo" of it would be a lie in the one log
 * three products compute payments from. It is journalled (that is the point) but never pushed onto the
 * undo stack, so nothing offers to reverse it.
 */
export const issueRevisionCommand: Command = {
  id: 'core.issueRevision',
  label: 'Issue revision',
  description:
    'ISSUE the model — declare this state a baseline to hand downstream (D34/D41). Saving is not issuing. The revision records its journal position (issued_at_seq), which is what makes "what changed since revision N?" answerable at all.',
  argsSchema: {
    by: { kind: 'string', label: 'Issued by', required: true, description: 'Who is releasing it' },
    lineage: {
      kind: 'string',
      label: 'Lineage',
      description: 'The thread every revision on this model hangs on. Defaults to the current one.',
    },
  },
  execute(ctx, rawArgs) {
    const args = checkArgs(issueRevisionCommand, rawArgs);
    // ⚠ `issued_at_seq` IS THIS EDIT'S OWN SEQ. So the delta since this revision —
    // `journal.filter(e => e.seq > issued_at_seq)` — excludes the issuance itself and includes exactly
    // what happens after it. That is the whole mechanism, and it is one line.
    const revision = nextRevision(
      ctx.revision,
      text(args['by']),
      ctx.seq,
      args['lineage'] === undefined ? undefined : text(args['lineage']),
    );
    return ctx.edit(`Issue revision ${String(revision.snapshot_number)}`, [], [], { revision });
  },
};

/** Every core command. Registered by `createRegistries`'s caller — additively, like everything else. */
export const CORE_COMMANDS: readonly Command[] = [
  createElementCommand,
  setParamsCommand,
  updateStyleCommand,
  deleteElementCommand,
  retargetReferenceCommand,
  setClassificationCommand,
  setElementMetadataCommand,
  createStyleCommand,
  createMaterialCommand,
  createSectionCommand,
  createContainerCommand,
  createGridCommand,
  createConstraintCommand,
  deleteConstraintCommand,
  createSketchConstraintCommand,
  deleteSketchConstraintCommand,
  setJoinCommand,
  clearJoinCommand,
  updateContainerCommand,
  updateGridCommand,
  updateMaterialCommand,
  updateSectionCommand,
  updateConstraintCommand,
  deleteStyleCommand,
  deleteMaterialCommand,
  deleteSectionCommand,
  deleteContainerCommand,
  deleteGridCommand,
  createScheduleCommand,
  updateScheduleCommand,
  deleteScheduleCommand,
  // ⚠ D58 row Ⓐ's third unit (D81): the view CRUD. The reserved `ViewDescriptor` had a READER coming
  // (`projectView`) and no WRITER at all — 0 of 40 commands could author a view — so v1.0.0's "one plan
  // and one section" were unreachable by any door, exactly the gap Entry 68 closed for schedules.
  createViewCommand,
  updateViewCommand,
  deleteViewCommand,
  // T-095: the dimension CRUD, `scene.annotations` promoted to a `SceneCollection`.
  createDimensionCommand,
  deleteDimensionCommand,
  // ⚠ D85/Q17a: the design-option CRUD — closes 0-of-40-commands-can-author-an-option.
  createDesignOptionCommand,
  updateDesignOptionCommand,
  deleteDesignOptionCommand,
  // ⚠ P4.5 row ⓑ (owner-ruled Q4): the five move verbs. `core.array` is a RESERVED SHAPE that refuses —
  // registered so its `argsSchema` freezes with the contract, not so it can be called (see its comment).
  setPlacementCommand,
  moveCommand,
  rotateCommand,
  copyCommand,
  arrayCommand,
  issueRevisionCommand,
];

export type { BrokenReference };
