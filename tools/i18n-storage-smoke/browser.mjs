import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || "playwright-core");
const root = resolve(process.env.SITE_ROOT || ".");
const observeBase = process.env.OBSERVE_BASE === "1";
const executablePath = process.env.CHROMIUM_PATH;
assert.ok(executablePath, "Set CHROMIUM_PATH to a cached Chromium binary");
const mime = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css",
  ".json": "application/json", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json" };

async function serve(prefix) {
  const server = createServer(async (req, res) => {
    try {
      const path = new URL(req.url, "http://127.0.0.1").pathname;
      if (!path.startsWith(prefix)) { res.writeHead(404).end(); return; }
      const route = decodeURIComponent(path.slice(prefix.length));
      const file = resolve(root, route.endsWith("/") || !route ? route + "index.html" : route);
      if (!file.startsWith(root + sep)) { res.writeHead(404).end(); return; }
      res.setHeader("Content-Type", mime[extname(file)] || "application/octet-stream");
      res.end(await readFile(file));
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((ok, fail) => server.once("error", fail).listen(0, "127.0.0.1", ok));
  return [server, "http://127.0.0.1:" + server.address().port];
}

const browser = await chromium.launch({ executablePath, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
console.log("Chromium " + browser.version());
try {
  for (const prefix of ["/", "/portfolio/"]) {
    const [server, origin] = await serve(prefix);
    try {
      for (const mode of ["healthy", "getter", "write"]) {
        const context = await browser.newContext({ locale: "en-GB", serviceWorkers: "block" });
        const escaped = [];
        try {
          await context.route("**/*", (route) => {
            const url = new URL(route.request().url());
            if (url.origin !== origin) return route.abort();
            if (!url.pathname.startsWith(prefix)) {
              escaped.push(url.pathname);
              return route.abort();
            }
            return route.continue();
          });
          await context.addInitScript((mode) => {
            window.__i18nEvents = [];
            window.__homeEvents = [];
            document.addEventListener("allfiction:language", (e) => window.__homeEvents.push(e.detail.language));
            window.addEventListener("mmlab:languagechange", (e) => window.__i18nEvents.push(e.detail.language));
            function deny(name) {
              const fault = new DOMException("fixture", name);
              fault.stack = new Error().stack;
              throw fault;
            }
            if (mode === "getter") {
              Object.defineProperty(window, "localStorage", {
                get() { deny("SecurityError"); }
              });
            } else if (mode === "write") {
              const setItem = Storage.prototype.setItem;
              Storage.prototype.setItem = function (key, value) {
                if (key === "mmlab_language") deny("QuotaExceededError");
                return setItem.call(this, key, value);
              };
            }
          }, mode);
          const page = await context.newPage();
          const errors = [];
          page.on("pageerror", (err) => errors.push({ name: err.name, stack: err.stack }));
          const url = (route) => origin + prefix + route + "?keep=1#demo";
          await page.goto(url(""), { waitUntil: "load" });
          assert.ok(await page.locator('a[href="./projects/"]').count());
          if (!observeBase || mode === "healthy") {
            await page.locator('[data-language="en-GB"]').click();
            const home = await page.evaluate(() => document.documentElement.lang);
            assert.equal(home, "en-GB");
            assert.equal(new URL(page.url()).pathname, prefix);
            assert.equal(new URL(page.url()).searchParams.get("keep"), "1");
            assert.equal(new URL(page.url()).hash, "#demo");
            assert.deepEqual(errors, []);
          } else {
            // Record historical failures without treating them as a pass.
            console.log(JSON.stringify({ prefix, mode, homeErrors: errors.map((e) => e.name),
              homeLang: await page.evaluate(() => document.documentElement.lang),
              homeEvents: await page.evaluate(() => window.__homeEvents) }));
          }
          errors.length = 0;
          await page.goto(origin + prefix + "projects/", { waitUntil: "load" });
          assert.equal(await page.locator('a[href="./router-llm.html"]').count(), 1);
          if (!observeBase || mode === "healthy") assert.deepEqual(errors, []);
          errors.length = 0;
          const script = page.waitForResponse((r) => r.url() === origin + prefix + "assets/js/i18n.js");
          await page.goto(url("projects/router-llm.html"), { waitUntil: "load" });
          const response = await script;
          assert.equal(response.status(), 200);
          assert.match(response.headers()["content-type"], /javascript/);
          if (observeBase && mode !== "healthy") {
            const snapshot = () => page.evaluate(() => ({
              lang: document.documentElement.lang, query: location.search, events: window.__i18nEvents
            }));
            const before = await snapshot();
            await page.locator("[data-language-selector]").evaluate((select) => {
              select.value = "en-GB";
              select.dispatchEvent(new Event("change", { bubbles: true }));
            });
            console.log(JSON.stringify({ prefix, mode, before, after: await snapshot(),
              projectErrors: errors.map((e) => e.name) }));
            continue;
          }
          assert.equal(await page.locator("[data-language-selector]").inputValue(), "en-GB");
          const initEvents = observeBase ? ["en-GB", "en-GB"] : ["en-GB"];
          assert.deepEqual(await page.evaluate(() => window.__i18nEvents), initEvents);
          assert.equal(new URL(page.url()).searchParams.get("lang"), "en-GB");
          await page.locator("[data-language-selector]").evaluate((select) => {
            select.value = "es-AR";
            select.dispatchEvent(new Event("change", { bubbles: true }));
          });
          assert.deepEqual(await page.evaluate(() => window.__i18nEvents), [...initEvents, "es-AR"]);
          const destination = new URL(page.url());
          assert.equal(destination.pathname, prefix + "projects/router-llm.html");
          assert.equal(destination.search, "?keep=1");
          assert.equal(destination.hash, "#demo");
          await page.locator('[data-af-language="en-GB"]').click();
          assert.equal(await page.locator("html").getAttribute("lang"), "en-GB");
          assert.equal(await page.locator("[data-language-selector]").inputValue(), "en-GB");
          assert.deepEqual(await page.evaluate(() => window.__i18nEvents), [...initEvents, "es-AR", "en-GB"]);
          assert.equal(page.url(), origin + prefix + "projects/router-llm.html?keep=1&lang=en-GB#demo");
          assert.deepEqual(errors, []);
          assert.deepEqual(escaped, []);
          console.log(prefix + " " + mode + " controles de i18n.js PASS");
        } finally { await context.close(); }
      }
    } finally { await new Promise((ok) => server.close(ok)); }
  }
} finally { await browser.close(); }
