import savedRows from './log.json' with { type: 'json' };
import type { LogRow } from './types.ts';

/** The saved week. "npm run data" writes it from the seeded script, and a test checks they match. */
export const log = savedRows as LogRow[];
export const LOG_WEEKS = 1;
