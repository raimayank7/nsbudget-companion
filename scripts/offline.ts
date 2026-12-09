import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import type { Plugin } from 'vite';

/* Every library packed into the app. Their licences must be given to people with the app. */
const LIBRARIES = ['react', 'react-dom', 'scheduler', 'dexie', 'lucide-react', 'qr', 'fake-indexeddb', 'hucre', 'pdfjs-dist', 'tesseract.js', 'tesseract.js-core', '@fontsource-variable/plus-jakarta-sans', '@fontsource-variable/fraunces', '@fontsource-variable/inter', '@fontsource-variable/figtree', '@fontsource-variable/manrope'];

function licences(): string {
  const parts = ['This app uses these open-source libraries. Thank you to the people who make them.'];
  for (const name of LIBRARIES) {
    const dir = resolve('node_modules', name);
    const { version, license } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { version: string; license: string };
    const texts = ['LICENSE', 'LICENSE.md', 'LICENSE-MIT', 'NOTICE'].map((f) => join(dir, f)).filter((f) => existsSync(f)).map((f) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n').trim());
    if (!texts.length) throw new Error('No licence text found for ' + name);
    parts.push(`${'='.repeat(60)}\n${name} ${version} (${license})\n${'='.repeat(60)}\n\n${texts.join('\n\n')}`);
  }
  /* parts that are not libraries: the logos and the bill-reading data (scripts/licences, legal review 6 Dec 2026) */
  const extra = resolve('scripts', 'licences');
  if (existsSync(extra)) for (const f of readdirSync(extra).filter((x) => x.endsWith('.txt')).sort()) {
    parts.push(`${'='.repeat(60)}\n${f.replace(/\.txt$/, '')}\n${'='.repeat(60)}\n\n${readFileSync(join(extra, f), 'utf8').replace(/\r\n/g, '\n').trim()}`);
  }
  return parts.join('\n\n') + '\n';
}

/* Writes licences.txt, then sw.js with the list of every app file and its SHA-256. */
export function offline(folder: string, name: string): Plugin {
  let out = '';
  return {
    name: 'offline-files',
    apply: 'build',
    configResolved(c) {
      out = resolve(c.root, c.build.outDir, folder);
    },
    closeBundle() {
      writeFileSync(join(out, 'licences.txt'), licences());
      /* bill photos: Tesseract's worker, engine and English data under ocr/, fetched only when a photo is read */
      if (existsSync(resolve('node_modules', 'tesseract.js'))) {
        mkdirSync(join(out, 'ocr'), { recursive: true });
        for (const [from, to] of [['tesseract.js/dist/worker.min.js', 'worker.min.js'], ['tesseract.js-core/tesseract-core-lstm.wasm.js', 'tesseract-core-lstm.wasm.js'],
          ['tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js'], ['@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'eng.traineddata.gz']] as const) copyFileSync(resolve('node_modules', from), join(out, 'ocr', to));
      }
      const files: [string, string][] = [];
      const walk = (dir: string): void => {
        for (const f of readdirSync(dir).sort()) {
          const path = join(dir, f);
          if (statSync(path).isDirectory()) { if (relative(out, path) !== 'ocr') walk(path); }
          else if (f !== 'sw.js') files.push([relative(out, path).replace(/\\/g, '/'), createHash('sha256').update(readFileSync(path)).digest('hex')]);
        }
      };
      walk(out);
      const version = createHash('sha256').update(JSON.stringify(files)).digest('hex').slice(0, 12);
      const sw = readFileSync(new URL('./sw.js', import.meta.url), 'utf8')
        .replace('__NAME__', () => name).replace('__VERSION__', () => version).replace('/*FILES*/[]', () => JSON.stringify(files));
      writeFileSync(join(out, 'sw.js'), sw);
    },
  };
}
