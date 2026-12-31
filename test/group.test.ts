import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findRuns, groupRuns } from '../src/analysis/group.ts';
import { findTasks } from '../src/analysis/report.ts';
import { keyWords, likeness } from '../src/analysis/words.ts';
import { makeLog, type PatternId } from '../src/data/make-log.ts';
import { PLAIN_NAMES, SUGGESTIONS } from '../src/suggestions/prepared.ts';
import { line } from './helpers.ts';

test('different wordings come down to the same key words', () => {
  for (const text of ['Invoice 4821 total', 'inv #4821 amount', 'Total for invoice 77', 'Invoices 12, totals']) {
    assert.deepEqual(keyWords(text), ['invoice', 'total'], text);
  }
  assert.deepEqual(keyWords('Order 5512 status'), ['order', 'status']);
  assert.deepEqual(keyWords('1234'), []);
});

test('likeness is shared words divided by all different words', () => {
  assert.equal(likeness(['a', 'b'], ['a', 'b']), 1);
  assert.equal(likeness(['a', 'b'], ['b', 'c']), 1 / 3);
  assert.equal(likeness([], []), 0);
});

test('steps join into one run, and going back to the first app starts the next run', () => {
  const runs = findRuns([
    line('A', '09:00', 3, 'Email', 'Invoice 1 total'),
    line('A', '09:03', 4, 'Spreadsheet', 'Invoice 1 total'),
    line('A', '09:08', 3, 'Email', 'Invoice 2 total'),
    line('A', '09:12', 4, 'Spreadsheet', 'Invoice 2 total'),
  ]);
  assert.deepEqual(runs.map((run) => [run.apps, run.minutes]), [
    [['Email', 'Spreadsheet'], 7],
    [['Email', 'Spreadsheet'], 7],
  ]);
});

test('a long gap, a new subject or another person ends a run', () => {
  const lengths = (...rows: Parameters<typeof findRuns>[0][number][]) => findRuns(rows).map((run) => run.rows.length);
  const first = line('A', '09:00', 3, 'Email', 'Invoice 1 total');
  assert.deepEqual(lengths(first, line('A', '09:08', 4, 'Spreadsheet', 'Invoice 1 total')), [2], 'five minutes is allowed');
  assert.deepEqual(lengths(first, line('A', '09:09', 4, 'Spreadsheet', 'Invoice 1 total')), [1, 1], 'six is not');
  assert.deepEqual(lengths(first, line('A', '09:03', 4, 'Spreadsheet', 'Spring price list')), [1, 1]);
  assert.deepEqual(lengths(first, line('B', '09:03', 4, 'Spreadsheet', 'Invoice 1 total')), [1, 1]);
});

test('the same words in different apps are different tasks', () => {
  const tasks = groupRuns(findRuns([line('A', '09:00', 3, 'Email', 'Order 1 status'), line('B', '09:00', 3, 'Chat', 'Order 2 status')]));
  assert.equal(tasks.length, 2);
});

test('grouping does not depend on the order of the log', () => {
  const { rows } = makeLog();
  const shape = (list: typeof rows) => findTasks(list).map((task) => [task.id, task.runs.map((run) => run.rows.map((row) => row.id))]);
  assert.deepEqual(shape([...rows].reverse()), shape(rows));
});

const EXPECTED: Record<PatternId, string> = {
  'invoice totals': 'email-spreadsheet-invoice-total',
  'order status': 'order-system-crm-order-status',
  'purchase approvals': 'chat-approval-chase-purchase',
  'weekly report': 'crm-spreadsheet-document-report-status-week',
  'delivery questions': 'order-system-email-delivery-order-question',
  'daily sales figures': 'spreadsheet-chat-day-figure-sale',
};

for (const [pattern, taskId] of Object.entries(EXPECTED)) {
  test(`finds the planted pattern: ${pattern}`, () => {
    const { rows, planted } = makeLog();
    const task = findTasks(rows).find((t) => t.id === taskId);
    assert.ok(task, `no task ${taskId}`);
    const found = task.runs.flatMap((run) => run.rows.map((row) => planted.get(row.id)));
    const all = [...planted.values()].filter((id) => id === pattern).length;
    assert.ok(found.every((id) => id === pattern), 'nothing else is mixed in');
    assert.ok(found.length / all >= 0.75, `found ${found.length} of ${all} lines`);
  });
}

test('patterns are found with other seeds too, not only the saved one', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const { rows, planted } = makeLog(seed);
    const ids = new Set(findTasks(rows).filter((task) => task.runs.length >= 4).map((task) => task.id));
    for (const taskId of Object.values(EXPECTED)) assert.ok(ids.has(taskId), `seed ${seed} misses ${taskId}`);
    assert.ok(planted.size > 0);
  }
});

test('each long one-off stays alone', () => {
  const { rows, oneOffs } = makeLog();
  assert.equal(oneOffs.size, 5);
  for (const task of findTasks(rows)) {
    const lines = task.runs.flatMap((run) => run.rows);
    if (lines.some((row) => oneOffs.has(row.id))) assert.equal(lines.length, 1, task.name);
  }
});

test('every prepared name and suggestion belongs to a task that exists', () => {
  const ids = findTasks(makeLog().rows).map((task) => task.id);
  for (const id of [...Object.keys(PLAIN_NAMES), ...Object.keys(SUGGESTIONS)]) assert.ok(ids.includes(id), id);
});
