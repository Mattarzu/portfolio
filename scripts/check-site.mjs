import { legacy404References } from "./prepare-pages-output.mjs";
import "./check-piezas.mjs";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";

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
  // Only the source 404 has the GitHub project-site mount prefix.
  const mapped = htmlPath === join(root, "404.html") && legacy404References.includes(urlPath)
    ? urlPath.slice("/portfolio".length)
    : urlPath;
  const clean = decodeURIComponent(mapped.split("#")[0].split("?")[0]);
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

function checkCanonical(htmlPath, html) {
  const match = html.match(/<link\s+rel=["']canonical["']\s+href=["']([^"']+)["']/i);
  if (!match) return;
  if (!match[1].startsWith(canonicalOrigin)) {
    report(`${relative(root, htmlPath)}: canonical fuera del origen oficial: ${match[1]}`);
  }
}

for (const htmlPath of collectFiles(root, ".html")) {
  const html = readFileSync(htmlPath, "utf8");
  checkLocalReferences(htmlPath, html);
  checkDuplicateIds(htmlPath, html);
  checkCanonical(htmlPath, html);

  if (/\bM M LAB\b|\bMM LAB PANDA\b|\bM M PANDA\b/.test(html)) {
    report(`${relative(root, htmlPath)}: referencia visible a la marca anterior`);
  }
}

const home = readFileSync(join(root, "index.html"), "utf8");
for (const marker of [
  "AgentScan",
  "Agent Ledger",
  "Redwatch",
  "Economy",
  "Job Hunter",
  "MollChef",
  "MotorAtlas 3D",
  "MattMesh",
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
  "projects/router-llm.html",
  "projects/contact-worker.html",
  "projects/local-translator.html"
];

for (const path of cohesivePages) {
  const html = readFileSync(join(root, path), "utf8").replace(/<!--[\s\S]*?-->/g, "");
  for (const marker of ["portfolio-shell.css", "portfolio-shell.js"]) {
    if (!html.includes(marker)) report(`${path}: falta capa V3 compartida "${marker}"`);
  }
  const head = html.split("</head>")[0];
  const beforeMain = html.split(/<main\b/)[0];
  if (!/<link\b[^>]*rel="stylesheet"[^>]*portfolio-shell\.css/.test(head) ||
      !/<(?:header|div) class="site-header"/.test(beforeMain)) {
    report(`${path}: el shell debe reservar su cabecera antes de main desde el HTML inicial`);
  }
}

// Keep the reservation contract even when Chromium isn't available in CI.
const shellCss = readFileSync(join(root, "assets/css/portfolio-shell.css"), "utf8")
  .replace(/\/\*[\s\S]*?\*\//g, "");
const reservation = shellCss.match(/body\s*>\s*\.site-header\s*\{([^}]*)\}/)?.[1] || "";
if (!/--af-shell-bar-height:\s*[1-9]\d*px/.test(shellCss) ||
    !/min-height:[^;]*var\(--af-shell-bar-height\)/.test(reservation) ||
    !/margin-bottom:[^;]*var\(--af-proof-rows\)/.test(reservation)) {
  report("assets/css/portfolio-shell.css: falta reservar el alto de la cabecera y la franja de evidencia");
}

// A bare 1fr lets the translated title or table set the mobile grid's minimum width.
for (const [path, grid] of [
  ["projects/ergo-v2.html", "hero"],
  ["assets/css/home-v2.css", "case-grid"]
]) {
  const css = readFileSync(join(root, path), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const column = new RegExp(String.raw`\.${grid}\s*\{[^}]*grid-template-columns:\s*minmax\(\s*0\s*,\s*1fr\s*\)\s*[;}]`);
  if (!column.test(css)) report(`${path}: falta una columna móvil minmax(0, 1fr) en .${grid} a 320 px`);
}

const homeHead = home.split("</head>")[0];
if (!/<html\b[^>]*class="design-v4"/.test(homeHead) ||
    !/<link\b[^>]*rel="stylesheet"[^>]*home-v4\.css[^>]*data-allfiction-v4/.test(homeHead) ||
    !/<header class="site-header" data-header>/.test(home.split(/<main\b/)[0])) {
  report("index.html: la cabecera y sus estilos V4 deben estar presentes en la primera pintura");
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

// Reuse the workflow's pinned validator without requiring npm downloads offline.
if (process.env.GITHUB_ACTIONS === "true") {
  const galleryHtml = spawnSync("npx", ["--yes", "html-validate@11.5.6", "piezas/index.html"], {
    stdio: "inherit",
  });
  if (galleryHtml.status !== 0) report("piezas/index.html: falló html-validate");
}

const afRegressionCheck = spawnSync(
  process.execPath,
  [
    "--test",
    "tools/risk-factor-demo/risk-factor-demo.test.mjs",
    "tools/contact-form/contact-page-url.test.mjs",
  ],
  { stdio: "inherit" },
);
if (afRegressionCheck.status !== 0) {
  report("AF-P0/AF-P1 regression tests failed");
}

const revealCheck = spawnSync(process.execPath, ["scripts/check-reveal-no-js.mjs"], {
  stdio: "inherit",
});
if (revealCheck.status !== 0) {
  report("scripts/check-reveal-no-js.mjs: .reveal debe verse cuando JavaScript está desactivado");
}

const auditCheck = spawnSync(process.execPath, ["scripts/check-audit-regressions.mjs"], {
  stdio: "inherit",
});
if (auditCheck.status !== 0) {
  report("scripts/check-audit-regressions.mjs: verified audit regressions must stay fixed");
}

if (errors.length) {
  console.error("Site checks failed:\n");
  errors.forEach((error) => console.error(`- ${error}`));
  process.exit(1);
}

console.log("Site checks passed.");
console.log(`HTML files checked: ${collectFiles(root, ".html").length}`);
for (const [path] of budgets) {
  console.log(`${path}: ${statSync(join(root, path)).size} bytes`);
}
