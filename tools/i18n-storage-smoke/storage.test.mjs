import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { constants, createContext, runInContext } from "node:vm";

const scriptPath = process.env.I18N_SCRIPT || "assets/js/i18n.js";
const source = readFileSync(scriptPath, "utf8");

function fixture({ query = "keep=1", saved = null, preferred = null, browser = "es-AR" } = {}) {
  let readFault, writeFault, getterFault, init, selectChange;
  let reads = 0, writes = 0, replacements = 0;
  const values = new Map([["mmlab_language", saved], ["allfiction_language", preferred]]);
  const attrs = new Map([["lang", "es-AR"]]);
  const events = [];
  const localized = { textContent: "Inicial", getAttribute: () => "hello" };
  const attrNode = {
    getAttribute: () => "aria-label:hello",
    setAttribute: (_name, value) => { attrNode.label = value; }
  };
  const meta = { setAttribute: (_key, value) => { meta.content = value; } };
  const select = {
    value: "es-AR", appendChild() {},
    addEventListener: (_type, fn) => { selectChange = fn; }
  };
  const document = {
    readyState: "loading",
    title: "Inicial",
    documentElement: {
      getAttribute: (key) => attrs.get(key),
      setAttribute: (key, value) => attrs.set(key, value)
    },
    addEventListener: (_type, fn) => { init = fn; },
    createElement: () => ({}),
    querySelector: (key) => key === "meta[name='description']" ? meta : null,
    querySelectorAll: (key) => ({
      "[data-i18n]": [localized],
      "[data-i18n-attr]": [attrNode],
      "[data-language-selector]": [select]
    })[key] || []
  };
  const window = {
    location: new URL("https://example.test/portfolio/projects/fixture.html?" + query + "#demo"),
    history: { replaceState(_state, _unused, href) { replacements++; window.location = new URL(href); } },
    dispatchEvent(event) { events.push([event.type, event.detail.language]); },
    MMLAB_TRANSLATIONS: {
      "es-AR": { hello: "Hola", "meta.title": "Título ES", "meta.description": "ES" },
      "en-GB": { hello: "Hello", "meta.title": "Title EN", "meta.description": "EN" }
    }
  };
  const storage = {
    getItem(key) {
      reads++;
      if (readFault === true || readFault === key) throw new DOMException("fixture", "SecurityError");
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      writes++;
      if (writeFault === true || writeFault === key) throw new DOMException("fixture", "QuotaExceededError");
      values.set(key, value);
    }
  };
  const context = {
    document, window, URL, URLSearchParams, navigator: { language: browser },
    CustomEvent: class { constructor(type, { detail }) { Object.assign(this, { type, detail }); } },
    get localStorage() { if (getterFault) throw getterFault; return storage; }
  };
  const global = createContext(constants.DONT_CONTEXTIFY);
  Object.defineProperties(global, Object.getOwnPropertyDescriptors(context));
  runInContext(source, global, { filename: scriptPath });
  return {
    document, localized, attrNode, select, meta, events, window,
    init: () => init(),
    change: (language) => { select.value = language; selectChange(); },
    get saved() { return values.get("mmlab_language"); },
    get preferred() { return values.get("allfiction_language"); },
    get reads() { return reads; },
    get writes() { return writes; },
    get replacements() { return replacements; },
    denyRead: (key = true) => { readFault = key; },
    denyWrite: (key = true) => { writeFault = key; },
    denyGetter: () => { getterFault = new DOMException("fixture", "SecurityError"); }
  };
}

const event = (lang) => ["mmlab:languagechange", lang];
function assertEnglish(f) {
  assert.equal(f.document.documentElement.getAttribute("lang"), "en-GB");
  assert.equal(f.localized.textContent, "Hello");
  assert.equal(f.attrNode.label, "Hello");
  assert.equal(f.select.value, "en-GB");
  assert.equal(f.document.title, "Title EN");
  assert.equal(f.meta.content, "EN");
  assert.equal(f.window.location.pathname, "/portfolio/projects/fixture.html");
  assert.equal(f.window.location.search, "?keep=1&lang=en-GB");
  assert.equal(f.window.location.hash, "#demo");
}

