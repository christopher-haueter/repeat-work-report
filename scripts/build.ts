import { mkdir, writeFile } from 'node:fs/promises';
import { buildPage } from './build-page.ts';

const dist = new URL('../dist/', import.meta.url);
const page = await buildPage();
await mkdir(dist, { recursive: true });
await writeFile(new URL('index.html', dist), page);
console.log(`Wrote dist/index.html, ${Math.round(Buffer.byteLength(page) / 1024)} KB`);
