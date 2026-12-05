import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, extname, join, relative, resolve, sep } from "node:path";

const root = process.cwd();
const canonicalOrigin = "https://mattarzu-portfolio.pages.dev";
const errors = [];

function collectFiles(directory, extension, result = []) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === ".git" || entry.name === "dist" || entry.name === "node_modules") continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) collectFiles(path, extension, result);
    else if (extname(entry.name) === extension) result.push(path);
  }
  return result;
}

function report(message) {
  errors.push(message);
}

function publicPathToFile(urlPath, htmlPath) {
  const clean = decodeURIComponent(urlPath.split("#")[0].split("?")[0]);
  if (!clean) return null;

  const absolute = clean.startsWith("/")
    ? resolve(root, `.${clean}`)
    : resolve(dirname(htmlPath), clean);

  if (clean.endsWith("/")) return join(absolute, "index.html");
  return absolute;
}

function checkLocalReferences(htmlPath, html) {
  const referencePattern = /\b(?:href|src)=["']([^"']+)["']/g;
  const ignoredProtocols = /^(?:https?:|mailto:|tel:|data:|javascript:)/i;
  let match;

  while ((match = referencePattern.exec(html))) {
    const value = match[1];
    if (!value || value.startsWith("#") || ignoredProtocols.test(value)) continue;
    const target = publicPathToFile(value, htmlPath);
    if (target && !existsSync(target)) {
      report(`${relative(root, htmlPath)}: referencia local inexistente: ${value}`);
    }
  }
}

function checkDuplicateIds(htmlPath, html) {
  const ids = new Map();
  const idPattern = /\bid=["']([^"']+)["']/g;
  let match;

  while ((match = idPattern.exec(html))) {
    ids.set(match[1], (ids.get(match[1]) || 0) + 1);
  }

  for (const [id, count] of ids) {
    if (count > 1) report(`${relative(root, htmlPath)}: id duplicado "${id}" (${count})`);
  }
}

function collectIds(html) {
  const ids = new Set();
  const idPattern = /\bid=["']([^"']+)["']/g;
  let match;
  while ((match = idPattern.exec(html))) ids.add(match[1]);
  return ids;
}

