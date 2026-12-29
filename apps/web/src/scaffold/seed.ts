// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * SCAFFOLD demo scene — a first building to render, authored the only way anything is authored: through
 * `doc.execute` (D19). Every call here is a command an agent could issue verbatim through
 * `window.bunyan`.
 *
 * ⚠ AS OF ENTRY 70 THIS SEEDS THE REAL, SHIPPED `core.wall` (the D52 baseline), not the scaffold
 * `core.wall.v1` it used to. A baseline wall is authored by its `{start, end}` in the Level plane; its
 * length is DERIVED and its height comes from its base/top datums, with the `height` param as the
 * un-constrained fallback (`packages/types/src/wall.ts`). That change is what makes the P4.5 wall tool
 * expressible at all — "click a start point, click an end point" has nowhere to land on a `{length,
 * height}` wall.
 *
 * ⚠ It seeds TWO walls meeting at a corner, on purpose and not for decoration: one wall exercises
 * nothing about the interaction model, while a corner gives the snap index a real endpoint to find
 * (design §4.1), gives 0c's auto-miter something to resolve, and is the smallest scene in which
 * "snap the new wall to the end of that one" is a question with a right answer.
 */

import type { DocumentContext, ElementId } from '@bunyan/document';
import { SECTION_LIBRARY } from '@bunyan/types';

/** The demo wall style — three layers, so an element is visibly its PARTS (D30) and disciplines differ. */
export const DEMO_STYLE_ID = 'EXT-315';
/** The Type every wall the wall tool draws is created as. */
export const WALL_TYPE_ID = 'core.wall';
/** Storey height for the demo + for a tool-drawn wall (the D52 fallback, used when no top datum binds). */
export const DEFAULT_WALL_HEIGHT_MM = 2800;

/** The Type the opening tool hosts on a clicked face — the real `core.opening` (leaf + frame, ⓙ). */
export const OPENING_TYPE_ID = 'core.opening';
/** The Type every column and beam is created as (D32). */
export const LINEAR_MEMBER_TYPE_ID = 'core.linearMember';
/**
 * The opening the tool places before anyone edits it in the property panel: a standard single door.
 *
 * ⚠ These are the TOOL's defaults, not the Type's. `core.opening` declares `width`/`height` as
 * `required` with no default, precisely because there is no such thing as a default door in a
 * contract — the number belongs to whoever is authoring. A pointing tool has to choose one to have
 * anything to place, and choosing it here keeps that choice out of the frozen schema.
 */
export const DEFAULT_OPENING_WIDTH_MM = 900;
export const DEFAULT_OPENING_HEIGHT_MM = 2100;

/** Seed a few materials, a composite wall style, and two walls meeting at a corner. Returns the first. */
export async function seedDemoScene(doc: DocumentContext): Promise<ElementId> {
  await seedWallStyle(doc);

  const first = await doc.execute('core.createElement', {
    typeId: WALL_TYPE_ID,
    styleId: DEMO_STYLE_ID,
    name: 'Wall 1',
    params: { start: [0, 0], end: [4000, 0], height: DEFAULT_WALL_HEIGHT_MM },
  });

  // The corner partner. Its start IS wall 1's end — the coincident endpoint the snap index must find.
  await doc.execute('core.createElement', {
    typeId: WALL_TYPE_ID,
    styleId: DEMO_STYLE_ID,
    name: 'Wall 2',
    params: { start: [4000, 0], end: [4000, 3000], height: DEFAULT_WALL_HEIGHT_MM },
  });

  return first.changes[0]!.id;
}

