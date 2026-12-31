import { WEIGHTS } from '../analysis/rank.ts';
import type { RankedTask, Report } from '../analysis/report.ts';
import { savingsOf, type Rates } from '../analysis/cost.ts';
import { clock, dayName } from '../data/time.ts';
import type { LogRow } from '../data/types.ts';
import { FIX_KINDS } from '../suggestions/fixes.ts';
import { PLAIN_NAMES, SUGGESTIONS } from '../suggestions/prepared.ts';
import type { Make } from './dom.ts';
import { count, dollars, hours, percent } from './format.ts';
import type { Decision } from './state.ts';

export const RUNS_SHOWN_AT_FIRST = 6;

export type Actions = {
  pick(taskId: string): void;
  decide(taskId: string, decision: Decision): void;
  undo(taskId: string): void;
  showAllEvidence(): void;
};

export function plainName(task: { id: string; name: string }): string {
  return PLAIN_NAMES[task.id] ?? task.name;
}

function bar(make: Make, share: number, label: string): HTMLElement {
  return make('span', { class: 'bar', title: label }, make('span', { style: `width:${(share * 100).toFixed(1)}%` }));
}

export function rankingRows(
  make: Make,
  tasks: readonly RankedTask[],
  picked: RankedTask,
  decisions: Record<string, Decision>,
  actions: Actions,
): HTMLElement[] {
  return tasks.map((task, index) => {
    const { score } = task;
    const isPicked = task.id === picked.id;
    const decision = decisions[task.id];
    const name = make('td', { class: 'task' },
      make('button', { type: 'button', id: `pick-${task.id}`, 'aria-pressed': String(isPicked), click: () => actions.pick(task.id) },
        make('span', { class: 'rank' }, String(index + 1)),
        make('span', {}, plainName(task)),
      ),
    );
    if (decision) name.append(make('span', { class: 'mark' }, decision === 'accepted' ? 'Accepted' : 'Dismissed'));
    const parts = `Time ${score.time.toFixed(0)}, repeats ${score.repeats.toFixed(0)}, people ${score.people.toFixed(0)}`;
    return make('tr', isPicked ? { class: 'picked' } : {},
      name,
      make('td', { class: 'score' }, bar(make, score.total / 100, parts), make('b', {}, score.total.toFixed(0))),
      make('td', { 'data-l': 'Times' }, String(task.runs)),
      make('td', { 'data-l': 'People' }, String(task.people)),
      make('td', { 'data-l': 'Hours a week' }, hours(task.cost.hoursPerWeek)),
      make('td', { 'data-l': 'Cost a year', class: 'cost' }, dollars(task.cost.costPerYear)),
    );
  });
}

export function detail(
  make: Make,
  task: RankedTask,
  report: Report,
  rates: Rates,
  decision: Decision | undefined,
  actions: Actions,
): HTMLElement[] {
  const most = (pick: (t: RankedTask) => number) => Math.max(...report.tasks.map(pick));
  const { score } = task;
  const parts = [
    { label: 'Time', got: score.time, of: WEIGHTS.time, why: `${task.minutes} minutes. The most in this list is ${most((t) => t.minutes)}.` },
    { label: 'Repeats', got: score.repeats, of: WEIGHTS.repeats, why: `${count(task.runs, 'time')}. The most is ${most((t) => t.runs)}.` },
    { label: 'People', got: score.people, of: WEIGHTS.people, why: `${count(task.people, 'person', 'people')}. The most is ${most((t) => t.people)}.` },
  ];
  return [
    make('h2', {}, plainName(task)),
    make('p', { class: 'rule-name' }, `Name made by the rules: ${task.name}. It takes ${percent(task.shareOfTime)} of the time logged.`),
    make('h3', {}, `Worth fixing: ${score.total.toFixed(0)} out of 100`),
    make('dl', { class: 'parts' },
      ...parts.map((part) =>
        make('div', {},
          make('dt', {}, part.label),
          make('dd', {},
            bar(make, part.got / part.of, `${part.got.toFixed(1)} of ${part.of}`),
            make('b', {}, `${part.got.toFixed(0)} of ${part.of}`),
            make('span', {}, part.why),
          ),
        ),
      ),
    ),
    suggestion(make, task, rates, decision, actions),
  ];
}

