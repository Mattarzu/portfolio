import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { chromeBinary, openPage, serveRoot, withChrome } from "../../scripts/lib/audit-browser.mjs";

const repo = "https://github.com/Mattarzu/verifaudit-core";
const read = file => readFileSync(file, "utf8");

test("VerifAudit public project has consistent home and catalog references", () => {
  const home = read("index.html");
  const catalog = read("projects/index.html");
  const article = (source, id) => {
    const matches = [...source.matchAll(new RegExp('<article id="' + id + '"[^>]*>.*?</article>', "gs"))];
    assert.equal(matches.length, 1, id);
    return matches[0][0];
  };
  for (const card of [article(home, "verifaudit"), article(catalog, "verifaudit-card")]) {
    assert.match(card, /<h3>VerifAudit Core<\/h3>/);
    assert.match(card, /data-lang="es">Código abierto · Apache-2\.0</);
    assert.match(card, /data-lang="en">Open source · Apache-2\.0</);
    assert.match(card, /La revisión presentada a Codex for Open Source \(e8ce55cb\) se publicó bajo MIT\./);
    assert.match(card, /The revision submitted to Codex for Open Source \(e8ce55cb\) was licensed under MIT\./);
    assert.doesNotMatch(card, /(?:Código abierto|Open source) · MIT|<(?:li|b)>MIT<\//);
    assert.ok(card.includes('href="' + repo + '"'));
    assert.doesNotMatch(card, /mattarzu\.github\.io/);
  }
  assert.match(article(home, "verifaudit"), /<b>Apache-2\.0<\/b>/);
  assert.match(article(catalog, "verifaudit-card"), /<li>Apache-2\.0<\/li>/);
  assert.match(article(catalog, "verifaudit-card"), /data-project-category="ai tools"/);
  assert.match(article(catalog, "verifaudit-card"), /href="\.\.\/index\.html#verifaudit"/);
  const projects = JSON.parse(home.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1])
    ["@graph"].find(node => node["@type"] === "ItemList").itemListElement;
  assert.equal(projects.length, 6);
  assert.deepEqual(projects.map(project => project.position), [1, 2, 3, 4, 5, 6]);
  assert.equal(projects.at(-1).url, "https://mattarzu-portfolio.pages.dev/#verifaudit");
  assert.match(home, /<strong>6<\/strong>\s*<span data-lang="es">sistemas destacados/);
});

const chromium = chromeBinary();
test("VerifAudit card is bilingual, reachable, responsive and filterable", { skip: !chromium }, async t => {
  const server = await serveRoot();
  try {
    await withChrome(chromium, async send => {
      const origin = "http://127.0.0.1:" + server.address().port;
      for (const lang of ["es", "en"]) for (const width of [320, 1280]) {
        await t.test(lang + " · " + width + "px", async () => {
          const options = { mobile: width === 320, width };
          const list = await openPage(send, origin + "/projects/index.html?lang=" + lang, "", options);
          try {
            const card = 'document.getElementById("verifaudit-card")';
            const button = filter => 'document.querySelector(\'[data-project-filter="' + filter + '"]\')';
            assert.ok(await list.evaluate("!!" + card));
            assert.equal(await list.evaluate(card + ".querySelector('h3').textContent"), "VerifAudit Core");
            const status = lang === "es" ? "Código abierto · Apache-2.0" : "Open source · Apache-2.0";
            assert.equal(await list.evaluate(card + ".querySelector('.status [data-lang=" + lang + "]').textContent"), status);
            assert.match(await list.evaluate(card + ".querySelector('p [data-lang=" + lang + "]').textContent"), /e8ce55cb.*MIT/s);
            assert.ok(await list.evaluate("getComputedStyle(" + card + ".querySelector('[data-lang=" + lang + "]')).display !== 'none'"));
            for (const [filter, hidden] of [["ai", false], ["tools", false], ["production", true], ["all", false]]) {
              await list.evaluate(button(filter) + ".click()");
              assert.equal(await list.evaluate(card + ".hidden"), hidden, filter);
            }
            const link = await list.evaluate(card + ".querySelector('a').href");
            assert.equal(new URL(link).hash, "#verifaudit");
            await list.evaluate(card + ".querySelector('a').click()");
            await list.waitFor('location.hash === "#verifaudit" && document.readyState === "complete" && !!document.getElementById("verifaudit")');
            assert.equal(await list.evaluate('document.querySelector("#verifaudit a").href'), repo);
            assert.equal(await list.evaluate('document.querySelector("#verifaudit .status-pill [data-lang=' + lang + ']").textContent'), status);
            assert.match(await list.evaluate('document.querySelector("#verifaudit .recent-summary [data-lang=' + lang + ']").textContent'), /e8ce55cb.*MIT/s);
            assert.ok(await list.evaluate('getComputedStyle(document.querySelector("#verifaudit [data-lang=' + lang + ']")).display !== "none"'));
            assert.equal(await list.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth"), 0);
          } finally {
            await send("Target.closeTarget", { targetId: list.targetId });
          }
        });
      }
    });
  } finally {
    server.close();
  }
});
