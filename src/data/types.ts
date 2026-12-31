export const ROLES = [
  'Bookkeeper',
  'Office manager',
  'Operations coordinator',
  'Sales rep',
  'Support agent',
  'Team lead',
] as const;

export type Role = (typeof ROLES)[number];

/** One line of the activity log: one person doing one thing in one app. */
export type LogRow = {
  id: number;
  /** A role, with a number when two people share it. Never a name. */
  person: string;
  role: Role;
  app: string;
  action: string;
  item: string;
  /** Local time, for example "2026-11-16T09:05". */
  start: string;
  minutes: number;
};
