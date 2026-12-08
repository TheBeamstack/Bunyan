// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The schedule panel (T-083): one table per stored schedule, titled by the schedule's NAME — never by an
 * opening type's label, which a window still inherits as `Door` (`packages/types/src/opening.ts`). It
 * holds no rows of its own; `App` re-evaluates every schedule on every committed edit (design §3).
 */

import type { ScheduleResult } from '@bunyan/document';
import { scheduleTable } from '../view/scheduleTable';

/** One stored schedule's evaluation: its result, or the error evaluating it threw. */
export interface ScheduleEntry {
  readonly id: string;
  readonly name: string;
  readonly result: ScheduleResult | null;
  readonly error: string | null;
}

export function SchedulePanel({ schedules }: { readonly schedules: readonly ScheduleEntry[] }) {
  if (schedules.length === 0) return null;
  return (
    <section className="panel-section schedule-panel">
      {schedules.map((entry) => (
        <ScheduleTableView key={entry.id} entry={entry} />
      ))}
    </section>
  );
}

function ScheduleTableView({ entry }: { readonly entry: ScheduleEntry }) {
  const table = entry.result === null ? null : scheduleTable(entry.result);
  return (
    <div className="schedule" data-schedule-id={entry.id}>
      <h2>{entry.name}</h2>
      {entry.error !== null && <p className="hint plan-error">{entry.error}</p>}
      {table !== null && (
        <>
          <table className="schedule-table">
            <thead>
              <tr>
                {table.columns.map((column) => (
                  <th key={column.key} scope="col">
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row) => (
                <tr key={row.elementId} data-element-id={row.elementId}>
                  {row.cells.map((cell, i) => {
                    const column = table.columns[i]!;
                    const ownUnit =
                      cell.text !== '' && cell.unit !== '' && cell.unit !== column.unit;
                    return (
                      <td key={column.key} data-unknown={cell.unknown || undefined}>
                        {ownUnit ? `${cell.text} ${cell.unit}` : cell.text}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="hint schedule-count">
            {table.count} row{table.count === 1 ? '' : 's'}
          </p>
        </>
      )}
    </div>
  );
}
