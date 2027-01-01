// Deterministic anti-generic UI checklist. Loopback only; no production traffic.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { extname, join, relative, resolve, sep } from "node:path";

const require = createRequire(import.meta.url);
const root = resolve(process.env.SITE_ROOT || ".");
const viewports = [
  { name: "mobile", width: 390, height: 844 },
  { name: "desktop", width: 1440, height: 900 },
];
const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
};

function loadPlaywright() {
  const candidates = [
    process.env.PLAYWRIGHT_CORE,
    process.env.PLAYWRIGHT,
    "playwright-core",
    "playwright",
  ].filter(Boolean);
  const errors = [];
  for (const candidate of candidates) {
    try {
      return require(candidate);
    } catch (error) {
      errors.push(`${candidate}: ${error.message}`);
    }
  }
  throw new Error(
    "No se encontró Playwright. Definí PLAYWRIGHT_CORE o PLAYWRIGHT.\n" + errors.join("\n"),
  );
}

function findChromium() {
  const fromEnv = process.env.CHROMIUM_PATH || process.env.CHROMIUM;
  if (fromEnv) return fromEnv;
  const guesses = [
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ];
  return guesses.find((path) => existsSync(path)) || "";
}

function collectHtml(directory, result = []) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === ".git" || entry.name === "dist" || entry.name === "node_modules") continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) collectHtml(path, result);
    else if (extname(entry.name) === ".html" && entry.name !== "404.html") result.push(path);
  }
  return result;
}

function pagePath(htmlPath) {
  const rel = relative(root, htmlPath).split(sep).join("/");
  if (rel === "index.html") return "/";
  if (rel.endsWith("/index.html")) return "/" + rel.slice(0, -"index.html".length);
  return "/" + rel;
}

function fileForUrlPath(urlPath) {
  const clean = decodeURIComponent((urlPath || "/").split("#")[0].split("?")[0] || "/");
  const relativePath = clean === "/" ? "index.html" : clean.replace(/^\//, "");
  const absolute = resolve(root, relativePath.endsWith("/") ? relativePath + "index.html" : relativePath);
  if (absolute !== root && !absolute.startsWith(root + sep)) return null;
  if (existsSync(absolute) && statSync(absolute).isDirectory()) return join(absolute, "index.html");
  if (existsSync(absolute) && statSync(absolute).isFile()) return absolute;
  if (!extname(absolute) && existsSync(absolute + ".html")) return absolute + ".html";
  return existsSync(absolute) ? absolute : null;
}

async function serve() {
  const server = createServer((req, res) => {
    try {
      const url = new URL(req.url, "http://127.0.0.1");
      const file = fileForUrlPath(url.pathname);
      if (!file || !existsSync(file) || !statSync(file).isFile()) {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("not found");
        return;
      }
      res.writeHead(200, { "Content-Type": mime[extname(file)] || "application/octet-stream" });
      res.end(readFileSync(file));
    } catch {
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("error");
    }
  });
  await new Promise((ok, fail) => server.once("error", fail).listen(0, "127.0.0.1", ok));
  return { server, origin: "http://127.0.0.1:" + server.address().port };
}

async function waitForUi(page, path) {
  await page.waitForLoadState("domcontentloaded");
  if (path === "/") {
    await page.waitForFunction(
      () => document.documentElement.classList.contains("design-v15") || document.readyState === "complete",
      null,
      { timeout: 8000 },
    ).catch(() => {});
    await page.waitForTimeout(250);
  } else if (path.startsWith("/projects")) {
    await page.waitForFunction(
      () => document.body.classList.contains("af-shell-ready") || !document.querySelector('script[src*="portfolio-shell"]'),
      null,
      { timeout: 8000 },
    ).catch(() => {});
  }
  await page.waitForLoadState("networkidle").catch(() => {});
}

function isIgnoredConsole(text, origin) {
  if (!text) return true;
  if (text.includes("net::ERR_FAILED") || text.includes("net::ERR_BLOCKED_BY_CLIENT")) return true;
  if (text.includes("Failed to load resource") && !text.includes(origin) && !text.includes("127.0.0.1")) return true;
  return false;
}

async function collectPageSignals(page, origin) {
  const consoleErrors = [];
  const pageErrors = [];
  const localFailures = [];
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    if (!isIgnoredConsole(text, origin)) consoleErrors.push(text);
  });
  page.on("pageerror", (error) => pageErrors.push(String(error)));
  page.on("response", (response) => {
    const url = response.url();
    if (!url.startsWith(origin)) return;
    if (response.status() >= 400) localFailures.push(`${response.status()} ${url}`);
  });
  page.on("requestfailed", (request) => {
    const url = request.url();
    if (!url.startsWith(origin)) return;
    const reason = request.failure()?.errorText || "";
    if (reason.includes("ERR_ABORTED")) return;
    localFailures.push(`failed ${url} ${reason}`.trim());
  });
  return { consoleErrors, pageErrors, localFailures };
}

