// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The `?fixture=` boot seeds, each driven by a `tools/browser-check/` script. An unknown or absent name
 * seeds the demo scene. Each returns the element the app selects first.
 */

import type { DocumentContext, ElementId } from '@bunyan/document';
import {
  seedDemoScene,
  seedDimensionHouse,
  seedDoorWindowHouse,
  seedFrameHouse,
  seedPlanHouse,
  seedRoofHouse,
  seedRoomHouse,
  seedSlabHouse,
  seedStoreyHouse,
} from './seed';

const FIXTURES: Readonly<Record<string, (doc: DocumentContext) => Promise<ElementId>>> = {
  'plan-house': seedPlanHouse, // T-075
  'door-window-house': async (doc) => (await seedDoorWindowHouse(doc)).walls[0]!, // T-082/T-083
  'slab-house': async (doc) => (await seedSlabHouse(doc)).slab, // T-087/T-088
  'room-house': async (doc) => (await seedRoomHouse(doc)).walls[0]!, // T-092
  'dimension-house': async (doc) => (await seedDimensionHouse(doc)).walls[0]!, // T-097/T-098
  'frame-house': async (doc) => (await seedFrameHouse(doc)).columns.A1, // T-104/T-107
  'storey-house': async (doc) => (await seedStoreyHouse(doc)).groundWalls[0]!, // T-109/T-116
  'roof-house': async (doc) => (await seedRoofHouse(doc)).roof, // T-120/T-121
};

export function seedFixture(doc: DocumentContext, fixture: string | null): Promise<ElementId> {
  return fixture !== null && Object.hasOwn(FIXTURES, fixture)
    ? FIXTURES[fixture]!(doc)
    : seedDemoScene(doc);
}
