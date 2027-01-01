// Offline regression checks for verified audit bugs.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromeBinary, serveRoot, withChrome, openPage } from "./lib/audit-browser.mjs";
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
assert.match(read("assets/js/af-client.js"), /href\.startsWith\("\/\/"\)/);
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

const chrome = chromeBinary();
let browserChecked = false;
if (chrome) {
  const server = await serveRoot();
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    await withChrome(chrome, async (send) => {
      for (const width of [320, 390]) {
        const gallery = await openPage(send, origin + "/piezas/", "", { mobile: true, width });
        const state = await gallery.evaluate(`(() => {
          const byId = id => document.getElementById(id);
          const next = byId("proximo");
          const initial = byId("aviso").textContent;
          next.focus();
          next.click();
          const fields = [...byId("ficha").children];
          return {
            initial, focused: document.activeElement === next,
            announcement: byId("aviso").textContent,
            label: byId("reel").getAttribute("aria-label"),
            decorativeFrame: !!byId("reel").querySelector('[aria-hidden="true"] svg'),
            fields: fields.map(el => el.innerText.trim().replace(/\\s+/g, " ")),
            readable: fields.every(el => el.getBoundingClientRect().height > 0 && parseFloat(getComputedStyle(el).fontSize) >= 16),
            overflow: document.documentElement.scrollWidth - innerWidth,
            alts: [...document.images].map(img => img.alt),
          };
        })()`);
        assert.equal(state.initial, "");
        assert.ok(state.focused && state.readable && state.overflow <= 0, `Reel a ${width}px`);
        assert.equal(state.announcement, state.label);
        assert.ok(state.decorativeFrame, "El SVG no debe duplicar la descripción del reel");
        assert.equal(state.fields.length, 4);
        assert.ok(state.fields.every(text => text && state.label.includes(text)));
        assert.equal(state.alts.length, 3);
        for (const alt of state.alts) assert.match(alt, /AgentScan.*Seguridad de agentes.*Python \/ CLI \/ SARIF/);

        // Keep feedback next to each button, including during concurrent exports.
        const downloads = await gallery.evaluate(`(async () => {
          const buttons = [...document.querySelectorAll("[data-png]")];
          const messages = () => buttons.map(button => button.closest("article").querySelector('[role="status"]').textContent);
          const files = [];
          HTMLAnchorElement.prototype.click = function() { files.push(this.download); };
          const pending = buttons.map(button => button.onclick());
          const progress = messages();
          await buttons[0].onclick();
          await Promise.all(pending);
          return { progress, files: files.sort(), done: messages() };
        })()`);
        const names = ["AgentScan-og.png", "AgentScan-cuadrado.png", "AgentScan-vertical.png"];
        assert.deepEqual(downloads.progress, names.map(() => "Generando PNG…"));
        assert.deepEqual(downloads.files, [...names].sort());
        assert.deepEqual(downloads.done, names.map(name => "PNG generado · " + name));

        // Change selection after drawing, before the encoder finishes.
        const status = await gallery.evaluate(`(async () => {
          const select = document.getElementById("proyecto");
          const original = HTMLCanvasElement.prototype.toBlob;
          let filename;
          HTMLAnchorElement.prototype.click = function() { filename = this.download; };
          HTMLCanvasElement.prototype.toBlob = function(done) {
            select.selectedIndex = 1;
            select.dispatchEvent(new Event("change"));
            original.call(this, done);
          };
          await document.querySelector("[data-png=og]").onclick();
          const messages = Array.from(document.querySelectorAll('article [role="status"]'), el => el.textContent);
          return [filename, select.value, messages];
        })()`);
        assert.deepEqual(status, ["AgentScan-og.png", "Agent Ledger", ["", "", ""]]);
        await send("Target.closeTarget", { targetId: gallery.targetId });
      }

      async function openHome(setup = "") {
        const page = await openPage(send, `${origin}/?lang=es`, setup);
        await page.waitFor('document.documentElement.classList.contains("design-v15") && !!document.querySelector(".af9-head")');
        return page;
      }
      const home = await openHome();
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

      async function checkOverflow(page, route, width, lang) {
        const { locale, viewport, overflow } = await page.evaluate(`(() => {
          const nodes = [document.documentElement, document.body, document.querySelector("main")];
          const isHome = location.pathname === "/";
          if (isHome) nodes.push(document.querySelector(".af9-head"));
          return {
            locale: document.documentElement.lang,
            viewport: isHome ? window.innerWidth : document.documentElement.clientWidth,
            overflow: nodes.map(node => node.scrollWidth - node.clientWidth)
          };
        })()`);
        assert.equal(locale, lang === "en" ? "en-GB" : "es-AR", route);
        assert.equal(viewport, width, route);
        const labels = page === home ? "html/body/main/automation" : "html/body/main";
        const tolerance = width === 320 ? 0 : 1;
        assert.ok(overflow.every(px => px <= tolerance),
          `${route} (${locale}) at ${width}px: ${labels} overflow ${overflow}px`);
      }

      async function checkHomeWidth(width, lang) {
        await send("Emulation.setDeviceMetricsOverride", {
          width, height: 844, deviceScaleFactor: 1, mobile: false,
        }, home.sessionId);
        await home.evaluate("new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))");
        await checkOverflow(home, "Home", width, lang);
      }
      await checkHomeWidth(1280, "es");
      await checkHomeWidth(320, "es");

      await home.evaluate(`document.querySelector('[data-language="en-GB"]').click()`);
      await checkHomeWidth(320, "en");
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
      const lockedHome = await openHome(denied);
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
      const projects = skipPages.filter(path => path.startsWith("projects/"));
      for (const path of projects) {
        const hasShell = shellPages.includes(path);
        const layouts = [[320, "en"], [320, "es"]];
        if (hasShell) layouts.push([412, "es"], [768, "es"], [1280, "es"]);
        for (const [width, lang] of layouts) {
          const route = `${path}?lang=${lang}`;
          const page = await openPage(send, `${origin}/${route}`, "", { width, mobile: width < 900 });
          if (hasShell) {
            const [before, after] = await page.evaluate(`[
              window.mainTopBeforeShell,
              document.querySelector("body.af-shell-ready > .af-proof-strip + main")?.getBoundingClientRect().top
            ]`);
            assert.ok(before > 0 && Math.abs(after - before) <= 1,
              `${route} at ${width}px: shell moved main from ${before} to ${after}px`);
          }
          if (width === 320) await checkOverflow(page, route, width, lang);
          await send("Target.closeTarget", { targetId: page.targetId });
        }
      }
      console.log(`Shell layout checks passed: ${shellPages.length} pages at 412, 768 and 1280px.`);
      console.log(`320px layout and overflow checks passed: Home and ${projects.length} project pages in EN and ES.`);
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
