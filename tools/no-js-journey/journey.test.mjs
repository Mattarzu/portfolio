import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, resolve, sep } from 'node:path';

const require = createRequire(import.meta.url);
const modulePath = process.env.PLAYWRIGHT_CORE || 'playwright-core';
const { chromium } = require(modulePath);
assert.equal(require(modulePath + '/package.json').version, '1.57.0');
const executablePath = process.env.CHROMIUM_PATH || chromium.executablePath();
const base = resolve(process.env.SNAPSHOT_ROOT || '.');
const type = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const dims = [{width: 390, height: 844}, {width: 1280, height: 800}];

function synthetic(variant) {
  const shell = (title, body) => `<!doctype html><html lang="es"><head><title>${title}</title>
  <noscript><link rel="stylesheet" href="/static.css"></noscript></head><body>${body}</body></html>`;
  return new Map([
    ['/static.css', ['text/css', 'a:focus,button:focus{outline:3px solid #000 !important} ' +
       (variant === 'hidden' ? '.skip:focus{opacity:0}' : '')]],
    ['/', ['text/html', shell('Inicio sintético', '<a class="skip" href="#contenido">Saltar al contenido</a>' +
      '<main id="contenido" tabindex="-1"><h1>Portada sintética</h1><a href="' +
      (variant === 'broken' ? '/no-existe/' : '/projects/') + '">Catálogo</a></main>')]],
    ['/projects/', ['text/html', shell('Catálogo sintético', '<h1>Catálogo</h1>' +
      (variant === 'js-only'
        ? '<button type="button" onclick="location.href=\'/projects/ergo-v2.html\'">Ficha</button>'
        : '<a href="/projects/ergo-v2.html">Ficha</a>'))]],
    ['/projects/ergo-v2.html', ['text/html', shell('Ficha sintética', '<h1>Ficha</h1><a href="/projects/">Volver</a>')]]
  ]);
}

async function listen(fixture) {
  const root = fixture ? null : await realpath(base);
  const server = createServer(async (req, res) => {
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (fixture) {
        const item = fixture.get(path);
        if (!item) { res.writeHead(404).end(); return; }
        res.setHeader('Content-Type', item[0] + '; charset=utf-8');
        res.end(item[1]);
        return;
      }
      const resolved = await realpath(resolve(root, '.' + path + (path.endsWith('/') ? 'index.html' : '')));
      if (!resolved.startsWith(root + sep)) { res.writeHead(404).end(); return; }
      res.setHeader('Content-Type', type[extname(resolved)] || 'application/octet-stream');
      res.end(await readFile(resolved));
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok));
  return {server, origin: 'http://127.0.0.1:' + server.address().port};
}

async function keyboardFocus(page, selector, reason) {
  const matches = page.locator(selector);
  assert.ok(await matches.count(), reason + ': no native link');
  for (let i = 0; i < 150; i++) {
    await page.keyboard.press('Tab');
    const current = matches.and(page.locator(':focus'));
    if (!(await current.count())) continue;
    const visibleFocus = el => {
      if (!el) return false;
      const css = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      const rendered = el.checkVisibility({opacityProperty: true, visibilityProperty: true})
          && rect.width > 0 && rect.height > 0 && rect.right > 0 && rect.bottom > 0
          && rect.left < innerWidth && rect.top < innerHeight;
      const indicator = (css.outlineStyle !== 'none' && parseFloat(css.outlineWidth) > 0
        && css.outlineColor !== 'transparent' && !(css.outlineColor.startsWith('rgba(') && css.outlineColor.endsWith(', 0)')))
        || css.boxShadow !== 'none';
      return rendered && indicator;
    };
    const active = await current.elementHandle();
    const focusVisible = await page.waitForFunction(visibleFocus, active, {timeout: 850})
      .then(() => true, () => current.evaluate(visibleFocus));
    if (!focusVisible) {
      const details = await current.evaluate(el => {
        const css = getComputedStyle(el), box = el.getBoundingClientRect();
        const hiddenAncestors=[];for(let a=el;a;a=a.parentElement){const style=getComputedStyle(a); if(style.opacity==='0'||style.visibility!=='visible') hiddenAncestors.push([a.tagName,a.className,style.opacity,style.visibility]);}
        return {hiddenAncestors,left: box.left, top: box.top, right: box.right, bottom: box.bottom, width: box.width,
          outline: css.outline, transform: css.transform, opacity: css.opacity, visibility: css.visibility,
          display: css.display, focus: el.matches(':focus-visible'), scrollY, w: innerWidth, h: innerHeight};
      });
      assert.fail(reason + ': no visible keyboard focus ' + JSON.stringify(details));
    }
    return current;
  }
  assert.fail(reason + ': not reachable by keyboard');
}

