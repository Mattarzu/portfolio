import assert from "node:assert/strict";
import { readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { createRequire } from "node:module";

const root = realpathSync("piezas");
const read = path => readFileSync(path, "utf8");
const html = read(join(root, "index.html"));
const home = read("index.html");
const sizes = { reel: [1200,630], og: [1200,630], cuadrado: [1080,1080], vertical: [1080,1920] };

function ids(source, name) {
  const found = new Set();
  for (const [, id] of source.matchAll(/\sid\s*=\s*["']([^"']+)["']/gi)) {
    assert(!found.has(id), `${name}: ID duplicado ${id}`);
    found.add(id);
  }
  return found;
}

function check(source, path, scope = ids(source, path)) {
  const content = source.replaceAll('xmlns="http://www.w3.org/2000/svg"', "");
  assert.doesNotMatch(content, /(?:https?:|wss?:|\/\/[^\s]|@import\b|\b(?:fetch|WebSocket|XMLHttpRequest|sendBeacon|srcset)\b)/i, path);
  const references = [
    ...content.matchAll(/\b(?:src|href|poster|action)\s*=\s*["']([^"']*)["']/gi),
    ...content.matchAll(/\burl\(\s*["']?([^"')\s]+)["']?\s*\)/gi)
  ];
  for (const [, ref] of references) {
    if (ref === "data:image/svg+xml;charset=utf-8," && path === join(root, "galeria.js")) continue;
    assert(ref && !/^(?:[a-z]+:|\/)/i.test(ref), `Recurso externo: ${ref}`);
    const [file, anchor] = ref.split("#");
    let targets = scope;
    if (file) {
      const target = realpathSync(resolve(dirname(path), file));
      assert(target.startsWith(root + sep) && statSync(target).isFile(), ref);
      if (anchor) targets = ids(read(target), target);
    }
    if (anchor) assert(targets.has(anchor), `Referencia inexistente: ${ref}`);
  }
}

for (const file of readdirSync(root, { recursive: true })) {
  const path = join(root, file);
  assert(realpathSync(path).startsWith(root + sep));
  if (statSync(path).isDirectory()) continue;
  assert(/\.(?:html|js|css|svg)$/.test(file), file);
  const source = read(path);
  check(source, path);
}

const { proyectos, formatos, descripciones, svg } = createRequire(import.meta.url)(join(root, "arte.js"));
assert.deepEqual(formatos, sizes);
assert.deepEqual(proyectos.map(([name]) => name), ["AgentScan", "Agent Ledger", "Redwatch", "VerifAudit Core", "Economy"]);
const pageIds = ids(html, "galería");
for (const [key, [w,h]] of Object.entries(sizes)) {
  assert(pageIds.has(key), key);
  if (key !== "reel") {
    assert(html.includes(`<img id="${key}" width="${w}" height="${h}"`), key);
    assert(html.includes(`data-png="${key}"`), key);
  }
  for (const [i, [name]] of proyectos.entries()) {
    const image = svg(key, i);
    for (const field of proyectos[i].slice(0, 5)) {
      assert(descripciones[i].includes(field.replace(/\s+/g, " ")), field);
    }
    assert(image.includes(`<title>${descripciones[i]}</title>`), key);
    assert(home.includes(`<h3>${name}</h3>`) && image.includes(name), name);
    assert(image.includes(`width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"`), key);
    check(image, join(root, key + ".svg"));
    if (key === "reel") {
      ids(html + image, "reel integrado");
      assert.notEqual(image, svg(key, i, 0.25));
    }
  }
}
console.log("OK · 5 proyectos × 4 formatos · medidas, IDs, enlaces y recursos locales");
