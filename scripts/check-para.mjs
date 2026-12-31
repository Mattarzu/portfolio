// Validación offline, sin navegador ni dependencias de npm.
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";

const root = fileURLToPath(new URL("../", import.meta.url));
const page = resolve(root, "para/index.html");
const read = file => readFileSync(file, "utf8");
const html = read(page);
const ids = source => Array.from(source.matchAll(/\sid\s*=\s*["']([^"']+)["']/gi), m => m[1]);
const routes = ["clientes", "reclutadores", "builders"];
const sections = [...html.matchAll(/<section\b[^>]*>([\s\S]*?)<\/section>/gi)].map(m => m[0]);
assert.deepEqual(sections.map(section => ids(section)[0]), routes);

function checkIds(source) {
  const list = ids(source);
  const unique = new Set(list);
  assert.equal(unique.size, list.length, "IDs duplicados en la página");
  for (const [, id] of source.matchAll(/aria-labelledby="([^"]+)"/g)) {
    assert.ok(unique.has(id), `Falta el título #${id}`);
  }
  return unique;
}

let checked = 0;
function checkLink(ref, source = page) {
  assert.ok(ref && !/^(?:[a-z]+:|\/)|\\/i.test(ref), `Se esperaba una ruta local relativa: ${ref}`);
  const [path, fragment] = ref.split("#");
  let file = path ? resolve(dirname(source), decodeURIComponent(path.split("?")[0])) : source;
  assert.ok(!relative(root, file).startsWith(".."), `Fuera del sitio: ${ref}`);
  if (file.endsWith("/") || statSync(file).isDirectory()) file = resolve(file, "index.html");
  assert.ok(statSync(file).isFile(), `Archivo inexistente: ${ref}`);
  if (fragment) assert.ok(ids(read(file)).includes(decodeURIComponent(fragment)), `Destino inexistente: ${ref}`);
  checked++;
}

checkIds(html);
assert.match(html, /default-src 'none'/);
assert.doesNotMatch(html, /\b(?:srcset|ping|srcdoc)\s*=|<base\b/i);
for (const [, ref] of html.matchAll(/\b(?:href|src|poster|action)\s*=\s*["']([^"']*)["']/gi)) checkLink(ref);
for (const source of [html, read(resolve(root, "para/para.css")), read(resolve(root, "para/para.js")), read(resolve(root, "para/escenas.js"))]) {
  assert.doesNotMatch(source, /(?:https?|wss?):|["']\/\/|@import\b|\b(?:fetch|WebSocket|EventSource|XMLHttpRequest|sendBeacon|import)\s*\(/i, "Recurso externo o carga dinámica");
}
const css = resolve(root, "para/para.css");
assert.match(read(css), /prefers-reduced-motion:\s*reduce/);
for (const [, ref] of read(css).matchAll(/url\(\s*["']?([^"')\s]+)/gi)) checkLink(ref, css);

const nav = html.match(/<nav\b[^>]*>[\s\S]*?<\/nav>/)[0];
// Solo se monta una escena grande a la vez. Verificamos también sus referencias SVG.
const render = runInNewContext(read(resolve(root, "para/escenas.js")) + "\nrenderBlueprint", {
  document: { querySelector: () => null },
});
for (const [i, section] of sections.entries()) {
  assert.ok(nav.includes(`href="#${routes[i]}"`), `Falta navegación a ${routes[i]}`);
  assert.match(section, /<h1\b/);
  assert.match(section, /href="\.\.\/projects\/[\w-]+\.html/);
  let drawing = "";
  const figure = {
    dataset: { scene: section.match(/data-scene="(\w+)"/)[1] },
    insertAdjacentHTML(_, svg) { drawing += svg; },
  };
  const cards = [...section.matchAll(/data-art="(\w+)"/g)].map(([, art]) => ({
    dataset: { art }, set innerHTML(svg) { drawing += svg; },
  }));
  render({ querySelector: () => figure, querySelectorAll: () => cards });
  assert.match(drawing, /<svg\b/);
  const unique = checkIds(html + drawing);
  for (const [, ref] of drawing.matchAll(/url\(([^)]+)\)/g)) {
    assert.ok(ref.startsWith("#") && unique.has(ref.slice(1)), `Referencia SVG inválida: ${ref}`);
  }
}
assert.match(sections[0], /href="\.\.\/index\.html#contacto"/);
assert.match(sections[2], /#verifaudit"/);
assert.match(sections[2], /#demo-factor"/);
console.log(`OK · ${routes.length} recorridos · ${checked} referencias locales · IDs únicos · recursos offline`);
