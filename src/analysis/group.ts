import type { LogRow, Role } from '../data/types.ts';
import { startMinute } from '../data/time.ts';
import { keyWords, likeness } from './words.ts';

/** Steps further apart than this are treated as separate pieces of work. */
export const MAX_GAP_MINUTES = 5;
/** At least half of the words must be shared. */
export const MIN_LIKENESS = 0.5;

/** One time that one person did a piece of work, in one or more apps. */
export type Run = {
  person: string;
  role: Role;
  rows: LogRow[];
  apps: string[];
  words: string[];
  minutes: number;
};

export type Task = {
  id: string;
  name: string;
  apps: string[];
  words: string[];
  runs: Run[];
};

/**
 * Joins a person's back to back steps into runs. A run ends when there is a gap,
 * the subject changes, or the person returns to an app already used in the run
 * (which means they have started on the next one).
 */
export function findRuns(rows: readonly LogRow[]): Run[] {
  const byPerson = Map.groupBy(rows, (row) => row.person);
  const runs: Run[] = [];
  for (const personRows of byPerson.values()) {
    const ordered = [...personRows].sort((a, b) => startMinute(a.start) - startMinute(b.start) || a.id - b.id);
    let current: Run | undefined;
    for (const row of ordered) {
      const words = keyWords(row.item);
      if (current && continues(current, row, words)) {
        current.rows.push(row);
        current.apps.push(row.app);
        current.words = current.words.filter((word) => words.includes(word));
        current.minutes += row.minutes;
      } else {
        current = { person: row.person, role: row.role, rows: [row], apps: [row.app], words, minutes: row.minutes };
        runs.push(current);
      }
    }
  }
  return runs.sort((a, b) => a.rows[0]!.start.localeCompare(b.rows[0]!.start) || a.rows[0]!.id - b.rows[0]!.id);
}

function continues(run: Run, row: LogRow, words: string[]): boolean {
  const last = run.rows.at(-1)!;
  const gap = startMinute(row.start) - (startMinute(last.start) + last.minutes);
  return gap <= MAX_GAP_MINUTES && !run.apps.includes(row.app) && likeness(run.words, words) >= MIN_LIKENESS;
}

/**
 * Puts runs into tasks. Runs with the same apps and the same words go together first.
 * Then, from the most common wording down, each set joins the closest task that uses
 * the same apps in the same order and shares at least half of the words.
 */
export function groupRuns(runs: readonly Run[]): Task[] {
  const sameWording = Map.groupBy(runs, (run) => taskId(run.apps, run.words));
  const sets = [...sameWording].sort(([idA, a], [idB, b]) => b.length - a.length || compare(idA, idB));

  const tasks: Task[] = [];
  for (const [id, set] of sets) {
    const { apps, words } = set[0]!;
    const closest = tasks
      .filter((task) => task.apps.join() === apps.join())
      .map((task) => ({ task, score: likeness(task.words, words) }))
      .filter(({ score }) => score >= MIN_LIKENESS)
      .sort((a, b) => b.score - a.score || compare(a.task.id, b.task.id))[0];
    if (closest) closest.task.runs.push(...set);
    else tasks.push({ id, name: taskName(set, apps), apps, words, runs: [...set] });
  }
  for (const task of tasks) task.runs.sort((a, b) => a.rows[0]!.id - b.rows[0]!.id);
  return tasks;
}

function taskId(apps: string[], words: string[]): string {
  return [...apps, ...words].join('-').toLowerCase().replaceAll(' ', '-');
}

/** The most common wording, without its numbers, plus the apps. */
function taskName(runs: Run[], apps: string[]): string {
  const counts = new Map<string, number>();
  for (const run of runs) {
    const wording = withoutNumbers(run.rows[0]!.item);
    counts.set(wording, (counts.get(wording) ?? 0) + 1);
  }
  const [wording] = [...counts].sort((a, b) => b[1] - a[1] || compare(a[0], b[0]))[0]!;
  return `${wording} (${apps.join(' to ')})`;
}

function withoutNumbers(text: string): string {
  const cleaned = text.replace(/\S*\d\S*/g, ' ').replace(/\s+/g, ' ').replace(/[\s,:]+$/, '').trim();
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
