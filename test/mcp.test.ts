import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { findTasks, makeReport } from '../src/analysis/report.ts';
import { log } from '../src/data/log.ts';
import { MAX_PROPOSALS, proposalFile } from '../src/mcp/proposals.ts';

const TOP = 'email-spreadsheet-invoice-total';
const SUMMARY = 'Read invoice totals from email with a small script and add them to the spreadsheet.';
const client = new Client({ name: 'test', version: '1.0.0' });
let folder: string;
let file: string;

/** Starts the real server as its own process, the way an assistant would. */
before(async () => {
  folder = await mkdtemp(join(tmpdir(), 'repeat-work-'));
  file = join(folder, 'proposals.json');
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL('../src/mcp/server.ts', import.meta.url))],
      env: { PROPOSALS_FILE: file },
      cwd: folder,
      stderr: 'ignore',
    }),
  );
});

after(async () => {
  await client.close();
  await rm(folder, { recursive: true });
});

async function call(name: string, args: Record<string, unknown> = {}): Promise<{ failed: boolean; text: string }> {
  const result = (await client.callTool({ name, arguments: args })) as CallToolResult;
  const first = result.content[0];
  assert.ok(first?.type === 'text');
  return { failed: result.isError === true, text: first.text };
}

async function read(name: string, args?: Record<string, unknown>) {
  const { failed, text } = await call(name, args);
  assert.equal(failed, false, text);
  return JSON.parse(text);
}

async function refused(name: string, args: Record<string, unknown>, reason: RegExp) {
  const { failed, text } = await call(name, args);
  assert.equal(failed, true, `${name} accepted ${JSON.stringify(args)}`);
  assert.match(text, reason);
}

test('lists four tools and none that approves', async () => {
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((tool) => tool.name).sort(), ['estimate_savings', 'get_task_evidence', 'list_repeated_tasks', 'propose_fix']);
  for (const tool of tools) assert.equal(tool.annotations?.readOnlyHint, tool.name !== 'propose_fix', tool.name);
});

test('list_repeated_tasks gives the same ranking as the page', async () => {
  const answer = await read('list_repeated_tasks');
  const own = makeReport(log, findTasks(log), { hourlyRate: 38, weeksPerYear: 48, minRepeats: 4, logWeeks: 1 });
  assert.deepEqual(
    answer.tasks.map((t: any) => [t.task_id, t.times, t.people, t.cost_per_year]),
    own.tasks.map((t) => [t.id, t.runs, t.people, Math.round(t.cost.costPerYear)]),
  );
  assert.match(answer.note, /Made-up data/);
  const small = await read('list_repeated_tasks', { limit: 2, role: 'Bookkeeper', hourly_rate: 100 });
  assert.equal(small.tasks.length, 2);
});

test('get_task_evidence returns pages that cover every time once', async () => {
  const seen: number[] = [];
  let offset: number | null = 0;
  while (offset !== null) {
    const page: any = await read('get_task_evidence', { task_id: TOP, limit: 15, offset });
    assert.ok(page.times.length <= 15);
    seen.push(...page.times.map((time: any) => time.lines[0].line));
    offset = page.next_offset;
  }
  assert.equal(seen.length, 34);
  assert.equal(new Set(seen).size, 34);
});

test('estimate_savings states its assumption', async () => {
  const byKind = await read('estimate_savings', { task_id: TOP, fix_kind: 'automation' });
  assert.deepEqual([byKind.hours_now_per_week, byKind.hours_saved_per_week, byKind.saved_per_year], [4.13, 3.31, 6031]);
  assert.match(byKind.assumes[0], /80% of the time. That is a guess/);
  const own = await read('estimate_savings', { task_id: TOP, saved_share: 0.5, hourly_rate: 60, weeks_per_year: 50 });
  // 248 minutes / 60 x 0.5 x $60 x 50 weeks = $6,200.
  assert.equal(own.saved_per_year, 6200);
});

test('bad input is refused with a reason', async () => {
  await refused('list_repeated_tasks', { role: 'King' }, /role/);
  await refused('list_repeated_tasks', { limit: 21 }, /limit/);
  await refused('list_repeated_tasks', { hourly_rate: -1 }, /hourly_rate/);
  await refused('list_repeated_tasks', { surprise: true }, /surprise/);
  await refused('get_task_evidence', {}, /task_id/);
  await refused('get_task_evidence', { task_id: TOP, limit: 51 }, /limit/);
  await refused('get_task_evidence', { task_id: 'nope' }, /Call list_repeated_tasks/);
  await refused('get_task_evidence', { task_id: TOP, role: 'Team lead' }, /Leave out role/);
  await refused('estimate_savings', { task_id: TOP }, /fix_kind or saved_share/);
  await refused('estimate_savings', { task_id: TOP, saved_share: 1.5 }, /saved_share/);
  await refused('propose_fix', { task_id: TOP, fix_kind: 'magic', summary: SUMMARY }, /fix_kind/);
  await refused('propose_fix', { task_id: TOP, fix_kind: 'stop', summary: 'too short' }, /summary/);
  await refused('propose_fix', { task_id: TOP, fix_kind: 'stop', summary: SUMMARY, status: 'approved' }, /status/);
  await assert.rejects(readFile(file), 'a refused proposal is not saved');
});

test('propose_fix saves a proposal that stays waiting for a person', async () => {
  const { saved } = await read('propose_fix', { task_id: TOP, fix_kind: 'automation', summary: SUMMARY });
  assert.equal(saved.status, 'waiting for a person');
  await refused('propose_fix', { task_id: TOP, fix_kind: 'automation', summary: SUMMARY }, /already suggests/);
  await read('estimate_savings', { task_id: TOP, fix_kind: 'automation' });
  await read('propose_fix', { task_id: TOP, fix_kind: 'template', summary: SUMMARY });

  const onDisk = JSON.parse(await readFile(file, 'utf8'));
  assert.deepEqual(onDisk.map((p: any) => [p.id, p.fixKind, p.status]), [
    [1, 'automation', 'waiting for a person'],
    [2, 'template', 'waiting for a person'],
  ]);
});

test('the proposals file keeps quick calls apart, keeps a person\'s edits and never replaces a damaged file', async () => {
  const path = join(folder, 'other.json');
  const store = proposalFile(path);
  const idea = (taskId: string) => ({ taskId, taskName: taskId, fixKind: 'stop' as const, summary: SUMMARY, hoursSavedPerWeek: 1, assumedSavedShare: 0.9 });
  const made = await Promise.all(['a', 'b', 'c'].map((id) => store.add(idea(id))));
  assert.deepEqual(made.map((p) => p.id), [1, 2, 3]);

  await writeFile(path, JSON.stringify(made.map((p) => (p.id === 1 ? { ...p, status: 'approved' } : p))));
  await store.add(idea('d'));
  assert.deepEqual(JSON.parse(await readFile(path, 'utf8')).map((p: any) => p.status), ['approved', ...Array(3).fill('waiting for a person')]);

  await writeFile(path, JSON.stringify(Array.from({ length: MAX_PROPOSALS }, (_, n) => ({ ...made[0]!, id: n + 1, taskId: `t${n}` }))));
  await assert.rejects(store.add(idea('one more')), /already 100 proposals/);

  await writeFile(path, 'not json');
  await assert.rejects(store.add(idea('e')), /damaged/);
  assert.equal(await readFile(path, 'utf8'), 'not json');
});
