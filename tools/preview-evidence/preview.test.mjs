import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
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

function seal(f) {
  const bytes = record(f.root, source);
  writeFileSync(f.manifest, bytes);
  return hash(bytes);
}
function details(f, pin, rc = 1) {
  const cli = fileURLToPath(new URL('./preview.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [cli, 'verify-details', f.root, f.manifest,
    ...(pin === undefined ? [] : [pin])], {encoding: 'utf8', timeout: 2500});
  assert.ifError(result.error);
  assert.equal(result.status, rc, 'verify-details CLI exit code: ' + result.stderr);
  assert.equal(result.stderr, '');
  return {bytes: result.stdout, payload: JSON.parse(result.stdout)};
}
const result = (patch = {}) => ({verdict: 'MISMATCH', complete: true, added: [],
  removed: [], changed: [], out_of_scope_count: 0, reason: null, ...patch});

test('details distinguish changed bytes from an excluded directory without walking it', t => {
  const f = fixture(t), subject = join(f.root, 'index.html');
  writeFileSync(subject, 'a');
  const pin = seal(f);
  writeFileSync(subject, 'b');
  assert.deepEqual(details(f, pin).payload, result({changed: ['index.html']}));
  writeFileSync(subject, 'a');
  mkdirSync(join(f.root, 'excluded-canary'));
  // A symlink inside the excluded directory would abort if the walker entered it.
  symlinkSync(f.manifest, join(f.root, 'excluded-canary', 'hidden-link'));
  const checked = details(f, pin);
  assert.deepEqual(checked.payload, result({out_of_scope_count: 1}));
  assert.doesNotMatch(checked.bytes, /excluded-canary|hidden-link/);
  assert.equal(verify(f.root, f.manifest, pin), 'MISMATCH');
  assert.throws(() => record(f.root, source), /extra_path/);
  mkdirSync(join(f.root, 'assets'));
  writeFileSync(join(f.root, 'assets', 'extra.svg'), 'fixture');
  assert.deepEqual(details(f, pin).payload, result({added: ['assets/extra.svg'], out_of_scope_count: 1}));
});

test('details distinguish removals and modifications with deterministic bytes', t => {
  const a = fixture(t), b = fixture(t);
  const docs = ['index.html', '404.html', 'main.js'];
  let baseline;
  for (const [f, ordered] of [[a, docs], [b, docs.toReversed()]]) {
    for (const name of ordered) writeFileSync(join(f.root, name), name);
    const pin = seal(f);
    rmSync(join(f.root, 'main.js'));
    for (const name of ordered.filter(name => name !== 'main.js')) writeFileSync(join(f.root, name), 'changed');
    const got = details(f, pin);
    assert.deepEqual(got.payload, result({removed: ['main.js'], changed: ['404.html', 'index.html']}));
    if (baseline === undefined) baseline = got.bytes;
    else assert.equal(got.bytes, baseline);
  }
});

test('details requires a matching pin and returns before inspecting the tree when it differs', t => {
  const f = fixture(t);
  writeFileSync(join(f.root, 'index.html'), 'fixture');
  const pin = seal(f);
  assert.deepEqual(details(f, pin, 0).payload, result({verdict: 'MATCH'}));
  assert.deepEqual(details(f, undefined, 3).payload, result({verdict: 'UNANCHORED'}));
  rmSync(f.root, {recursive: true});
  const wrong = '9'.repeat(64);
  assert.notEqual(wrong, pin);
  assert.deepEqual(details(f, wrong).payload, result({complete: false,
    out_of_scope_count: null, reason: 'pin_mismatch'}));
  assert.deepEqual(details(f, pin).payload, result({complete: false,
    out_of_scope_count: null, reason: 'tree_unreadable'}));
});

test('details does not report partial success for non-regular entries or bounds', t => {
  const f = fixture(t), subject = join(f.root, 'index.html');
  writeFileSync(subject, 'fixture');
  const pin = seal(f);
  symlinkSync(f.manifest, join(f.root, 'synthetic-canary'));
  const unsafe = details(f, pin);
  assert.deepEqual(unsafe.payload, result({complete: false,
    out_of_scope_count: null, reason: 'non_regular_entry'}));
  assert.doesNotMatch(unsafe.bytes, /synthetic-canary/);
  rmSync(join(f.root, 'synthetic-canary'));
  const pipe = join(f.root, 'fixture-pipe');
  const fifo = spawnSync('mkfifo', [pipe], {encoding: 'utf8', timeout: 2000});
  assert.equal(fifo.status, 0, fifo.stderr);
  assert.deepEqual(details(f, pin).payload, result({complete: false,
    out_of_scope_count: null, reason: 'non_regular_entry'}));
  rmSync(pipe);
  truncateSync(subject, (8 << 20) + 1);
  assert.deepEqual(details(f, pin).payload, result({complete: false,
    out_of_scope_count: null, reason: 'size_or_count_limit'}));
});
