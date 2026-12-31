import assert from 'node:assert/strict';
import { test } from 'node:test';
import { costOf, savingsOf } from '../src/analysis/cost.ts';
import { rankTasks } from '../src/analysis/rank.ts';
import { costliest, findTasks, makeReport, type Options } from '../src/analysis/report.ts';
import { log } from '../src/data/log.ts';
import { line } from './helpers.ts';

const OPTIONS: Options = { hourlyRate: 40, weeksPerYear: 50, minRepeats: 2, logWeeks: 1 };

test('cost matches a sum done by hand', () => {
  // 90 minutes is 1.5 hours. 1.5 x $40 = $60 a week. $60 x 50 weeks = $3,000 a year.
  assert.deepEqual(costOf(90, OPTIONS), { hoursPerWeek: 1.5, costPerWeek: 60, costPerYear: 3000 });
  // Saving half of that gives half of each.
  assert.deepEqual(savingsOf(90, 0.5, OPTIONS), { hoursPerWeek: 0.75, costPerWeek: 30, costPerYear: 1500 });
  assert.deepEqual(costOf(0, OPTIONS), { hoursPerWeek: 0, costPerWeek: 0, costPerYear: 0 });
});

test('score matches a sum done by hand', () => {
  const [a, b] = rankTasks([
    { id: 'b', minutes: 50, runs: 10, people: 1 },
    { id: 'a', minutes: 100, runs: 5, people: 4 },
  ]);
  assert.deepEqual([a!.id, a!.score], ['a', { time: 70, repeats: 10, people: 10, total: 90 }]);
  assert.deepEqual([b!.id, b!.score], ['b', { time: 35, repeats: 20, people: 2.5, total: 57.5 }]);
});

test('ties go to more minutes, then more repeats, then the id', () => {
  const order = (...tasks: Parameters<typeof rankTasks>[0][number][]) => rankTasks(tasks).map((task) => task.id);
  // The same score of 90 for both: 70 + 10 + 10 and 60 + 20 + 10.
  assert.deepEqual(order({ id: 'less-time', minutes: 60, runs: 20, people: 1 }, { id: 'more-time', minutes: 70, runs: 10, people: 1 }), ['more-time', 'less-time']);
  assert.deepEqual(order({ id: 'b', minutes: 5, runs: 5, people: 1 }, { id: 'a', minutes: 5, runs: 5, people: 1 }), ['a', 'b']);
  assert.deepEqual(rankTasks([]), []);
});

test('a small report matches counts done by hand', () => {
  const rows = [
    line('Bookkeeper', '09:00', 10, 'Email', 'Invoice 1 total'),
    line('Bookkeeper', '10:00', 20, 'Email', 'Invoice 2 total'),
    line('Team lead', '09:00', 30, 'Email', 'Invoice 3 total', 'Team lead'),
    line('Team lead', '11:00', 140, 'Document', 'Job advert', 'Team lead'),
  ];
  const report = makeReport(rows, findTasks(rows), OPTIONS);
  assert.equal(report.totalMinutes, 200);
  assert.equal(report.tasks.length, 1);
  const task = report.tasks[0]!;
  assert.deepEqual([task.runs, task.people, task.minutes, task.shareOfTime], [3, 2, 60, 0.3]);
  assert.equal(task.cost.costPerYear, 2000);
  assert.deepEqual(report.longOneOffs, [{ name: 'Job advert (Document)', person: 'Team lead', minutes: 140 }]);
});

test('a log of two weeks gives weekly numbers', () => {
  const rows = [line('Bookkeeper', '09:00', 30, 'Email', 'Invoice 1 total'), line('Bookkeeper', '2026-11-23T09:00', 30, 'Email', 'Invoice 2 total')];
  const task = makeReport(rows, findTasks(rows), { ...OPTIONS, logWeeks: 2 }).tasks[0]!;
  assert.equal(task.minutes, 30);
  assert.equal(task.cost.costPerYear, 1000);
});

test('the minimum repeats filter keeps the tasks at the limit', () => {
  const tasks = findTasks(log);
  const runs = (minRepeats: number) => makeReport(log, tasks, { ...OPTIONS, minRepeats }).tasks.map((task) => task.runs);
  assert.ok(runs(5).includes(5));
  assert.ok(!runs(6).includes(5));
  assert.deepEqual(runs(50), []);
});

test('the role filter counts only that role, in the total too', () => {
  const report = makeReport(log, findTasks(log), { ...OPTIONS, role: 'Bookkeeper' });
  const mine = log.filter((row) => row.role === 'Bookkeeper');
  assert.equal(report.totalRows, mine.length);
  assert.equal(report.totalMinutes, mine.reduce((sum, row) => sum + row.minutes, 0));
  assert.ok(report.tasks.length > 0);
  for (const task of report.tasks) {
    assert.equal(task.people, 1);
    assert.ok(task.evidence.every((run) => run.role === 'Bookkeeper'));
  }
});

test('the hourly rate changes cost and never the order', () => {
  const tasks = findTasks(log);
  const at = (hourlyRate: number) => makeReport(log, tasks, { ...OPTIONS, hourlyRate }).tasks;
  assert.deepEqual(at(20).map((t) => t.id), at(200).map((t) => t.id));
  assert.equal(Math.round(at(200)[0]!.cost.costPerYear), Math.round(at(20)[0]!.cost.costPerYear * 10));
});

test('no one-off is ranked in the saved log, and all five are listed as left out', () => {
  const report = makeReport(log, findTasks(log), OPTIONS);
  assert.equal(report.longOneOffs.length, 5);
  for (const job of report.longOneOffs) assert.ok(!report.tasks.some((task) => task.name === job.name));
});

test('the costliest task can differ from the first one', () => {
  const rows = [
    line('A', '09:00', 60, 'Document', 'Weekly plan'), line('A', '11:00', 60, 'Document', 'Weekly plan'),
    ...Array.from({ length: 9 }, (_, n) => line(`P${n}`, '09:00', 13, 'Chat', 'Order 1 status')),
  ];
  const { tasks } = makeReport(rows, findTasks(rows), OPTIONS);
  assert.equal(tasks[0]!.name, 'Order status (Chat)');
  assert.equal(costliest(tasks)!.name, 'Weekly plan (Document)');
});
