import { makeRandom, type Random } from './random.ts';
import type { LogRow, Role } from './types.ts';

/**
 * Builds the made-up log. The planted patterns are listed here so the tests can
 * check the analysis against them. The analysis itself never sees this file.
 */

const MONDAY = '2026-11-16';
const FRIDAY = 4;

type Step = { app: string; action: string; item: string; minutes: number };
type Block = { steps: Step[]; planted?: PatternId; oneOff?: true; day?: number };

export type PatternId =
  | 'invoice totals'
  | 'order status'
  | 'purchase approvals'
  | 'weekly report'
  | 'delivery questions'
  | 'daily sales figures';

export type MadeLog = {
  rows: LogRow[];
  /** Which planted pattern each row belongs to, by row id. */
  planted: Map<number, PatternId>;
  /** Row ids of the long jobs that happen once. */
  oneOffs: Set<number>;
};

type PatternStep = { app: string; action: string; min: number; max: number };
type Pattern = {
  id: PatternId;
  steps: PatternStep[];
  /** Wordings people use. "#" becomes a reference number. Repeats make a wording more common. */
  wordings: string[];
  /** How many times each person does it in the week. */
  who: Record<string, number>;
  day?: number;
};

const PEOPLE: { person: string; role: Role }[] = [
  { person: 'Bookkeeper', role: 'Bookkeeper' },
  { person: 'Office manager', role: 'Office manager' },
  { person: 'Operations coordinator', role: 'Operations coordinator' },
  { person: 'Sales rep 1', role: 'Sales rep' },
  { person: 'Sales rep 2', role: 'Sales rep' },
  { person: 'Support agent 1', role: 'Support agent' },
  { person: 'Support agent 2', role: 'Support agent' },
  { person: 'Team lead', role: 'Team lead' },
];

const PATTERNS: Pattern[] = [
  {
    id: 'invoice totals',
    steps: [
      { app: 'Email', action: 'Copy', min: 2, max: 4 },
      { app: 'Spreadsheet', action: 'Paste', min: 3, max: 6 },
    ],
    wordings: [
      'Invoice # total', 'Invoice # total', 'Invoice # total', 'Invoice # total', 'Invoice # total',
      'Total for invoice #', 'Total for invoice #', 'inv # amount', 'inv # amount', 'Invoice # amount',
      'Invoices #, totals', 'Invoice # total, supplier', 'Supplier bill #',
    ],
    who: { Bookkeeper: 26, 'Office manager': 12 },
  },
  {
    id: 'order status',
    steps: [
      { app: 'Order system', action: 'Look up', min: 1, max: 3 },
      { app: 'CRM', action: 'Retype', min: 2, max: 4 },
    ],
    wordings: [
      'Order # status', 'Order # status', 'Order # status', 'Order # status', 'Order # status', 'Order # status',
      'Status of order #', 'Status of order #', 'Order # status update', 'Order status, # shipped',
      'Update status on order #', '# out for delivery',
    ],
    who: { 'Sales rep 1': 12, 'Sales rep 2': 10, 'Support agent 1': 9, 'Support agent 2': 8, 'Operations coordinator': 7 },
  },
  {
    id: 'purchase approvals',
    steps: [{ app: 'Chat', action: 'Message', min: 3, max: 8 }],
    wordings: [
      'Chase approval for purchase #', 'Chase approval for purchase #', 'Chase approval for purchase #',
      'Chase approval for purchase #', 'Purchase # approval, reminder',
      'Nudge on purchase # sign-off', 'Following up: purchase # approval', 'Chasing purchase approval #, second time',
      'Any news on purchase #?',
    ],
    who: { 'Operations coordinator': 12, Bookkeeper: 8, 'Office manager': 7 },
  },
  {
    id: 'weekly report',
    steps: [
      { app: 'CRM', action: 'Export', min: 8, max: 14 },
      { app: 'Spreadsheet', action: 'Tidy up', min: 16, max: 26 },
      { app: 'Document', action: 'Write up', min: 12, max: 20 },
    ],
    wordings: ['Weekly status report', 'Weekly status report', 'Status report for the week', 'Weekly status report, draft'],
    who: { 'Team lead': 1, 'Sales rep 1': 1, 'Sales rep 2': 1, 'Operations coordinator': 1, 'Office manager': 1 },
    day: FRIDAY,
  },
  {
    id: 'delivery questions',
    steps: [
      { app: 'Order system', action: 'Look up', min: 1, max: 3 },
      { app: 'Email', action: 'Reply', min: 3, max: 6 },
    ],
    wordings: [
      'Delivery question, order #', 'Delivery question, order #', 'Delivery question, order #',
      'Order # delivery question', 'Order # delivery question', 'Question about delivery of order #', 'Question about delivery of order #', 'Delivery date question, order #', 'Where is my order #',
    ],
    who: { 'Support agent 1': 14, 'Support agent 2': 12, 'Sales rep 2': 4 },
  },
  {
    id: 'daily sales figures',
    steps: [
      { app: 'Spreadsheet', action: 'Add up', min: 8, max: 14 },
      { app: 'Chat', action: 'Post', min: 2, max: 4 },
    ],
    wordings: ['Daily sales figures', 'Daily sales figures', 'Sales figures for today', 'Daily sales numbers'],
    who: { 'Team lead': 5, 'Sales rep 1': 5 },
  },
];