/** The demo's three materials and its layered wall style, `DEMO_STYLE_ID`. */
async function seedWallStyle(doc: DocumentContext): Promise<void> {
  await doc.execute('core.createMaterial', {
    id: 'blockwork',
    name: 'Blockwork',
    category: 'masonry',
    density: 1400,
  });
  await doc.execute('core.createMaterial', {
    id: 'eps-80',
    name: 'EPS insulation',
    category: 'insulation',
    density: 30,
  });
  await doc.execute('core.createMaterial', {
    id: 'plaster-15',
    name: 'Gypsum plaster',
    category: 'finish',
    density: 1200,
  });

  await doc.execute('core.createStyle', {
    id: DEMO_STYLE_ID,
    name: 'External wall 315mm',
    typeId: WALL_TYPE_ID,
    layers: [
      { name: 'structure', materialId: 'blockwork', thickness: 200, discipline: 'structural' },
      { name: 'insulation', materialId: 'eps-80', thickness: 80, discipline: 'architectural' },
      { name: 'finish', materialId: 'plaster-15', thickness: 15, discipline: 'architectural' },
    ],
  });
}

/** What `seedDoorWindowHouse` authored, by id. */
export interface DoorWindowHouse {
  readonly walls: readonly ElementId[];
  readonly doors: readonly ElementId[];
  readonly windows: readonly ElementId[];
  readonly doorScheduleId: string;
  readonly windowScheduleId: string;
}

/**
 * A 10 x 8 m house with two doors (D1, D2), four windows (W1-W4) and a door and a window schedule
 * (T-082). A window is a `core.opening` reclassified `IfcWindow`, each table filtered by `ifcClass`
 * (`P5_step6B_schedules_design.md` §11.2 option (a), §11.3 `two-tables`).
 */
export async function seedDoorWindowHouse(doc: DocumentContext): Promise<DoorWindowHouse> {
  await seedWallStyle(doc);

  const corners: readonly (readonly [number, number])[] = [
    [0, 0],
    [10000, 0],
    [10000, 8000],
    [0, 8000],
  ];
  const walls: ElementId[] = [];
  for (const [i, start] of corners.entries()) {
    const edit = await doc.execute('core.createElement', {
      typeId: WALL_TYPE_ID,
      styleId: DEMO_STYLE_ID,
      name: `Wall ${i + 1}`,
      params: { start, end: corners[(i + 1) % 4]!, height: DEFAULT_WALL_HEIGHT_MM },
    });
    walls.push(edit.changes[0]!.id);
  }

  const place = async (wall: number, mark: string, params: Record<string, number>) => {
    const hostId = walls[wall]!;
    const hostRef = doc.partsOf(hostId)![0]!.refs.find((r) => r.includes('/face/lateral.1#'))!;
    const edit = await doc.execute('core.createElement', {
      typeId: OPENING_TYPE_ID,
      name: mark,
      mark,
      hostId,
      hostRef,
      params,
    });
    return edit.changes[0]!.id;
  };
  const door = { width: DEFAULT_OPENING_WIDTH_MM, height: DEFAULT_OPENING_HEIGHT_MM };
  const glazed = { width: 1200, height: 1200, offsetV: 300 };

  const doors = [
    await place(0, 'D1', { ...door, offsetU: 5000 }),
    await place(2, 'D2', { ...door, offsetU: 5000 }),
  ];
  const windows: ElementId[] = [];
  for (const [i, [wall, offsetU]] of (
    [
      [0, 2000],
      [1, 4000],
      [2, 2000],
      [3, 4000],
    ] as const
  ).entries()) {
    const id = await place(wall, `W${i + 1}`, { ...glazed, offsetU });
    // `core.opening` is born `IfcDoor`; this is the only command that makes it a window (§11.1).
    await doc.execute('core.setClassification', { elementId: id, ifcClass: 'IfcWindow' });
    windows.push(id);
  }

  const columns = [
    { source: 'field', key: 'mark' },
    { source: 'param', key: 'width' },
    { source: 'param', key: 'height' },
    { source: 'count' },
  ];
  const schedule = async (name: string, ifcClass: string) =>
    (await doc.execute('core.createSchedule', { name, filter: { ifcClass }, columns })).changes[0]!
      .id;

  return {
    walls,
    doors,
    windows,
    doorScheduleId: await schedule('Door schedule', 'IfcDoor'),
    windowScheduleId: await schedule('Window schedule', 'IfcWindow'),
  };
}