async function checkOverflow(page, label) {
  const metrics = await page.evaluate(() => ({
    doc: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    body: document.body.scrollWidth - document.body.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  assert.ok(
    metrics.scrollWidth <= metrics.clientWidth + 1,
    `${label}: overflow horizontal documentElement ${metrics.scrollWidth} > ${metrics.clientWidth}`,
  );
  assert.ok(metrics.body <= 1, `${label}: overflow horizontal body (${metrics.body}px)`);
}

function hashExists(html, id) {
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\bid=["']${escaped}["']`).test(html) || new RegExp(`\\bname=["']${escaped}["']`).test(html);
}

async function checkDeadControls(page, origin, path, label) {
  const findings = await page.evaluate(async (pageOrigin) => {
    const issues = [];
    const visible = (el) => {
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return false;
      if (el.closest("[hidden], [inert], [aria-hidden='true']")) return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };
    const snapshot = () =>
      JSON.stringify({
        href: location.href,
        scroll: Math.round(scrollY),
        lang: document.documentElement.lang,
        html: document.body.innerHTML.length,
        text: document.body.innerText.length,
        values: [...document.querySelectorAll("input, textarea, select")].map((el) => el.value).join("|"),
        open: document.querySelectorAll("[open], .is-open, .is-visible, [aria-expanded='true']").length,
        dialog: document.querySelector("[data-ai-panel]")?.getAttribute("aria-hidden") || "",
        pressed: [...document.querySelectorAll("[aria-pressed]")].map((el) => el.getAttribute("aria-pressed")).join(""),
        filter: [...document.querySelectorAll("[data-project-category]")].filter((el) => !el.hidden).length,
        live: [...document.querySelectorAll('[aria-live], [role="status"], [data-factor-value], [data-decision], [data-contact-status]')].map((el) => el.textContent).join("|"),
      });

    for (const toggle of document.querySelectorAll("[data-nav-toggle], [data-af-shell-toggle], .nav-toggle")) {
      if (toggle.getAttribute("aria-expanded") !== "true" && getComputedStyle(toggle).display !== "none") {
        toggle.click();
      }
    }
    const controls = [...document.querySelectorAll("a, button, summary, [role='button']")].filter(visible);
    for (const el of controls) {
      const tag = el.tagName.toLowerCase();
      const name = (el.getAttribute("aria-label") || el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 80);
      if (tag === "a") {
        const href = (el.getAttribute("href") || "").trim();
        if (!href || href === "#" || href === "#/" || /^javascript:/i.test(href)) {
          issues.push(`enlace muerto "${name}" href="${href}"`);
          continue;
        }
        let resolved;
        try {
          resolved = new URL(href, location.href);
        } catch {
          issues.push(`enlace inválido "${name}" href="${href}"`);
          continue;
        }
        issues.push({
          kind: "link",
          name,
          href,
          sameOrigin: resolved.origin === pageOrigin,
          pathname: resolved.pathname,
          hash: resolved.hash,
          protocol: resolved.protocol,
        });
        continue;
      }

      if (el.disabled) continue;
      if (el.getAttribute("aria-pressed") === "true" || el.getAttribute("aria-current") === "page") {
        continue;
      }
      if (el.getAttribute("type") === "submit") {
        const form = el.form;
        const before = snapshot();
        el.click();
        await new Promise((ok) => setTimeout(ok, 80));
        const after = snapshot();
        if (before === after && !(form && form.checkValidity())) {
          issues.push(`control sin cambio observable <${tag}> "${name}"`);
        }
        continue;
      }
      const before = snapshot();
      el.click();
      await new Promise((ok) => setTimeout(ok, 80));
      const after = snapshot();
      if (before === after) {
        issues.push(`control sin cambio observable <${tag}> "${name}"`);
      }
      if (document.querySelector("[data-ai-panel].is-open")) {
        document.querySelector("[data-ai-close]")?.click();
        await new Promise((ok) => setTimeout(ok, 40));
      }
      if (el.matches("[data-nav-toggle], [data-af-shell-toggle]") && el.getAttribute("aria-expanded") === "true") {
        el.click();
      }
    }
    return issues;
  }, origin);

  const issues = [];
  for (const finding of findings) {
    if (typeof finding === "string") {
      issues.push(finding);
      continue;
    }
    if (!finding.href || finding.href === "#" || finding.href === "#/" || /^javascript:/i.test(finding.href)) {
      issues.push(`enlace muerto "${finding.name}" href="${finding.href}"`);
      continue;
    }
    if (finding.sameOrigin && finding.hash) {
      const id = decodeURIComponent(finding.hash.slice(1));
      if (!id) {
        issues.push(`enlace hash vacío "${finding.name}"`);
        continue;
      }
      const file = fileForUrlPath(finding.pathname);
      if (!file) {
        issues.push(`destino local inexistente "${finding.name}" -> ${finding.pathname}`);
        continue;
      }
      const html = readFileSync(file, "utf8");
      const samePage = finding.pathname === path || (path === "/" && (finding.pathname === "/" || finding.pathname === "/index.html"));
      const liveHasId = samePage
        ? await page.evaluate((anchor) => Boolean(document.getElementById(anchor) || document.getElementsByName(anchor).length), id)
        : false;
      if (!liveHasId && !hashExists(html, id)) {
        issues.push(`ancla inexistente "${finding.name}" -> ${finding.pathname}#${id}`);
      }
    } else if (finding.sameOrigin) {
      const file = fileForUrlPath(finding.pathname);
      if (!file) issues.push(`destino local inexistente "${finding.name}" -> ${finding.pathname}`);
    } else if (!/^(https?:|mailto:|tel:)/i.test(finding.protocol)) {
      issues.push(`protocolo no usable "${finding.name}" href="${finding.href}"`);
    }
  }
  assert.deepEqual(issues, [], `${label}: controles muertos\n- ${issues.join("\n- ")}`);
}

async function checkTouchTargets(page, label) {
  const small = await page.evaluate(() => {
    const selector = [
      "button",
      "summary",
      "a.button",
      "a.btn",
      "a.text-link",
      ".main-nav a",
      ".nav-links a",
      ".af-shell-nav a",
      ".af-shell-cta",
      ".af-shell-toggle",
      ".af-shell-language button",
      ".language-switch button",
      ".nav-toggle",
      ".ai-nav-button",
      ".ai-launcher",
      ".catalog-toolbar button",
      ".contact-links a",
      ".site-footer a",
      ".footer-inner a",
      "[data-ai-open]",
      "[data-project-filter]",
      "[data-ai-close]",
      "[data-ai-clear]",
      "[data-ai-submit]",
      "[data-contact-submit]",
    ].join(",");
    return [...document.querySelectorAll(selector)]
      .filter((el) => {
        const style = getComputedStyle(el);
        if (style.display === "none" || style.visibility === "hidden") return false;
        if (el.closest("[hidden], [inert], [aria-hidden='true']")) return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      })
      .map((el) => {
        const rect = el.getBoundingClientRect();
        return {
          name: (el.getAttribute("aria-label") || el.textContent || el.className || el.tagName).replace(/\s+/g, " ").trim().slice(0, 60),
          w: Math.round(rect.width),
          h: Math.round(rect.height),
        };
      })
      .filter((item) => item.w < 44 || item.h < 44);
  });
  assert.deepEqual(
    small,
    [],
    `${label}: objetivos táctiles < 44px\n- ${small.map((item) => `${item.name} ${item.w}x${item.h}`).join("\n- ")}`,
  );
}

async function checkKeyboardFocus(page, label) {
  await page.evaluate(() => {
    document.activeElement?.blur?.();
    window.scrollTo(0, 0);
  });
  const seen = [];
  for (let i = 0; i < 12; i += 1) {
    await page.keyboard.press("Tab");
    const focus = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body || el === document.documentElement) return null;
      const style = getComputedStyle(el);
      const outlineVisible = style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0;
      const shadowVisible = Boolean(style.boxShadow && style.boxShadow !== "none");
      let ancestorVisible = false;
      let node = el.parentElement;
      while (node && node !== document.body) {
        const parentStyle = getComputedStyle(node);
        if (
          (parentStyle.outlineStyle !== "none" && parseFloat(parentStyle.outlineWidth) > 0) ||
          (parentStyle.boxShadow && parentStyle.boxShadow !== "none")
        ) {
          ancestorVisible = node.matches(":focus-within");
          if (ancestorVisible) break;
        }
        node = node.parentElement;
      }
      const rect = el.getBoundingClientRect();
      return {
        tag: el.tagName.toLowerCase(),
        name: (el.getAttribute("aria-label") || el.textContent || el.id || "").replace(/\s+/g, " ").trim().slice(0, 50),
        visible: outlineVisible || shadowVisible || ancestorVisible,
        inView: rect.width > 0 && rect.height > 0,
      };
    });
    if (!focus) continue;
    seen.push(focus);
    assert.ok(focus.inView, `${label}: el foco Tab quedó en un control no visible (${focus.tag} ${focus.name})`);
    assert.ok(focus.visible, `${label}: foco no visible en ${focus.tag} "${focus.name}"`);
  }
  assert.ok(seen.length >= 3, `${label}: Tab no recorrió suficientes controles (${seen.length})`);
}

async function checkReducedMotion(page, label) {
  const result = await page.evaluate(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const scroll = getComputedStyle(document.documentElement).scrollBehavior;
    const infinite = document.getAnimations().filter((animation) => {
      const timing = animation.effect?.getTiming?.();
      return animation.playState === "running" && timing && timing.iterations === Infinity;
    }).length;
    const longMotion = [...document.querySelectorAll("*")].slice(0, 400).filter((el) => {
      const style = getComputedStyle(el);
      const duration = Math.max(
        ...style.animationDuration.split(",").map((value) => parseFloat(value) || 0),
        ...style.transitionDuration.split(",").map((value) => parseFloat(value) || 0),
      );
      return duration > 0.05;
    }).length;
    return { reduce, scroll, infinite, longMotion };
  });
  assert.equal(result.reduce, true, `${label}: prefers-reduced-motion no está activo`);
  assert.equal(result.scroll, "auto", `${label}: scroll-behavior debería ser auto con reduced motion`);
  assert.equal(result.infinite, 0, `${label}: hay animaciones infinitas con reduced motion`);
  assert.equal(result.longMotion, 0, `${label}: hay transiciones/animaciones > 50ms con reduced motion`);
}

