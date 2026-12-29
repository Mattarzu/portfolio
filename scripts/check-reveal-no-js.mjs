// Offline: .reveal must stay visible when JavaScript never adds is-visible.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, relative, resolve, sep } from "node:path";

const root = process.cwd();
const homeV2CssPath = join(root, "assets/css/home-v2.css");
const homeV2Css = readFileSync(homeV2CssPath, "utf8");

function collectHtml(directory, result = []) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === ".git" || entry.name === "dist" || entry.name === "node_modules") continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) collectHtml(path, result);
    else if (extname(entry.name) === ".html") result.push(path);
  }
  return result;
}

function hasRevealClass(html) {
  return /\bclass=["'][^"']*\breveal\b/.test(html);
}

function loadsHomeV2(html) {
  return /home-v2\.css/.test(html);
}

function blockAfter(source, marker) {
  const start = source.indexOf(marker);
  if (start < 0) return "";
  const open = source.indexOf("{", start);
  if (open < 0) return "";
  let depth = 0;
  for (let i = open; i < source.length; i += 1) {
    if (source[i] === "{") depth += 1;
    if (source[i] === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(open + 1, i);
    }
  }
  return "";
}

function revealVisibleIn(cssChunk) {
  return /\.reveal\b[^{]*\{[^}]*opacity:\s*1/.test(cssChunk) &&
    /\.reveal\b[^{]*\{[^}]*transform:\s*(none|translateY\(0\))/.test(cssChunk);
}

const defaultReveal = blockAfter(homeV2Css, ".reveal {");
assert.match(defaultReveal, /opacity:\s*0/, "home-v2.css: .reveal must stay hidden until is-visible when JS runs");
assert.match(defaultReveal, /translateY\(20px\)/, "home-v2.css: .reveal must keep the current entrance offset");

const visibleReveal = blockAfter(homeV2Css, ".reveal.is-visible");
assert.match(visibleReveal, /opacity:\s*1/, "home-v2.css: .reveal.is-visible must remain the JS-visible state");

const reducedMotion = blockAfter(homeV2Css, "@media (prefers-reduced-motion: reduce)");
assert.ok(revealVisibleIn(reducedMotion), "home-v2.css: prefers-reduced-motion must still show .reveal");

const scriptingNone = [...homeV2Css.matchAll(/@media\s*\(\s*scripting\s*:\s*none\s*\)/g)];
const noscriptReveal = /<noscript>[\s\S]*\.reveal[\s\S]*opacity:\s*1[\s\S]*<\/noscript>/i;
const affectedPages = collectHtml(root).filter((htmlPath) => {
  const html = readFileSync(htmlPath, "utf8");
  return hasRevealClass(html) && loadsHomeV2(html);
});

assert.ok(affectedPages.length > 0, "expected at least one home-v2 page with .reveal");

const cssNoJsFallback = scriptingNone.some((match) => revealVisibleIn(blockAfter(homeV2Css.slice(match.index), match[0])));
for (const htmlPath of affectedPages) {
  const html = readFileSync(htmlPath, "utf8");
  const pageFallback = noscriptReveal.test(html);
  assert.ok(
    cssNoJsFallback || pageFallback,
    `${relative(root, htmlPath)}: .reveal stays opacity 0 when JavaScript is off`
  );
}

const mime = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
};

function chromeBinary() {
  const candidates = [
    process.env.CHROMIUM_PATH,
    process.env.CHROMIUM,
    "/opt/google/chrome/chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);
  return candidates.find((path) => existsSync(path)) || "";
}

async function serveRoot() {
  const server = createServer((req, res) => {
    const urlPath = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
    const local = resolve(root, `.${urlPath}${urlPath.endsWith("/") ? "index.html" : ""}`);
    if (!local.startsWith(root + sep) || !existsSync(local)) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { "Content-Type": mime[extname(local)] || "application/octet-stream" });
    res.end(readFileSync(local));
  });
  await new Promise((ok, fail) => server.once("error", fail).listen(0, "127.0.0.1", ok));
  return server;
}

async function withChrome(binary, run) {
  const port = 9229 + Math.floor(Math.random() * 200);
  const userData = mkdtempSync(join(tmpdir(), "reveal-no-js-"));
  const chrome = spawn(binary, [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--disable-setuid-sandbox",
    "--disable-dev-shm-usage",
    "--remote-debugging-address=127.0.0.1",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${userData}`,
    "about:blank",
  ], { stdio: ["ignore", "pipe", "pipe"], detached: true });

  let stderr = "";
  chrome.stderr?.on("data", (chunk) => {
    stderr += chunk.toString();
  });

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
      const error = new Error(`Chrome DevTools endpoint did not start${stderr ? `: ${stderr.trim()}` : ""}`);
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
    const exited = new Promise((resolveExit) => {
      if (chrome.exitCode !== null) resolveExit();
      else chrome.once("exit", resolveExit);
    });
    try {
      process.kill(-chrome.pid, "SIGTERM");
    } catch {
      chrome.kill("SIGTERM");
    }
    await Promise.race([exited, new Promise((resolveWait) => setTimeout(resolveWait, 2000))]);
    if (chrome.exitCode === null) {
      try {
        process.kill(-chrome.pid, "SIGKILL");
      } catch {
        chrome.kill("SIGKILL");
      }
    }
    try {
      rmSync(userData, { recursive: true, force: true, maxRetries: 8, retryDelay: 50 });
    } catch {
      // Chrome may still flush profile files after the process group exits.
    }
  }
}

async function inspectPage(send, url, { disableJs, reducedMotion, scrollToReveal = false }) {
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  if (disableJs) await send("Emulation.setScriptExecutionDisabled", { value: true }, sessionId);
  if (reducedMotion) {
    await send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    }, sessionId);
  }
  await send("Page.enable", {}, sessionId);
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1280,
    height: 800,
    deviceScaleFactor: 1,
    mobile: false,
  }, sessionId);
  await send("Page.navigate", { url }, sessionId);
  await new Promise((resolveWait) => setTimeout(resolveWait, 800));
  const snapshot = `(() => {
      const nodes = [...document.querySelectorAll(".reveal")].map((node) => {
        const style = getComputedStyle(node);
        return { opacity: style.opacity, transform: style.transform, visible: node.classList.contains("is-visible") };
      });
      const ergo = document.querySelector('a[href="./ergo-v2.html"]');
      const ergoCard = ergo ? ergo.closest(".reveal") : null;
      const ergoStyle = ergoCard ? getComputedStyle(ergoCard) : null;
      return {
        count: nodes.length,
        hidden: nodes.filter((node) => node.opacity === "0").length,
        shown: nodes.filter((node) => node.visible && node.opacity === "1").length,
        displaced: nodes.filter((node) => node.transform !== "none" && node.transform !== "matrix(1, 0, 0, 1, 0, 0)").length,
        ergo: ergoStyle && { opacity: ergoStyle.opacity, transform: ergoStyle.transform },
      };
    })()`;
  const initial = await send("Runtime.evaluate", { expression: snapshot, returnByValue: true }, sessionId);
  let visibleAfterScroll = initial.result.value.shown;
  if (scrollToReveal) {
    await send("Runtime.evaluate", {
      expression: `document.querySelector("#catalogo")?.scrollIntoView()`,
    }, sessionId);
    // Smooth scrolling and the opacity transition can finish on different frames.
    const deadline = performance.now() + 4000;
    do {
      await new Promise((resolveWait) => setTimeout(resolveWait, 50));
      const afterScroll = await send("Runtime.evaluate", { expression: snapshot, returnByValue: true }, sessionId);
      visibleAfterScroll = afterScroll.result.value.shown;
    } while (!visibleAfterScroll && performance.now() < deadline);
  }
  await send("Target.closeTarget", { targetId });
  return { ...initial.result.value, initiallyHidden: initial.result.value.hidden, visibleAfterScroll };
}

const chrome = chromeBinary();
let browserChecked = false;
if (chrome) {
  const server = await serveRoot();
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    await withChrome(chrome, async (send) => {
      for (const htmlPath of affectedPages) {
        const route = `/${relative(root, htmlPath).split(sep).join("/")}`;
        const noJs = await inspectPage(send, origin + route, { disableJs: true, reducedMotion: false });
        assert.ok(noJs.count > 0, `${route}: expected .reveal nodes`);
        assert.equal(noJs.hidden, 0, `${route}: .reveal must be visible without JavaScript`);
        assert.equal(noJs.displaced, 0, `${route}: .reveal must not stay translated without JavaScript`);
        if (route.endsWith("/projects/index.html")) {
          assert.ok(noJs.ergo, "projects/index.html: missing ERGO link");
          assert.equal(noJs.ergo.opacity, "1", "ERGO card must be visible without JavaScript");
        }
      }

      const withJs = await inspectPage(send, `${origin}/projects/index.html`, {
        disableJs: false,
        reducedMotion: false,
        scrollToReveal: true,
      });
      assert.ok(withJs.count > 0, "catalogue: expected .reveal nodes with JavaScript");
      assert.ok(withJs.initiallyHidden > 0, "catalogue: entrance animation must still start hidden with JavaScript");
      assert.ok(withJs.visibleAfterScroll > 0, "catalogue: JavaScript must still reveal .reveal on scroll");

      const reduced = await inspectPage(send, `${origin}/projects/index.html`, { disableJs: false, reducedMotion: true });
      assert.equal(reduced.hidden, 0, "catalogue: prefers-reduced-motion must still show .reveal");
    });
    browserChecked = true;
  } catch (error) {
    if (error?.code !== "CHROME_UNAVAILABLE") throw error;
    console.log(error.message);
  } finally {
    await new Promise((resolveClose) => server.close(resolveClose));
  }
}

console.log("Reveal no-JS checks passed.");
console.log(`home-v2 pages with .reveal: ${affectedPages.map((path) => relative(root, path)).join(", ")}`);
if (!browserChecked) console.log("Chrome DevTools unavailable: static CSS/HTML contract only.");
