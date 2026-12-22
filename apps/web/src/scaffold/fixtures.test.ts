// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-107 — `?fixture=frame-house` boots the frame house (`tools/browser-check/frame-house.mjs`), on real OCCT.
 *
 * Revert-verify: dropping the `'frame-house'` entry from `FIXTURES` turns this red (the demo scene seeds
 * instead, failing on `unknown type "core.wall"`).
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CORE_COMMANDS, DocumentContext, createRegistries } from '@bunyan/document';
import { SECTION_LIBRARY, linearMemberType } from '@bunyan/types';
import { occtGateway } from '../../../../tests/harness/occtGateway';
import { LINEAR_MEMBER_TYPE_ID } from './seed';
import { seedFixture } from './fixtures';

describe('T-107 — seedFixture', () => {
  let occt: Awaited<ReturnType<typeof occtGateway>>;
  beforeAll(async () => {
    occt = await occtGateway();
  });
  afterAll(() => {
    occt.dispose();
  });

  it("'frame-house' seeds the frame house's four columns, four beams and three views, selecting column A1", async () => {
    const registries = createRegistries();
    registries.types.register(linearMemberType);
    for (const command of CORE_COMMANDS) registries.commands.register(command);
    for (const section of SECTION_LIBRARY) registries.sections.register(section);
    const doc = new DocumentContext({ registries, geometry: occt.geometry });

    const selected = await seedFixture(doc, 'frame-house');

    const members = Object.values(doc.scene.elements).filter(
      (e) => e.typeId === LINEAR_MEMBER_TYPE_ID,
    );
    expect(members.map((e) => e.name).sort()).toEqual([
      'Beam A1-A2',
      'Beam A1-B1',
      'Beam A2-B2',
      'Beam B1-B2',
      'Column A1',
      'Column A2',
      'Column B1',
      'Column B2',
    ]);
    expect(doc.scene.elements[selected]?.name).toBe('Column A1');
    expect(Object.values(doc.scene.views ?? {}).map((v) => v.name)).toEqual([
      'Level 00 Plan',
      'Level 01 Beam Plan',
      'Grid A (looking east)',
    ]);
  }, 180000);
});
