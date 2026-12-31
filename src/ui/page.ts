import { costliest, findTasks, makeReport, type RankedTask, type Report } from '../analysis/report.ts';
import { ROLES, type LogRow, type Role } from '../data/types.ts';
import { maker } from './dom.ts';
import { aboutDollars, count, hours, percent } from './format.ts';
import { acceptedFixes, detail, evidenceRows, fixList, oneOffItems, plainName, rankingRows, RUNS_SHOWN_AT_FIRST, type Actions } from './parts.ts';
import { decide, isValid, LIMITS, restore, START, undo, type NumberField, type State } from './state.ts';

const STORAGE_KEY = 'repeat-work-report/1';
const FIELDS: [NumberField, string][] = [
  ['hourlyRate', 'rate'],
  ['weeksPerYear', 'weeks'],
  ['minRepeats', 'repeats'],
];

export type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** Connects the page's fixed HTML to the analysis. Works out everything again after each change. */
export function mount(doc: Document, rows: readonly LogRow[], logWeeks: number, store: Store | undefined): void {
  const make = maker(doc);
  const get = <T extends HTMLElement>(id: string): T => {
    const node = doc.getElementById(id);
    if (!node) throw new Error(`The page has no element with the id "${id}"`);
    return node as T;
  };

  const allTasks = findTasks(rows);
  let state = restore(read(store));
  let showAll = false;

  function change(next: State, message = ''): void {
    state = next;
    write(store, state);
    render();
    get('said').textContent = message;
  }

  /** Redrawing replaces the pressed button, so the keyboard needs somewhere to go. */
  function focus(...ids: string[]): void {
    for (const id of ids) {
      const node = doc.getElementById(id);
      if (node) return node.focus({ preventScroll: true });
    }
  }

  const actions: Actions = {
    pick(taskId) {
      showAll = false;
      change({ ...state, picked: taskId });
      focus(`pick-${taskId}`);
      const box = get('detail');
      const height = doc.defaultView?.innerHeight ?? 0;
      if (box.getBoundingClientRect().top > height * 0.8) box.scrollIntoView();
    },
    decide(taskId, decision) {
      change(decide(state, taskId, decision), decision === 'accepted' ? 'Accepted and added to what we would fix first.' : 'Dismissed.');
      focus('undo');
    },
    undo(taskId) {
      change(undo(state, taskId), 'Undone.');
      focus('accept', 'fixes');
    },
    showAllEvidence() {
      showAll = true;
      render();
      focus('evidence');
    },
  };

  function render(): void {
    const { minRepeats, role, decisions } = state;
    const rates = { hourlyRate: state.hourlyRate, weeksPerYear: state.weeksPerYear };
    const report = makeReport(rows, allTasks, { ...rates, minRepeats, role, logWeeks });
    const picked = report.tasks.find((task) => task.id === state.picked) ?? report.tasks[0];

    get('finding').textContent = finding(report, role);
    get('summary').textContent = summary(report);
    get('results').hidden = !picked;
    get('evidence-part').hidden = !picked;
    get('nothing').hidden = Boolean(picked);

    if (picked) {
      get('ranking').replaceChildren(...rankingRows(make, report.tasks, picked, decisions, actions));
      get('detail').replaceChildren(...detail(make, picked, report, rates, decisions[picked.id], actions));
      get('evidence-title').textContent = `The log lines behind "${plainName(picked)}"`;
      get('evidence-rows').replaceChildren(...evidenceRows(make, picked, showAll));
      const more = get('show-all');
      more.hidden = showAll || picked.runs <= RUNS_SHOWN_AT_FIRST;
      more.textContent = `Show all ${picked.runs} times`;
    }

    const wholeTeam = makeReport(rows, allTasks, { ...rates, minRepeats: 1, logWeeks });
    get('fixes').replaceChildren(...fixList(make, acceptedFixes(wholeTeam.tasks, decisions, rates), actions));
    get('one-offs').replaceChildren(...oneOffItems(make, report));
  }

  function showControls(): void {
    for (const [field, id] of FIELDS) {
      get<HTMLInputElement>(id).value = String(state[field]);
      showProblem(field, id, false);
    }
    get<HTMLSelectElement>('role').value = state.role ?? '';
  }

  function showProblem(field: NumberField, id: string, wrong: boolean): void {
    const { min, max, whole } = LIMITS[field];
    get(id).setAttribute('aria-invalid', String(wrong));
    get(`${id}-problem`).textContent = wrong ? `Use a ${whole ? 'whole ' : ''}number from ${min} to ${max}.` : '';
  }

  for (const [field, id] of FIELDS) {
    const input = get<HTMLInputElement>(id);
    input.addEventListener('input', () => {
      const value = input.value.trim() === '' ? NaN : Number(input.value);
      const ok = isValid(field, value);
      showProblem(field, id, !ok);
      if (ok) change({ ...state, [field]: value });
    });
  }

  const roleSelect = get<HTMLSelectElement>('role');
  roleSelect.append(...ROLES.map((role) => make('option', { value: role }, role)));
  roleSelect.addEventListener('change', () => {
    change({ ...state, role: ROLES.find((role) => role === roleSelect.value) });
  });
  get('reset').addEventListener('click', () => {
    const { decisions, picked } = state;
    change({ ...START, decisions, picked }, 'Numbers and filters are back to the start.');
    showControls();
  });
  get('show-all').addEventListener('click', actions.showAllEvidence);

  showControls();
  render();
}

function finding(report: Report, role: Role | undefined): string {
  const top = costliest(report.tasks);
  if (!top) return 'No task repeats that often';
  const who = role ? `the ${role.toLowerCase()} role` : 'this team';
  return `${plainName(top)} costs ${who} about ${aboutDollars(top.cost.costPerYear)} a year`;
}

function summary(report: Report): string {
  const top = costliest(report.tasks);
  const first = report.tasks[0];
  if (!top || !first) return `The log has ${count(report.totalRows, 'line')} for this choice.`;
  const share = percent(report.repeatedMinutes / report.totalMinutes);
  const sentences = [
    `It happened ${count(top.runs, 'time')} in one week and took ${count(top.people, 'person', 'people')} ${hours(top.cost.hoursPerWeek)} hours.`,
    report.tasks.length > 1
      ? `The ${report.tasks.length} repeated tasks below take ${hours(report.repeatedMinutes / 60)} of ${hours(report.totalMinutes / 60)} logged hours, or ${share}.`
      : `That is ${share} of the ${hours(report.totalMinutes / 60)} hours logged.`,
  ];
  if (first.id !== top.id) sentences.push(rankNote(first));
  return sentences.join(' ');
}

function rankNote(first: RankedTask): string {
  return `"${plainName(first)}" ranks first below, because the score also counts repeats and people.`;
}

function read(store: Store | undefined): string | null {
  try {
    return store?.getItem(STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

function write(store: Store | undefined, state: State): void {
  try {
    store?.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage can be blocked or full. The page works without it, it just forgets.
  }
}
