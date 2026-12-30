import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { cloudflare404 } from "../prepare-pages-output.mjs";

const root = process.cwd();

export function chromeBinary() {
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

export async function serveRoot() {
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
    // Measure after blocking CSS loads, immediately before the deferred shell runs.
    if (urlPath === "/assets/js/portfolio-shell.js") {
      res.write('window.mainTopBeforeShell = document.querySelector("main").getBoundingClientRect().top;\n');
    }
    if (urlPath === "/404.html") res.end(cloudflare404(readFileSync(local, "utf8")));
    else res.end(readFileSync(local));
  });
  await new Promise((ok, fail) => server.once("error", fail).listen(0, "127.0.0.1", ok));
  return server;
}

export async function withChrome(binary, run) {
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
  ], { stdio: "ignore", detached: true });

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
    const exited = new Promise(resolveExit => chrome.once("close", resolveExit));
    try { process.kill(-chrome.pid, "SIGTERM"); } catch { chrome.kill("SIGTERM"); }
    if (chrome.exitCode === null && chrome.signalCode === null) await exited;
    try { rmSync(userData, { recursive: true, force: true, maxRetries: 8, retryDelay: 50 }); } catch {}
  }
}

export async function openPage(send, url, extras = "", { mobile = false, width = mobile ? 390 : 1440, disableJs = false } = {}) {
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  await send("Page.enable", {}, sessionId);
  await send("Runtime.enable", {}, sessionId);
  if (disableJs) await send("Emulation.setScriptExecutionDisabled", { value: true }, sessionId);
  await send("Emulation.setDeviceMetricsOverride", {
    width, height: mobile ? 844 : 900, deviceScaleFactor: 1, mobile,
  }, sessionId);
  if (extras) await send("Page.addScriptToEvaluateOnNewDocument", { source: extras }, sessionId);
  await send("Page.navigate", { url }, sessionId);
  const evaluate = async (expression) => {
    const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }, sessionId);
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  };
  const waitFor = async (condition) => {
    for (let i = 0; i < 100; i++) {
      if (await evaluate(condition)) return;
      await new Promise((resolveWait) => setTimeout(resolveWait, 50));
    }
    throw new Error(`Timeout on ${url}: ${condition}`);
  };
  await waitFor('location.href !== "about:blank" && document.readyState === "complete"');
  return { targetId, sessionId, evaluate, waitFor };
}
