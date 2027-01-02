/**
 * THE SLAB and the void-only SLAB OPENING (P5 step 3, `docs/design/P5_step3_slab_design.md`, ruled by
 * D-20261209-01).
 *
 * A slab is one `extrude` of its authored outline per style layer, listed bottom → top, each its own part
 * (D30), so `lateral.k` is the face swept from outline segment k (D26) and `cap-start`/`cap-end` are a
 * layer's underside and top. It hangs BELOW its Level (§2a): the top of the finish is the datum, so a wall
 * on that Level stands on it with no overlap.
 *
 * The opening is a hole only (no parts, no discipline, D45), hosted on the top layer's `cap-end` and held at
 * a world plan position (§4a): a host outline edit never moves it.
 */

import type {
  BimObjectType,
  BuildContext,
  BuiltPart,
  BuiltVoid,
  Discipline,
  VoidBuildContext,
} from '@bunyan/document';
import { decodeSubShapeRef } from '@bunyan/protocol';
import type { Profile, Vec2, Vec3 } from '@bunyan/protocol';
import type { EdgeTreatment } from './edgetreatment.js';
import { applyTreatments, edgeTreatmentsParam, readTreatments } from './edgetreatment.js';
import { facesWithRoles } from './exposed.js';

export interface LayerSpec {
  readonly name: string;
  readonly thickness: number;
  readonly materialId: string;
  readonly discipline: Discipline;
}

export const slabType: BimObjectType = {
  id: 'core.slab',
  version: 1,
  label: 'Slab',
  description:
    'A layered floor slab (D30): its outline extruded once per style layer, bottom to top, hanging below its Level so its top is the datum.',
  parameterSchema: {
    boundary: {
      kind: 'array',
      label: 'Boundary',
      required: true,
      description:
        'Closed polygon [[x, y], …] in the Level plane, mm; the last point joins the first. At least 3 points, not self-intersecting.',
      items: { kind: 'array', label: 'Point', items: { kind: 'number', label: 'mm', unit: 'mm' } },
    },
    heightOffset: {
      kind: 'number',
      label: 'Height offset',
      unit: 'mm',
      default: 0,
      description: 'Moves the whole slab up (+) or down (−) from its Level.',
    },
    // An edge's token names its boundary segment by index (D26), so core.setParams refuses a boundary
    // edit that changes the vertex count while treatments are stored (EDGE_TREATMENT_RENUMBERED).
    edgeTreatments: edgeTreatmentsParam('layer that owns each edge'),
  },
  styleSchema: {
    layers: { kind: 'array', label: 'Layer stack', items: { kind: 'object', label: 'Layer' } },
  },
  defaultClassification: { ifcClass: 'IfcSlab', loadBearing: true },
  defaultDiscipline: 'structural',

  async buildGeometry(ctx: BuildContext): Promise<readonly BuiltPart[]> {
    // Refused before any kernel op: the type's message names the defect, where the kernel's
    // `INVALID_PROFILE` would name only the profile.
    const boundary = readBoundary(ctx.params['boundary'], ctx.element.id);
    const layers = layersOf(ctx);
    const total = layers.reduce((s, l) => s + l.thickness, 0);

    // §2a: [elevation − t, elevation] + heightOffset.
    const base = ctx.elevation + num(ctx.params['heightOffset'], 0) - total;
    const treatments = readTreatments(`slab "${ctx.element.id}"`, ctx.params['edgeTreatments']);
    return buildLayers(ctx, layers, base, (z) => polygon(boundary, z), undefined, treatments);
  },
};

/**
 * Slab §1's layered body, shared with `core.roof` (roof design §1 b): one `extrude` per layer, bottom → top,
 * each layer's profile `profileAt(z)` for its underside's datum height `z`, swept by its thickness along the
 * profile normal (flat) or `direction` (a sloped roof's vertical sweep). Each of `treatments` applies to
 * the layer whose node its edge names; one naming no layer refuses the build.
 */
