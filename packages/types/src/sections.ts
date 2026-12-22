/**
 * THE SHIPPED SECTION LIBRARY — the palette registered into `registries.sections` (D33, D21;
 * `docs/design/P5_step3_linear_member_design.md` §4 catalogue c). Nothing builds from it: the tool and the
 * agent copy an entry into `scene.sections` with `core.createSection`, id and all, so a file carries every
 * section it uses and "all IPE300" schedules by id across files.
 *
 * Steel dimensions and properties are EN 10365's (mm, mm², mm⁴); `r` is the root radius the swept
 * profile rounds, so the swept area is the tabulated one.
 */

import type { Section } from '@bunyan/document';

const rectangle = (id: string, width: number, depth: number): Section => ({
  id,
  name: id,
  shape: 'rectangle',
  dimensions: { width, depth },
  properties: { area: width * depth, Iy: (width * depth ** 3) / 12, Iz: (depth * width ** 3) / 12 },
});

const circle = (id: string, radius: number): Section => ({
  id,
  name: id,
  shape: 'circle',
  dimensions: { radius },
  properties: {
    area: Math.PI * radius ** 2,
    Iy: (Math.PI * radius ** 4) / 4,
    Iz: (Math.PI * radius ** 4) / 4,
  },
});

export const SECTION_LIBRARY: readonly Section[] = [
  {
    id: 'IPE300',
    name: 'IPE 300',
    standard: 'EN 10365',
    shape: 'i-beam',
    dimensions: { h: 300, b: 150, tw: 7.1, tf: 10.7, r: 15 },
    properties: { area: 5381, Iy: 83_560_000, Iz: 6_038_000 },
  },
  {
    id: 'HEA200',
    name: 'HE 200 A',
    standard: 'EN 10365',
    shape: 'i-beam',
    dimensions: { h: 190, b: 200, tw: 6.5, tf: 10, r: 18 },
    properties: { area: 5383, Iy: 36_920_000, Iz: 13_360_000 },
  },
  rectangle('RECT-300x600', 300, 600),
  circle('CIRC-300', 150),
];
