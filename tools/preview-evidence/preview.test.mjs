import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, symlinkSync, truncateSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { record, verify } from './preview.mjs';

const source = '1'.repeat(40);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'preview-test-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  const root = join(dir, 'dist');
  const manifest = join(dir, 'manifest.json');
  mkdirSync(root);
  return {dir, root, manifest};
}
test('different creation orders yield identical manifest bytes', t => {
  const a = fixture(t), b = fixture(t);
  for (const [f, order] of [[a, ['main.js', 'index.html']], [b, ['index.html', 'main.js']]]) {
    for (const name of order) writeFileSync(join(f.root, name), name);
  }
  assert.equal(record(a.root, source), record(b.root, source));
  const m = JSON.parse(record(a.root, source));
  assert.equal(m.files[0].sha256, hash('index.html'));
  assert.equal(m.files[0].size, 10);
});
test('pinned, unanchored, changed bytes and rebuilt manifest', t => {
  const {root, manifest} = fixture(t);
  const file = join(root, 'index.html');
  writeFileSync(file, 'a');
  const bytes = record(root, source), pin = hash(bytes);
  writeFileSync(manifest, bytes);
  assert.equal(verify(root, manifest, pin), 'MATCH');
  assert.equal(verify(root, manifest), 'UNANCHORED');
  writeFileSync(file, 'b');
  assert.equal(verify(root, manifest, pin), 'MISMATCH');
  writeFileSync(manifest, record(root, source));
  assert.equal(verify(root, manifest, pin), 'MISMATCH');
  rmSync(file);
  assert.equal(verify(root, manifest), 'MISMATCH');
});
test('extra allowed file produces mismatch; backend rejected separately', t => {
  const {root, manifest} = fixture(t);
  const bytes = record(root, source);
  writeFileSync(manifest, bytes);
  writeFileSync(join(root, 'index.html'), 'a');
  assert.equal(verify(root, manifest, hash(bytes)), 'MISMATCH');
  mkdirSync(join(root, 'docs'));
  assert.throws(() => record(root, source), /extra_path/);
});
test('symlink root and entries are rejected', t => {
  const {root, dir} = fixture(t);
  symlinkSync(root, join(dir, 'alias'));
  assert.throws(() => record(join(dir, 'alias'), source), /root_not_directory/);
  symlinkSync(join(dir, 'not-present'), join(root, 'main.js'));
  assert.throws(() => record(root, source), /non_regular_entry/);
});
test('strict manifest rejects repeated rows and duplicate keys', t => {
  const {root, manifest} = fixture(t);
  writeFileSync(join(root, 'index.html'), 'a');
  const bytes = record(root, source);
  const m = JSON.parse(bytes);
  m.files.push(m.files[0]);
  writeFileSync(manifest, JSON.stringify(m) + '\n');
  assert.throws(() => verify(root, manifest), /manifest_row/);
  writeFileSync(manifest, bytes.replace('"files":', '"sourceSha":"' + source + '","files":'));
  assert.throws(() => verify(root, manifest), /manifest_not_canonical/);
});
test('8 MiB exact accepted, one byte over rejected', t => {
  const {root} = fixture(t);
  const file = join(root, 'main.js');
  writeFileSync(file, '');
  truncateSync(file, 8 << 20);
  assert.equal(JSON.parse(record(root, source)).files[0].size, 8 << 20);
  truncateSync(file, (8 << 20) + 1);
  assert.throws(() => record(root, source), /size_or_count_limit/);
});
test('500 files exact accepted, one more rejected', t => {
  const {root} = fixture(t);
  const assets = join(root, 'assets');
  mkdirSync(assets);
  for (let i = 0; i < 500; ++i) writeFileSync(join(assets, i + '.txt'), '');
  assert.equal(JSON.parse(record(root, source)).files.length, 500);
  writeFileSync(join(assets, 'extra.txt'), '');
  assert.throws(() => record(root, source), /size_or_count_limit/);
});
test('64 MiB exact accepted, one byte over total rejected', t => {
  const {root} = fixture(t);
  const assets = join(root, 'assets');
  mkdirSync(assets);
  for (let i = 0; i < 8; ++i) {
    const file = join(assets, i + '.bin');
    writeFileSync(file, '');
    truncateSync(file, 8 << 20);
  }
  assert.equal(JSON.parse(record(root, source)).files.reduce((n, f) => n + f.size, 0), 64 << 20);
  writeFileSync(join(assets, 'extra.txt'), 'a');
  assert.throws(() => record(root, source), /size_or_count_limit/);
});