async function enter(page, origin, pathname, reason) {
  const target = new URL(pathname, origin).href;
  const response = page.waitForResponse(res => res.url() === target && res.request().isNavigationRequest(),
    {timeout: 3500}).catch(() => null);
  await page.keyboard.press('Enter');
  const navigation = await response;
  assert.ok(navigation?.ok(), reason + ': navigation did not load ' + pathname);
  await page.waitForURL(target, {timeout: 3500});
  await page.locator('h1').first().waitFor({state: 'visible', timeout: 3500});
}

async function journey(browser, viewport, variant, scripts = false) {
  const mock = variant !== null, {server, origin} = await listen(mock ? synthetic(variant) : null);
  const context = await browser.newContext({viewport, javaScriptEnabled: scripts, serviceWorkers: 'block'});
  try {
    await context.route('**/*', route =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const page = await context.newPage();
    const response = page.waitForResponse(r => r.url() === origin + (mock ? '/static.css' : '/assets/css/home-v3-static.css'),
      {timeout: 3500}).catch(() => null);
    assert.ok((await page.goto(origin + '/', {waitUntil: 'load'})).ok());
    assert.ok((await response)?.ok(), 'noscript stylesheet failed');
    assert.match(await page.title(), mock ? /^Inicio sintético$/ : /^ALLFICTION/);
    await keyboardFocus(page, 'a[href="#contenido"]', 'skip');
    await page.keyboard.press('Enter');
    assert.equal(new URL(page.url()).hash, '#contenido');
    await keyboardFocus(page, mock ? 'main a' : 'a[href="./projects/"]', 'catalog');
    await enter(page, origin, '/projects/', 'catalog');
    assert.match(await page.title(), mock ? /^Catálogo sintético$/ : /^Proyectos/);
    await keyboardFocus(page, mock ? 'a[href="/projects/ergo-v2.html"]' : 'a[href="./ergo-v2.html"]', 'project');
    await enter(page, origin, '/projects/ergo-v2.html', 'project');
    assert.match(await page.title(), mock ? /^Ficha sintética$/ : /^ERGO CLUB/);
    await keyboardFocus(page, mock ? 'a[href="/projects/"]' : 'a[href="./index.html"]', 'return');
    await page.keyboard.press('Enter');
    await page.waitForURL(mock ? origin + '/projects/' : origin + '/projects/index.html', {timeout: 3500});
    assert.match(await page.title(), mock ? /^Catálogo sintético$/ : /^Proyectos/);
  } finally {
    await context.close();
    await new Promise(ok => server.close(ok));
  }
}

test('keyboard journeys without page JavaScript, with independent fixture controls', {timeout: 75000}, async t => {
  const browser = await chromium.launch({ executablePath, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  console.log(`Chromium ${browser.version()} · Playwright Core 1.57.0 · Node ${process.version}`);
  try {
    for (const viewport of dims) {
      await t.test(`synthetic ${viewport.width}: healthy`, () => journey(browser, viewport, 'healthy'));
      for (const [mutant, error] of [
        ['broken', /catalog: navigation did not load/],
        ['hidden', /skip: no visible keyboard focus/],
        ['js-only', /project: no native link/]
      ]) {
        await t.test(`synthetic ${viewport.width}: ${mutant} red`, () =>
          assert.rejects(journey(browser, viewport, mutant), error));
      }
      await t.test(`snapshot ${viewport.width}`, () => journey(browser, viewport, null));
    }
    await t.test('JS-only synthetic requires scripts to navigate', async () => {
      const {server, origin} = await listen(synthetic('js-only'));
      const context = await browser.newContext({javaScriptEnabled: true, serviceWorkers: 'block'});
      try {
        await context.route('**/*', r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        const page = await context.newPage();
        await page.goto(origin + '/projects/');
        await keyboardFocus(page, 'button', 'JS fixture');
        await enter(page, origin, '/projects/ergo-v2.html', 'JS fixture');
      } finally { await context.close(); await new Promise(ok => server.close(ok)); }
    });
  } finally { await browser.close(); }
});