for (const [label, deny] of [["getter", "denyGetter"], ["getItem", "denyRead"]]) {
  test(`storage read denied: ${label} still initializes`, () => {
    const f = fixture({ browser: "en-GB" });
    f[deny]();
    assert.doesNotThrow(f.init, `startup must survive denied ${label}`);
    assertEnglish(f);
    assert.deepEqual(f.events, [event("en-GB")]);
    assert.equal(f.replacements, 1);
  });
}

for (const [label, deny] of [["QuotaExceededError", "denyWrite"], ["getter", "denyGetter"]]) {
  test(`storage write denied: ${label} still synchronizes and emits`, () => {
    const f = fixture();
    f.init();
    f[deny]();
    let fault;
    try { f.change("en-GB"); } catch (err) { fault = err; }
    assert.equal(f.document.documentElement.getAttribute("lang"), "en-GB");
    assert.equal(f.window.location.search, "?keep=1&lang=en-GB", "updated language must reach URL");
    assertEnglish(f);
    assert.ifError(fault);
    assert.deepEqual(f.events, [event("es-AR"), event("en-GB")]);
    assert.equal(f.replacements, 2);
    assert.equal(f.saved, "es-AR");
  });
}

test("query wins without reading; default clears only lang; syncUrl false still emits", () => {
  const f = fixture({ query: "keep=1&lang=en-GB", saved: "fr" });
  f.init();
  assertEnglish(f);
  assert.equal(f.reads, 0);
  assert.equal(f.saved, "en-GB");
  f.change("es-AR");
  assert.equal(f.window.location.search, "?keep=1");
  assert.equal(f.window.location.hash, "#demo");
  f.window.MMLAB_I18N.setLanguage("en-GB", { syncUrl: false });
  assert.equal(f.window.location.search, "?keep=1");
  assert.deepEqual(f.events, [event("en-GB"), event("es-AR"), event("en-GB")]);
  assert.equal(f.replacements, 2);
  assert.equal(f.writes, 6);
  assert.equal(f.preferred, "en-GB");
  assert.deepEqual(Array.from(f.window.MMLAB_I18N.supportedLanguages),
    ["es-AR", "en-GB", "es-ES", "ca", "it", "pt", "fr", "ru", "zh-CN"]);
});

test("stored preference beats browser; DOM errors are not swallowed", () => {
  const f = fixture({ saved: "en-gb", browser: "fr" });
  f.init();
  assertEnglish(f);
  assert.equal(f.reads, 2);
  f.document.documentElement.setAttribute = () => { throw new Error("injected DOM error"); };
  assert.throws(() => f.change("es-AR"), /injected DOM error/);
  assert.equal(f.events.length, 1);
});

test("the current preference wins over stale legacy storage, as on the home page", () => {
  const f = fixture({ preferred: "en-GB", saved: "es-AR" });
  f.init();
  assertEnglish(f);
  assert.equal(f.reads, 1);
  assert.equal(f.saved, "en-GB");
});

test("denying one storage key does not prevent reading or writing the other", () => {
  const f = fixture({ preferred: "en-GB" });
  f.denyRead("mmlab_language");
  f.denyWrite("mmlab_language");
  f.init();
  assertEnglish(f);
  f.change("es-AR");
  assert.equal(f.preferred, "es-AR");
  assert.equal(f.saved, null);

  const legacy = fixture({ saved: "en-GB" });
  legacy.denyRead("allfiction_language");
  legacy.denyWrite("allfiction_language");
  legacy.init();
  assertEnglish(legacy);
  legacy.change("es-AR");
  assert.equal(legacy.saved, "es-AR");
  assert.equal(legacy.preferred, null);
});