async function checkAccessibility(page, label) {
  let axe;
  try {
    axe = require("@axe-core/playwright");
  } catch {
    axe = null;
  }
  if (axe?.AxeBuilder) {
    const results = await new axe.AxeBuilder({ page }).analyze();
    const serious = results.violations.filter((item) => item.impact === "critical" || item.impact === "serious");
    assert.deepEqual(
      serious.map((item) => `${item.id}: ${item.help}`),
      [],
      `${label}: axe encontró errores críticos o serios`,
    );
    return "axe";
  }

  const issues = await page.evaluate(() => {
    const problems = [];
    if (!document.documentElement.lang) problems.push("html sin lang");
    if (!document.querySelector("h1")) problems.push("falta h1");
    if (!document.querySelector("main, [role='main']")) problems.push("falta landmark main");
    if (!document.querySelector("header, [role='banner']")) problems.push("falta landmark header");
    for (const img of document.querySelectorAll("img")) {
      if (!img.hasAttribute("alt")) problems.push(`img sin alt: ${img.getAttribute("src") || ""}`);
    }
    for (const control of document.querySelectorAll("input, textarea, select")) {
      if (control.type === "hidden" || control.closest("[aria-hidden='true']")) continue;
      const id = control.id;
      const labelled = (id && document.querySelector(`label[for="${id}"]`))
        || control.closest("label")
        || control.getAttribute("aria-label")
        || control.getAttribute("aria-labelledby");
      if (!labelled) problems.push(`control sin label: ${control.name || control.id || control.tagName}`);
    }
    const headings = [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].filter((el) => {
      const style = getComputedStyle(el);
      return style.display !== "none" && style.visibility !== "hidden";
    });
    if (!headings.length) problems.push("no hay headings visibles");
    return problems;
  });
  assert.deepEqual(issues, [], `${label}: a11y básica\n- ${issues.join("\n- ")}`);
  return "deterministic";
}