function suggestion(make: Make, task: RankedTask, rates: Rates, decision: Decision | undefined, actions: Actions): HTMLElement {
  const prepared = SUGGESTIONS[task.id];
  if (!prepared) {
    return make('div', { class: 'suggestion' },
      make('h3', {}, 'No fix prepared'),
      make('p', {}, 'Repeated does not mean wasted. This may be part of the job, or a piece of another task that the rules did not join. A person should decide.'),
    );
  }
  const fix = FIX_KINDS[prepared.kind];
  const saved = savingsOf(task.minutes, fix.savedShare, rates);
  const box = make('div', { class: 'suggestion' },
    make('h3', {}, fix.label),
    make('p', {}, prepared.text),
    make('p', {}, make('b', {}, 'Ask first: '), prepared.askFirst),
    make('p', {}, `Could save about ${hours(saved.hoursPerWeek)} hours a week, if it removes ${percent0(fix.savedShare)} of the time. That share is a guess.`),
    make('p', { class: 'small' }, 'Prepared in advance with Claude. Not written live.'),
  );
  if (decision) {
    box.append(make('p', { class: 'actions' },
      make('b', {}, decision === 'accepted' ? 'Accepted.' : 'Dismissed.'),
      make('button', { type: 'button', id: 'undo', click: () => actions.undo(task.id) }, 'Undo'),
    ));
  } else {
    box.append(make('p', { class: 'actions' },
      make('button', { type: 'button', id: 'accept', class: 'main', click: () => actions.decide(task.id, 'accepted') }, 'Accept'),
      make('button', { type: 'button', id: 'dismiss', click: () => actions.decide(task.id, 'dismissed') }, 'Dismiss'),
    ));
  }
  return box;
}

export function evidenceRows(make: Make, task: RankedTask, showAll: boolean): HTMLElement[] {
  const runs = showAll ? task.evidence : task.evidence.slice(0, RUNS_SHOWN_AT_FIRST);
  return runs.flatMap((run) => run.rows.map((row, index) => evidenceRow(make, row, index === 0)));
}

function evidenceRow(make: Make, row: LogRow, startsRun: boolean): HTMLElement {
  return make('tr', startsRun ? { class: 'first' } : {},
    make('td', { class: 'when' }, `${dayName(row.start)} ${clock(row.start)}`),
    make('td', { class: 'who' }, row.person),
    make('td', { class: 'app' }, row.app),
    make('td', { class: 'did' }, `${row.action}: ${row.item}`),
    make('td', { class: 'min' }, `${row.minutes} min`),
  );
}

export type AcceptedFix = { task: RankedTask; hoursSaved: number; yearSaved: number; label: string; share: number };

/** Accepted fixes, biggest saving first. */
export function acceptedFixes(tasks: readonly RankedTask[], decisions: Record<string, Decision>, rates: Rates): AcceptedFix[] {
  return tasks
    .flatMap((task) => {
      const prepared = SUGGESTIONS[task.id];
      if (!prepared || decisions[task.id] !== 'accepted') return [];
      const { label, savedShare } = FIX_KINDS[prepared.kind];
      const saved = savingsOf(task.minutes, savedShare, rates);
      return [{ task, label, share: savedShare, hoursSaved: saved.hoursPerWeek, yearSaved: saved.costPerYear }];
    })
    .sort((a, b) => b.hoursSaved - a.hoursSaved || (a.task.id < b.task.id ? -1 : 1));
}

export function fixList(make: Make, fixes: readonly AcceptedFix[], actions: Actions): HTMLElement[] {
  if (fixes.length === 0) {
    return [make('p', { id: 'fixes-empty' }, 'Nothing here yet. Accept a suggestion and it will show up with the hours it could save.')];
  }
  const total = (pick: (fix: AcceptedFix) => number) => fixes.reduce((sum, fix) => sum + pick(fix), 0);
  return [
    make('ol', {},
      ...fixes.map((fix) =>
        make('li', {},
          make('span', { class: 'fix' }, make('b', {}, plainName(fix.task)), ` ${fix.label}, assumed to save ${percent0(fix.share)}.`),
          make('span', { class: 'saves' }, `${hours(fix.hoursSaved)} hours a week`),
          make('button', { type: 'button', id: `remove-${fix.task.id}`, 'aria-label': `Undo: ${plainName(fix.task)}`, click: () => actions.undo(fix.task.id) }, 'Undo'),
        ),
      ),
    ),
    make('p', { class: 'total', id: 'fixes-total' },
      make('b', {}, `${hours(total((fix) => fix.hoursSaved))} hours a week`),
      ` in all, or ${dollars(total((fix) => fix.yearSaved))} a year.`,
    ),
  ];
}

export function oneOffItems(make: Make, report: Report): HTMLElement[] {
  if (report.longOneOffs.length === 0) return [make('li', {}, 'None for this role.')];
  return report.longOneOffs.map((job) => make('li', {}, `${job.name}, ${job.person}: ${hours(job.minutes / 60)} hours`));
}

function percent0(share: number): string {
  return `${Math.round(share * 100)}%`;
}