/**
 * The plan-view fixture house (T-075, design §5's fixture): the demo's layered walls, a door through
 * Wall 1, a curtain wall, a Level and a plan cut at 1200 mm. Booted by `?fixture=plan-house`.
 */
export async function seedPlanHouse(doc: DocumentContext): Promise<ElementId> {
  const first = await seedDemoScene(doc);

  // `lateral.1` of the structure part is the face a door through the whole wall hosts on
  // (`tests/host-deep-copy.test.ts`); a plausible wrong face leaves the wall uncut.
  const hostRef = doc.partsOf(first)![0]!.refs.find((r) => r.includes('/face/lateral.1#'))!;
  await doc.execute('core.createElement', {
    typeId: OPENING_TYPE_ID,
    name: 'Door 1',
    hostId: first,
    hostRef,
    params: { width: DEFAULT_OPENING_WIDTH_MM, height: DEFAULT_OPENING_HEIGHT_MM, offsetU: 1000 },
  });

  await doc.execute('core.createMaterial', {
    id: 'glass',
    name: 'Glass',
    category: 'other',
    density: 2500,
  });
  await doc.execute('core.createMaterial', {
    id: 'alu',
    name: 'Aluminium',
    category: 'other',
    density: 2700,
  });
  await doc.execute('core.createElement', {
    typeId: 'core.curtainwall',
    name: 'Curtain wall 1',
    params: {
      origin: [500, 3000],
      width: 3000,
      height: DEFAULT_WALL_HEIGHT_MM,
      rows: 2,
      cols: 3,
      panelMaterialId: 'glass',
      mullionMaterialId: 'alu',
    },
  });

  await doc.execute('core.createContainer', {
    id: 'L00',
    kind: 'level',
    name: 'Level 00',
    elevation: 0,
  });
  await doc.execute('core.createView', {
    kind: 'plan',
    name: 'Level 00 Plan',
    scale: 100,
    levelId: 'L00',
    cutHeight: 1200,
  });
  return first;
}

/** What `seedSlabHouse` authored, by id. */
export interface SlabHouse {
  readonly slab: ElementId;
  readonly opening: ElementId;
  readonly walls: readonly ElementId[];
  readonly floorPlanId: string;
  readonly slabPlanId: string;
  readonly elevationId: string;
}

/**
 * The slab fixture house (T-087, `P5_step3_slab_design.md` §6 A): a `SLAB-280` slab on a 10 x 8 m outline
 * at (10000, 10000), four walls round it, a stair void, and three views. The floor plan cuts at 1200 and
 * draws no slab (§0 M1); the slab plan cuts at -140, inside the slab hanging below L00 (§2a); the
 * elevation's origin lies inside the house (T-076).
 */
