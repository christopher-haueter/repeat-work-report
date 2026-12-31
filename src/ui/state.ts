import { ROLES, type Role } from '../data/types.ts';
import { DEFAULT_RATES } from '../analysis/cost.ts';
import { DEFAULT_MIN_REPEATS } from '../analysis/report.ts';

export type Decision = 'accepted' | 'dismissed';

export type State = {
  hourlyRate: number;
  weeksPerYear: number;
  minRepeats: number;
  role: Role | undefined;
  /** The picked task. When it is not in the list, the page shows the first task. */
  picked: string | undefined;
  decisions: Record<string, Decision>;
};

export type NumberField = 'hourlyRate' | 'weeksPerYear' | 'minRepeats';

export const LIMITS: Record<NumberField, { min: number; max: number; whole: boolean }> = {
  hourlyRate: { min: 1, max: 500, whole: false },
  weeksPerYear: { min: 1, max: 52, whole: true },
  minRepeats: { min: 2, max: 50, whole: true },
};

export const START: State = {
  ...DEFAULT_RATES,
  minRepeats: DEFAULT_MIN_REPEATS,
  role: undefined,
  picked: undefined,
  decisions: {},
};

export function isValid(field: NumberField, value: unknown): value is number {
  const { min, max, whole } = LIMITS[field];
  return typeof value === 'number' && value >= min && value <= max && (!whole || Number.isInteger(value));
}

export function decide(state: State, taskId: string, decision: Decision): State {
  return { ...state, decisions: { ...state.decisions, [taskId]: decision } };
}

export function undo(state: State, taskId: string): State {
  const { [taskId]: _removed, ...decisions } = state.decisions;
  return { ...state, decisions };
}

/** Reads saved choices. Anything missing or damaged falls back to the starting value. */
export function restore(saved: string | null): State {
  let data: unknown;
  try {
    data = JSON.parse(saved ?? '{}');
  } catch {
    return START;
  }
  if (typeof data !== 'object' || data === null) return START;
  const from = data as Record<string, unknown>;
  const number = (field: NumberField) => (isValid(field, from[field]) ? from[field] : START[field]);
  const decisions = Object.entries(from.decisions ?? {}).filter(
    (entry): entry is [string, Decision] => entry[1] === 'accepted' || entry[1] === 'dismissed',
  );
  return {
    hourlyRate: number('hourlyRate'),
    weeksPerYear: number('weeksPerYear'),
    minRepeats: number('minRepeats'),
    role: ROLES.find((role) => role === from.role),
    picked: typeof from.picked === 'string' ? from.picked : undefined,
    decisions: Object.fromEntries(decisions),
  };
}
