import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { rootDirectories, rootFiles } from "../../scripts/prepare-pages-output.mjs";
import { checkI18n, checkIntegrity, KNOWN_MISSING_I18N_KEYS } from "./integrity.mjs";

const site = resolve(import.meta.dirname, "../..");
const home = "index.html";
const router = "projects/router-llm.html";
const overrides = "assets/i18n/zh-cn-overrides.js";

function copySite(t) {
  const root = mkdtempSync(join(tmpdir(), "portfolio-integrity-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const file of [...rootFiles, ...rootDirectories, "_headers"]) {
    const source = join(site, file);
    if (existsSync(source)) cpSync(source, join(root, file), { recursive: true });
  }
  return root;
}

function mutate(root, file, change) {
  const path = join(root, file);
  const original = existsSync(path) ? readFileSync(path, "utf8") : "";
  let updated;
  if (typeof change === "function") updated = change(original);
  else if (file.endsWith(".html")) updated = original.replace("</body>", change + "\n</body>");
  else updated = original + "\n" + change;
  assert.notEqual(updated, original, `La mutación no cambió ${file}`);
  writeFileSync(path, updated);
}

test("sitio real sin hallazgos", () => {
  assert.deepEqual(checkIntegrity(site), []);
});

test("retirar la excepción cuando se traduzca nav.roadmap o se elimine su uso", () => {
  assert.deepEqual(checkI18n(site, []), KNOWN_MISSING_I18N_KEYS.map(key => ({
    file: router, rule: "i18n-key", detail: `data-i18n: falta "${key}" en es-AR`,
  })));
});

const cases = [
  ["enlace local roto", home, '<a href="no-existe.html?v=7">Ver</a>', "local-path", "no-existe.html"],
  ["imagen ausente", router, '<img src="/falta.png" alt="">', "local-path", "falta.png"],
  ["segunda variante de srcset", home, '<img alt="" srcset="favicon.svg 1x, falta.webp 2x">', "local-path", "falta.webp"],
  ["poster", home, '<video poster="falta.jpg"></video>', "local-path", "falta.jpg"],
  ["URL relativa en CSS", "assets/css/home-v3.css", "a { background: url( '../falta.png?v=2' ) }", "local-path", "assets/falta.png"],
  ["URL en style", home, '<style>div {background:url(/falta.png)}</style>', "local-path", "falta.png"],
  ["404 sin comodín para /portfolio/", "404.html", '<a href="/portfolio/index.html">Inicio</a>', "local-path", "/portfolio/index.html"],
  ["fragmento local roto", home, '<a href="#ausente">Ir</a>', "fragment", "#ausente"],
  ["fragmento roto en otra página", router, '<a href="../index.html?v=1#ausente">Ir</a>', "fragment", "en index.html"],
  ["loc inexistente", "sitemap.xml", xml => xml.replace("pages.dev/</loc>", "pages.dev/falta/</loc>"), "sitemap", "falta/index.html"],
  ["loc apunta a un asset", "sitemap.xml", xml => xml.replace("pages.dev/</loc>", "pages.dev/favicon.svg</loc>"), "sitemap", "favicon.svg"],

  ["idioma nuevo sin diccionario", "assets/js/i18n.js", js => js.replace('LANGUAGES = [', 'LANGUAGES = ["de",'), "i18n-language", "de"],
  ["clave ausente en un idioma", overrides, 'delete window.MMLAB_TRANSLATIONS.fr["nav.menu"]', "i18n-missing", "fr: falta nav.menu"],
  ["clave de más", overrides, 'window.MMLAB_TRANSLATIONS.it.extra = "abc"', "i18n-extra", "it: sobra extra"],
  ["valor vacío", overrides, 'window.MMLAB_TRANSLATIONS.pt["nav.menu"] = "  "', "i18n-empty", "pt: valor vacío en nav.menu"],
  ["script de traducción inválido", overrides, "throw new Error('fallo de prueba')", "i18n-load", "fallo de prueba"],
  ["data-i18n desconocido", home, '<p data-i18n="falta"></p>', "i18n-key", "falta \"falta\""],
  ["excepción fuera del router", home, '<p data-i18n="nav.roadmap"></p>', "i18n-key", "nav.roadmap"],
  ["data-i18n-attr con coma", home, '<p data-i18n-attr="title:nav.menu,alt:falta.alt"></p>', "i18n-key", "falta.alt"],
  ["data-i18n-attr con punto y coma", home, '<p data-i18n-attr="title:nav.menu;alt:falta.alt"></p>', "i18n-key", "falta.alt"],
  ["metadatos de página", router, html => html.replace('data-i18n-page="page.router"', 'data-i18n-page="page.otra"'), "i18n-key", "page.otra.meta.title"],

  ["sin lang multilínea", home, html => html.replace('lang="es-AR"', ""), "lang", "lang"],
  ["dos h1", home, "<h1>Otro</h1>", "h1", "2"],
  ["dos main", home, "<main></main>", "main", "2"],
  ["imagen sin alt", home, '<img src="favicon.svg">', "img-alt", "favicon.svg"],
  ["ID duplicado", home, '<div id="repetido"></div><p id="repetido"></p>', "duplicate-id", "repetido"],
  ["título vacío aunque haya un título SVG", home, html => html.replace(/<title>.*?<\/title>/, "<title>  </title>") + "<svg><title>Icono</title></svg>", "title", "título"],
  ["sin viewport", home, html => html.replace('name="viewport"', 'name="otro"'), "viewport", "viewport"],
  ...["aria-labelledby", "aria-describedby", "aria-controls"].map(attr =>
    [attr, home, `<p id="uno" ${attr}="uno ausente"></p>`, "aria-ref", `${attr} apunta al ID inexistente ausente`]),
  ["label roto", home, '<label for="ausente">Nombre</label>', "label-for", "ausente"],
  ["botón sin nombre", home, '<button id="vacío"><span> </span></button>', "button-name", "vacío"],
  ["input sin nombre", home, '<input name="usuario" placeholder="Usuario">', "input-name", "usuario"],

  ["_blank sin rel", home, '<a\n href="/"\n target="_blank">Inicio</a>', "blank-rel", "noopener"],
  ["javascript en href", home, '<a href=" JaVaScRiPt:alert(1)">Ir</a>', "unsafe-url", "javascript"],
  ["vbscript en action", home, '<form action="Vb Script:prueba"></form>', "unsafe-url", "vbscript"],
  ["data HTML en formaction", home, '<button formaction="data: text/html,abc">Ir</button>', "unsafe-url", "formaction"],
  ["esquema codificado en src", home, '<iframe src="javascript&#58;alert(1)"></iframe>', "unsafe-url", "javascript"],
  ["script HTTP", home, '<script src="http://example.test/x.js"></script>', "http", "x.js"],
  ["stylesheet HTTP", home, '<link href="http://example.test/x.css" rel="stylesheet">', "http", "x.css"],
  ["enlace HTTP", home, '<a href="http://example.test">Ir</a>', "http", "example.test"],
  ["evento inline", home, '<button\n onClick="go()">Ir</button>', "inline-handler", "onclick"],
  ["CSP débil en _headers", "_headers", "/*\n  Content-Security-Policy: default-src 'self'; script-src 'unsafe-eval'", "csp", "unsafe-eval"],
  ["CSP heredada por scripts", "_headers", "/*\n  Content-Security-Policy: default-src 'unsafe-inline'", "csp", "unsafe-inline"],
  ["CSP débil en meta", home, html => html.replace("</head>", `<meta http-equiv="Content-Security-Policy" content="script-src 'self' 'unsafe-inline'"></head>`), "csp", "unsafe-inline"],
];

for (const [title, file, change, rule, detail] of cases) {
  test(title, t => {
    const root = copySite(t);
    mutate(root, file, change);
    const findings = checkIntegrity(root);
    const expectedFile = ["i18n-language", "i18n-missing", "i18n-extra", "i18n-empty"].includes(rule)
      ? "assets/i18n/translations.js" : file;
    assert.ok(findings.some(f => f.file === expectedFile && f.rule === rule && f.detail.includes(detail)),
      `Se esperaba ${rule} en ${expectedFile} con ${detail}. Resultado: ${JSON.stringify(findings)}`);
  });
}

test("acepta referencias válidas, controles con nombre y contenido inerte", t => {
  const root = copySite(t);
  mutate(root, home, `
    <!-- <h1>Otro</h1><img src="ausente"><a data-i18n="falta" onclick="go()"> -->
    <script>const ignored = '<img src="ausente">'</script>
    <a name="ancla"></a><a href="#ancla">Ir</a>
    <a href="/projects?lang=en" target="_blank" rel="noreferrer">Archivo</a>
    <a href="projects/router-llm.html#main-nav" target="_blank" rel="noopener">Router</a>
    <img srcset="data:image/png;base64,AA 1x, /favicon.svg 2x" alt="">
    <button title="Inicio"></button><button><span>Volver</span></button>
    <label for="nombre">Nombre</label><input id="nombre">
    <label><input>Texto</label><input type="hidden">
    <style>/* url(falta.png) */ div { background: url(./favicon.svg?v=2) }</style>`);
  mutate(root, "_headers", "/*\n  Content-Security-Policy: script-src 'self'; style-src 'unsafe-inline'");
  assert.deepEqual(checkIntegrity(root), []);
});

test("ordena por archivo, regla y detalle de manera reproducible", t => {
  const root = copySite(t);
  mutate(root, router, '<h1>Otro</h1>');
  mutate(root, home, '<img src="z.png"><img src="a.png">');
  const result = checkIntegrity(root);
  assert.equal(result.length, 5);
  const keys = result.map(f => [f.file, f.rule, f.detail].join("\0"));
  assert.deepEqual(keys, [...keys].sort());
  assert.deepEqual(checkIntegrity(root), result);
});
