import { createHash } from 'node:crypto';
import { constants, openSync, closeSync, fstatSync, lstatSync, readSync, opendirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const schema = 'portfolio-preview-files/v1';
const maxFiles = 500, maxFile = 8 << 20, maxTotal = 64 << 20, maxManifest = 1 << 20;
const sha256 = /^[a-f0-9]{64}$/;
const gitSha = /^[a-f0-9]{40}$/;
const rootFiles = new Set('index.html 404.html robots.txt sitemap.xml site.webmanifest styles.css main.js contact-config.js favicon.svg preview.png'.split(' '));
const rootDirs = new Set(['assets', 'projects', 'panels']);
const hash = x => createHash('sha256').update(x).digest('hex');
const encode = m => JSON.stringify(m) + '\n';
const validPart = s => /^[A-Za-z0-9_.-]{1,128}$/.test(s) && !s.startsWith('.');
const validPath = p => typeof p === 'string' && p.length <= 512 &&
  p.split('/').every(validPart) &&
  (p.includes('/') ? rootDirs.has(p.split('/')[0]) : rootFiles.has(p));
const fail = reason => { throw new Error(reason); };

function regularBytes(path, expected, limit) {
  if (!expected.isFile() || expected.size > limit) fail('file_limit_or_type');
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const before = fstatSync(fd);
    if (!before.isFile() || before.dev !== expected.dev || before.ino !== expected.ino ||
        before.size !== expected.size) fail('file_changed');
    const bytes = Buffer.alloc(before.size + 1);
    let n = 0;
    while (n < bytes.length) {
      const got = readSync(fd, bytes, n, bytes.length - n, n);
      if (!got) break;
      n += got;
    }
    const after = fstatSync(fd);
    if (n !== before.size || before.size !== after.size || before.mtimeMs !== after.mtimeMs ||
      before.ctimeMs !== after.ctimeMs) fail('file_changed');
    return bytes.subarray(0, n);
  } finally {
    closeSync(fd);
  }
}

export function record(root, sourceSha) {
  if (typeof sourceSha !== 'string' || !gitSha.test(sourceSha)) fail('source_sha_invalid');
  if (!lstatSync(root).isDirectory()) fail('root_not_directory');
  const files = [];
  let count = 0, total = 0;
  function scan(dir, prefix) {
    const stream = opendirSync(dir);
    try {
      for (let entry; (entry = stream.readSync());) {
        if (++count > maxFiles * 4) fail('entry_limit');
        const name = entry.name;
        const rel = prefix ? prefix + '/' + name : name;
        if (!validPart(name) || rel.length > 512 || rel.split('/').length > 16) fail('path_invalid');
        const path = join(dir, name);
        const stat = lstatSync(path);
        if (stat.isDirectory()) {
          if (!prefix && !rootDirs.has(name)) fail('extra_path');
          scan(path, rel);
        } else if (stat.isFile()) {
          if (!validPath(rel)) fail('extra_path');
          if (files.length >= maxFiles || stat.size > maxFile || total + stat.size > maxTotal) fail('size_or_count_limit');
          const bytes = regularBytes(path, stat, maxFile);
          total += bytes.length;
          files.push({path: rel, size: bytes.length, sha256: hash(bytes)});
        } else {
          fail('non_regular_entry');
        }
      }
    } finally {
      stream.closeSync();
    }
  }
  scan(root, '');
  files.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  return encode({schema, sourceSha, files});
}

function parseManifest(bytes) {
  let m;
  try { m = JSON.parse(bytes.toString('utf8')); } catch { fail('manifest_json'); }
  if (m?.schema !== schema || typeof m.sourceSha !== 'string' || !gitSha.test(m.sourceSha) ||
      !Array.isArray(m.files) || m.files.length > maxFiles) fail('manifest_schema');
  let previous = '', total = 0;
  const files = m.files.map(f => {
    if (!validPath(f?.path) || f.path <= previous || !Number.isSafeInteger(f.size) ||
        f.size < 0 || f.size > maxFile || typeof f.sha256 !== 'string' || !sha256.test(f.sha256)) fail('manifest_row');
    previous = f.path;
    if ((total += f.size) > maxTotal) fail('manifest_size');
    return {path: f.path, size: f.size, sha256: f.sha256};
  });
  if (!bytes.equals(Buffer.from(encode({schema, sourceSha: m.sourceSha, files})))) fail('manifest_not_canonical');
  return m;
}

export function verify(root, manifest, pin) {
  if (pin !== undefined && (typeof pin !== 'string' || !sha256.test(pin))) fail('pin_invalid');
  if (resolve(manifest) === resolve(root) || resolve(manifest).startsWith(resolve(root) + '/')) fail('manifest_inside_preview');
  const bytes = regularBytes(manifest, lstatSync(manifest), maxManifest);
  const m = parseManifest(bytes);
  if (pin !== undefined && hash(bytes) !== pin) return 'MISMATCH';
  let actual;
  try { actual = record(root, m.sourceSha); } catch { return 'MISMATCH'; }
  if (!bytes.equals(Buffer.from(actual))) return 'MISMATCH';
  return pin === undefined ? 'UNANCHORED' : 'MATCH';
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [mode, root, input, pin, ...extra] = process.argv.slice(2);
  try {
    if (!root || !input || extra.length || !['record', 'verify'].includes(mode) ||
        (mode === 'record' && pin !== undefined)) fail('usage');
    if (mode === 'record') process.stdout.write(record(root, input));
    else {
      const result = verify(root, input, pin);
      console.log(result);
      process.exitCode = {MATCH: 0, MISMATCH: 1, UNANCHORED: 3}[result];
    }
  } catch (error) {
    console.error('INVALID:', error.code ?? error.message);
    process.exitCode = 2;
  }
}
