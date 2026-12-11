// Fails when non-test UI code imports storage/ or a tracked file under src/ is not LF.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const problems = [];

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      walk(path);
    } else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) {
      if (/from\s+['"][^'"]*storage\//.test(readFileSync(path, 'utf8'))) {
        problems.push(`${path}: UI imports storage/ (use app/ services)`);
      }
    }
  }
}
walk('src/ui');

const eol = execFileSync('git', ['ls-files', '--eol', 'src'], { encoding: 'utf8' });
for (const line of eol.split('\n').filter(Boolean)) {
  const [index] = line.split(/\s+/);
  if (index !== 'i/lf' && index !== 'i/none' && index !== 'i/-text') {
    problems.push(`${line.split('\t').pop()}: line endings ${index} (expected i/lf)`);
  }
}

if (problems.length > 0) {
  console.error('check-boundaries: FAILED');
  for (const problem of problems) {
    console.error(`  - ${problem}`);
  }
  process.exit(1);
}
console.log('check-boundaries: OK');
