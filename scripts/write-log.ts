import { writeFileSync } from 'node:fs';
import { makeLog } from '../src/data/make-log.ts';

const { rows } = makeLog();
const file = new URL('../src/data/log.json', import.meta.url);
writeFileSync(file, `[\n${rows.map((row) => `  ${JSON.stringify(row)}`).join(',\n')}\n]\n`);
console.log(`Wrote ${rows.length} rows to src/data/log.json`);
