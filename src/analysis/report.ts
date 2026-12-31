import type { LogRow, Role } from '../data/types.ts';
import { costOf, type Cost, type Rates } from './cost.ts';
import { findRuns, groupRuns, type Run, type Task } from './group.ts';
import { rankTasks, type Score } from './rank.ts';

export const DEFAULT_MIN_REPEATS = 4;
/** A task done once counts as a long one-off from this many minutes. */
export const LONG_ONE_OFF_MINUTES = 120;

export type Options = Rates & {
  minRepeats: number;
  role?: Role | undefined;
  /** How many weeks the log covers. */
  logWeeks: number;
};

export type RankedTask = {
  id: string;
  name: string;
  apps: string[];
  evidence: Run[];
  runs: number;
  people: number;
  /** Minutes per week. */
  minutes: number;
  /** Share of all logged time, 0 to 1. */
  shareOfTime: number;
  cost: Cost;
  score: Score;
};

export type OneOff = { name: string; person: string; minutes: number };

export type Report = {
  totalMinutes: number;
  totalRows: number;
  /** Best to fix first. */
  tasks: RankedTask[];
  repeatedMinutes: number;
  longOneOffs: OneOff[];
};

/** Grouping always uses the whole log, so a task keeps its id whatever the filters say. */
export function findTasks(rows: readonly LogRow[]): Task[] {
  return groupRuns(findRuns(rows));
}

export function makeReport(rows: readonly LogRow[], allTasks: readonly Task[], options: Options): Report {
  const wanted = (thing: { role: Role }) => options.role === undefined || thing.role === options.role;
  const kept = rows.filter(wanted);
  const totalMinutes = sum(kept) / options.logWeeks;

  const measured = allTasks
    .map(({ id, name, apps, runs }) => {
      const evidence = runs.filter(wanted);
      const minutes = sum(evidence) / options.logWeeks;
      return {
        id,
        name,
        apps,
        evidence,
        runs: evidence.length,
        people: new Set(evidence.map((run) => run.person)).size,
        minutes,
        shareOfTime: totalMinutes === 0 ? 0 : minutes / totalMinutes,
        cost: costOf(minutes, options),
      };
    })
    .filter((task) => task.runs > 0);

  const tasks = rankTasks(measured.filter((task) => task.runs >= options.minRepeats));

  return {
    totalMinutes,
    totalRows: kept.length,
    tasks,
    repeatedMinutes: sum(tasks),
    longOneOffs: measured
      .filter((task) => task.runs === 1 && sum(task.evidence) >= LONG_ONE_OFF_MINUTES)
      .map((task) => ({ name: task.name, person: task.evidence[0]!.person, minutes: sum(task.evidence) }))
      .sort((a, b) => b.minutes - a.minutes),
  };
}

/** The task that costs most, which may differ from the one most worth fixing. */
export function costliest(tasks: readonly RankedTask[]): RankedTask | undefined {
  return tasks.reduce<RankedTask | undefined>((top, task) => (top && top.minutes >= task.minutes ? top : task), undefined);
}

function sum(list: readonly { minutes: number }[]): number {
  return list.reduce((total, { minutes }) => total + minutes, 0);
}
