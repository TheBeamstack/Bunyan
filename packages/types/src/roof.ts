/**
 * THE ROOF — a flat or single-slope layered roof (P5 step 3, `docs/design/P5_step3_roof_design.md`, ruled by
 * D-20261226-02).
 *
 * Slab §1's layered body from the same builder (§1 b), but it sits ON its Level (§3 b): the underside is the
 * datum, so walls topped at that Level meet it. A slope (§2 a) tilts each layer's outline onto the plane
 * through `slopeOrigin` rising along `slopeDirection`, swept vertically by the layer's thickness (§0 M10), so
 * every layer's plan outline is the boundary exactly. Slope 0 builds the flat body and reads neither field.
 */

import type { BimObjectType, BuildContext, BuiltPart } from '@bunyan/document';
import type { Profile, Vec2 } from '@bunyan/protocol';
import { buildLayers, layersOf, num, polygon, readBoundary, readVec2 } from './slab.js';

export const roofType: BimObjectType = {
  id: 'core.roof',
  version: 1,
  label: 'Roof',
  description:
    'A layered flat or single-slope roof (D30): its outline extruded once per style layer, bottom to top, sitting on its Level so its underside is the datum.',
  parameterSchema: {
    boundary: {
      kind: 'array',
      label: 'Boundary',
      required: true,
      description:
        'Closed polygon [[x, y], …] in plan, mm; the last point joins the first. At least 3 points, not self-intersecting.',
      items: { kind: 'array', label: 'Point', items: { kind: 'number', label: 'mm', unit: 'mm' } },
    },
    heightOffset: {
      kind: 'number',
      label: 'Height offset',
      unit: 'mm',
      default: 0,
      description: 'Moves the whole roof up (+) or down (−) from its Level.',
    },
    slope: {
      kind: 'number',
      label: 'Slope',
      unit: 'degrees',
      default: 0,
      min: 0,
      max: 60,
      description: '0 builds a flat roof; otherwise the pitch, rising along slopeDirection.',
    },
    slopeDirection: {
      kind: 'array',
      label: 'Slope direction',
      description: '[dx, dy], the uphill plan direction; required when slope is not 0.',
      items: { kind: 'number', label: 'mm', unit: 'mm' },
    },
    slopeOrigin: {
      kind: 'array',
      label: 'Slope origin',
      description:
        '[x, y] world mm the underside passes through at its Level + heightOffset; required when slope is not 0.',
      items: { kind: 'number', label: 'mm', unit: 'mm' },
    },
  },
  styleSchema: {
    layers: { kind: 'array', label: 'Layer stack', items: { kind: 'object', label: 'Layer' } },
  },
  defaultClassification: { ifcClass: 'IfcRoof', loadBearing: true },
  defaultDiscipline: 'structural',

  async buildGeometry(ctx: BuildContext): Promise<readonly BuiltPart[]> {
    const id = ctx.element.id;
    const boundary = readBoundary(ctx.params['boundary'], id, 'roof');
    const layers = layersOf(ctx, 'roof');
    // §3 b: the underside at elevation + heightOffset.
    const base = ctx.elevation + num(ctx.params['heightOffset'], 0);
    const slope = num(ctx.params['slope'], 0);
    if (slope === 0) return buildLayers(ctx, layers, base, (z) => polygon(boundary, z));

    const raw = readVec2(ctx.params['slopeDirection']);
    const length = raw === undefined ? 0 : Math.hypot(raw[0], raw[1]);
    if (raw === undefined || !Number.isFinite(length) || length < 1e-9) {
      throw new Error(`roof "${id}": a slope needs a non-zero [dx, dy] slopeDirection`);
    }
    const origin = readVec2(ctx.params['slopeOrigin']);
    if (origin === undefined || !Number.isFinite(origin[0]) || !Number.isFinite(origin[1])) {
      throw new Error(`roof "${id}": a slope needs an [x, y] slopeOrigin`);
    }
    const d: Vec2 = [raw[0] / length, raw[1] / length];
    const theta = (slope * Math.PI) / 180;
    return buildLayers(ctx, layers, base, (z) => sloped(boundary, origin, d, theta, z), [0, 0, 1]);
  },
};

/**
 * The outline lifted onto the plane through (origin, z) rising at `theta` along unit `d`. The frame's xAxis
 * runs uphill along the plane and its y axis is horizontal (d rotated +90°), so a plan point p maps to
 * u = (p − origin)·d / cos θ, v = (p − origin)·d⊥, which lands vertically above p.
 */
function sloped(points: readonly Vec2[], origin: Vec2, d: Vec2, theta: number, z: number): Profile {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  const local = points.map((p): Vec2 => {
    const dx = p[0] - origin[0];
    const dy = p[1] - origin[1];
    return [(dx * d[0] + dy * d[1]) / c, dy * d[0] - dx * d[1]];
  });
  const [first, ...rest] = local as [Vec2, ...Vec2[]];
  return {
    plane: {
      origin: [origin[0], origin[1], z],
      normal: [-s * d[0], -s * d[1], c],
      xAxis: [c * d[0], c * d[1], s],
    },
    start: first,
    segments: [...rest, first].map((to) => ({ kind: 'line' as const, to })),
  };
}