export async function buildLayers(
  ctx: BuildContext,
  layers: readonly LayerSpec[],
  base: number,
  profileAt: (z: number) => Profile,
  direction?: Vec3,
  treatments: readonly EdgeTreatment[] = [],
): Promise<readonly BuiltPart[]> {
  const owner = treatments.map((t) => decodeSubShapeRef(t.edge)?.nodeId);
  const nodeIds = layers.map((l) => ctx.nodeId(l.name));
  for (const [i, t] of treatments.entries()) {
    if (!nodeIds.includes(owner[i] ?? '')) {
      throw new Error(
        `"${ctx.element.id}": edge treatment ${String(i)} names edge "${t.edge}", on no layer of this element`,
      );
    }
  }
  let z = base;
  const parts: BuiltPart[] = [];
  try {
    for (const [index, layer] of layers.entries()) {
      const nodeId = nodeIds[index]!;
      const extruded = await ctx.geometry.request('extrude', {
        nodeId,
        profile: profileAt(z),
        height: layer.thickness,
        ...(direction === undefined ? {} : { direction }),
      });
      const solid = await applyTreatments(
        ctx,
        nodeId,
        extruded,
        [...treatments.entries()].filter(([i]) => owner[i] === nodeId),
      );
      z += layer.thickness;
      // D72 §5a: the floor finish bills its top, the soffit its underside, a buried layer nothing, and
      // the slab edge (`lateral.k`) is not billed, nor is a treatment's face, which is part of that edge.
      const roles: string[] = [];
      if (index === 0) roles.push('cap-start');
      if (index === layers.length - 1) roles.push('cap-end');
      parts.push({
        name: layer.name,
        materialId: layer.materialId,
        discipline: layer.discipline,
        nodeId,
        handle: solid.handle,
        refs: solid.refs,
        exposedRefs: facesWithRoles(solid.refs, roles),
      });
    }
  } catch (error) {
    // The layers already built are finished solids nobody owns once this build refuses.
    for (const built of parts) ctx.discard(built.handle);
    throw error;
  }
  return parts;
}

export const slabOpeningType: BimObjectType = {
  id: 'core.slabOpening',
  version: 1,
  label: 'Slab opening',
  description:
    "A void-only penetration (a shaft, riser or stair void) hosted on a slab's top face, cut through every layer.",
  parameterSchema: {
    width: { kind: 'number', label: 'Width (x)', unit: 'mm', required: true, min: 1 },
    depth: { kind: 'number', label: 'Depth (y)', unit: 'mm', required: true, min: 1 },
    anchor: {
      kind: 'enum',
      label: 'Anchoring',
      options: ['fixed', 'centered'],
      default: 'fixed',
      description:
        "fixed: centred on `at`, a world plan position no slab edit moves (D12). centered: on the top face's centre.",
    },
    at: {
      kind: 'array',
      label: 'Centre',
      description: '[x, y] world mm in the Level plane; required when anchor is fixed.',
      items: { kind: 'number', label: 'mm', unit: 'mm' },
    },
  },
  // A void has no parts and so no discipline (D45, `core_logic.md` §3.6).
  defaultClassification: { ifcClass: 'IfcOpeningElement', loadBearing: false },

  async buildVoid(ctx: VoidBuildContext): Promise<BuiltVoid> {
    const width = num(ctx.params['width'], 0);
    const depth = num(ctx.params['depth'], 0);
    if (width <= 0 || depth <= 0) {
      throw new Error(`slab opening "${ctx.element.id}" needs a positive width and depth`);
    }
    const { bounds, inward } = ctx.hostFace;
    if (inward[2] > -1 + 1e-6) {
      throw new Error(
        `slab opening "${ctx.element.id}" must host on a slab's top face (cap-end); its host face does not face up`,
      );
    }

    let centre: Vec2;
    if (str(ctx.params['anchor'], 'fixed') === 'centered') {
      centre = [(bounds.min[0] + bounds.max[0]) / 2, (bounds.min[1] + bounds.max[1]) / 2];
    } else {
      const at = readVec2(ctx.params['at']);
      if (at === undefined) {
        throw new Error(`slab opening "${ctx.element.id}" is fixed but has no [x, y] \`at\``);
      }
      centre = at;
    }

    // As `core.opening` does: start 100 mm above the face and sweep down the host's full thickness + 200,
    // so every layer is cut and no cut face is coplanar with a slab face.
    const top = bounds.max[2];
    const solid = await ctx.geometry.request('extrude', {
      nodeId: ctx.element.id,
      profile: rectangle(centre, width, depth, top + 100),
      height: hostThickness(ctx) + 200,
      direction: [0, 0, -1],
    });
    return { handle: solid.handle };
  },
};

/* ------------------------------------------------------------------------------------------------
 * Helpers. A Type is a pure function of its context.
 * ---------------------------------------------------------------------------------------------- */

