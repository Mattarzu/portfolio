// Run from the repository root with node --test tools/portfolio-audit/*.test.mjs
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";

const pages = ["", "projects/", "panels/"].flatMap(prefix =>
  readdirSync(prefix || ".").filter(name => name.endsWith(".html")).map(name => prefix + name));
const read = file => readFileSync(file, "utf8");

test("CSP precedes resources and permits only local executable scripts", () => {
  for (const file of pages) {
    const source = read(file);
    const policy = source.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/i);
    assert.ok(policy && policy.index < source.search(/<(script|link|style)\b/i), file);
    const rules = policy[1].split(";").map(rule => rule.trim());
    for (const rule of ["script-src 'self'", "base-uri 'none'", "object-src 'none'"]) {
      assert.ok(rules.includes(rule), file + " " + rule);
    }
    assert.doesNotMatch(source, /<script(?![^>]*\b(?:src=|type="application\/ld\+json"))[^>]*>/i, file);
  }
});

test("every social preview has an image description", () => {
  for (const file of pages) {
    const source = read(file);
    for (const name of ["og:image", "twitter:image"]) {
      if (source.includes('"' + name + '"')) {
        assert.match(source, new RegExp(`"${name}:alt"\\s+content="[^"]+"`), file);
      }
    }
  }
});

test("Router has one translated link per home section", () => {
  const nav = read("projects/router-llm.html").match(/<nav id="main-nav".*?<\/nav>/s)[0];
  const hashes = [...nav.matchAll(/href="\.\.\/index\.html(#[^"]+)"/g)].map(match => match[1]);
  assert.ok(hashes.includes("#metodo"));
  assert.equal(new Set(hashes).size, hashes.length);
  assert.doesNotMatch(nav, /nav\.roadmap/);
});
