import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { extname, resolve, sep } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || "playwright-core");
const dist = resolve(fileURLToPath(new URL("../dist/", import.meta.url)));
const types = new Map([
  [".html", "text/html; charset=utf-8"], [".css", "text/css; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"], [".svg", "image/svg+xml"],
  [".png", "image/png"], [".webp", "image/webp"], [".avif", "image/avif"],
  [".jpeg", "image/jpeg"], [".jpg", "image/jpeg"],
]);
const missingPaths = ["/ausente", "/projects/inventado/ausente?demo=1"];
const assets = [
  ['link[rel="icon"]', "href", "/favicon.svg"],
  ['link[rel="stylesheet"]', "href", "/assets/css/home-v2.css"],
  ["script[src]", "src", "/assets/js/home-v2.js"],
];
const links = [
  [".brand", "/index.html"], [".hero-actions a.primary", "/index.html"],
  [".hero-actions a:not(.primary)", "/projects/"],
];

test("ALLFICTION fallback returns a real, navigable 404 offline", async (t) => {
  const fallback = await readFile(process.env.ALLFICTION_404_TEMPLATE || resolve(dist, "404.html"));
  const server = createServer(async (req, res) => {
    try {
      let file = resolve(dist, "." + new URL(req.url, "http://127.0.0.1").pathname);
      assert(file === dist || file.startsWith(dist + sep));
      if ((await stat(file)).isDirectory()) file = resolve(file, "index.html");
      const body = await readFile(file);
      res.writeHead(200, { "Content-Type": types.get(extname(file)) || "application/octet-stream" }).end(body);
    } catch (error) {
      if (error.code !== "ENOENT" && error.code !== "ENOTDIR") {
        res.writeHead(500).end();
        return;
      }
      res.writeHead(404, { "Content-Type": types.get(".html") }).end(fallback);
    }
  });
  await new Promise((done, fail) => {
    server.once("error", fail);
    server.listen(0, "127.0.0.1", done);
  });
  const origin = `http://127.0.0.1:${server.address().port}`;
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM || undefined,
      args: ["--disable-background-networking"],
    });
    for (const pathname of missingPaths) {
      for (const javaScriptEnabled of [true, false]) {
        await t.test(`${pathname} without external requests (JavaScript ${javaScriptEnabled})`, async () => {
          const context = await browser.newContext({ javaScriptEnabled, locale: "es-AR", serviceWorkers: "block" });
          try {
            const externalFrom404 = [];
            let checking404 = true;
            await context.route("**/*", (route) => {
              const url = route.request().url();
              if (new URL(url).origin === origin) return route.continue();
              if (checking404) externalFrom404.push(url);
              return route.abort();
            });
            const page = await context.newPage();
            page.setDefaultTimeout(7000);
            const response = await page.goto(origin + pathname, { waitUntil: "load" });
            assert.equal(response.status(), 404);
            assert.equal(page.url(), origin + pathname, "404 must not redirect");
            assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"), "noindex,follow");
            assert.equal(await page.locator("html").getAttribute("lang"), "es-AR");
            assert.equal(await page.locator('h1 [data-lang="es"]').isVisible(), true);
            for (const [selector, attribute, target] of assets) {
              const actual = new URL(await page.locator(selector).getAttribute(attribute), page.url());
              assert.equal(actual.href, origin + target, `resolve ${selector} at ${pathname}`);
              // Headless Chromium can skip requesting the favicon; verify its response explicitly.
              assert.equal((await context.request.get(actual.href)).status(), 200);
            }
            if (javaScriptEnabled) {
              await page.locator('[data-language="en-GB"]').focus();
              await page.keyboard.press("Enter");
              await page.waitForFunction(() => document.documentElement.lang === "en-GB");
              assert.equal(await page.locator('h1 [data-lang="en"]').isVisible(), true);
              assert.equal(await page.locator('h1 [data-lang="es"]').isVisible(), false);
              assert.match(await page.title(), /Page not found/);
            }
            assert.deepEqual(externalFrom404, [], "404 must not request outside the local origin");
            for (const [selector, target] of links) {
              const reset = await page.goto(origin + pathname, { waitUntil: "load" });
              checking404 = true;
              assert.equal(reset.status(), 404);
              const link = page.locator(selector);
              assert.equal(new URL(await link.getAttribute("href"), page.url()).href, origin + target);
              await link.focus();
              assert.deepEqual(externalFrom404, [], "404 must not request outside the local origin");
              // Keep blocking all target-page egress; this cut only changes the 404.
              checking404 = false;
              const [navigation] = await Promise.all([
                page.waitForNavigation({ waitUntil: "load" }), page.keyboard.press("Enter"),
              ]);
              assert.equal(navigation.status(), 200);
              assert.equal(new URL(page.url()).pathname, target);
            }
          } finally {
            await context.close();
          }
        });
      }
    }
  } finally {
    try { await browser?.close(); }
    finally { await new Promise((done) => server.close(done)); }
  }
});
