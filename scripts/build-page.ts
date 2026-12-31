import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = new URL('../', import.meta.url);
const read = (path: string) => readFile(new URL(path, root), 'utf8');

/** Makes the whole page as one HTML string, readable and not minified. */
export async function buildPage(): Promise<string> {
  const bundle = await build({
    entryPoints: [fileURLToPath(new URL('src/ui/main.ts', root))],
    bundle: true,
    write: false,
    format: 'iife',
    target: 'es2024',
    // Without this, text such as "</script>" in the data could end the script early.
    supported: { 'inline-script': false },
  });
  const [html, css] = await Promise.all([read('src/ui/page.html'), read('src/ui/style.css')]);
  // Functions, because "$" has a special meaning in replacement strings.
  return html
    .replace('/* STYLE */', () => `\n${css}`)
    .replace('/* SCRIPT */', () => `\n${bundle.outputFiles[0]!.text}`);
}
