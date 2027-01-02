/**
 * THE LINEAR MEMBER — a column or a beam swept from a catalogued Section (D32, D33; P5 step 3,
 * `docs/design/P5_step3_linear_member_design.md`, ruled with T-100).
 *
 * One part, `structure` (D30), structural by the Type's own stamp (D45). A rectangle or i-beam profile is
 * one `extrude` along the axis, so `lateral.k` is the face swept from profile segment k (D26) and
 * `cap-start`/`cap-end` are the axis's two ends; a circle is one `makeCylinder`.
 *
 * The profile's own frame: x = up × axis, y = up (world y for a column, world z for a beam), so `left` is
 * −x and `top` is +y. The cardinal point (IFC's nine) is where the axis runs through the section's
 * bounding box; `rotation` then turns the frame about the axis. Both only move the profile in its plane:
 * the segment order, and so every face token, is unchanged by either.
 */

import type { BimObjectType, BuildContext, BuiltPart } from '@bunyan/document';
import type { Profile, ProfileSegment, Vec2, Vec3 } from '@bunyan/protocol';

/** A swept face: `lateral` (a cylinder's one) or `lateral.k`, never a cap, edge or vertex. */
const LATERAL_FACE = /\/face\/lateral(?:\.\d+)?(?:#|$)/;

const CARDINALS = [
  'bottom-left',
  'bottom-center',
  'bottom-right',
  'middle-left',
  'center',
  'middle-right',
  'top-left',
  'top-center',
  'top-right',
] as const;
type Cardinal = (typeof CARDINALS)[number];

const columnOnly = { field: 'role', equals: 'column' } as const;
const beamOnly = { field: 'role', equals: 'beam' } as const;

export const linearMemberType: BimObjectType = {
  id: 'core.linearMember',
  version: 1,
  label: 'Column / Beam',
  description:
    'A Section swept along an axis (D32): a column stands at [x, y] (or its grid intersection) between its base and top Levels; a beam runs from start to end at its Level plus zOffset.',
  parameterSchema: {
    role: {
      kind: 'enum',
      label: 'Role',
      required: true,
      options: ['column', 'beam'],
      description: 'column: vertical, hosted on a grid intersection. beam: horizontal, two points.',
    },
    at: {
      kind: 'array',
      label: 'Position',
      description:
        "[x, y] in the Level plane, mm; a column's position when it is not on grids (its grid intersection wins).",
      items: { kind: 'number', label: 'mm', unit: 'mm' },
      motion: 'planPoint',
      relevantWhen: columnOnly,
    },
    height: {
      kind: 'number',
      label: 'Height',
      unit: 'mm',
      min: 1,
      description: 'Fallback only: a column with a top Level derives its height (D52).',
      relevantWhen: columnOnly,
    },
    start: {
      kind: 'array',
      label: 'Start',
      description:
        "[x, y] of the beam's axis start in the Level plane, mm; its grid intersection wins when the start is bound.",
      items: { kind: 'number', label: 'mm', unit: 'mm' },
      motion: 'planPoint',
      relevantWhen: beamOnly,
    },
    end: {
      kind: 'array',
      label: 'End',
      description:
        "[x, y] of the beam's axis end in the Level plane, mm; its grid intersection wins when the end is bound.",
      items: { kind: 'number', label: 'mm', unit: 'mm' },
      motion: 'planPoint',
      relevantWhen: beamOnly,
    },
    zOffset: {
      kind: 'number',
      label: 'Height offset',
      unit: 'mm',
      default: 0,
      description: "Lifts (+) or drops (−) the beam's axis from its Level.",
      relevantWhen: beamOnly,
    },
    cardinal: {
      kind: 'enum',
      label: 'Cardinal point',
      options: [...CARDINALS],
      description:
        "Which point of the section's bounding box the axis runs through (IfcCardinalPointReference). Default: top-center for a beam, center for a column.",
    },
    rotation: {
      kind: 'number',
      label: 'Rotation',
      unit: 'degrees',
      default: 0,
      description: 'Turns the section about the axis, counter-clockwise looking back along it.',
    },
    edgeTreatments: {
      kind: 'array',
      label: 'Edge treatments',
      description:
        "Fillets and chamfers applied in order to the member's body, each on an edge named by its SubShapeRef (spec §5.2); a size the edge cannot take refuses the rebuild.",
      items: {
        kind: 'object',
        label: 'Edge treatment',
        fields: {
          edge: { kind: 'subShapeRef', label: 'Edge', required: true },
          op: { kind: 'enum', label: 'Operation', required: true, options: ['fillet', 'chamfer'] },
          size: {
            kind: 'number',
            label: 'Size',
            unit: 'mm',
            required: true,
            description: "A fillet's radius, or a chamfer's setback on both faces.",
          },
        },
      },
    },
  },
  styleSchema: {
    sectionId: { kind: 'ref', refTo: 'section', label: 'Section', required: true },
    materialId: { kind: 'ref', refTo: 'material', label: 'Material', required: true },
  },
  defaultClassification: { ifcClass: 'IfcColumn', loadBearing: true },
  defaultDiscipline: 'structural',

  async buildGeometry(ctx: BuildContext): Promise<readonly BuiltPart[]> {
    const id = ctx.element.id;
    const role = ctx.params['role'];
    const sectionId = ctx.style?.sectionId;
    if (sectionId === undefined)
      throw new Error(`linear member "${id}" has no Section on its style`);
    const section = ctx.section(sectionId);
    if (section === undefined)
      throw new Error(`linear member "${id}": unknown section "${sectionId}"`);
    const materialId = ctx.style?.params?.['materialId'];
    if (typeof materialId !== 'string') {
      throw new Error(`linear member "${id}" has no material on its style`);
    }

    const axis = role === 'beam' ? beamAxis(ctx) : role === 'column' ? columnAxis(ctx) : undefined;
    if (axis === undefined) throw new Error(`linear member "${id}" has no role column or beam`);

    const cardinal = readCardinal(
      ctx.params['cardinal'],
      role === 'beam' ? 'top-center' : 'center',
    );
    const frame = profileFrame(axis.direction, num(ctx.params['rotation'], 0));
    const outline = sectionOutline(id, section.shape, section.dimensions);
    const shift = cardinalShift(cardinal, outline.width, outline.depth);
    const nodeId = ctx.nodeId('structure');

    let solid: { readonly handle: string; readonly refs: readonly string[] };
    if (outline.kind === 'circle') {
      const centre = frame.at(axis.origin, shift);
      solid = await ctx.geometry.request('makeCylinder', {
        nodeId,
        radius: outline.radius,
        height: axis.length,
        at: centre,
        axis: axis.direction,
      });
    } else {
      solid = await ctx.geometry.request('extrude', {
        nodeId,
        profile: {
          plane: { origin: axis.origin, normal: axis.direction, xAxis: frame.xAxis },
          ...translated(outline.profile, shift),
        },
        height: axis.length,
        direction: axis.direction,
      });
    }

    // Each treatment is its own node, so the face it mints is named from the edge it rounds (D1, D24).
    const treatments = readTreatments(id, ctx.params['edgeTreatments']);
    for (const [i, t] of treatments.entries()) {
      ctx.discard(solid.handle); // before the op that may refuse (BuildContext.discard)
      const payload = { nodeId: `${nodeId}~edge.${String(i)}`, handle: solid.handle, edge: t.edge };
      solid =
        t.op === 'fillet'
          ? await ctx.geometry.request('fillet', { ...payload, radius: t.size })
          : await ctx.geometry.request('chamfer', { ...payload, distance: t.size });
    }
    const treatmentFace = (r: string): boolean =>
      r.startsWith(`${nodeId}~edge.`) && r.includes('/face/');

    return [
      {
        name: 'structure',
        materialId,
        discipline: ctx.defaultDiscipline,
        nodeId,
        handle: solid.handle,
        refs: solid.refs,
        // D72: every swept face is a surface of the member (paint, fire protection), and so is every
        // face a fillet or chamfer adds; its two ends bear on what it meets and are not billed.
        exposedRefs: solid.refs.filter((r) => LATERAL_FACE.test(r) || treatmentFace(r)),
      },
    ];
  },
};

interface EdgeTreatment {
  readonly edge: string;
  readonly op: 'fillet' | 'chamfer';
  readonly size: number;
}

/** The schema has checked each item's shape; a non-positive size is refused here, not by OCCT. */
function readTreatments(id: string, value: unknown): readonly EdgeTreatment[] {
  if (!Array.isArray(value)) return [];
  return value.map((raw: unknown, i) => {
    const t = raw as Partial<EdgeTreatment>;
    if (typeof t.size !== 'number' || !(t.size > 0)) {
      throw new Error(`linear member "${id}": edge treatment ${String(i)} needs a positive size`);
    }
    return { edge: String(t.edge), op: t.op === 'chamfer' ? 'chamfer' : 'fillet', size: t.size };
  });
}

/* ------------------------------------------------------------------------------------------------
 * The axis, per role.
 * ---------------------------------------------------------------------------------------------- */

interface Axis {
  readonly origin: Vec3;
  readonly direction: Vec3;
  readonly length: number;
}

/** A column: `gridPoint ?? at`, from `baseElevation ?? elevation` to `topElevation ?? base + height`. */
function columnAxis(ctx: BuildContext): Axis {
  const id = ctx.element.id;
  const at = ctx.gridPoint ?? readVec2(ctx.params['at']);
  if (at === undefined) throw new Error(`column "${id}" needs an [x, y] at or a grid intersection`);
  const base = ctx.baseElevation ?? ctx.elevation;
  const top = ctx.topElevation ?? base + num(ctx.params['height'], 0);
  if (top - base <= 0) {
    throw new Error(`column "${id}" has non-positive height (base ${base}, top ${top})`);
  }
  return { origin: [at[0], at[1], base], direction: [0, 0, 1], length: top - base };
}

/**
 * A beam: `gridPoints.start ?? start` → `gridPoints.end ?? end` in the plane `baseElevation ?? elevation`
 * + `zOffset`; the authored point is the fallback once its end binding is dropped (design §3 b).
 */
function beamAxis(ctx: BuildContext): Axis {
  const id = ctx.element.id;
  const start = ctx.gridPoints?.start ?? readVec2(ctx.params['start']);
  const end = ctx.gridPoints?.end ?? readVec2(ctx.params['end']);
  if (start === undefined || end === undefined) {
    throw new Error(`beam "${id}" needs [x, y] start and end points`);
  }
  const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
  if (length < 1e-9) throw new Error(`beam "${id}" has a zero-length axis`);
  const z = (ctx.baseElevation ?? ctx.elevation) + num(ctx.params['zOffset'], 0);
  return {
    origin: [start[0], start[1], z],
    direction: [(end[0] - start[0]) / length, (end[1] - start[1]) / length, 0],
    length,
  };
}

/* ------------------------------------------------------------------------------------------------
 * The section's profile, centred on its bounding box, in the profile's own (x, y) frame.
 * ---------------------------------------------------------------------------------------------- */

type Outline =
  | {
      readonly kind: 'circle';
      readonly radius: number;
      readonly width: number;
      readonly depth: number;
    }
  | {
      readonly kind: 'profile';
      readonly profile: { readonly start: Vec2; readonly segments: readonly ProfileSegment[] };
      readonly width: number;
      readonly depth: number;
    };

function sectionOutline(
  id: string,
  shape: string,
  dims: Readonly<Record<string, number>>,
): Outline {
  const need = (name: string): number => {
    const v = dims[name];
    if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) {
      throw new Error(`linear member "${id}": ${shape} section needs a positive ${name}`);
    }
    return v;
  };
  switch (shape) {
    case 'circle': {
      const radius = need('radius');
      return { kind: 'circle', radius, width: 2 * radius, depth: 2 * radius };
    }
    case 'rectangle': {
      const w = need('width') / 2;
      const d = need('depth') / 2;
      return {
        kind: 'profile',
        width: 2 * w,
        depth: 2 * d,
        profile: loop([
          [-w, -d],
          [w, -d],
          [w, d],
          [-w, d],
        ]),
      };
    }
    case 'i-beam':
      return iBeam(id, need('h'), need('b'), need('tw'), need('tf'), dims['r']);
    default:
      throw new Error(
        `linear member "${id}": a ${shape} section has no swept profile; author a Profile instead (§3.11a)`,
      );
  }
}

