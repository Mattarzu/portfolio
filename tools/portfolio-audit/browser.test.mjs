// CDP, one local browser. No requests to the Worker or to public sites.
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import test from "node:test";
import { chromeBinary, openPage, serveRoot, withChrome } from "../../scripts/lib/audit-browser.mjs";

const pages = ["", "projects/", "panels/"].flatMap(prefix =>
  readdirSync(prefix || ".").filter(name => name.endsWith(".html")).map(name => prefix + name));

function offline() {
  window.problems = [];
  window.addEventListener("error", event => problems.push(event.message));
  window.addEventListener("unhandledrejection", event => problems.push(String(event.reason)));
  window.addEventListener("securitypolicyviolation", event => problems.push(event.effectiveDirective));
  const localFetch = window.fetch;
  window.calls = [];
  window.reply = {};
  window.fetch = (url, options) => {
    const { origin, pathname } = new URL(url, location.href);
    if (origin === location.origin) return localFetch(url, options);
    if (options?.body) calls.push({ pathname, ...JSON.parse(options.body) });
    return Promise.resolve(Response.json({ ok: true, capability: "tool-calling-v1", reply: "Fixture", ...reply }));
  };
}

function luminance(rgb) {
  const [r, g, b] = rgb.match(/\d+/g).map(n => n / 255)
    .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function checkContrast([color, background]) {
  const [low, high] = [color, background].map(luminance).sort((a, b) => a - b);
  assert.ok((high + 0.05) / (low + 0.05) >= 4.5, color + " on " + background);
}

async function run(send, origin) {
  async function visit(path, runCase, { setup = "", ...options } = {}) {
    const page = await openPage(send, origin + "/" + path, `(${offline})();${setup}`, options);
    const { targetId, sessionId, evaluate, waitFor } = page;
    async function press(key, shift = false) {
      for (const type of ["keyDown", "keyUp"]) {
        await send("Input.dispatchKeyEvent", {
          type, key, code: key, modifiers: shift ? 8 : 0,
          text: key === "Enter" && type === "keyDown" ? "\r" : "",
          windowsVirtualKeyCode: { Enter: 13, Escape: 27, Tab: 9 }[key],
        }, sessionId);
      }
    }
    try {
      if (path.startsWith("index.html") && !options.disableJs) {
        await waitFor('document.querySelector("[data-af10-input]") && document.querySelector(".af15-gates")');
      }
      const accessibility = () => send("Accessibility.getFullAXTree", {}, sessionId);
      await runCase({ evaluate, waitFor, press, accessibility });
      if (!options.disableJs) assert.deepEqual(await evaluate("problems"), [], path);
    } finally {
      await send("Target.closeTarget", { targetId });
    }
  }

  for (const file of pages) {
    await test(file + " · visible skip link, target focus and next Tab", () =>
      visit(file + "?lang=en", async ({ evaluate, press, waitFor }) => {
        await press("Tab");
        assert.ok(await evaluate('document.activeElement.matches(".skip-link")'));
        await waitFor("document.activeElement.getBoundingClientRect().top >= 0");
        checkContrast(await evaluate(`(() => {
          const s = getComputedStyle(document.activeElement);
          return [s.color, s.backgroundColor];
        })()`));
        await press("Enter");
        assert.ok(await evaluate('document.activeElement.matches("main:target, main :target")'));
        await press("Tab");
        assert.ok(await evaluate('!!document.activeElement.closest("main")'));
      }));
  }

  for (const file of ["index.html", "projects/asistente-codigo.html", "panels/redwatch.html"]) {
    await test(file + " · mobile menu reachable forwards, Escape restores focus", () =>
      visit(file + "?lang=en", async ({ evaluate, press, waitFor }) => {
        assert.ok(await evaluate('document.querySelector(".nav-toggle")?.checkVisibility()'), file + " needs a visible menu button");
        await evaluate('document.querySelector(".nav-toggle").focus()');
        await press("Enter");
        await waitFor('document.querySelector(".nav-toggle").ariaExpanded === "true"');
        if (await evaluate('document.activeElement.matches(".nav-toggle")')) await press("Tab");
        assert.ok(await evaluate('document.activeElement.matches("header nav a:first-child")'));
        await press("Escape");
        assert.ok(await evaluate('document.activeElement.matches(\'.nav-toggle[aria-expanded="false"]\')'));
      }, { mobile: true }));
  }

  await test("mobile links retain their accessible names without scripting", () =>
    visit("index.html", async ({ accessibility }) => {
      const { nodes } = await accessibility();
      const links = nodes.filter(node => !node.ignored && node.role.value === "link");
      assert.ok(links.length && links.every(node => node.name?.value));
    }, { disableJs: true, mobile: true }));

  await test("no-JS risk illustration shows the worked example without inactive controls", () =>
    visit("projects/crypto-risk-engine.html", async ({ evaluate }) => {
      assert.ok(await evaluate('document.querySelector(".risk-demo-result").checkVisibility()'));
      const visible = await evaluate(`[...document.querySelectorAll(".risk-demo button, .risk-demo input")]
        .filter(el => el.checkVisibility()).length`);
      assert.equal(visible, 0, "controls without active handlers");
    }, { disableJs: true }));

  await test("mobile navigation still works with scripting disabled", async () => {
    for (const file of pages) {
      await visit(file, async ({ evaluate, press }) => {
        await press("Tab");
        assert.ok(await evaluate('document.activeElement.matches(".skip-link")'), file);
        assert.ok(await evaluate(`[...document.querySelectorAll("header nav a")].every(a =>
          a.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true }))`), file);
        assert.ok(await evaluate(`![...document.querySelectorAll(".nav-toggle, [data-language], [data-language-selector], [data-project-filter]")]
          .some(el => el.checkVisibility({ checkVisibilityCSS: true }))`), file);
      }, { disableJs: true, mobile: true });
    }
  });

  for (const file of ["404.html", "projects/ergo-v2.html", "panels/redwatch.html", "projects/neuroos-lab.html"]) {
    await test(file + " · EN → ES without stale labels or metadata", () =>
      visit(file + "?lang=en&keep=1", async ({ evaluate, waitFor }) => {
        const copy = () => evaluate(`({
          skip: document.querySelector(".skip-link").innerText.trim(),
          lang: document.documentElement.lang,
          description: document.querySelector('meta[name="description"]').content,
          alt: document.querySelector(".project-shot")?.alt,
          label: document.querySelector(".language-switch")?.ariaLabel,
          scan: document.querySelector("[data-rw-last]")?.textContent,
        })`);
        if (file.includes("redwatch")) await waitFor('document.querySelector("[data-redwatch-status]")');
        const en = await copy();
        assert.equal(en.lang, "en-GB");
        assert.equal(en.skip, "Skip to content");
        if (file.includes("ergo")) assert.match(en.alt, /ERGO CLUB.*screenshot/i);
        if (file.includes("redwatch")) assert.match(en.scan, /files/);
        if (file === "404.html") assert.equal(en.label, "Language");
        await evaluate('document.querySelector(\'[data-af-language="es-AR"], [data-language="es-AR"]\').click()');
        const es = await copy();
        assert.equal(es.lang, "es-AR");
        assert.equal(es.skip, "Saltar al contenido");
        assert.notEqual(es.description, en.description);
        assert.equal(await evaluate("location.search"), "?keep=1");
        if (file.includes("ergo")) assert.match(es.alt, /Captura/);
        if (file.includes("redwatch")) assert.match(es.scan, /archivos/);
        if (file === "404.html") assert.equal(es.label, "Idioma");
      }));
  }

  await test("dialog cycles focus and preserves existing background state on Escape", () =>
    visit("index.html?lang=es", async ({ evaluate, press, waitFor }) => {
      await evaluate(`document.querySelector("body > footer").inert = true;
        document.querySelector("[data-ai-launcher]").focus()`);
      await press("Enter");
      await waitFor('document.activeElement.matches("[data-ai-input]")');
      await press("Tab");
      await press("Tab");
      assert.ok(await evaluate('document.activeElement.matches("[data-ai-close]")'));
      await press("Tab", true);
      assert.ok(await evaluate('document.activeElement.matches("[data-ai-submit]")'));
      await press("Escape");
      assert.ok(await evaluate('document.activeElement.matches("[data-ai-launcher]")'));
      assert.ok(await evaluate('document.querySelector("body > footer").inert && document.querySelector(".af-cursor").ariaHidden === "true"'));
    }));

  await test("keyboard activation of the welcome link moves out of the dialog", () =>
    visit("index.html?lang=en", async ({ evaluate, press, waitFor }) => {
      await evaluate('document.querySelector("[data-ai-launcher]").click()');
      await waitFor('document.activeElement.matches("[data-ai-input]")');
      await evaluate('document.querySelector(".ai-message-link").focus()');
      await press("Enter");
      assert.ok(await evaluate('document.querySelector("[data-ai-panel]").inert'));
      assert.ok(await evaluate('document.activeElement.matches("#trabajo:target")'));
    }));

  await test("Labs keeps its target after all home scripts run", () =>
    visit("index.html?lang=en", async ({ evaluate }) => {
      assert.equal(await evaluate('[...document.querySelectorAll(".main-nav a")].find(a => a.innerText === "Labs").hash'), "#labs");
    }));

  await test("home language changes update dynamic names, images and controls", () =>
    visit("index.html?lang=es", async ({ evaluate }) => {
      for (const en of [true, false]) {
        await evaluate(`document.querySelector('[data-language="${en ? "en-GB" : "es-AR"}"]').click()`);
        const labels = await evaluate(`[
          ...[...document.querySelectorAll(".v5-cinema img")].map(img => img.alt),
          document.querySelector(".af-system-map").ariaLabel,
          document.querySelector(".af-context-rail").ariaLabel,
          document.querySelector("[data-af9-input]").placeholder,
          document.querySelector("[data-af10-input]").labels[0]?.innerText.trim(),
          document.querySelector(".af15-gates").innerText,
          document.querySelector(".agentscan-visual").ariaLabel,
          document.querySelector("#agentscan .status-pill").innerText.trim(),
        ]`);
        const expected = en ? [/web/i, /mobile/i, /map of/i, /navigation/i, /describe/i, /request/i, /LIVE USER/, /conceptual AgentScan inventory/i, /prototype · read-only/i]
          : [/web/i, /móvil/i, /mapa/i, /navegación/i, /describí/i, /pedido/i, /REALES/, /inventario conceptual de AgentScan/i, /prototipo · solo lectura/i];
        expected.forEach((pattern, i) => assert.match(labels[i], pattern));
      }
    }));

  await test("the agent and header have 44px mobile touch targets", () =>
    visit("index.html?lang=es", async ({ evaluate }) => {
      const sizes = await evaluate(`[...document.querySelectorAll(".language-switch button, .ai-nav-button, .af10-actions button")]
        .map(el => Math.min(el.getBoundingClientRect().width, el.getBoundingClientRect().height))`);
      assert.ok(sizes.length >= 7 && sizes.every(size => size >= 44), sizes.join(", "));
    }, { mobile: true }));

  await test("Automation Lab fits the narrow mobile viewport", () =>
    visit("index.html?lang=es", async ({ evaluate }) => {
      const overflow = await evaluate(`document.querySelector(".af9-head > p").getBoundingClientRect().right
        - document.documentElement.clientWidth`);
      assert.ok(overflow <= 1, "paragraph overflow in pixels: " + overflow);
    }, { mobile: true, width: 320 }));

  await test("desktop home decoration stays within the available width", () =>
    visit("index.html?lang=es", async ({ evaluate }) => {
      assert.ok(await evaluate("document.body.scrollWidth <= document.body.clientWidth + 1"));
    }));

  await test("secondary text contrasts with the dark and light surfaces", () =>
    visit("index.html", async ({ evaluate }) => {
      const pairs = await evaluate(`[
        [".capability-number", "#0d0b09"], [".mesh-node-main small", "#fff8ef"],
        [".mesh-bus span", "#f3eee3"], [".recent-card .status-local", "#f3eee3"],
        [".recent-card .status-build", "#f3eee3"], [".recent-work .overline", "#ebe4d7"],
        [".stage-modules > div:nth-child(2) small", "#eee7dc"], [".v5-browser-bar small", "#121110"],
        [".v5-build-index", "#efe7dc"], [".v5-build-card small", "#efe7dc"],
        [".af15-note", "#090807"], [".af9-runtime span", "#0e0c0a"]
      ].map(([s, bg]) => {
        const node = document.createElement("div");
        node.style.color = bg;
        document.body.append(node);
        const color = getComputedStyle(node).color;
        node.remove();
        return [getComputedStyle(document.querySelector(s)).color, color];
      })`);
      pairs.forEach(checkContrast);
    }));

  await test("contact page omits query and fragment even on a long URL", () =>
    visit("index.html?lang=en&ref=" + "a".repeat(310) + "#contacto", async ({ evaluate }) => {
      const sent = await evaluate(`(() => {
        const form = document.querySelector("[data-contact-form]");
        form.name.value = "Test";
        form.contact.value = "test@example.test";
        form.message.value = "Example";
        form.requestSubmit();
        return calls.find(c => c.pathname === "/contact");
      })()`);
      assert.equal(sent.page, origin + "/index.html");
    }));

  const flows = [
    ["chat", "[data-ai-form]", "What is Qivox?"],
    ["agent", "[data-af10-form]", "Show me evidence"],
    ["router", "[data-ai-form]", "I need a website"],
  ];
  async function submit(evaluate, selector, message, urls) {
    return evaluate(`(async () => {
      const form = document.querySelector("${selector}");
      const input = form.querySelector("textarea");
      const output = document.querySelector(form.matches("[data-ai-form]") ? "[data-ai-messages]" : "[data-af10-output]");
      const sources = ${JSON.stringify(urls)}.map(href => ({ label: "<b>Fixture</b>", href }));
      window.reply = { sources, cta: sources[0] };
      input.value = ${JSON.stringify(message)};
      form.requestSubmit();
      for (let i = 0; i < 100 && input.disabled; i++) await new Promise(resolve => setTimeout(resolve, 10));
      if (input.disabled) throw new Error("Fixture did not settle");
      const target = form.matches("[data-ai-form]") ? output.lastElementChild : output;
      return [...target.querySelectorAll("a")].map(a => ({
        href: a.href, protected: a.target !== "_blank" || (a.relList.contains("noopener") && a.relList.contains("noreferrer")),
        plain: !a.children.length && a.textContent.includes("<b>Fixture</b>"),
      }));
    })()`);
  }
  for (const [name, form, question] of flows) {
    await test(name + " · explicit URL formats and text-only labels", () =>
      visit("index.html?lang=en", async ({ evaluate }) => {
        const invalid = [
          "JaVaScRiPt:", "data:text/plain,example", "vBsCrIpT:", " //example.test ", "a\\b", "a\tb",
          "java script:", "javascript&#58;", "data&colon;", "vb\u200bscript:", "https://a:b@example.test", "https:example.test",
        ];
        for (let i = 0; i < invalid.length; i += 3) {
          assert.deepEqual(await submit(evaluate, form, question, invalid.slice(i, i + 3)), []);
        }
        const links = await submit(evaluate, form, question, [" HTTPS://Example.test/x ", "./projects/ergo-v2.html", "#trabajo"]);
        assert.ok(links.every(l => l.protected && l.plain));
        assert.deepEqual([...new Set(links.map(link => link.href))], [
          "https://example.test/x", origin + "/projects/ergo-v2.html", origin + "/index.html?lang=en#trabajo",
        ]);
        if (name === "chat") {
          const mail = await submit(evaluate, form, question, ["mailto:hello@example.test"]);
          assert.equal(mail[0].href, "mailto:hello@example.test");
        }
      }));

    for (const operation of ["access", "getItem", "setItem"]) {
      const setup = `const deny = () => { throw new DOMException("denied", "SecurityError"); };
        ${operation === "access"
          ? 'Object.defineProperty(window, "sessionStorage", { get: deny });'
          : 'Object.defineProperty(sessionStorage, "' + operation + '", { value: deny });'}`;
      await test(name + " · stable session id when storage " + operation + " is denied", () =>
        visit("index.html?lang=es", async ({ evaluate }) => {
          await submit(evaluate, form, question, []);
          await submit(evaluate, form, question, []);
          const ids = await evaluate("calls.map(c => c.sessionId)");
          assert.equal(ids.length, 2);
          assert.ok(ids[0] && ids[0] === ids[1]);
        }, { setup }));
    }
  }
}

const chrome = chromeBinary();
if (!chrome) {
  test("Browser checks require local Chromium", { skip: true }, () => {});
} else {
  const server = await serveRoot();
  try {
    await withChrome(chrome, send => run(send, "http://127.0.0.1:" + server.address().port));
  } finally {
    server.close();
  }
}
