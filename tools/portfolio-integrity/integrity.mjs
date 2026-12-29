import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, posix, resolve } from "node:path";
import vm from "node:vm";
import { legacy404References } from "../../scripts/prepare-pages-output.mjs";

const ORIGIN = "https://mattarzu-portfolio.pages.dev";
export const KNOWN_MISSING_I18N_KEYS = Object.freeze(["nav.roadmap"]);
const read = (root, file) => readFileSync(join(root, file), "utf8");
const words = (value = "") => value.trim().split(/\s+/).filter(Boolean);
const nonempty = value => typeof value === "string" && value.trim().length > 0;

function sorted(findings) {
  return findings.sort((a, b) => {
    for (const key of ["file", "rule", "detail"]) {
      if (a[key] !== b[key]) return a[key] < b[key] ? -1 : 1;
    }
    return 0;
  });
}

function* siteFiles(root, dir = "") {
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    if ([".git", "node_modules", "dist"].includes(entry.name)) continue;
    const file = posix.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (dir || ["assets", "projects", "panels"].includes(entry.name)) yield* siteFiles(root, file);
    } else if (entry.isFile() && (/\.css$/i.test(file) || (!file.startsWith("assets/") && /\.html$/i.test(file)))) {
      yield file;
    }
  }
}

function decodeEntities(text) {
  const named = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " ", colon: ":", Tab: "\t", NewLine: "\n" };
  return text.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (full, key) => {
    if (!key.startsWith("#")) return Object.hasOwn(named, key) ? named[key] : full;
    const code = Number(key.slice(1).replace(/^x/i, "0x"));
    return code <= 0x10ffff ? String.fromCodePoint(code) : full;
  });
}