const ONE_OFFS: (Step & { person: string; day: number })[] = [
  { person: 'Office manager', day: 1, app: 'Document', action: 'Review', item: 'Office lease renewal terms', minutes: 185 },
  { person: 'Operations coordinator', day: 2, app: 'Browser', action: 'Set up', item: 'New phone system', minutes: 240 },
  { person: 'Bookkeeper', day: 3, app: 'Document', action: 'Fill in', item: 'Insurance form, yearly', minutes: 150 },
  { person: 'Sales rep 2', day: 1, app: 'Spreadsheet', action: 'Rework', item: 'Spring price list', minutes: 200 },
  { person: 'Team lead', day: 3, app: 'Document', action: 'Write', item: 'Job advert and interview plan', minutes: 170 },
];

/** Ordinary work: every kind of job crossed with every subject, then drawn without repeats. */
const ORDINARY: Record<Role, { kinds: [app: string, action: string, item: string][]; subjects: string[] }> = {
  Bookkeeper: {
    kinds: [
      ['Spreadsheet', 'Check', 'Match payments for *'],
      ['Email', 'Reply', 'Billing query from *'],
      ['Document', 'Write', 'Notes on * costs'],
      ['Browser', 'Read', 'Tax rules, *'],
    ],
    subjects: ['garden centre', 'dental clinic', 'van hire', 'print works', 'cleaning firm', 'staff travel', 'heating repair', 'trade fair'],
  },
  'Office manager': {
    kinds: [
      ['Email', 'Reply', 'Question about *'],
      ['Calendar', 'Plan', 'Book *'],
      ['Browser', 'Compare', 'Prices for *'],
      ['Document', 'Write', 'Checklist, *'],
    ],
    subjects: ['desk chairs', 'fire drill', 'summer lunch', 'meeting rooms', 'first aid', 'parking spaces', 'coffee supplies', 'new starter'],
  },
  'Operations coordinator': {
    kinds: [
      ['Order system', 'Plan', 'Stock level, *'],
      ['Email', 'Write', 'Courier note about *'],
      ['Spreadsheet', 'Update', 'Schedule for *'],
      ['Chat', 'Discuss', 'Problem with *'],
    ],
    subjects: ['north depot', 'packing tape', 'late pallet', 'van route', 'returned goods', 'label printer', 'holiday cover', 'damaged box'],
  },
  'Sales rep': {
    kinds: [
      ['Phone', 'Call', 'First talk with *'],
      ['Document', 'Write', 'Proposal for *'],
      ['CRM', 'Write', 'Call notes from *'],
      ['Email', 'Reply', 'Pricing thread, *'],
      ['Calendar', 'Plan', 'Site visit to *'],
    ],
    subjects: ['garden centre', 'dental clinic', 'bike hire', 'primary school', 'print works', 'village hotel', 'book club', 'flower stall', 'town museum', 'sports ground'],
  },
  'Support agent': {
    kinds: [
      ['Phone', 'Call', 'Help with *'],
      ['Help desk', 'Reply', 'Ticket about *'],
      ['Document', 'Write', 'Help page on *'],
      ['Chat', 'Discuss', 'Bug found in *'],
      ['Browser', 'Test', 'Steps to fix *'],
    ],
    subjects: ['password reset', 'missing part', 'wrong colour', 'gift card', 'account merge', 'broken zip', 'refund timing', 'size guide', 'login page', 'late parcel'],
  },
  'Team lead': {
    kinds: [
      ['Meeting', 'Talk', 'One to one, *'],
      ['Document', 'Write', 'Plan for *'],
      ['Email', 'Reply', 'Decision on *'],
      ['Spreadsheet', 'Check', 'Budget, *'],
    ],
    subjects: ['holiday cover', 'hiring plan', 'trade fair', 'training day', 'new website', 'staff survey', 'sales targets', 'office move'],
  },
};