export async function seedSlabHouse(doc: DocumentContext): Promise<SlabHouse> {
  await seedWallStyle(doc);
  await doc.execute('core.createMaterial', {
    id: 'concrete',
    name: 'Reinforced concrete',
    category: 'concrete',
    density: 2400,
  });
  await doc.execute('core.createMaterial', {
    id: 'tile',
    name: 'Floor tile',
    category: 'finish',
    density: 2300,
  });
  await doc.execute('core.createStyle', {
    id: 'SLAB-280',
    name: 'Floor slab 280mm',
    typeId: 'core.slab',
    layers: [
      { name: 'structure', materialId: 'concrete', thickness: 250, discipline: 'structural' },
      { name: 'finish.floor', materialId: 'tile', thickness: 30, discipline: 'architectural' },
    ],
  });
  await doc.execute('core.createContainer', {
    id: 'L00',
    kind: 'level',
    name: 'Level 00',
    elevation: 0,
  });

  const corners: readonly (readonly [number, number])[] = [
    [10000, 10000],
    [20000, 10000],
    [20000, 18000],
    [10000, 18000],
  ];
  const slab = (
    await doc.execute('core.createElement', {
      typeId: 'core.slab',
      styleId: 'SLAB-280',
      containerId: 'L00',
      name: 'Slab 1',
      params: { boundary: corners },
    })
  ).changes[0]!.id;

  const walls: ElementId[] = [];
  for (const [i, start] of corners.entries()) {
    const edit = await doc.execute('core.createElement', {
      typeId: WALL_TYPE_ID,
      styleId: DEMO_STYLE_ID,
      containerId: 'L00',
      name: `Wall ${i + 1}`,
      params: { start, end: corners[(i + 1) % 4]!, height: DEFAULT_WALL_HEIGHT_MM },
    });
    walls.push(edit.changes[0]!.id);
  }

  // §3a/§4a: hosted on the top layer's top face, held at a world plan position.
  const top = doc.partsOf(slab)!.at(-1)!;
  const opening = (
    await doc.execute('core.createElement', {
      typeId: 'core.slabOpening',
      name: 'Stair void',
      hostId: slab,
      hostRef: top.refs.find((r) => r.includes(`${top.nodeId}/face/cap-end`))!,
      containerId: 'L00',
      params: { width: 1000, depth: 2600, anchor: 'fixed', at: [17000, 14500] },
    })
  ).changes[0]!.id;

  const view = async (params: Record<string, unknown>): Promise<string> =>
    (await doc.execute('core.createView', { scale: 100, ...params })).changes[0]!.id;
  return {
    slab,
    opening,
    walls,
    floorPlanId: await view({
      kind: 'plan',
      name: 'Level 00 Plan',
      levelId: 'L00',
      cutHeight: 1200,
    }),
    slabPlanId: await view({
      kind: 'plan',
      name: 'Level 00 Slab Plan',
      levelId: 'L00',
      cutHeight: -140,
    }),
    elevationId: await view({
      kind: 'elevation',
      name: 'Section A (looking east)',
      direction: [1, 0, 0],
      origin: [15000, 14000, 1200],
    }),
  };
}

/** What `seedFrameHouse` authored, by id. */
export interface FrameHouse {
  /** The four columns, keyed by grid intersection. */
  readonly columns: Readonly<Record<'A1' | 'A2' | 'B1' | 'B2', ElementId>>;
  /** The four L01 beams, keyed by the two intersections they span. */
  readonly beams: Readonly<Record<'A1-B1' | 'A2-B2' | 'A1-A2' | 'B1-B2', ElementId>>;
  readonly floorPlanId: string;
  readonly beamPlanId: string;
  readonly elevationId: string;
}

/**
 * The frame fixture house (T-104, `P5_step3_linear_member_design.md` §7 A): grids A, B (along y, at
 * x = 10000, 16000) and 1, 2 (along x, at y = 10000, 15000), an HEA200 column on each intersection from
 * L00 to L01, and four IPE300 beams on L01 between them, each end bound to its intersection (T-106). The floor plan cuts
 * at 1200 and draws the columns only (§0 M3, M6); the beam plan cuts at L01 - 100, inside the beam depth
 * (§0 M7); the elevation's origin lies on grid A, so the frame on A is cut (§0 M8).
 */
