// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-092 — the rooms panel's Space-to-line mapping. A line's number and name are the Space's, its area is
 * `roomMetrics` in m² to two decimals, and a room that is not enclosed reads `not enclosed`, never 0 (D45).
 */

import { describe, expect, it } from 'vitest';
import type { RoomMetrics, SpatialContainer } from '@bunyan/document';
import { roomLine } from './roomList';

const space = (id: string, name: string, number?: string): SpatialContainer => ({
  id,
  kind: 'space',
  name,
  parentId: 'L00',
  ...(number === undefined ? {} : { number }),
});

const enclosed = (area: number): RoomMetrics => ({
  enclosed: true,
  area,
  perimeter: 0,
  boundary: [],
});

describe('roomLine — one line per Space, its area as roomMetrics measured it', () => {
  it("carries the Space's id, number and name", () => {
    const line = roomLine(space('S01', 'Living', '001'), enclosed(29298262.5));
    expect(line).toMatchObject({ spaceId: 'S01', number: '001', name: 'Living' });
    expect(roomLine(space('S03', 'Hall'), enclosed(1)).number).toBe('');
  });

  it('renders an enclosed area in m² to two decimals', () => {
    expect(roomLine(space('S01', 'Living', '001'), enclosed(29298262.5)).area).toBe('29.30 m²');
    expect(roomLine(space('S02', 'Bedroom', '002'), enclosed(44708262.5)).area).toBe('44.71 m²');
  });

  it("renders a room that is not enclosed as 'not enclosed', never 0", () => {
    const line = roomLine(space('S01', 'Living', '001'), { enclosed: false });
    expect(line.area).toBe('not enclosed');
    expect(line.enclosed).toBe(false);
  });
});
