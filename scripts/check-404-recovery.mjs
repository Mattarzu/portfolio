// Offline: set PLAYWRIGHT_CORE to cached 1.57.0 and CHROMIUM_PATH to Chromium 140.0.7339.0.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, resolve, sep } from "node:path";
import { cloudflare404, preparePagesOutput } from "./prepare-pages-output.mjs";

const root = process.cwd();
const input = readFileSync("404.html", "utf8");
const former = process.env.FORMER_DRAFT_SNAPSHOT;
const checkingFormer = Boolean(former);
if (!checkingFormer) {
  const output = cloudflare404(input);
  assert.equal(cloudflare404(input), output);
  assert.equal(cloudflare404(input.replaceAll('"', "'")), output.replaceAll('"', "'"));
  for (const modified of [
    input.replace("/portfolio/favicon.svg", "//mattarzu.github.io/portfolio/favicon.svg"),
    input.replace("/portfolio/favicon.svg", "/portfolio/favicon.svg-extra"),
    input.replace('href="/portfolio/favicon.svg"', 'data-href="/portfolio/favicon.svg"'),
    input.replace("</head>", '<link href="/portfolio/"></head>'),
    input.replace("</head>", '<link href="/portfolio/project-other/"></head>'),
  ]) assert.throws(() => cloudflare404(modified), /unexpected|counts/);
  preparePagesOutput(root);
  assert.equal(readFileSync("dist/404.html", "utf8"), output);
  preparePagesOutput(root);
  assert.equal(readFileSync("dist/404.html", "utf8"), output);
  assert.equal(readFileSync("404.html", "utf8"), input);
}

const require = createRequire(import.meta.url);
const modulePath = process.env.PLAYWRIGHT_CORE || "playwright-core";
const { chromium } = require(modulePath);
assert.equal(require(modulePath + "/package.json").version, "1.57.0");
const chromiumPath = process.env.CHROMIUM_PATH || process.env.CHROMIUM;
assert.ok(chromiumPath, "Set CHROMIUM_PATH to cached Chromium 140.0.7339.0");

const mime = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml" };
async function serve(tree, mount, host) {
  const server = createServer((req, res) => {
    const path = new URL(req.url, "http://localhost").pathname;
    const mounted = path.startsWith(mount);
    const suffix = mounted ? path.slice(mount.length) : "";
    const local = resolve(tree, suffix + (path.endsWith("/") ? "index.html" : ""));
    const found = mounted && local.startsWith(tree + sep) && existsSync(local) && statSync(local).isFile();
    const file = found ? local : resolve(tree, "404.html");
    res.writeHead(found ? 200 : 404, { "Content-Type": mime[extname(file)] || "application/octet-stream" });
    res.end(readFileSync(file));
  });
  await new Promise((ok, fail) => server.once("error", fail).listen(0, "127.0.0.1", ok));
  return { server, mount, origin: "http://" + host + ":" + server.address().port };
}
const legacy = await serve(checkingFormer ? resolve(former) : root, "/portfolio/", "legacy-404.test");
const targets = [legacy];
if (!checkingFormer) targets.push(await serve(resolve(root, "dist"), "/", "cf-404.test"));
let browser;
try {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    !/^(?:http|https|all)_proxy$/i.test(key)));
  browser = await chromium.launch({ env, executablePath: chromiumPath, args: [
    "--host-resolver-rules=MAP legacy-404.test 127.0.0.1, MAP cf-404.test 127.0.0.1, MAP * ~NOTFOUND",
    "--no-proxy-server", "--disable-background-networking",
  ] });
  assert.equal(browser.version(), "140.0.7339.0");
  for (const { mount, origin } of targets) for (const javaScriptEnabled of [false, true]) {
    const context = await browser.newContext({ javaScriptEnabled, locale: "es-AR", serviceWorkers: "block" });
    const blocked = [];
    let reading404 = true;
    await context.route("**/*", route => {
      if (new URL(route.request().url()).origin !== origin) {
        if (reading404) blocked.push(route.request().url());
        return route.abort();
      }
      return route.continue();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(7000);
    const errors = [];
    page.on("pageerror", error => { if (reading404) errors.push(String(error)); });
    for (const route of ["no-existe", "fuera/de/ruta?keep=1"]) {
      const address = origin + mount + route;
      const response = await page.goto(address);
      assert.equal(response.status(), 404);
      assert.equal(response.request().redirectedFrom(), null);
      assert.equal(page.url(), address);
      assert.equal(await page.locator("html").getAttribute("lang"), "es-AR");
      assert.equal(await page.locator("meta[name=robots]").getAttribute("content"), "noindex,follow");
      for (const [selector, attribute, expected] of [
        ['link[rel="icon"]', "href", "favicon.svg"],
        ['link[rel="stylesheet"]', "href", "assets/css/home-v2.css"],
        ["script[src]", "src", "assets/js/home-v2.js"],
      ]) {
        const url = new URL(await page.locator(selector).getAttribute(attribute), address);
        assert.equal(url.href, origin + mount + expected, "404 asset stays inside its mount");
        const loopback = new URL(url);
        loopback.hostname = "127.0.0.1";
        const asset = await fetch(loopback, { redirect: "manual", headers: { Host: url.host } });
        assert.equal(asset.status, 200);
        await asset.body?.cancel();
      }
      assert.equal(await page.locator('h1 [data-lang="es"]').isVisible(), true);
    }
    if (javaScriptEnabled) {
      await page.getByRole("button", { name: "EN" }).press("Enter");
      assert.equal(await page.locator("html").getAttribute("lang"), "en-GB");
      assert.equal(new URL(page.url()).searchParams.get("lang"), "en");
      assert.equal(await page.locator('h1 [data-lang="en"]').isVisible(), true);
      assert.equal(await page.locator('h1 [data-lang="es"]').isVisible(), false);
      assert.match(await page.title(), /Page not found/);
      assert.equal(new URL(page.url()).searchParams.get("keep"), "1");
      await page.getByRole("button", { name: "ES" }).click();
      assert.equal(await page.locator("html").getAttribute("lang"), "es-AR");
      assert.equal(new URL(page.url()).searchParams.has("lang"), false);
    }
    assert.deepEqual(blocked, []);
    assert.deepEqual(errors, []);
    for (const [selector, target] of [[".brand", ""], [".hero-actions .primary", ""], [".hero-actions a:last-child", "projects/"]]) {
      reading404 = true;
      await page.goto(origin + mount + "fuera/de/ruta?keep=1");
      const link = page.locator(selector);
      assert.equal(new URL(await link.getAttribute("href"), page.url()).href, origin + mount + target);
      await link.focus();
      reading404 = false;
      const [navigation] = await Promise.all([page.waitForNavigation({ waitUntil: "commit" }), page.keyboard.press("Enter")]);
      assert.equal(navigation.status(), 200);
      assert.equal(new URL(navigation.url()).pathname, mount + target);
    }
    assert.deepEqual(blocked, []);
    assert.deepEqual(errors, []);
    await context.close();
    console.log("PASS", mount, "JS=" + javaScriptEnabled, "404 + assets + keyboard");
  }
} finally {
  await browser?.close();
  await Promise.all(targets.map(({ server }) => new Promise(ok => server.close(ok))));
}