/**
 * The I profile, anticlockwise from the bottom flange's lower-left corner: 12 lines, plus one arc per root
 * fillet when `r` is given (16 segments), so the swept area is the catalogue's (EN 10365).
 */
function iBeam(
  id: string,
  h: number,
  b: number,
  tw: number,
  tf: number,
  rootRadius: number | undefined,
): Outline {
  const r = rootRadius ?? 0;
  if (!Number.isFinite(r) || r < 0) {
    throw new Error(`linear member "${id}": i-beam root radius r must be zero or positive`);
  }
  const H = h / 2;
  const B = b / 2;
  const w = tw / 2;
  if (w + r >= B || 2 * (tf + r) >= h) {
    throw new Error(`linear member "${id}": i-beam web, flanges and root radius do not fit h × b`);
  }
  const k = Math.SQRT1_2 * r;
  const lo = -H + tf; // the bottom flange's inner face
  const hi = H - tf; // the top flange's inner face
  const segments: ProfileSegment[] = [];
  const line = (x: number, y: number): void => void segments.push({ kind: 'line', to: [x, y] });
  // A root fillet from the flange to the web, its centre at (cx, cy), passing through the 45° point.
  const fillet = (cx: number, cy: number, sx: number, sy: number, to: Vec2): void => {
    if (r > 0) segments.push({ kind: 'arc', via: [cx + sx * k, cy + sy * k], to });
  };
  line(B, -H);
  line(B, lo);
  line(w + r, lo);
  fillet(w + r, lo + r, -1, -1, [w, lo + r]);
  line(w, hi - r);
  fillet(w + r, hi - r, -1, 1, [w + r, hi]);
  line(B, hi);
  line(B, H);
  line(-B, H);
  line(-B, hi);
  line(-w - r, hi);
  fillet(-w - r, hi - r, 1, 1, [-w, hi - r]);
  line(-w, lo + r);
  fillet(-w - r, lo + r, 1, -1, [-w - r, lo]);
  line(-B, lo);
  line(-B, -H);
  return { kind: 'profile', width: b, depth: h, profile: { start: [-B, -H], segments } };
}

