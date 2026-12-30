import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const { safeContactPageUrl } = require("../../assets/js/contact-form.js");
const contactFormSource = readFileSync("assets/js/contact-form.js", "utf8");
const indexHtml = readFileSync("index.html", "utf8");

test("safeContactPageUrl keeps origin and pathname only", () => {
  assert.equal(
    safeContactPageUrl("https://mattarzu-portfolio.pages.dev/"),
    "https://mattarzu-portfolio.pages.dev/",
  );
  assert.equal(
    safeContactPageUrl("https://mattarzu-portfolio.pages.dev/projects/crypto-risk-engine.html"),
    "https://mattarzu-portfolio.pages.dev/projects/crypto-risk-engine.html",
  );
});

test("safeContactPageUrl strips query parameters", () => {
  assert.equal(
    safeContactPageUrl(
      "https://mattarzu-portfolio.pages.dev/?email=secret@example.com&token=abc123",
    ),
    "https://mattarzu-portfolio.pages.dev/",
  );
  assert.equal(
    safeContactPageUrl(
      "https://mattarzu-portfolio.pages.dev/index.html?utm_source=newsletter&session=pii",
    ),
    "https://mattarzu-portfolio.pages.dev/index.html",
  );
});

test("safeContactPageUrl strips hash fragments", () => {
  assert.equal(
    safeContactPageUrl("https://mattarzu-portfolio.pages.dev/#contacto"),
    "https://mattarzu-portfolio.pages.dev/",
  );
  assert.equal(
    safeContactPageUrl(
      "https://mattarzu-portfolio.pages.dev/#access_token=super-secret",
    ),
    "https://mattarzu-portfolio.pages.dev/",
  );
});

test("safeContactPageUrl strips query and hash together", () => {
  assert.equal(
    safeContactPageUrl(
      "https://mattarzu-portfolio.pages.dev/?lang=en-GB&email=hidden@example.com#contacto",
    ),
    "https://mattarzu-portfolio.pages.dev/",
  );
});

test("safeContactPageUrl applies the length limit after removing query and fragment", () => {
  const page = "https://example.test/".padEnd(300, "a");
  assert.equal(safeContactPageUrl(page + "?lang=en#contact"), page);
  assert.equal(safeContactPageUrl(page + "b"), "");
});

test("safeContactPageUrl rejects non-http(s) values", () => {
  assert.equal(safeContactPageUrl("javascript:alert(1)"), "");
  assert.equal(safeContactPageUrl("not a url"), "");
  assert.equal(safeContactPageUrl(""), "");
});

test("contact form submits the sanitized page URL", () => {
  assert.match(contactFormSource, /safeContactPageUrl/);
  assert.doesNotMatch(contactFormSource, /page:\s*window\.location\.href/);
  assert.match(contactFormSource, /page:\s*safeContactPageUrl\(/);
});

test("contact form status is described for assistive tech", () => {
  assert.match(indexHtml, /id="contact-status"/);
  assert.match(indexHtml, /data-contact-form[^>]*aria-describedby="contact-status"/);
  assert.match(contactFormSource, /aria-live/);
  assert.match(contactFormSource, /focus\(/);
});