export async function seedFrameHouse(doc: DocumentContext): Promise<FrameHouse> {
  await doc.execute('core.createMaterial', {
    id: 'steel',
    name: 'Structural steel S355',
    category: 'steel',
    density: 7850,
  });
  // Copied from the shipped library (§4 catalogue c), so the file carries every section it uses.
  for (const sectionId of ['HEA200', 'IPE300']) {
    const section = SECTION_LIBRARY.find((s) => s.id === sectionId)!;
    await doc.execute('core.createSection', { ...section });
    await doc.execute('core.createStyle', {
      id: sectionId,
      name: section.name,
      typeId: LINEAR_MEMBER_TYPE_ID,
      sectionId,
      params: { materialId: 'steel' },
    });
  }
  for (const [id, elevation] of [
    ['L00', 0],
    ['L01', 3000],
  ] as const) {
    await doc.execute('core.createContainer', {
      id,
      kind: 'level',
      name: `Level ${id.slice(1)}`,
      elevation,
    });
  }
  const grids = { A: 10000, B: 16000, '1': 10000, '2': 15000 } as const;
  for (const [id, axis] of [
    ['A', 'y'],
    ['B', 'y'],
    ['1', 'x'],
    ['2', 'x'],
  ] as const) {
    await doc.execute('core.createGrid', { id, name: id, axis, offset: grids[id] });
  }

  const point = (at: string): [number, number] => [
    grids[at[0] as 'A' | 'B'],
    grids[at[1] as '1' | '2'],
  ];
  const create = async (args: Record<string, unknown>): Promise<ElementId> =>
    (await doc.execute('core.createElement', { typeId: LINEAR_MEMBER_TYPE_ID, ...args }))
      .changes[0]!.id;
  const column = (at: string): Promise<ElementId> =>
    create({
      styleId: 'HEA200',
      name: `Column ${at}`,
      containerId: 'L00',
      baseLevel: 'L00',
      topLevel: 'L01',
      gridRefs: [at[0], at[1]],
      params: { role: 'column', at: point(at) },
    });
  const beam = (span: string): Promise<ElementId> => {
    const [from, to] = span.split('-') as [string, string];
    return create({
      styleId: 'IPE300',
      name: `Beam ${span}`,
      containerId: 'L01',
      ifcClass: 'IfcBeam',
      startGridRefs: [from[0], from[1]],
      endGridRefs: [to[0], to[1]],
      params: { role: 'beam', start: point(from), end: point(to) },
    });
  };

  const columns = {
    A1: await column('A1'),
    A2: await column('A2'),
    B1: await column('B1'),
    B2: await column('B2'),
  };
  const beams = {
    'A1-B1': await beam('A1-B1'),
    'A2-B2': await beam('A2-B2'),
    'A1-A2': await beam('A1-A2'),
    'B1-B2': await beam('B1-B2'),
  };

  const view = async (params: Record<string, unknown>): Promise<string> =>
    (await doc.execute('core.createView', { scale: 100, ...params })).changes[0]!.id;
  return {
    columns,
    beams,
    floorPlanId: await view({
      kind: 'plan',
      name: 'Level 00 Plan',
      levelId: 'L00',
      cutHeight: 1200,
    }),
    beamPlanId: await view({
      kind: 'plan',
      name: 'Level 01 Beam Plan',
      levelId: 'L01',
      cutHeight: -100,
    }),
    elevationId: await view({
      kind: 'elevation',
      name: 'Grid A (looking east)',
      direction: [1, 0, 0],
      origin: [grids.A, 12500, 1500],
    }),
  };
}

/** What `seedStoreyHouse` authored, by id. */
export interface StoreyHouse {
  /** The four L00 walls (L00 to L01), counter-clockwise from the south wall. */
  readonly groundWalls: readonly ElementId[];
  /** The four L01 walls (L01 to L02), in the same order. */
  readonly upperWalls: readonly ElementId[];
  /** The door on the L00 south wall. */
  readonly groundDoor: ElementId;
  /** The door on the L01 north wall and the window on the L01 east wall. */
  readonly upperOpenings: readonly [ElementId, ElementId];
  readonly slab: ElementId;
  readonly stairVoid: ElementId;
  readonly groundPlanId: string;
  readonly upperPlanId: string;
  readonly slabPlanId: string;
  readonly elevationId: string;
}

/**
 * The two-storey fixture house (T-109): a 10 x 8 m shell of `EXT-315` walls on L00 spanning L00 to L01
 * and on L01 spanning L01 to L02, so every wall height is derived from its Levels (D52) and none carries
 * a `height` param; a door on L00, a door and a window on L01, a `SLAB-280` slab on L01 with a stair void,
 * a plan per level at 1200, a slab plan at L01 - 140 (`P5_step3_slab_design.md` §2a), and an elevation
 * whose origin lies inside the house, clear of the void.
 */