function isNoindex(html) {
  return /<meta\b[^>]*\bname=["']robots["'][^>]*\bnoindex/i.test(html)
    || /<meta\b[^>]*\bcontent=["'][^"']*noindex[^"']*["'][^>]*\bname=["']robots["']/i.test(html);
}

function checkFragments(htmlPath, html, idsByPath) {
  const referencePattern = /\bhref=["']([^"']+)["']/g;
  const ignoredProtocols = /^(?:https?:|mailto:|tel:|data:|javascript:)/i;
  let match;

  while ((match = referencePattern.exec(html))) {
    const value = match[1];
    if (!value || ignoredProtocols.test(value)) continue;
    const hash = value.indexOf("#");
    if (hash < 0) continue;
    let fragment = value.slice(hash + 1);
    try {
      fragment = decodeURIComponent(fragment);
    } catch {
      report(`${relative(root, htmlPath)}: fragmento con escape inválido (${value})`);
      continue;
    }
    if (!fragment) continue;

    const pathPart = value.slice(0, hash);
    const target = pathPart ? publicPathToFile(pathPart, htmlPath) : htmlPath;
    if (!target) continue;
    const resolvedTarget = resolve(target);
    const ids = idsByPath.get(resolvedTarget);
    if (!ids) {
      if (existsSync(resolvedTarget) && extname(resolvedTarget) !== ".html") {
        report(`${relative(root, htmlPath)}: fragmento sobre un recurso que no es HTML: ${value}`);
      }
      continue;
    }
    if (!ids.has(fragment)) {
      report(`${relative(root, htmlPath)}: ancla inexistente "${fragment}" (${value})`);
    }
  }
}

function publicUrlForHtml(htmlPath) {
  const rel = relative(root, htmlPath).split(sep).join("/");
  if (rel === "index.html") return `${canonicalOrigin}/`;
  if (rel.endsWith("/index.html")) return `${canonicalOrigin}/${rel.slice(0, -"index.html".length)}`;
  return `${canonicalOrigin}/${rel}`;
}

function checkSitemap(htmlByPath) {
  const sitemap = readFileSync(join(root, "sitemap.xml"), "utf8");
  const locs = [...sitemap.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((match) => match[1]);
  const seen = new Set();

  for (const loc of locs) {
    if (seen.has(loc)) report(`sitemap.xml: loc duplicado ${loc}`);
    seen.add(loc);
    if (!loc.startsWith(canonicalOrigin)) {
      report(`sitemap.xml: loc fuera del origen oficial: ${loc}`);
      continue;
    }

    const urlPath = loc.slice(canonicalOrigin.length);
    const file = urlPath.endsWith("/")
      ? join(root, urlPath.slice(1), "index.html")
      : join(root, urlPath.replace(/^\//, ""));
    if (!existsSync(file)) {
      report(`sitemap.xml: no existe el archivo de ${loc}`);
      continue;
    }
    if (isNoindex(readFileSync(file, "utf8"))) {
      report(`sitemap.xml: incluye una página noindex ${loc}`);
    }
  }

  for (const [htmlPath, html] of htmlByPath) {
    if (isNoindex(html)) continue;
    const loc = publicUrlForHtml(htmlPath);
    if (!seen.has(loc)) report(`sitemap.xml: falta la página indexable ${loc}`);
  }
}

function checkCanonical(htmlPath, html) {
  const match = html.match(/<link\s+rel=["']canonical["']\s+href=["']([^"']+)["']/i);
  if (!match) return;
  if (!match[1].startsWith(canonicalOrigin)) {
    report(`${relative(root, htmlPath)}: canonical fuera del origen oficial: ${match[1]}`);
  }
}

const htmlFiles = collectFiles(root, ".html");
const htmlByPath = new Map(htmlFiles.map((htmlPath) => [resolve(htmlPath), readFileSync(htmlPath, "utf8")]));
const idsByPath = new Map([...htmlByPath].map(([htmlPath, html]) => [htmlPath, collectIds(html)]));

for (const [htmlPath, html] of htmlByPath) {
  checkLocalReferences(htmlPath, html);
  checkDuplicateIds(htmlPath, html);
  checkCanonical(htmlPath, html);
  checkFragments(htmlPath, html, idsByPath);

  if (/\bM M LAB\b|\bMM LAB PANDA\b|\bM M PANDA\b/.test(html)) {
    report(`${relative(root, htmlPath)}: referencia visible a la marca anterior`);
  }
}

checkSitemap(htmlByPath);

const home = readFileSync(join(root, "index.html"), "utf8");
for (const marker of [
  "MollChef",
  "MotorAtlas 3D",
  "MattMesh",
  "5/5",
  "Crypto Risk Engine",
  "Qivox Gym",
  "PolyLLM Router",
  "AF Intelligence",
  "data-contact-form",
  "contact-config.js",
  "contact-form.js",
  "home-v3.js",
  "Multi-site",
  "5 routes"
]) {
  if (!home.includes(marker)) report(`index.html: falta marcador requerido "${marker}"`);
}

const homeV3Js = readFileSync(join(root, "assets/js/home-v3.js"), "utf8");
const portfolioShellJs = readFileSync(join(root, "assets/js/portfolio-shell.js"), "utf8");
const homeV3Css = readFileSync(join(root, "assets/css/home-v3.css"), "utf8");

for (const [path, source, markers] of [
  [
    "assets/js/home-v3.js",
    homeV3Js,
    ['const languageKey = "allfiction_language"', 'const legacyLanguageKey = "mmlab_language"']
  ],
  [
    "assets/js/portfolio-shell.js",
    portfolioShellJs,
    [
      'const languageKey = "allfiction_language"',
      'const legacyLanguageKey = "mmlab_language"',
      'const translationKey = trimmed.replace(/\\s+/g, " ")'
    ]
  ]
]) {
  for (const marker of markers) {
    if (!source.includes(marker)) report(`${path}: falta contrato bilingüe "${marker}"`);
  }
}

if (!homeV3Css.includes('@media (max-width: 420px)') ||
    !homeV3Css.includes('.language-switch {\n    display: flex;\n    padding: 2px;')) {
  report("assets/css/home-v3.css: el selector ES/EN debe permanecer visible en móvil");
}

const cohesivePages = [
  "projects/index.html",
  "projects/crypto-risk-engine.html",
  "projects/ergo-v2.html",
  "projects/router-llm.html"
];

for (const path of cohesivePages) {
  const html = readFileSync(join(root, path), "utf8");
  for (const marker of ["portfolio-shell.css", "portfolio-shell.js"]) {
    if (!html.includes(marker)) report(`${path}: falta capa V3 compartida "${marker}"`);
  }
}

const manifest = JSON.parse(readFileSync(join(root, "site.webmanifest"), "utf8"));
if (manifest.start_url !== "/" || manifest.scope !== "/") {
  report("site.webmanifest: start_url y scope deben apuntar a /");
}

const budgets = [
  ["index.html", 80_000],
  ["assets/css/home-v3.css", 64_000],
  ["assets/js/home-v3.js", 30_000],
  ["assets/js/contact-form.js", 8_000],
  ["assets/css/portfolio-shell.css", 20_000],
  ["assets/js/portfolio-shell.js", 28_000],
  ["assets/brand/allfiction-software-hero-960.webp", 100_000],
  ["assets/brand/allfiction-icon-512.png", 120_000],
  ["preview.png", 250_000]
];

for (const [path, maximum] of budgets) {
  const size = statSync(join(root, path)).size;
  if (size > maximum) report(`${path}: ${size} bytes supera el presupuesto de ${maximum}`);
}

const contactForm = readFileSync(join(root, "assets/js/contact-form.js"), "utf8");
if (!contactForm.includes('document.addEventListener("allfiction:language", paintStatus)')) {
  report("assets/js/contact-form.js: el estado del formulario debe seguir el idioma activo");
}

if (manifest.theme_color !== "#070807" || manifest.background_color !== "#070807") {
  report("site.webmanifest: theme_color y background_color deben coincidir con el fondo de la portada");
}

if (errors.length) {
  console.error("Site checks failed:\n");
  errors.forEach((error) => console.error(`- ${error}`));
  process.exit(1);
}

console.log("Site checks passed.");
console.log(`HTML files checked: ${htmlFiles.length}`);
for (const [path] of budgets) {
  console.log(`${path}: ${statSync(join(root, path)).size} bytes`);
}