function loop(points: readonly Vec2[]): {
  readonly start: Vec2;
  readonly segments: readonly ProfileSegment[];
} {
  const [first, ...rest] = points as [Vec2, ...Vec2[]];
  return { start: first, segments: [...rest, first].map((to) => ({ kind: 'line' as const, to })) };
}

/* ------------------------------------------------------------------------------------------------
 * Cardinal point and rotation.
 * ---------------------------------------------------------------------------------------------- */

/** The 2D shift that puts `cardinal` of a centred `width` × `depth` box on the axis. */
function cardinalShift(cardinal: Cardinal, width: number, depth: number): Vec2 {
  const [row, col] = cardinal === 'center' ? ['middle', 'center'] : cardinal.split('-');
  const u = col === 'left' ? width / 2 : col === 'right' ? -width / 2 : 0;
  const v = row === 'bottom' ? depth / 2 : row === 'top' ? -depth / 2 : 0;
  return [u, v];
}

function translated(
  profile: { readonly start: Vec2; readonly segments: readonly ProfileSegment[] },
  [du, dv]: Vec2,
): Pick<Profile, 'start' | 'segments'> {
  const t = (p: Vec2): Vec2 => [p[0] + du, p[1] + dv];
  return {
    start: t(profile.start),
    segments: profile.segments.map((s) =>
      s.kind === 'line'
        ? { kind: 'line', to: t(s.to) }
        : { kind: 'arc', via: t(s.via), to: t(s.to) },
    ),
  };
}