export async function seedStoreyHouse(doc: DocumentContext): Promise<StoreyHouse> {
  await seedWallStyle(doc);
  await doc.execute('core.createMaterial', {
    id: 'concrete',
    name: 'Reinforced concrete',
    category: 'concrete',
    density: 2400,
  });
  await doc.execute('core.createMaterial', {
    id: 'tile',
    name: 'Floor tile',
    category: 'finish',
    density: 2300,
  });
  await doc.execute('core.createStyle', {
    id: 'SLAB-280',
    name: 'Floor slab 280mm',
    typeId: 'core.slab',
    layers: [
      { name: 'structure', materialId: 'concrete', thickness: 250, discipline: 'structural' },
      { name: 'finish.floor', materialId: 'tile', thickness: 30, discipline: 'architectural' },
    ],
  });
  for (const [id, elevation] of [
    ['L00', 0],
    ['L01', 3000],
    ['L02', 6000],
  ] as const) {
    await doc.execute('core.createContainer', {
      id,
      kind: 'level',
      name: `Level ${id.slice(1)}`,
      elevation,
    });
  }

  const corners: readonly (readonly [number, number])[] = [
    [0, 0],
    [10000, 0],
    [10000, 8000],
    [0, 8000],
  ];
  const storey = async (level: string, top: string): Promise<ElementId[]> => {
    const walls: ElementId[] = [];
    for (const [i, start] of corners.entries()) {
      const edit = await doc.execute('core.createElement', {
        typeId: WALL_TYPE_ID,
        styleId: DEMO_STYLE_ID,
        containerId: level,
        baseLevel: level,
        topLevel: top,
        name: `${level} Wall ${i + 1}`,
        params: { start, end: corners[(i + 1) % 4]! },
      });
      walls.push(edit.changes[0]!.id);
    }
    return walls;
  };
  const groundWalls = await storey('L00', 'L01');
  const upperWalls = await storey('L01', 'L02');

  // `sillHeight` holds each sill above its own Level when L01 moves (T-115); the window's 1100..2300 keeps
  // the 1200 cut inside it.
  const place = async (
    hostId: ElementId,
    level: string,
    mark: string,
    params: Record<string, number>,
  ) =>
    (
      await doc.execute('core.createElement', {
        typeId: OPENING_TYPE_ID,
        name: mark,
        mark,
        hostId,
        hostRef: doc.partsOf(hostId)![0]!.refs.find((r) => r.includes('/face/lateral.1#'))!,
        containerId: level,
        params,
      })
    ).changes[0]!.id;
  const door = {
    width: DEFAULT_OPENING_WIDTH_MM,
    height: DEFAULT_OPENING_HEIGHT_MM,
    offsetU: 2000,
    sillHeight: 0,
  };
  const groundDoor = await place(groundWalls[0]!, 'L00', 'D1', door);
  const upperDoor = await place(upperWalls[2]!, 'L01', 'D2', door);
  const window = await place(upperWalls[1]!, 'L01', 'W1', {
    width: 1200,
    height: 1200,
    sillHeight: 1100,
    offsetU: 4000,
  });
  await doc.execute('core.setClassification', { elementId: window, ifcClass: 'IfcWindow' });

  const slab = (
    await doc.execute('core.createElement', {
      typeId: 'core.slab',
      styleId: 'SLAB-280',
      containerId: 'L01',
      name: 'Slab L01',
      params: { boundary: corners },
    })
  ).changes[0]!.id;
  const top = doc.partsOf(slab)!.at(-1)!;
  const stairVoid = (
    await doc.execute('core.createElement', {
      typeId: 'core.slabOpening',
      name: 'Stair void',
      hostId: slab,
      hostRef: top.refs.find((r) => r.includes(`${top.nodeId}/face/cap-end`))!,
      containerId: 'L01',
      params: { width: 1000, depth: 2600, anchor: 'fixed', at: [7000, 4000] },
    })
  ).changes[0]!.id;

  const view = async (params: Record<string, unknown>): Promise<string> =>
    (await doc.execute('core.createView', { scale: 100, ...params })).changes[0]!.id;
  return {
    groundWalls,
    upperWalls,
    groundDoor,
    upperOpenings: [upperDoor, window],
    slab,
    stairVoid,
    groundPlanId: await view({
      kind: 'plan',
      name: 'Level 00 Plan',
      levelId: 'L00',
      cutHeight: 1200,
    }),
    upperPlanId: await view({
      kind: 'plan',
      name: 'Level 01 Plan',
      levelId: 'L01',
      cutHeight: 1200,
    }),
    slabPlanId: await view({
      kind: 'plan',
      name: 'Level 01 Slab Plan',
      levelId: 'L01',
      cutHeight: -140,
    }),
    elevationId: await view({
      kind: 'elevation',
      name: 'Section A (looking east)',
      direction: [1, 0, 0],
      origin: [5000, 4000, 1500],
    }),
  };
}

