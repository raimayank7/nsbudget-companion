/* The Companion uses NSBudget's own screens and money rules, so both apps look and count the same.
   Never change anything in budget/ or shared/ here. Change it in NSBudget, then run: npm run copy
   "npm run copy -- check" only compares them. Both project folders must be next to each other. */
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const HERE = join(import.meta.dirname, '..');
const FROM = join(HERE, '..', 'nsbudget-work');

/* NSBudget's own parts. The Companion has no backups, PIN, setup, history, settings or statement import. */
const LEFT_OUT = /^(main\.tsx|lock\.ts|backup|companion|import|core[\\/](pin|starter|bio)\.ts|ui[\\/](App|Backup|Buddy|Import|ImportSheet|Pin|Settings|Setup)\.tsx)/;

function files(dir: string, skip?: RegExp): Map<string, string> {
  const out = new Map<string, string>();
  const walk = (at: string): void => {
    for (const f of existsSync(at) ? readdirSync(at) : []) {
      const path = join(at, f);
      const name = relative(dir, path);
      if (skip?.test(name)) continue;
      if (statSync(path).isDirectory()) walk(path);
      else out.set(name, readFileSync(path).toString('base64'));
    }
  };
  walk(dir);
  return out;
}

const PARTS: [string, string, RegExp?][] = [['src', 'budget', LEFT_OUT], ['shared', 'shared'], ['public/app/brand', 'public/brand'], ['public/app/logos', 'public/logos']];

let different = 0;
for (const [from, to, skip] of PARTS) {
  const want = files(join(FROM, from), skip);
  if (!want.size) throw new Error('NSBudget was not found next to this folder.');
  if (process.argv[2] !== 'check') {
    rmSync(join(HERE, to), { recursive: true, force: true });
    for (const name of want.keys()) cpSync(join(FROM, from, name), join(HERE, to, name));
  }
  const have = files(join(HERE, to));
  for (const name of new Set([...want.keys(), ...have.keys()])) {
    if (want.get(name) === have.get(name)) continue;
    different++;
    console.log('Different:', join(to, name));
  }
  console.log(`${to}: ${want.size} files`);
}
console.log(different ? `${different} different. Run: npm run copy` : 'Both copies are the same.');
process.exit(different ? 1 : 0);
