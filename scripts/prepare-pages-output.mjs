// Copy the static site into dist/ for Cloudflare Pages.
// The repo root is not a safe publish directory: it also contains the Worker,
// legacy FastAPI app, docs, and tests.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const outputDirectory = "dist";

export const rootFiles = [
  "index.html",
  "404.html",
  "robots.txt",
  "sitemap.xml",
  "site.webmanifest",
  "styles.css",
  "main.js",
  "contact-config.js",
  "favicon.svg",
  "preview.png",
];

export const rootDirectories = ["assets", "projects", "panels", "piezas"];

export const projectNamePlaceholder = "PAGES_PROJECT_NAME";
export const pagesOriginPlaceholder = "https://PAGES_PROJECT_NAME.pages.dev";

const legacy404Assets = [
  ["href", "/portfolio/assets/css/home-v2.css", "/assets/css/home-v2.css", 1],
  ["src", "/portfolio/assets/js/home-v2.js", "/assets/js/home-v2.js", 1],
  ["href", "/portfolio/favicon.svg", "/favicon.svg", 1],
  ["href", "/portfolio/projects/", "/projects/", 1],
  ["href", "/portfolio/", "/", 2],
];

export const legacy404References = Object.freeze(legacy404Assets.map(([, value]) => value));

function transform404(html, convert) {
  const seen = new Map();
  const tags = /<!--[\s\S]*?-->|<[a-z](?:[^"'<>]|"[^"]*"|'[^']*')*>/gi;
  const attributes = /(\s+)([^\s=<>/"']+)(\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;
  const output = html.replace(tags, (tag) => {
    if (tag.startsWith("<!--")) return tag;
    return tag.replace(attributes, (match, space, name, equals, double, single, bare) => {
      if (!/^(?:href|src)$/i.test(name)) return match;
      const value = double ?? single ?? bare;
      if (name.toLowerCase() === "href" && value.startsWith("#") && bare === undefined) {
        return match;
      }
      const rule = legacy404Assets.find(([attr, legacy, root]) =>
        attr === name.toLowerCase() && value === (convert ? legacy : root));
      if (!rule || bare !== undefined) {
        throw new Error("404.html contains an unexpected href/src value");
      }
      seen.set(rule, (seen.get(rule) ?? 0) + 1);
      const quote = double === undefined ? "'" : '"';
      return convert ? space + name + equals + quote + rule[2] + quote : match;
    });
  });
  if (legacy404Assets.some((rule) => seen.get(rule) !== rule[3])) {
    throw new Error("404.html href/src counts do not match the publication contract");
  }
  return output;
}

export function cloudflare404(html) {
  const output = transform404(html, true);
  // The output allowlist also rejects legacy prefixes and all external hosts.
  transform404(output, false);
  return output;
}

export function preparePagesOutput(root = process.cwd()) {
  const destination = join(root, outputDirectory);
  const missing = [];

  for (const file of [...rootFiles, ...rootDirectories]) {
    if (!existsSync(join(root, file))) missing.push(file);
  }

  if (missing.length) {
    throw new Error(`Missing site files: ${missing.join(", ")}`);
  }

  const notFound = cloudflare404(readFileSync(join(root, "404.html"), "utf8"));

  rmSync(destination, { recursive: true, force: true });
  mkdirSync(destination, { recursive: true });

  for (const file of rootFiles) {
    if (file === "404.html") writeFileSync(join(destination, file), notFound, "utf8");
    else cpSync(join(root, file), join(destination, file));
  }

  for (const directory of rootDirectories) {
    cpSync(join(root, directory), join(destination, directory), { recursive: true });
  }

  return destination;
}

function isDirectRun() {
  const entry = process.argv[1];
  if (!entry) return false;
  return fileURLToPath(import.meta.url) === resolve(entry);
}

if (isDirectRun()) {
  const destination = preparePagesOutput(process.cwd());
  console.log(`Pages output ready: ${destination}`);
}