/** What `seedRoomHouse` authored, by id. */
export interface RoomHouse {
  /** The four outer walls, counter-clockwise from the south wall. */
  readonly walls: readonly ElementId[];
  readonly partition: ElementId;
  readonly door: ElementId;
  /** The Spaces west and east of the partition. */
  readonly spaces: readonly [string, string];
  /** The stored `Level 00 Plan` (T-092). */
  readonly planId: string;
}

/**
 * The two-room fixture house (T-091, `P5_step1_room_bounding_design.md` §7): a 10 x 8 m shell of
 * `EXT-315` walls on L00, a 100 mm partition at x = 4000 whose ends land mid-span on the south and north
 * walls (the D69 T-junction), a door in the partition, L01 above, a named Space either side and a plan
 * cut at 1200 mm. Booted by `?fixture=room-house` (T-092).
 */
export async function seedRoomHouse(doc: DocumentContext): Promise<RoomHouse> {
  await seedWallStyle(doc);
  await doc.execute('core.createStyle', {
    id: 'INT-100',
    name: 'Partition 100mm',
    typeId: WALL_TYPE_ID,
    layers: [
      { name: 'structure', materialId: 'blockwork', thickness: 100, discipline: 'structural' },
    ],
  });
  for (const [id, elevation] of [
    ['L00', 0],
    ['L01', DEFAULT_WALL_HEIGHT_MM],
  ] as const) {
    await doc.execute('core.createContainer', {
      id,
      kind: 'level',
      name: `Level ${id.slice(1)}`,
      elevation,
    });
  }

  const corners: readonly (readonly [number, number])[] = [
    [0, 0],
    [10000, 0],
    [10000, 8000],
    [0, 8000],
  ];
  const wall = async (name: string, styleId: string, params: Record<string, unknown>) =>
    (
      await doc.execute('core.createElement', {
        typeId: WALL_TYPE_ID,
        styleId,
        containerId: 'L00',
        name,
        params: { ...params, height: DEFAULT_WALL_HEIGHT_MM },
      })
    ).changes[0]!.id;
  const walls: ElementId[] = [];
  for (const [i, start] of corners.entries()) {
    walls.push(await wall(`Wall ${i + 1}`, DEMO_STYLE_ID, { start, end: corners[(i + 1) % 4]! }));
  }
  const partition = await wall('Partition', 'INT-100', { start: [4000, 0], end: [4000, 8000] });

  const door = (
    await doc.execute('core.createElement', {
      typeId: OPENING_TYPE_ID,
      name: 'Door 1',
      mark: 'D1',
      hostId: partition,
      hostRef: doc.partsOf(partition)![0]!.refs.find((r) => r.includes('/face/lateral.1#'))!,
      containerId: 'L00',
      params: { width: DEFAULT_OPENING_WIDTH_MM, height: DEFAULT_OPENING_HEIGHT_MM, offsetU: 3000 },
    })
  ).changes[0]!.id;

  const space = async (id: string, name: string, number: string, location: [number, number]) => {
    await doc.execute('core.createContainer', {
      id,
      kind: 'space',
      name,
      number,
      parentId: 'L00',
      location,
    });
    return id;
  };
  const spaces = [
    await space('S01', 'Living', '001', [2000, 4000]),
    await space('S02', 'Bedroom', '002', [7000, 4000]),
  ] as const;
  const planId = (
    await doc.execute('core.createView', {
      kind: 'plan',
      name: 'Level 00 Plan',
      scale: 100,
      levelId: 'L00',
      cutHeight: 1200,
    })
  ).changes[0]!.id;
  return { walls, partition, door, spaces, planId };
}

