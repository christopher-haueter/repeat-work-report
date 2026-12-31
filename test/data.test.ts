import assert from 'node:assert/strict';
import { test } from 'node:test';
import { log } from '../src/data/log.ts';
import { makeLog } from '../src/data/make-log.ts';
import { startMinute } from '../src/data/time.ts';
import { ROLES } from '../src/data/types.ts';

test('the saved log is exactly what the seeded script makes', () => {
  assert.deepEqual(log, makeLog().rows);
  assert.notDeepEqual(makeLog(7).rows, log);
});

test('the log is one working week for eight people, shown by role only', () => {
  assert.ok(log.length >= 400 && log.length <= 600, `${log.length} rows`);
  assert.equal(new Set(log.map((row) => row.person)).size, 8);
  for (const row of log) {
    assert.ok(ROLES.includes(row.role));
    assert.match(row.person, new RegExp(`^${row.role}( \\d)?$`));
    assert.match(row.start, /^2026-11-(16|17|18|19|20)T(08|09|1\d):\d\d$/);
    assert.ok(Number.isInteger(row.minutes) && row.minutes > 0);
  }
});

test('nobody does two things at the same time', () => {
  for (const rows of Map.groupBy(log, (row) => row.person).values()) {
    rows.slice(1).forEach((row, index) => {
      const before = rows[index]!;
      assert.ok(startMinute(row.start) >= startMinute(before.start) + before.minutes, `rows ${before.id} and ${row.id} overlap`);
    });
  }
});
