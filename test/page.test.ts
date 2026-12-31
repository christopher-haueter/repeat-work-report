import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Window } from 'happy-dom';
import { buildPage } from '../scripts/build-page.ts';
import { log } from '../src/data/log.ts';
import type { LogRow } from '../src/data/types.ts';
import { restore, START } from '../src/ui/state.ts';
import { mount, type Store } from '../src/ui/page.ts';

const built = await buildPage();
/** The page's fixed HTML without its style and script, so tests can start it themselves. */
const html = built.replace(/<style>[\s\S]*<\/style>/, '').replace(/<script>[\s\S]*<\/script>/, '').replace(/<link[^>]*>/g, '');

function memoryStore(first: string | null = null): Store & { saved: string | null } {
  return {
    saved: first,
    getItem() { return this.saved; },
    setItem(_key, value) { this.saved = value; },
  };
}

function open(store?: Store, rows: readonly LogRow[] = log) {
  const window = new Window();
  window.document.write(html);
  const doc = window.document as unknown as Document;
  mount(doc, rows, 1, store);
  const get = (id: string) => {
    const node = doc.getElementById(id);
    assert.ok(node, `no element ${id}`);
    return node;
  };
  const set = (id: string, value: string) => {
    const field = get(id) as HTMLInputElement;
    field.value = value;
    field.dispatchEvent(new window.Event(id === 'role' ? 'change' : 'input') as unknown as Event);
  };
  return { doc, get, set, text: (id: string) => get(id).textContent ?? '', click: (id: string) => get(id).click(), window };
}

const FIRST = 'email-spreadsheet-invoice-total';
const SECOND = 'order-system-crm-order-status';

test('opens on the finding, with the first task picked and its log lines shown', () => {
  const page = open();
  assert.equal(page.text('finding'), 'Copying invoice totals from email to a spreadsheet costs this team about $7,500 a year');
  assert.match(page.text('summary'), /34 times in one week and took 2 people 4\.1 hours/);
  assert.equal(page.doc.querySelectorAll('#ranking tr').length, 9);
  assert.equal(page.get(`pick-${FIRST}`).getAttribute('aria-pressed'), 'true');
  assert.equal(page.doc.querySelectorAll('#evidence-rows tr').length, 12);
  assert.match(page.text('fixes'), /Nothing here yet/);
});

test('says what is made up and what AI did', () => {
  const notice = open().doc.querySelector('.notice')!.textContent!;
  assert.match(notice, /work sample/);
  assert.match(notice, /data is made up/);
  assert.match(notice, /built with AI coding agents/);
  assert.match(notice, /prepared in advance/);
});

test('picking a task shows its own score, lines and fix', () => {
  const page = open();
  page.click(`pick-${SECOND}`);
  assert.match(page.text('detail'), /Retyping order status into the CRM/);
  assert.match(page.text('detail'), /Use an existing tool/);
  assert.match(page.text('evidence-title'), /Retyping order status/);
  assert.equal(page.text('show-all'), 'Show all 37 times');
  page.click('show-all');
  assert.equal(page.doc.querySelectorAll('#evidence-rows tr').length, 74);
  assert.equal(page.get('show-all').hidden, true);
});

test('accept, undo, dismiss, undo', () => {
  const page = open();
  page.click('accept');
  assert.equal(page.doc.querySelectorAll('#fixes li').length, 1);
  // 248 minutes is 4.13 hours. 80% of that is 3.3 hours, or $6,031 a year at $38 and 48 weeks.
  assert.equal(page.text('fixes-total'), '3.3 hours a week in all, or $6,031 a year.');
  assert.match(page.text('ranking'), /Accepted/);
  assert.equal(page.doc.getElementById('accept'), null);
  assert.equal(page.doc.activeElement?.id, 'undo');

  page.click('undo');
  assert.equal(page.doc.querySelectorAll('#fixes li').length, 0);
  assert.equal(page.text('said'), 'Undone.');
  assert.doesNotMatch(page.text('ranking'), /Accepted/);

  page.click('dismiss');
  assert.match(page.text('detail'), /Dismissed\./);
  assert.equal(page.doc.querySelectorAll('#fixes li').length, 0);
  page.click('undo');
  assert.ok(page.get('accept'));
});

