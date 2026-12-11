// Fails when a task branch (tNN-slug) changes files outside the "## Pliki" list of its spec.
// Usage: node scripts/check-scope.mjs [baseRef]   (default baseRef: origin/main)
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

const baseRef = process.argv[2] ?? process.env.BASE_REF ?? 'origin/main';
const branch = process.env.GITHUB_HEAD_REF || git('rev-parse', '--abbrev-ref', 'HEAD');
const match = /^t(\d+[a-z]?)-/i.exec(branch);

if (!match) {
  console.log(`check-scope: branch "${branch}" is not a task branch (tNN-slug); skipped.`);
  process.exit(0);
}

const taskId = `T${match[1]}`.toLowerCase();
const specName = readdirSync('docs/tasks').find(
  (name) => name.toLowerCase().startsWith(`${taskId}-`) && !name.endsWith('.plan.md'),
);
if (!specName) {
  console.error(
    `check-scope: no spec docs/tasks/${taskId.toUpperCase()}-*.md for branch "${branch}".`,
  );
  process.exit(1);
}

const spec = readFileSync(`docs/tasks/${specName}`, 'utf8');
const section = /^## Pliki\s*$([\s\S]*?)(?=^## )/m.exec(spec);
if (!section) {
  console.error(`check-scope: docs/tasks/${specName} has no "## Pliki" section.`);
  process.exit(1);
}

const patterns = [...section[1].matchAll(/`([^`\s]+)`/g)]
  .map((m) => m[1])
  .filter((token) => token.includes('/') || /\.[a-z0-9]+$/i.test(token));

const toRegExp = (pattern) =>
  new RegExp(
    `^${pattern
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*\*/g, '\u0000')
      .replace(/\*/g, '[^/]*')
      .replace(/\u0000/g, '.*')}${pattern.endsWith('/') ? '.*' : ''}$`,
  );
const allowed = patterns.map(toRegExp);

const changed = git('diff', '--name-only', `${baseRef}...HEAD`).split('\n').filter(Boolean);
const outside = changed.filter((file) => !allowed.some((re) => re.test(file)));

console.log(
  `check-scope: ${changed.length} changed file(s) vs ${baseRef}; spec docs/tasks/${specName}.`,
);
if (outside.length > 0) {
  console.error('check-scope: files outside "## Pliki":');
  for (const file of outside) {
    console.error(`  - ${file}`);
  }
  process.exit(1);
}
console.log('check-scope: OK');
