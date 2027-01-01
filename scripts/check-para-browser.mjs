// QA opcional. Usa el navegador local y abre el HTML directamente, sin servidor.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || process.env.PLAYWRIGHT || "playwright-core");
const pageUrl = new URL("../para/index.html", import.meta.url);
const routes = ["clientes", "reclutadores", "builders"];
const output = process.argv[2];
assert.ok(output, "Indicá un directorio de salida para los PNG");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  await mkdir(output, { recursive: true });
  const page = await browser.newPage({ offline: true, deviceScaleFactor: 1, locale: "es-AR" });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("request", req => {
    if (!req.url().startsWith(new URL(".", pageUrl).href)) errors.push(req.url());
  });
  page.on("requestfailed", req => errors.push(req.url()));
  for (const [width, height] of [[1440, 900], [390, 844], [320, 700], [768, 1024]]) {
    await page.setViewportSize({ width, height });
    await page.goto(pageUrl.href + "?width=" + width);
    for (const selector of [".skip", ".brand", 'button[lang="es"]', 'button[lang="en"]', ...routes.map(id => `nav a[href="#${id}"]`)]) {
      await page.keyboard.press("Tab");
      assert.ok(await page.locator(selector + ":focus").count(), `Orden de foco en ${width}px: ${selector}`);
    }
    for (const id of routes) {
      await page.goto(pageUrl.href + "#" + id);
      await page.locator(`#${id} figure > svg`).waitFor();
      assert.equal(await page.locator(`#${id} figure > svg + button.pause + figcaption:last-child`).count(), 1);
      const pause = await page.locator(".pause").boundingBox();
      const caption = await page.locator(`#${id} figcaption`).boundingBox();
      assert.ok(pause.width >= 44 && pause.height >= 44 && caption.x + caption.width <= pause.x,
        `Pausa pequeña o superpuesta al pie en ${id} / ${width}px`);
      assert.equal(await page.locator(".route:visible").count(), 1);
      assert.equal(await page.locator("nav [aria-current]").getAttribute("href"), "#" + id);
      assert.equal(await page.evaluate(() => window.scrollY), 0);
      assert.equal(await page.evaluate(() => {
        const ids = [...document.querySelectorAll("[id]")].map(node => node.id);
        return new Set(ids).size === ids.length;
      }), true);
      if (width === 1440 || width === 390) {
        const path = join(output, `${id}-${width}x${height}.png`);
        await page.screenshot({ path, animations: "disabled" });
        console.log(path);
      }
      for (const lang of ["en", "es"]) {
        await page.locator(`button[lang="${lang}"]`).click();
        assert.equal(await page.locator("html").getAttribute("lang"), lang === "es" ? "es-AR" : lang);
        const url = new URL(page.url());
        assert.equal(url.searchParams.get("lang"), lang);
        assert.equal(url.hash, "#" + id);
        assert.equal(await page.locator(`#${id} .pause`).getAttribute("aria-label"),
          lang === "es" ? "Pausar animación" : "Pause animation");
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          `Desborde en ${id} / ${lang} / ${width}px`);
      }
    }
  }

  for (const [i, id] of routes.entries()) {
    await page.goto(pageUrl.href + "#" + id);
    const heading = page.locator(`#${id} h1`);
    await page.locator(".brand").press("Shift+Tab");
    assert.equal(await page.locator(".skip:focus").count(), 1);
    await page.keyboard.press("Enter");
    await page.locator(`#${id} h1:focus`).waitFor();
    await page.keyboard.press("Tab");
    assert.equal(await page.locator(`#${id} .primary:focus`).count(), 1);
    const other = routes[(i + 1) % routes.length];
    await page.locator(`nav a[href="#${other}"]`).click();
    await page.locator(`#${other} h1:focus`).waitFor();
    await page.goBack();
    await heading.waitFor();
    await page.reload();
    await heading.waitFor();
    assert.equal(await page.locator("nav [aria-current]").getAttribute("href"), "#" + id);
  }

  await page.locator('nav a[href="#clientes"]').focus();
  await page.keyboard.press("Enter");
  await page.locator("#clientes:visible").waitFor();
  assert.ok(await page.locator("#clientes h1").evaluate(el => document.activeElement === el));
  await page.locator(".pause").press("Space");
  assert.ok(await page.evaluate(() => document.getAnimations().every(a => a.playState === "paused")));
  await page.locator(".pause").press("Space");
  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(await page.locator(".pause").isVisible(), false);
  assert.equal(await page.evaluate(() => document.getAnimations().length), 0);

  // La URL prevalece sobre el español guardado y la preferencia se comparte con las fichas.
  await page.goto(pageUrl.href + "?ref=qa&lang=en#builders");
  assert.equal(await page.locator("html").getAttribute("lang"), "en");
  assert.match(await page.locator("#clientes .card").first().textContent(), /screenshot of the historical demo/);
  assert.deepEqual(await page.evaluate(() => [localStorage.allfiction_language, localStorage.mmlab_language]),
    ["en-GB", "en-GB"]);
  await page.goto(pageUrl.href + "?ref=qa#builders");
  assert.equal(await page.locator("html").getAttribute("lang"), "en");
  await page.locator('button[lang="es"]').click();
  assert.equal(new URL(page.url()).searchParams.get("ref"), "qa");
  assert.deepEqual(await page.evaluate(() => [localStorage.allfiction_language, localStorage.mmlab_language]),
    ["es-AR", "es-AR"]);

  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", { get() { throw new Error("Bloqueado"); } });
  });
  await page.goto(pageUrl.href + "?ref=offline#builders");
  await page.locator('button[lang="en"]').click();
  await page.reload();
  assert.equal(await page.locator("html").getAttribute("lang"), "en");
  for (const [selector, fragment] of [["#builders .primary", "#verifaudit"], ["#builders .card:first-child", "#demo-factor"], ["footer a", "#contacto"]]) {
    const url = new URL(await page.locator(selector).getAttribute("href"), page.url());
    assert.equal(url.searchParams.get("lang"), "en");
    assert.equal(url.hash, fragment);
  }
  assert.deepEqual(errors, []);
  console.log("OK · Recorridos, teclado, idiomas, movimiento reducido y anchos de 320 a 1440 px");
} finally {
  await browser.close();
}