// Sólo necesitamos los atributos, los anclajes y el texto de unos pocos elementos.
function parsePage(html) {
  const tags = [];
  const ids = new Set();
  const anchors = new Set();
  const tokens = /<!--[\s\S]*?-->|<(\/?)([a-z][\w:-]*)((?:[^"'<>]|"[^"]*"|'[^']*')*)>/gi;
  let label, button, previous = 0, inHead = false;
  for (let match; (match = tokens.exec(html)); previous = tokens.lastIndex) {
    const text = decodeEntities(html.slice(previous, match.index));
    if (label) label.text += text;
    if (button) button.text += text;
    if (match[0].startsWith("<!--")) continue;
    const name = match[2].toLowerCase();
    if (name === "head") inHead = !match[1];
    if (name === "body") inHead = false;
    if (match[1]) {
      if (name === "label") label = undefined;
      if (name === "button") button = undefined;
      continue;
    }

    const attrs = Object.create(null);
    const attr = /([^\s=<>/"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
    for (const [, key, double, single, bare] of match[3].matchAll(attr)) {
      attrs[key.toLowerCase()] = decodeEntities(double ?? single ?? bare ?? "");
    }
    const tag = { name, attrs, text: "", inHead };
    tags.push(tag);
    if ("id" in attrs) {
      tag.duplicate = ids.has(attrs.id);
      ids.add(attrs.id);
      anchors.add(attrs.id);
    }
    if (name === "a" && attrs.name) anchors.add(attrs.name);
    if (name === "label") label = tag;
    if (name === "button") button = tag;
    if (name === "input") tag.label = label;

    // No interpretar cadenas de JS, CSS ni texto de textarea como etiquetas.
    if (["script", "style", "textarea", "title"].includes(name)) {
      const end = new RegExp(`</${name}\\s*>`, "ig");
      end.lastIndex = tokens.lastIndex;
      const close = end.exec(html);
      tag.text = html.slice(tokens.lastIndex, close?.index);
      tokens.lastIndex = close ? end.lastIndex : html.length;
    }
  }
  return { tags, ids, anchors };
}

function checkAccessibility({ tags, ids }, report) {
  const has = (name, predicate) => tags.some(tag => tag.name === name && predicate(tag));
  if (!has("html", tag => nonempty(tag.attrs.lang))) report("lang", "Falta lang no vacío en <html>");
  if (!has("title", tag => tag.inHead && nonempty(decodeEntities(tag.text)))) report("title", "Falta un título con texto en <head>");
  if (!has("meta", tag => tag.attrs.name?.toLowerCase() === "viewport")) report("viewport", "Falta meta viewport");
  for (const name of ["h1", "main"]) {
    const count = tags.filter(tag => tag.name === name).length;
    if (count !== 1) report(name, `Se esperaba un <${name}>, se encontraron ${count}`);
  }

  const labels = new Set(tags.filter(tag => tag.name === "label" && nonempty(tag.text)).map(tag => tag.attrs.for).filter(Boolean));
  for (const { name, attrs: a, text, label, duplicate } of tags) {
    if (duplicate) report("duplicate-id", `ID repetido: ${a.id}`);
    if (name === "img" && !("alt" in a)) report("img-alt", `Falta alt en <img> ${a.src ?? ""}`.trim());
    for (const attr of ["aria-labelledby", "aria-describedby", "aria-controls"]) {
      if (!(attr in a)) continue;
      if (!nonempty(a[attr])) report("aria-ref", `<${name}> ${attr} vacío`);
      for (const id of words(a[attr])) {
        if (!ids.has(id)) report("aria-ref", `<${name}> ${attr} apunta al ID inexistente ${id}`);
      }
    }
    if (name === "label" && "for" in a && !ids.has(a.for)) report("label-for", `Falta el ID de label for="${a.for}"`);
    if ([a["aria-label"], a["aria-labelledby"], a.title].some(nonempty)) continue;
    if (name === "button" && !nonempty(text)) report("button-name", `Botón sin nombre: ${a.id || a.class || "<button>"}`);
    if (name === "input" && a.type?.toLowerCase() !== "hidden" && !("hidden" in a)) {
      const wrapped = label && !("for" in label.attrs) && nonempty(label.text);
      if (!wrapped && !labels.has(a.id)) report("input-name", `Input sin nombre: ${a.id || a.name || "<input>"}`);
    }
  }
}

function checkCsp(policy, report) {
  for (const value of policy.toLowerCase().split(",")) {
    const directives = value.split(";").map(words);
    const hasScriptSrc = directives.some(([name]) => name === "script-src");
    for (const [directive, ...sources] of directives) {
      if (sources.includes("'unsafe-eval'")) report("csp", `${directive} permite unsafe-eval`);
      const scripts = /^script-src(?:-elem|-attr)?$/.test(directive) || (directive === "default-src" && !hasScriptSrc);
      if (scripts && sources.includes("'unsafe-inline'")) report("csp", `${directive} permite unsafe-inline`);
    }
  }
}

function checkSecurity({ name, attrs: a }, report) {
  const rel = words(a.rel?.toLowerCase());
  if (name === "a" && a.target?.toLowerCase() === "_blank" && !rel.some(v => ["noopener", "noreferrer"].includes(v))) {
    report("blank-rel", `Falta noopener o noreferrer en ${a.href ?? "<a>"}`);
  }
  if (name === "meta" && a["http-equiv"]?.trim().toLowerCase() === "content-security-policy") {
    checkCsp(a.content ?? "", report);
  }
  for (const attr of Object.keys(a)) {
    if (/^on.+/.test(attr)) report("inline-handler", `<${name}> usa ${attr}`);
    if (!["href", "src", "action", "formaction"].includes(attr)) continue;
    const value = a[attr].replace(/\s/g, "").toLowerCase();
    if (/^(?:javascript:|vbscript:|data:text\/html)/.test(value)) {
      report("unsafe-url", `<${name}> ${attr} usa un esquema peligroso: ${value.split(":")[0]}`);
    }
    const active = attr === "src" && ["script", "img", "iframe"].includes(name);
    const link = attr === "href" && (name === "a" || (name === "link" && rel.includes("stylesheet")));
    if ((active || link) && value.startsWith("http://")) report("http", `<${name}> ${attr} inseguro: ${a[attr]}`);
  }
}

function* cssUrls(css) {
  const pattern = /\/\*[\s\S]*?\*\/|"[^"]*"|'[^']*'|\burl\(\s*(?:"([^"]*)"|'([^']*)'|([^\s)'"]+))\s*\)/gi;
  for (const [, double, single, bare] of css.matchAll(pattern)) {
    const url = double ?? single ?? bare;
    if (url) yield url;
  }
}

function* references(tags) {
  for (const { name, attrs, text } of tags) {
    for (const attr of ["href", "src", "poster"]) {
      if (attrs[attr]) yield [attr, attrs[attr]];
    }
    // La primera coma de un data: pertenece a la URL.
    for (const [, candidate] of (attrs.srcset ?? "").matchAll(/(data:[^,\s]*,[^,\s]*|[^,\s]+)(?:\s+[^,]*)?,?/gi)) {
      yield ["srcset", candidate];
    }
    if (attrs.style) for (const url of cssUrls(attrs.style)) yield ["url", url];
    if (name === "style") for (const url of cssUrls(text)) yield ["url", url];
  }
}

function checkReference(root, pages, file, attr, raw, report) {
  const sitemap = attr === "loc";
  const rule = sitemap ? "sitemap" : "local-path";
  let value = raw.trim();
  if (file === "404.html" && legacy404References.includes(value)) value = value.slice("/portfolio".length);
  let target, fragment;
  try {
    const url = sitemap ? new URL(value) : new URL(value, ORIGIN + "/" + file);
    if (url.origin !== ORIGIN) return;
    target = posix.normalize(decodeURIComponent(url.pathname).replaceAll("\\", "/")).slice(1);
    if (target.includes("\0")) throw new Error("Ruta inválida");
    fragment = decodeURIComponent(url.hash.slice(1));
  } catch {
    report(rule, `${attr} inválido: ${value}`);
    return;
  }

  if (!target || target.endsWith("/")) target += "index.html";
  let stat = statSync(join(root, target), { throwIfNoEntry: false });
  if (stat?.isDirectory()) {
    target = posix.join(target, "index.html");
    stat = statSync(join(root, target), { throwIfNoEntry: false });
  }
  if (!stat?.isFile() || (sitemap && !target.endsWith(".html"))) {
    report(rule, `${attr}="${value}" no resuelve a ${sitemap ? "HTML" : "un archivo"} (${target})`);
  } else if (attr === "href" && fragment && target.endsWith(".html") && !pages.get(target)?.anchors.has(fragment)) {
    report("fragment", `Falta #${fragment} en ${target}`);
  }
}

const translationFiles = [
  "translations.js", "panda-runtime-translations.js", "landing-translations.js",
  "project-pages-translations.js", "zh-cn-overrides.js",
].map(name => "assets/i18n/" + name);
const runtime = "assets/js/i18n.js";

function dictionaries(root, add) {
  const context = vm.createContext({ window: {} });
  let file = runtime;
  try {
    // El runtime publica SUPPORTED_LANGUAGES antes de recibir DOMContentLoaded.
    const env = { window: {}, document: { readyState: "loading", addEventListener() {} } };
    vm.runInNewContext(read(root, runtime), env, { filename: runtime, timeout: 1000 });
    const languages = env.window.MMLAB_I18N.supportedLanguages;
    if (!Array.isArray(languages) || !languages.includes("es-AR")) throw new Error("Idiomas no disponibles");
    for (file of translationFiles) {
      vm.runInContext(read(root, file), context, { filename: file, timeout: 1000 });
    }
    const dictionaries = context.window.MMLAB_TRANSLATIONS ?? {};
    const base = dictionaries["es-AR"];
    for (const language of languages) {
      const dictionary = dictionaries[language];
      if (!dictionary) {
        add(translationFiles[0], "i18n-language", `Falta el diccionario ${language}`);
        continue;
      }
      if (!base) continue;
      for (const key of Object.keys(base)) {
        if (!Object.hasOwn(dictionary, key)) add(translationFiles[0], "i18n-missing", `${language}: falta ${key}`);
        else if (nonempty(base[key]) && !nonempty(dictionary[key])) add(translationFiles[0], "i18n-empty", `${language}: valor vacío en ${key}`);
      }
      for (const key of Object.keys(dictionary)) {
        if (!Object.hasOwn(base, key)) add(translationFiles[0], "i18n-extra", `${language}: sobra ${key}`);
      }
    }
    return base;
  } catch (error) {
    add(file, "i18n-load", `Error al cargar traducciones: ${error.code ?? error.message}`);
  }
}

function checkKeys(tags, base, file, report, knownMissing) {
  function check(attr, key) {
    if (Object.hasOwn(base, key)) return;
    if (file === "projects/router-llm.html" && attr === "data-i18n" && knownMissing.includes(key)) return;
    report("i18n-key", `${attr}: falta "${key}" en es-AR`);
  }
  for (const { name, attrs } of tags) {
    if ("data-i18n" in attrs) check("data-i18n", attrs["data-i18n"]);
    for (const pair of (attrs["data-i18n-attr"] ?? "").split(/[,;]/)) {
      const [attr, key] = pair.split(":").map(part => part.trim());
      if (attr && key) check("data-i18n-attr", key);
    }
    const prefix = attrs["data-i18n-page"];
    if (prefix && (name === "html" || name === "body")) {
      check("data-i18n-page", prefix + ".meta.title");
      check("data-i18n-page", prefix + ".meta.description");
    }
  }
}

function loadSite(root) {
  const pages = new Map();
  const styles = [];
  for (const file of siteFiles(root)) {
    if (/\.html$/i.test(file)) pages.set(file, parsePage(read(root, file)));
    else styles.push(file);
  }
  return { pages, styles };
}

function translationFindings(root, pages, knownMissing) {
  const findings = [];
  const add = (file, rule, detail) => findings.push({ rule, file, detail });
  const base = dictionaries(root, add);
  if (base) {
    for (const [file, { tags }] of pages) {
      checkKeys(tags, base, file, (rule, detail) => add(file, rule, detail), knownMissing);
    }
  }
  return findings;
}

export function checkI18n(root, knownMissing = KNOWN_MISSING_I18N_KEYS) {
  return sorted(translationFindings(root, loadSite(root).pages, knownMissing));
}

export function checkIntegrity(root) {
  const { pages, styles } = loadSite(root);
  const findings = translationFindings(root, pages, KNOWN_MISSING_I18N_KEYS);
  const forFile = file => (rule, detail) => findings.push({ rule, file, detail });
  for (const [file, page] of pages) {
    const report = forFile(file);
    checkAccessibility(page, report);
    for (const tag of page.tags) checkSecurity(tag, report);
    for (const [attr, value] of references(page.tags)) checkReference(root, pages, file, attr, value, report);
  }
  for (const file of styles) {
    for (const url of cssUrls(read(root, file))) checkReference(root, pages, file, "url", url, forFile(file));
  }

  const sitemap = "sitemap.xml";
  if (existsSync(join(root, sitemap))) {
    const xml = read(root, sitemap).replace(/<!--[\s\S]*?-->/g, "");
    for (const [, loc] of xml.matchAll(/<loc\s*>([^<]*)<\/loc>/gi)) {
      checkReference(root, pages, sitemap, "loc", decodeEntities(loc), forFile(sitemap));
    }
  } else {
    forFile(sitemap)("sitemap", "Falta sitemap.xml");
  }
  if (existsSync(join(root, "_headers"))) {
    const headers = read(root, "_headers");
    for (const [, policy] of headers.matchAll(/^[ \t]*content-security-policy:[ \t]*(.*)$/gim)) {
      checkCsp(policy, forFile("_headers"));
    }
  }
  return sorted(findings);
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 2 || args[0] !== "--root")) {
    console.error("Uso: node tools/portfolio-integrity/integrity.mjs [--root DIR]");
    process.exitCode = 1;
  } else {
    const findings = checkIntegrity(resolve(args[1] ?? "."));
    for (const { file, rule, detail } of findings) console.log(`${file} [${rule}] ${detail}`);
    console.log(`Integridad: ${findings.length} hallazgos`);
    process.exitCode = findings.length ? 1 : 0;
  }
}
