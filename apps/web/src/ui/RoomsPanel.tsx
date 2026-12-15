// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The rooms panel (T-092): one line per Space in scene order — number, name, measured area. It holds no
 * areas of its own; `App` re-measures every Space through `roomMetrics` on every committed edit (design §1).
 */

import type { RoomLine } from '../view/roomList';

/** One Space's measurement: its line, or the error measuring it threw. */
export interface RoomEntry {
  readonly spaceId: string;
  readonly name: string;
  readonly line: RoomLine | null;
  readonly error: string | null;
}

export function RoomsPanel({ rooms }: { readonly rooms: readonly RoomEntry[] }) {
  if (rooms.length === 0) return null;
  return (
    <section className="panel-section rooms-panel">
      <h2>Rooms</h2>
      <ul className="room-list">
        {rooms.map((entry) => (
          <li key={entry.spaceId} data-space-id={entry.spaceId}>
            {entry.line !== null ? (
              <>
                <span className="room-number">{entry.line.number}</span>{' '}
                <span className="room-name">{entry.line.name}</span>{' '}
                <span className="room-area" data-enclosed={entry.line.enclosed}>
                  {entry.line.area}
                </span>
              </>
            ) : (
              <>
                <span className="room-name">{entry.name}</span>{' '}
                <span className="hint plan-error">{entry.error}</span>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