/** Repeated, but part of the job. The analysis should find it and a person should leave it alone. */
const CHECK_IN: Step = { app: 'Meeting', action: 'Talk', item: 'Morning check-in', minutes: 15 };

function plantedBlock(random: Random, pattern: Pattern): Block {
  const reference = String(random.int(2100, 9899));
  const steps = pattern.steps.map((step) => ({
    app: step.app,
    action: step.action,
    item: random.pick(pattern.wordings).replace('#', reference),
    minutes: random.int(step.min, step.max),
  }));
  return { steps, planted: pattern.id };
}

function ordinaryBlock(random: Random, [app, action, item]: [string, string, string], subject: string): Block {
  return { steps: [{ app, action, item: item.replace('*', subject), minutes: random.int(12, 48) }] };
}

/** Lays one person's blocks end to end through a day, with natural gaps. */
function layOut(random: Random, blocks: Block[]): { block: Block; step: Step; minute: number }[] {
  const placed = [];
  let minute = random.int(8 * 60 + 25, 9 * 60);
  let hadLunch = false;
  for (const block of random.shuffle(blocks)) {
    if (!hadLunch && minute >= 12 * 60) {
      minute += random.int(30, 50);
      hadLunch = true;
    }
    for (const [index, step] of block.steps.entries()) {
      if (index > 0) minute += random.next() < 0.05 ? random.int(9, 20) : random.int(0, 2);
      placed.push({ block, step, minute });
      minute += step.minutes;
    }
    minute += random.int(1, 9);
  }
  return placed;
}

function stamp(day: number, minute: number): string {
  const time = Date.parse(`${MONDAY}T00:00:00Z`) + (day * 24 * 60 + minute) * 60_000;
  return new Date(time).toISOString().slice(0, 16);
}

export function makeLog(seed = 42): MadeLog {
  const random = makeRandom(seed);
  const placed: { row: Omit<LogRow, 'id'>; block: Block }[] = [];

  for (const { person, role } of PEOPLE) {
    const week: Block[][] = [[], [], [], [], []];

    for (const pattern of PATTERNS) {
      for (let n = 0; n < (pattern.who[person] ?? 0); n++) {
        week[pattern.day ?? n % 5]!.push(plantedBlock(random, pattern));
      }
    }
    for (const { person: who, day, ...step } of ONE_OFFS) {
      if (who === person) week[day]!.push({ steps: [step], oneOff: true });
    }
    if (person === 'Team lead') for (const day of week) day.push({ steps: [CHECK_IN] });

    const { kinds, subjects } = ORDINARY[role];
    const jobs = random.shuffle(kinds.flatMap((kind) => subjects.map((subject) => ({ kind, subject }))));
    for (const [n, { kind, subject }] of jobs.slice(0, 27).entries()) {
      week[n % 5]!.push(ordinaryBlock(random, kind, subject));
    }

    for (const [day, blocks] of week.entries()) {
      for (const { block, step, minute } of layOut(random, blocks)) {
        placed.push({ row: { person, role, ...step, start: stamp(day, minute) }, block });
      }
    }
  }

  placed.sort((a, b) => a.row.start.localeCompare(b.row.start) || a.row.person.localeCompare(b.row.person));

  const planted = new Map<number, PatternId>();
  const oneOffs = new Set<number>();
  const rows = placed.map(({ row, block }, index) => {
    const id = index + 1;
    if (block.planted) planted.set(id, block.planted);
    if (block.oneOff) oneOffs.add(id);
    const { person, role, app, action, item, start, minutes } = row;
    return { id, person, role, app, action, item, start, minutes };
  });
  return { rows, planted, oneOffs };
}
