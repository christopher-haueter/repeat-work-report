const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Log times have no zone. Reading them all as UTC keeps results the same on every computer. */
export function startMinute(start: string): number {
  return Date.parse(`${start}:00Z`) / 60_000;
}

export function dayName(start: string): string {
  return DAYS[new Date(`${start}:00Z`).getUTCDay()] ?? '';
}

export function clock(start: string): string {
  return start.slice(11, 16);
}
