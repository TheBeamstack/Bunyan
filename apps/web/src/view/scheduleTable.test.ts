// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * T-083 — the schedule panel's result-to-table mapping. Every rendered cell must BE the `ScheduleCell` it
 * came from, and an absent value must render empty: a blank read as `0` is an under-count (rule 15).
 */

import { describe, expect, it } from 'vitest';
import type { ScheduleCell, ScheduleResult, ScheduleRow } from '@bunyan/document';
import { scheduleTable } from './scheduleTable';

const row = (elementId: string, cells: ScheduleCell[]): ScheduleRow => ({
  elementId,
  rootId: elementId,
  derived: false,
  cells,
});

const result: ScheduleResult = {
  scheduleId: 's1',
  columns: [
    { key: 'field:mark', heading: 'mark' },
    { key: 'param:width', heading: 'width', unit: 'mm' },
    { key: 'quantity:mass', heading: 'mass', unit: 'kg' },
    { key: 'count', heading: 'count' },
  ],
  rows: [
    row('d1', [
      { columnKey: 'field:mark', value: 'D1' },
      { columnKey: 'param:width', value: 900.5, unit: 'mm' },
      { columnKey: 'quantity:mass', value: 0.1 + 0.2, unit: 'kg' },
      { columnKey: 'count', value: 3 },
    ]),
    row('d2', [
      { columnKey: 'field:mark' },
      { columnKey: 'param:width', value: 0, unit: 'mm' },
      { columnKey: 'quantity:mass', unit: 'kg', unknown: true },
      { columnKey: 'count', value: 3 },
    ]),
    row('d3', [
      { columnKey: 'field:mark', value: 'D3' },
      { columnKey: 'param:width', unit: 'mm' },
      { columnKey: 'quantity:mass', unit: 'kg' },
      { columnKey: 'count', value: 3 },
    ]),
  ],
  totals: new Map(),
  unmeasured: [],
  basis: 'exact',
};

describe('scheduleTable — every rendered cell equals the ScheduleCell it came from', () => {
  const table = scheduleTable(result);

  it('heads each column with its heading and, when declared, its unit', () => {
    expect(table.columns.map((c) => c.label)).toEqual(['mark', 'width (mm)', 'mass (kg)', 'count']);
    expect(table.columns.map((c) => c.key)).toEqual(result.columns.map((c) => c.key));
  });

  it('renders each cell as its value and unit, and an absent value as empty, never 0', () => {
    expect(table.rows).toHaveLength(result.rows.length);
    table.rows.forEach((rendered, r) => {
      const source = result.rows[r]!;
      expect(rendered.elementId).toBe(source.elementId);
      rendered.cells.forEach((cell, c) => {
        const from = source.cells.find((s) => s.columnKey === result.columns[c]!.key)!;
        expect(cell.text).toBe(from.value === undefined ? '' : String(from.value));
        expect(cell.unit).toBe(from.unit ?? '');
        expect(cell.unknown).toBe(from.unknown === true);
      });
    });
    // The absent cells, named: an unset mark, an unknown mass, an unset width and a no-parts mass.
    expect(table.rows[1]!.cells[0]!.text).toBe('');
    expect(table.rows[1]!.cells[2]!.text).toBe('');
    expect(table.rows[2]!.cells[1]!.text).toBe('');
    expect(table.rows[2]!.cells[2]!.text).toBe('');
    // A real zero stays a zero.
    expect(table.rows[1]!.cells[1]!.text).toBe('0');
  });

  it('shows the row count as result.rows.length', () => {
    expect(table.count).toBe(result.rows.length);
    expect(scheduleTable({ ...result, rows: [] }).count).toBe(0);
  });
});