const pages = collectHtml(root).map(pagePath).sort();
assert.ok(pages.includes("/"), "falta la portada");
assert.ok(pages.includes("/projects/"), "falta el catálogo");

const playwright = loadPlaywright();
const chromium = playwright.chromium;
assert.ok(chromium, "Playwright no expone chromium");
const executablePath = findChromium();
assert.ok(executablePath, "Definí CHROMIUM_PATH o instalá Chrome/Chromium");

const { server, origin } = await serve();
let browser;
const failures = [];
let checks = 0;

try {
  browser = await chromium.launch({
    executablePath,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  console.log(`Chromium ${browser.version()}`);
  console.log(`Origen ${origin}`);
  console.log(`Páginas: ${pages.join(", ")}`);

  for (const viewport of viewports) {
    for (const path of pages) {
      const label = `${viewport.name} ${viewport.width}x${viewport.height} ${path}`;
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        locale: "es-AR",
        reducedMotion: "reduce",
        serviceWorkers: "block",
      });
      await context.route("**/*", (route) => {
        const url = route.request().url();
        if (url.startsWith(origin) || url.startsWith("data:") || url.startsWith("blob:")) return route.continue();
        return route.abort();
      });
      const page = await context.newPage();
      page.setDefaultTimeout(8000);
      const signals = await collectPageSignals(page, origin);
      try {
        const response = await page.goto(origin + path, { waitUntil: "load" });
        assert.equal(response?.status(), 200, `${label}: status ${response?.status()}`);
        await waitForUi(page, path);
        await checkOverflow(page, label);
        checks += 1;
        await checkDeadControls(page, origin, path, label);
        checks += 1;
        if (viewport.name === "mobile") {
          await page.goto(origin + path, { waitUntil: "load" });
          await waitForUi(page, path);
          await checkTouchTargets(page, label);
          checks += 1;
        }
        await page.goto(origin + path, { waitUntil: "load" });
        await waitForUi(page, path);
        await checkKeyboardFocus(page, label);
        checks += 1;
        await checkReducedMotion(page, label);
        checks += 1;
        const a11yMode = await checkAccessibility(page, label);
        checks += 1;
        assert.deepEqual(signals.consoleErrors, [], `${label}: errores de consola\n- ${signals.consoleErrors.join("\n- ")}`);
        assert.deepEqual(signals.pageErrors, [], `${label}: pageerror\n- ${signals.pageErrors.join("\n- ")}`);
        assert.deepEqual(signals.localFailures, [], `${label}: peticiones locales fallidas\n- ${signals.localFailures.join("\n- ")}`);
        checks += 1;
        console.log(`PASS ${label} a11y=${a11yMode}`);
      } catch (error) {
        failures.push(error.message || String(error));
        console.error(`FAIL ${label}`);
        console.error(error.message || error);
      } finally {
        await context.close();
      }
    }
  }
} finally {
  await browser?.close();
  await new Promise((ok) => server.close(ok));
}

if (failures.length) {
  console.error(`\nChecklist anti-genérica: ${failures.length} fallo(s), ${checks} checks OK`);
  process.exit(1);
}

console.log(`\nChecklist anti-genérica: ${checks} checks PASS en ${pages.length} páginas × ${viewports.length} viewports`);
