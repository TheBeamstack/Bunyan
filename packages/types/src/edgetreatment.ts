/**
 * The `edgeTreatments` param shared by `core.linearMember` and `core.slab` (spec §5.2): fillets and chamfers
 * applied in order, each on an edge named by its SubShapeRef, each under its own node `<part>~edge.<i>` so
 * the face it mints is named from the edge it cuts (D1, D24).
 */

import type { BuildContext, ParamField } from '@bunyan/document';

export interface EdgeTreatment {
  readonly edge: string;
  readonly op: 'fillet' | 'chamfer';
  readonly size: number;
}

export function edgeTreatmentsParam(body: string): ParamField {
  return {
    kind: 'array',
    label: 'Edge treatments',
    description: `Fillets and chamfers applied in order to the ${body}, each on an edge named by its SubShapeRef (spec §5.2); a size the edge cannot take refuses the rebuild.`,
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
  };
}

/** The schema has checked each item's shape; a non-positive size is refused here, not by OCCT. */
export function readTreatments(owner: string, value: unknown): readonly EdgeTreatment[] {
  if (!Array.isArray(value)) return [];
  return value.map((raw: unknown, i) => {
    const t = raw as Partial<EdgeTreatment>;
    if (typeof t.size !== 'number' || !(t.size > 0)) {
      throw new Error(`${owner}: edge treatment ${String(i)} needs a positive size`);
    }
    return { edge: String(t.edge), op: t.op === 'chamfer' ? 'chamfer' : 'fillet', size: t.size };
  });
}

interface Solid {
  readonly handle: string;
  readonly refs: readonly string[];
}

/**
 * Applies `treatments` (each with its index in the authored list) to the part on `nodeId`. Each operand is
 * declared discarded before the op that may refuse (BuildContext.discard).
 */
export async function applyTreatments(
  ctx: BuildContext,
  nodeId: string,
  solid: Solid,
  treatments: readonly (readonly [number, EdgeTreatment])[],
): Promise<Solid> {
  let out = solid;
  for (const [i, t] of treatments) {
    ctx.discard(out.handle);
    const payload = { nodeId: `${nodeId}~edge.${String(i)}`, handle: out.handle, edge: t.edge };
    out =
      t.op === 'fillet'
        ? await ctx.geometry.request('fillet', { ...payload, radius: t.size })
        : await ctx.geometry.request('chamfer', { ...payload, distance: t.size });
  }
  return out;
}