/**
 * The profile plane's x axis for an axis `d`, turned by `degrees` about it, and the 3D point of a 2D
 * profile point. Unrotated x = up × d and y = d × x = up, with up = world y for a vertical axis, else z.
 */
function profileFrame(
  d: Vec3,
  degrees: number,
): { readonly xAxis: Vec3; readonly at: (origin: Vec3, p: Vec2) => Vec3 } {
  const up: Vec3 = Math.abs(d[2]) > 0.5 ? [0, 1, 0] : [0, 0, 1];
  const x0 = crossV(up, d);
  const y0 = crossV(d, x0);
  const a = (degrees * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const xAxis: Vec3 = [c * x0[0] + s * y0[0], c * x0[1] + s * y0[1], c * x0[2] + s * y0[2]];
  const yAxis: Vec3 = [-s * x0[0] + c * y0[0], -s * x0[1] + c * y0[1], -s * x0[2] + c * y0[2]];
  return {
    xAxis,
    at: (o, [u, v]) => [
      o[0] + u * xAxis[0] + v * yAxis[0],
      o[1] + u * xAxis[1] + v * yAxis[1],
      o[2] + u * xAxis[2] + v * yAxis[2],
    ],
  };
}

const crossV = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

function readCardinal(value: unknown, fallback: Cardinal): Cardinal {
  return CARDINALS.find((c) => c === value) ?? fallback;
}

function num(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function readVec2(value: unknown): Vec2 | undefined {
  if (!Array.isArray(value) || value.length < 2) return undefined;
  const x: unknown = value[0];
  const y: unknown = value[1];
  return typeof x === 'number' && typeof y === 'number' ? [x, y] : undefined;
}
