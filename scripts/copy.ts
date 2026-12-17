/* The Companion uses NSBudget's own screens and money rules, so both apps look and count the same.
   Never change anything in budget/ or shared/ here. Change it in NSBudget, then run: npm run copy
   "npm run copy -- check" only compares them. Both project folders must be next to each other. */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const HERE = join(import.meta.dirname, '..');
const FROM = join(HERE, '..', 'nsbudget-work');
/* Say which NSBudget version this copies, so a stale nsbudget-work is seen at once (6 Dec 2026: a publish once copied an old one). */
try { console.log('Copying from nsbudget-work at ' + execFileSync('git', ['-C', FROM, 'log', '-1', '--format=%h %s'], { encoding: 'utf8' }).trim().slice(0, 100)); } catch { console.log('Copying from nsbudget-work (its version could not be read)'); }

/* Left out: NSBudget's own start, lock, backups, Companion link, PIN and budget settings (they belong to the phone). Every other screen
   is in the Companion too (owner 9 Dec 2026: "Companion should support every feature once connected"). */
const LEFT_OUT = /^(main\.tsx|start\.ts|demo(Boot|Data|Mem)?\.tsx?|lock\.ts|backup|companion|core[\\/](pin|starter|bio)\.ts|ui[\\/](App|Backup|Pin|Settings|Setup)\.tsx)/;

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

const PARTS: [string, string, RegExp?][] = [['src', 'budget', LEFT_OUT], ['shared', 'shared'], ['public/app/brand', 'public/brand'], ['public/app/logos', 'public/logos'], ['public/app/helpers', 'public/helpers'], ['public/app/help-shots', 'public/help-shots']];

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