/** What `seedDimensionHouse` authored, by id. */
export interface DimensionHouse extends RoomHouse {
  /** The Living room's width, in `scene.annotations`. */
  readonly dimensionId: string;
}

/**
 * `seedRoomHouse` plus one linear Dimension on its 'Level 00 Plan' (T-097, D58 row Ⓐ): the Living room's
 * width, from the west wall's inner finish face (`lateral.3`, x = 147.5) to the partition's west face
 * (`lateral.3`, x = 3950). It stores the two face tokens, never the 3802.5 they measure.
 */
export async function seedDimensionHouse(doc: DocumentContext): Promise<DimensionHouse> {
  const house = await seedRoomHouse(doc);
  const face = (elementId: ElementId, part: string) => ({
    kind: 'ref' as const,
    elementId,
    token: doc
      .partsOf(elementId)!
      .find((p) => p.name === part)!
      .refs.find((r) => r.includes('/face/lateral.3#'))!,
  });
  const dimensionId = (
    await doc.execute('core.createDimension', {
      dimensionKind: 'linear',
      viewId: house.planId,
      anchors: [face(house.walls[3]!, 'finish'), face(house.partition, 'structure')],
    })
  ).changes[0]!.id;
  return { ...house, dimensionId };
}

/** What `seedRoofHouse` authored, by id. */
export interface RoofHouse extends StoreyHouse {
  readonly roof: ElementId;
  readonly roofPlanId: string;
}

/**
 * The roof fixture house (T-120, `P5_step3_roof_design.md` §4 a, §5): `seedStoreyHouse` plus a flat
 * `ROOF-280` `core.roof` on L02 over the walls' outline, its underside at L02 where the L01 walls' tops
 * meet it (§3 b), and a fifth view, `Roof Plan`, cutting mid-roof at L02 + 140.
 */
export async function seedRoofHouse(doc: DocumentContext): Promise<RoofHouse> {
  const house = await seedStoreyHouse(doc);
  await doc.execute('core.createStyle', {
    id: 'ROOF-280',
    name: 'Flat roof 280mm',
    typeId: 'core.roof',
    layers: [
      { name: 'structure', materialId: 'concrete', thickness: 250, discipline: 'structural' },
      { name: 'finish.floor', materialId: 'tile', thickness: 30, discipline: 'architectural' },
    ],
  });
  const roof = (
    await doc.execute('core.createElement', {
      typeId: 'core.roof',
      styleId: 'ROOF-280',
      containerId: 'L02',
      name: 'Roof',
      params: {
        boundary: [
          [0, 0],
          [10000, 0],
          [10000, 8000],
          [0, 8000],
        ],
      },
    })
  ).changes[0]!.id;
  const roofPlanId = (
    await doc.execute('core.createView', {
      kind: 'plan',
      name: 'Roof Plan',
      scale: 100,
      levelId: 'L02',
      cutHeight: 140,
    })
  ).changes[0]!.id;
  return { ...house, roof, roofPlanId };
}
