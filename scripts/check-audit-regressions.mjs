// Offline regression checks for verified audit bugs.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { cloudflare404 } from "./prepare-pages-output.mjs";

const root = process.cwd();
const read = (path) => readFileSync(join(root, path), "utf8");

const homeV3 = read("assets/js/home-v3.js");
const homeV2 = read("assets/js/home-v2.js");
const contactForm = read("assets/js/contact-form.js");
const shell = read("assets/js/portfolio-shell.js");
const homeV10 = read("assets/js/home-v10.js");
const homeV15 = read("assets/js/home-v15.js");
const i18n = read("assets/js/i18n.js");
const index = read("index.html");

assert.match(homeV3, /\["\.desktop-frame img\[alt\]", "alt", "Interfaz web de Qivox Gym"/);
assert.match(homeV3, /\["\.phone-frame img\[alt\]", "alt", "Aplicación móvil de Qivox Gym"/);
assert.doesNotMatch(homeV3, /\["\.product-preview img\[alt\]"/);
const trustLabel = index.match(/class="hero-trust" aria-label="([^"]+)"/)?.[1];
assert.ok(trustLabel, "Missing hero list label");
assert.match(homeV3, /\["\.evidence-panel", "aria-label", "Notas de prueba", "Testing notes"\]/);
assert.match(homeV3, /href\.startsWith\("\/\/"\)/);
assert.match(homeV3, /try \{ return localStorage\.getItem\(key\); \} catch \{ return null; \}/);
assert.match(index, /alt="Interfaz web de Qivox Gym"/);
assert.match(index, /alt="Aplicación móvil de Qivox Gym"/);

assert.match(contactForm, /field\.value\.trim\(\)/);

assert.match(homeV2, /legacyLanguageKey = "mmlab_language"/);
assert.match(homeV2, /localStorage\.getItem\(key\)/);
assert.match(homeV2, /catch \{\s*return null;/);
assert.match(shell, /event\.key !== "Escape"/);
assert.match(shell, /localStorage\.getItem\(key\)/);
assert.match(shell, /catch \{\s*return null;/);
assert.match(i18n, /allfiction_language/);

assert.doesNotMatch(homeV10, /row\.innerHTML = `<span>\$\{item\.id\}/);
assert.match(homeV10, /id\.textContent = item\.id/);
assert.doesNotMatch(homeV15, /\$\{data\.fingerprint\}/);
assert.match(homeV15, /dd\.textContent = String\(value \?\? ""\)/);

const skipPages = [
  "404.html",
  "index.html",
  "panels/redwatch.html",
  "projects/asistente-codigo.html",
  "projects/contact-worker.html",
  "projects/crypto-risk-engine.html",
  "projects/ergo-v2.html",
  "projects/gymcontrol.html",
  "projects/hardening-linux.html",
  "projects/index.html",
  "projects/local-translator.html",
  "projects/neuroos-lab.html",
  "projects/orquestador-entornos.html",
  "projects/router-llm.html",
  "projects/traductor-ia.html",
];

const shellPages = [];
for (const path of skipPages) {
  const html = read(path);
  if (html.includes("portfolio-shell.js")) shellPages.push(path);
  assert.match(html, /class="skip-link"/, `${path}: missing skip link`);
  const target = html.match(/class="skip-link"[^>]*href="(#[^"]+)"/) || html.match(/href="(#[^"]+)"[^>]*class="skip-link"/);
  assert.ok(target, `${path}: skip link needs an in-page href`);
  const id = target[1].slice(1);
  assert.match(html, new RegExp(`id=["']${id}["']`), `${path}: skip target ${target[1]} is missing`);
}

for (const path of [
  "projects/asistente-codigo.html",
  "projects/gymcontrol.html",
  "projects/hardening-linux.html",
  "projects/orquestador-entornos.html",
  "projects/router-llm.html",
  "projects/traductor-ia.html",
]) {
  const html = read(path);
  assert.match(html, /class="skip-link"[^>]*data-i18n="skip\.content"/, path);
  assert.match(html, /rel="noopener noreferrer"/, `${path}: external link needs noopener noreferrer`);
  assert.doesNotMatch(html, /rel="noreferrer"/, `${path}: noreferrer-only rel is incomplete`);
}

const published404 = cloudflare404(read("404.html"));
assert.match(published404, /href="#contenido"/);
assert.match(published404, /href="\/favicon\.svg"/);
assert.doesNotMatch(published404, /\/portfolio\//);

function chromeBinary() {
  return [
    process.env.CHROMIUM_PATH,
    process.env.CHROMIUM,
    "/opt/google/chrome/chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/google-chrome",
    "/usr/local/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean).find((path) => existsSync(path)) || "";
}

const mime = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".json": "application/json",
};

async function serveRoot() {
  const server = createServer((req, res) => {
    const urlPath = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
    const local = resolve(root, `.${urlPath}${urlPath.endsWith("/") ? "index.html" : ""}`);
    if (!local.startsWith(root + sep) || !existsSync(local)) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, {
      "Content-Type": mime[extname(local)] || "application/octet-stream",
      "Content-Security-Policy": "connect-src 'self'",
    });
    // Measure after blocking CSS has loaded, immediately before the deferred shell runs.
    if (urlPath === "/assets/js/portfolio-shell.js") {
      res.write('window.mainTopBeforeShell = document.querySelector("main").getBoundingClientRect().top;\n');
    }
    res.end(readFileSync(local));
  });
  await new Promise((ok, fail) => server.once("error", fail).listen(0, "127.0.0.1", ok));
  return server;
}

async function withChrome(binary, run) {
  const port = 9240 + Math.floor(Math.random() * 200);
  const userData = mkdtempSync(join(tmpdir(), "audit-regressions-"));
  const chrome = spawn(binary, [
    "--headless=new",
    "--disable-background-networking",
    "--no-proxy-server",
    "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
    "--disable-gpu",
    "--no-sandbox",
    "--disable-setuid-sandbox",
    "--disable-dev-shm-usage",
    "--remote-debugging-address=127.0.0.1",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${userData}`,
    "about:blank",
  ], { stdio: ["ignore", "pipe", "pipe"], detached: true });

  try {
    let wsUrl = "";
    for (let i = 0; i < 80; i += 1) {
      try {
        wsUrl = (await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()).webSocketDebuggerUrl;
        break;
      } catch {
        await new Promise((resolveWait) => setTimeout(resolveWait, 100));
      }
    }
    if (!wsUrl) {
      const error = new Error("Chrome DevTools endpoint did not start");
      error.code = "CHROME_UNAVAILABLE";
      throw error;
    }

    const ws = new WebSocket(wsUrl);
    await new Promise((resolveOpen, reject) => {
      ws.addEventListener("open", resolveOpen);
      ws.addEventListener("error", reject);
    });

    let nextId = 0;
    const pending = new Map();
    ws.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (!message.id || !pending.has(message.id)) return;
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(JSON.stringify(message.error)));
      else resolve(message.result);
    });

    const send = (method, params = {}, sessionId) => {
      const id = ++nextId;
      ws.send(JSON.stringify({ id, method, params, sessionId }));
      return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
    };

    try {
      await run(send);
    } finally {
      ws.close();
    }
  } finally {
    try { process.kill(-chrome.pid, "SIGTERM"); } catch { chrome.kill("SIGTERM"); }
    try { rmSync(userData, { recursive: true, force: true, maxRetries: 8, retryDelay: 50 }); } catch {}
  }
}

async function openPage(send, url, extras = "", width) {
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  await send("Page.enable", {}, sessionId);
  await send("Runtime.enable", {}, sessionId);
  if (width) {
    await send("Emulation.setDeviceMetricsOverride", {
      width, height: 823, deviceScaleFactor: 1, mobile: width < 900,
    }, sessionId);
  }
  if (extras) await send("Page.addScriptToEvaluateOnNewDocument", { source: extras }, sessionId);
  await send("Page.navigate", { url }, sessionId);
  const evaluate = async (expression) => {
    const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }, sessionId);
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  };
  const deadline = performance.now() + 8000;
  while (!await evaluate(`location.href !== "about:blank" && document.readyState === "complete" &&
      (location.pathname !== "/" || document.documentElement.classList.contains("design-v15"))`)) {
    if (performance.now() >= deadline) throw new Error(`Page did not finish loading: ${url}`);
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  return { targetId, sessionId, evaluate };
}

const chrome = chromeBinary();
let browserChecked = false;
if (chrome) {
  const server = await serveRoot();
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    await withChrome(chrome, async (send) => {
      const home = await openPage(send, `${origin}/?lang=es`);
      const alts = await home.evaluate(`({
        desktop: document.querySelector(".desktop-frame img")?.alt,
        phone: document.querySelector(".phone-frame img")?.alt,
        trust: document.querySelector(".hero-trust")?.getAttribute("aria-label"),
        notes: document.querySelector(".evidence-panel")?.getAttribute("aria-label"),
      })`);
      assert.equal(alts.desktop, "Interfaz web de Qivox Gym");
      assert.equal(alts.phone, "Aplicación móvil de Qivox Gym");
      assert.equal(alts.trust, trustLabel);
      assert.equal(alts.notes, "Notas de prueba");

      for (const width of [1280, 320]) {
        await send("Emulation.setDeviceMetricsOverride", {
          width, height: 844, deviceScaleFactor: 1, mobile: false,
        }, home.sessionId);
        await home.evaluate("new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))");
        const overflow = await home.evaluate(`[document.body, document.querySelector(".af9-head")]
          .map(node => node.scrollWidth - node.clientWidth)`);
        assert.ok(overflow.every(px => px <= 1), `Home at ${width}px: body/automation overflow ${overflow}px`);
      }

      await home.evaluate(`document.querySelector('[data-language="en-GB"]').click()`);
      const englishAlts = await home.evaluate(`({
        desktop: document.querySelector(".desktop-frame img")?.alt,
        phone: document.querySelector(".phone-frame img")?.alt,
        trust: document.querySelector(".hero-trust")?.getAttribute("aria-label"),
      })`);
      assert.equal(englishAlts.desktop, "Qivox Gym web interface");
      assert.equal(englishAlts.phone, "Qivox Gym mobile application");
      assert.equal(englishAlts.trust, trustLabel === "Formatos" ? "Formats" : "Expertise");

      const contact = await home.evaluate(`(() => {
        const form = document.querySelector("[data-contact-form]");
        form.name.value = "   ";
        form.contact.value = "   ";
        form.message.value = "   ";
        form.requestSubmit();
        const result = {
          missing: [...form.querySelectorAll("[required]")].every(field =>
            field.validity.valueMissing && field.getAttribute("aria-invalid") === "true"),
          focused: document.activeElement === form.name,
          status: document.querySelector("[data-contact-status]")?.textContent,
        };
        form.name.value = "Ana";
        form.name.dispatchEvent(new Event("input", { bubbles: true }));
        result.corrected = form.name.validity.valid && !form.name.hasAttribute("aria-invalid");
        return result;
      })()`);
      assert.equal(contact.missing, true);
      assert.equal(contact.focused, true);
      assert.equal(contact.corrected, true);
      assert.match(contact.status, /required fields|campos obligatorios/i);
      await send("Target.closeTarget", { targetId: home.targetId });

      const denied = `
        const boom = () => { throw new DOMException("denied", "SecurityError"); };
        Object.defineProperty(window, "localStorage", {
          configurable: true,
          get() { return { getItem: boom, setItem: boom, removeItem: boom }; },
        });
      `;
      const lockedHome = await openPage(send, `${origin}/?lang=es`, denied);
      await lockedHome.evaluate(`document.querySelector("[data-ai-open]")?.click()`);
      await new Promise((resolveWait) => setTimeout(resolveWait, 200));
      const lockedHomeState = await lockedHome.evaluate(`({
        year: document.querySelector("[data-current-year]")?.textContent,
        aiOpen: document.querySelector("[data-ai-panel]")?.classList.contains("is-open"),
      })`);
      assert.equal(lockedHomeState.year, String(new Date().getFullYear()));
      assert.equal(lockedHomeState.aiOpen, true);
      await send("Target.closeTarget", { targetId: lockedHome.targetId });

      const lockedCatalog = await openPage(send, `${origin}/projects/?lang=es`, denied);
      await lockedCatalog.evaluate(`document.querySelector('[data-project-filter="ai"]')?.click()`);
      const lockedCatalogState = await lockedCatalog.evaluate(`({
        hidden: [...document.querySelectorAll("[data-project-category]")].filter((card) => card.hidden).length,
        pressed: document.querySelector('[data-project-filter="ai"]')?.getAttribute("aria-pressed"),
      })`);
      assert.ok(lockedCatalogState.hidden > 0);
      assert.equal(lockedCatalogState.pressed, "true");
      await send("Target.closeTarget", { targetId: lockedCatalog.targetId });

      const router = await openPage(send, `${origin}/projects/router-llm.html?keep=1&lang=zh-CN#contenido`, denied + `
        window.routerLanguages = [];
        window.addEventListener("mmlab:languagechange", e => window.routerLanguages.push(e.detail.language));
      `);
      const routerState = `({
        language: document.documentElement.lang,
        selected: document.querySelector("[data-language-selector]").value,
        skip: document.querySelector(".skip-link").textContent,
        url: location.search + location.hash,
        events: window.routerLanguages,
      })`;
      assert.deepEqual(await router.evaluate(routerState), {
        language: "zh-CN", selected: "zh-CN", skip: "跳到主要内容",
        url: "?keep=1&lang=zh-CN#contenido", events: ["zh-CN"],
      });
      await router.evaluate(`document.querySelector('[data-af-language="en-GB"]').click()`);
      assert.deepEqual(await router.evaluate(routerState), {
        language: "en-GB", selected: "en-GB", skip: "Skip to content",
        url: "?keep=1&lang=en-GB#contenido", events: ["zh-CN", "en-GB"],
      });
      await send("Target.closeTarget", { targetId: router.targetId });

      const catalog = await openPage(send, `${origin}/projects/?lang=es`);
      await send("Emulation.setDeviceMetricsOverride", {
        width: 375, height: 812, deviceScaleFactor: 1, mobile: true,
      }, catalog.sessionId);
      await catalog.evaluate(`document.querySelector("[data-af-shell-toggle]")?.click()`);
      await send("Input.dispatchKeyEvent", {
        type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27,
      }, catalog.sessionId);
      await send("Input.dispatchKeyEvent", {
        type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27,
      }, catalog.sessionId);
      const menu = await catalog.evaluate(`({
        open: document.querySelector("[data-af-shell-actions]")?.classList.contains("is-open"),
        expanded: document.querySelector("[data-af-shell-toggle]")?.getAttribute("aria-expanded"),
        focused: document.activeElement.matches("[data-af-shell-toggle]"),
      })`);
      assert.equal(menu.open, false);
      assert.equal(menu.expanded, "false");
      assert.equal(menu.focused, true);
      await send("Target.closeTarget", { targetId: catalog.targetId });

      const ergo = await openPage(send, `${origin}/projects/ergo-v2.html?lang=es`);
      await send("Input.dispatchKeyEvent", {
        type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9,
      }, ergo.sessionId);
      const skip = await ergo.evaluate(`({
        first: document.activeElement.matches(".skip-link"),
        href: document.querySelector(".skip-link")?.getAttribute("href"),
        target: !!document.querySelector("#contenido"),
        icon: document.querySelector('link[rel="icon"]')?.href,
      })`);
      assert.equal(skip.href, "#contenido");
      assert.equal(skip.first, true);
      assert.equal(skip.target, true);
      assert.equal(skip.icon, origin + "/favicon.svg", "ERGO should use the local favicon");
      await send("Target.closeTarget", { targetId: ergo.targetId });

      // Cover all three proof-strip layouts without depending on network or paint timing.
      for (const path of shellPages) {
        const layouts = [[412, "es"], [768, "es"], [1280, "es"]];
        if (path === "projects/ergo-v2.html" || path === "projects/crypto-risk-engine.html") {
          layouts.push([320, "en"], [320, "es"]);
        }
        for (const [width, lang] of layouts) {
          const route = `${path}?lang=${lang}`;
          const page = await openPage(send, `${origin}/${route}`, "", width);
          const [before, after] = await page.evaluate(`[
            window.mainTopBeforeShell,
            document.querySelector("body.af-shell-ready > .af-proof-strip + main")?.getBoundingClientRect().top
          ]`);
          assert.ok(before > 0 && Math.abs(after - before) <= 1,
            `${route} at ${width}px: shell moved main from ${before} to ${after}px`);
          if (width === 320) {
            const { locale, viewport, overflow } = await page.evaluate(`({
              locale: document.documentElement.lang,
              viewport: document.documentElement.clientWidth,
              overflow: [document.documentElement, document.body, document.querySelector("main")]
                .map(node => node.scrollWidth - node.clientWidth)
            })`);
            assert.equal(locale, lang === "en" ? "en-GB" : "es-AR", route);
            assert.equal(viewport, width, route);
            assert.deepEqual(overflow, [0, 0, 0],
              `${route} at ${width}px: html/body/main overflow ${overflow}px`);
          }
          await send("Target.closeTarget", { targetId: page.targetId });
        }
      }
      console.log(`Shell layout checks passed: ${shellPages.length} pages at 412, 768 and 1280px.`);
      console.log("320px layout and overflow checks passed: ERGO and Crypto Risk Engine in EN and ES.");
    });
    browserChecked = true;
  } catch (error) {
    if (error?.code !== "CHROME_UNAVAILABLE") throw error;
    console.log(error.message);
  } finally {
    await new Promise((resolveClose) => server.close(resolveClose));
  }
}

const syntax = spawnSync(process.execPath, ["--check", "assets/js/home-v3.js"], { stdio: "inherit" });
assert.equal(syntax.status, 0);

console.log("Audit regression checks passed.");
if (!browserChecked) console.log("Chrome unavailable: static contracts only.");
