import type { LogRow, Role } from '../src/data/types.ts';

let nextId = 1;

/** A log line for a test. Times are on one Monday unless a full start is given. */
export function line(person: string, start: string, minutes: number, app: string, item: string, role: Role = 'Bookkeeper'): LogRow {
  return { id: nextId++, person, role, app, action: 'Do', item, start: start.length === 5 ? `2026-11-16T${start}` : start, minutes };
}