test('accepted fixes are ordered by hours saved, and can be undone from the list', () => {
  const page = open();
  page.click(`pick-${SECOND}`);
  page.click('accept');
  page.click(`pick-${FIRST}`);
  page.click('accept');
  const names = () => [...page.doc.querySelectorAll('#fixes li b')].map((b) => b.textContent);
  assert.deepEqual(names(), ['Copying invoice totals from email to a spreadsheet', 'Retyping order status into the CRM']);
  page.click(`remove-${FIRST}`);
  assert.deepEqual(names(), ['Retyping order status into the CRM']);
});

test('the rate changes the cost, and a bad number changes nothing', () => {
  const page = open();
  page.set('rate', '76');
  assert.match(page.text('finding'), /about \$15,100 a year/);
  for (const bad of ['', '0', '501', 'abc']) {
    page.set('rate', bad);
    assert.match(page.text('finding'), /about \$15,100 a year/);
    assert.match(page.text('rate-problem'), /from 1 to 500/);
  }
  page.set('repeats', '4.5');
  assert.match(page.text('repeats-problem'), /whole number/);
  page.click('reset');
  assert.match(page.text('finding'), /about \$7,500 a year/);
  assert.equal(page.text('rate-problem'), '');
});

test('the role filter and minimum repeats change the list, and an empty list says so', () => {
  const page = open();
  page.set('role', 'Support agent');
  assert.match(page.text('finding'), /costs the support agent role/);
  assert.equal(page.doc.querySelectorAll('#ranking tr').length, 4);
  page.set('repeats', '50');
  assert.equal(page.get('nothing').hidden, false);
  assert.equal(page.get('results').hidden, true);
  assert.equal(page.text('finding'), 'No task repeats that often');
  page.click('reset');
  assert.equal(page.get('results').hidden, false);
});

test('an accepted fix stays on the list when a filter hides its task', () => {
  const page = open();
  page.click('accept');
  page.set('role', 'Support agent');
  assert.equal(page.text('fixes-total'), '3.3 hours a week in all, or $6,031 a year.');
});

test('a task with no prepared fix can be left alone', () => {
  const page = open();
  page.click('pick-meeting-check-morning');
  assert.match(page.text('detail'), /No fix prepared/);
  assert.equal(page.doc.getElementById('accept'), null);
});

test('choices are remembered, and the page works when storage is broken', () => {
  const store = memoryStore();
  const page = open(store);
  page.set('rate', '50');
  page.click('accept');
  const again = open(memoryStore(store.saved));
  assert.equal((again.get('rate') as HTMLInputElement).value, '50');
  assert.equal(again.doc.querySelectorAll('#fixes li').length, 1);

  const broken: Store = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  const still = open(broken);
  still.click('accept');
  assert.equal(still.doc.querySelectorAll('#fixes li').length, 1);
});

test('damaged saved choices fall back to the start', () => {
  assert.deepEqual(restore(null), START);
  assert.deepEqual(restore('not json'), START);
  assert.deepEqual(restore('null'), START);
  assert.deepEqual(restore('{"hourlyRate":-5,"minRepeats":"x","role":"King","decisions":{"a":"maybe"}}'), START);
});

test('text from the log is shown as text, never as HTML', () => {
  const nasty = '<img src=x onerror=alert(1)> note';
  const rows = log.slice(0, 5).map((row, n) => ({ ...row, person: 'Bookkeeper', app: 'Email', item: nasty, start: `2026-11-16T1${n}:00` }));
  const page = open(undefined, rows);
  assert.equal(page.doc.querySelectorAll('main img').length, 0);
  assert.match(page.text('evidence-rows'), /<img src=x/);
});

test('the built page is one file and stays inside a sandbox', () => {
  assert.doesNotMatch(built, /<script[^>]+src=/);
  assert.doesNotMatch(built, /\/\* (STYLE|SCRIPT) \*\//);
  assert.deepEqual([...built.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => new URL(m[1]!).host), ['fonts.googleapis.com']);
  assert.doesNotMatch(built, /\b(fetch|alert|confirm|prompt|XMLHttpRequest|WebSocket|innerHTML|eval)\s*[(=]|window\.(open|print)|sk-ant/);
  assert.equal(built.match(/<\/script>/g)?.length, 1);
});

test('the built script runs by itself and fills the page', () => {
  const script = built.match(/<script>([\s\S]*)<\/script>/)![1]!;
  const window = new Window();
  window.document.write(html);
  new Function('window', 'document', script)(window, window.document);
  assert.match(window.document.getElementById('finding')!.textContent, /about \$7,500 a year/);
});
