// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The schedule panel's result-to-table mapping (T-083) — pure, so it is asserted headlessly.
 *
 * ⚠ An absent `ScheduleCell.value` renders as an empty cell, never `0` (domain rule 15): an unmeasured or
 * unset value is not a quantity of zero, and a table is the artifact a builder counts from.
 */

import type { ElementId, ScheduleResult } from '@bunyan/document';

export interface ScheduleTableColumn {
  readonly key: string;
  /** The heading, with the column's unit when every row agreed on one: `width (mm)`. */
  readonly label: string;
  /** The unit the heading carries, or `''` — a cell whose own unit differs shows it beside the value. */
  readonly unit: string;
}

export interface ScheduleTableCell {
  /** `String(value)`, or `''` when the cell has no value. */
  readonly text: string;
  /** The cell's own unit, or `''` when it declares none. */
  readonly unit: string;
  /** The value could not be resolved (`ScheduleCell.unknown`); still rendered blank. */
  readonly unknown: boolean;
}

export interface ScheduleTableRow {
  readonly elementId: ElementId;
  readonly cells: readonly ScheduleTableCell[];
}

export interface ScheduleTable {
  readonly columns: readonly ScheduleTableColumn[];
  readonly rows: readonly ScheduleTableRow[];
  /** The row count shown under the table: `result.rows.length`. */
  readonly count: number;
}

const EMPTY: ScheduleTableCell = { text: '', unit: '', unknown: false };

/** One table row per `ScheduleRow`, one cell per column, looked up by the column's stable key. */
export function scheduleTable(result: ScheduleResult): ScheduleTable {
  const columns = result.columns.map((column) => ({
    key: column.key,
    label: column.unit === undefined ? column.heading : `${column.heading} (${column.unit})`,
    unit: column.unit ?? '',
  }));
  const rows = result.rows.map((row) => ({
    elementId: row.elementId,
    cells: result.columns.map((column): ScheduleTableCell => {
      const cell = row.cells.find((c) => c.columnKey === column.key);
      if (cell === undefined) return EMPTY;
      return {
        text: cell.value === undefined ? '' : String(cell.value),
        unit: cell.unit ?? '',
        unknown: cell.unknown === true,
      };
    }),
  }));
  return { columns, rows, count: result.rows.length };
}
