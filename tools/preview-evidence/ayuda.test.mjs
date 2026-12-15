import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const program = fileURLToPath(new URL('./preview.mjs', import.meta.url));
const help = "Usage:\n  node tools/preview-evidence/preview.mjs record PREVIEW SOURCE_COMMIT\n  node tools/preview-evidence/preview.mjs verify PREVIEW MANIFEST [PIN]\n  node tools/preview-evidence/preview.mjs verify-details ROOT MANIFEST [PIN]\n";

function run(...args) {
  const p = spawnSync(process.execPath, [program, ...args], { encoding: 'utf8', timeout: 5000 });
  assert.ifError(p.error);
  return [p.status, p.stdout, p.stderr];
}

for (const flag of ['--help', '-h']) {
  test(flag + ' solo muestra la ayuda de los tres modos', () => {
    assert.deepEqual(run(flag), [0, help, '']);
  });
}

test('sin argumentos, con un modo o variantes no exactas mantienen usage', () => {
  for (const args of [[], ['--help', 'record'], ['-h', 'verify'], ['record', '--help'], ['--HELP'], ['--help=1']]) {
    assert.deepEqual(run(...args), [2, '', 'INVALID: usage\n'], JSON.stringify(args));
  }
});

test('record válido conserva el resultado', t => {
  const dir = mkdtempSync(join(tmpdir(), 'preview-help-synthetic-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const [status, out, err] = run('record', dir, '1'.repeat(40));
  assert.deepEqual([status, err], [0, '']);
  assert.equal(createHash('sha256').update(out).digest('hex'),
    '94b1aa9793b2d2d9c42a53e2a04c5b2a3c73b144308b6bf2b98faccbb6a6204d');
});