/** The outline, refused unless it is ≥ 3 finite points with no zero-length and no crossing edge. */
export function readBoundary(value: unknown, elementId: string, noun = 'slab'): readonly Vec2[] {
  const points: Vec2[] = [];
  if (Array.isArray(value)) {
    for (const p of value as unknown[]) {
      const v = readVec2(p);
      if (v === undefined || !Number.isFinite(v[0]) || !Number.isFinite(v[1])) {
        throw new Error(
          `${noun} "${elementId}": boundary point ${points.length} is not a finite [x, y]`,
        );
      }
      points.push(v);
    }
  }
  if (points.length < 3) {
    throw new Error(
      `${noun} "${elementId}": a boundary needs at least 3 points, got ${points.length}`,
    );
  }
  const n = points.length;
  const edge = (k: number): readonly [Vec2, Vec2] => [points[k]!, points[(k + 1) % n]!];
  for (let k = 0; k < n; k++) {
    const [a, b] = edge(k);
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-9) {
      throw new Error(`${noun} "${elementId}": boundary edge ${k} has zero length`);
    }
  }
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const adjacent = j === i + 1 || (i === 0 && j === n - 1);
      const [a, b] = edge(i);
      const [c, d] = edge(j);
      if (adjacent ? foldsBack(a, b, c, d) : segmentsMeet(a, b, c, d)) {
        throw new Error(
          `${noun} "${elementId}": boundary is self-intersecting (edges ${i} and ${j})`,
        );
      }
    }
  }
  return points;
}

const cross = (o: Vec2, a: Vec2, b: Vec2): number =>
  (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

const onSegment = (p: Vec2, a: Vec2, b: Vec2): boolean =>
  Math.min(a[0], b[0]) <= p[0] &&
  p[0] <= Math.max(a[0], b[0]) &&
  Math.min(a[1], b[1]) <= p[1] &&
  p[1] <= Math.max(a[1], b[1]);

/** Whether closed segments ab and cd share any point (touching counts). */
function segmentsMeet(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
    return true;
  }
  return (
    (d1 === 0 && onSegment(a, c, d)) ||
    (d2 === 0 && onSegment(b, c, d)) ||
    (d3 === 0 && onSegment(c, a, b)) ||
    (d4 === 0 && onSegment(d, a, b))
  );
}

/** Two edges sharing a vertex overlap only if they are collinear and run back over each other. */
function foldsBack(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  // Orient both as leaving the shared vertex.
  const [o, p, q] = b[0] === c[0] && b[1] === c[1] ? [b, a, d] : [a, b, c];
  if (cross(o, p, q) !== 0) return false;
  return (p[0] - o[0]) * (q[0] - o[0]) + (p[1] - o[1]) * (q[1] - o[1]) > 0;
}

/** The closed outline in the z = `z` plane, in the author's segment order (D26). */
export function polygon(points: readonly Vec2[], z: number): Profile {
  const [first, ...rest] = points as [Vec2, ...Vec2[]];
  return {
    plane: { origin: [0, 0, z], normal: [0, 0, 1], xAxis: [1, 0, 0] },
    start: first,
    segments: [...rest, first].map((to) => ({ kind: 'line' as const, to })),
  };
}

/** An axis-aligned `width` × `depth` rectangle centred on `centre`, in the z = `z` plane. */
function rectangle(centre: Vec2, width: number, depth: number, z: number): Profile {
  const hw = width / 2;
  const hd = depth / 2;
  return {
    plane: { origin: [centre[0], centre[1], z], normal: [0, 0, 1], xAxis: [1, 0, 0] },
    start: [-hw, -hd],
    segments: [
      { kind: 'line', to: [hw, -hd] },
      { kind: 'line', to: [hw, hd] },
      { kind: 'line', to: [-hw, hd] },
      { kind: 'line', to: [-hw, -hd] },
    ],
  };
}

/** The layers to build, bottom → top (D30). */
export function layersOf(ctx: BuildContext, noun = 'slab'): readonly LayerSpec[] {
  const layers = ctx.style?.layers ?? [];
  if (layers.length === 0) {
    throw new Error(`${noun} "${ctx.element.id}" has no style layers (D30)`);
  }
  return layers.map((l) => ({
    name: l.name,
    thickness: l.thickness,
    materialId: l.materialId,
    discipline: l.discipline,
  }));
}

/** The host slab's full thickness, from its style. */
function hostThickness(ctx: VoidBuildContext): number {
  const sum = (ctx.hostStyle?.layers ?? []).reduce((s, l) => s + l.thickness, 0);
  return sum > 0 ? sum : 1000;
}

export function num(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function str(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback;
}

export function readVec2(value: unknown): Vec2 | undefined {
  if (!Array.isArray(value) || value.length < 2) return undefined;
  const x: unknown = value[0];
  const y: unknown = value[1];
  return typeof x === 'number' && typeof y === 'number' ? [x, y] : undefined;
}
