"""Audit the Cloudflare shape of a local static site, without making requests."""

import argparse
from collections import Counter
from contextlib import contextmanager
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import stat
import xml.etree.ElementTree as ET
from xml.parsers import expat

SCHEMA = "allfiction-sitemap-index-audit/v1"
ORIGIN = "https://mattarzu-portfolio.pages.dev"
NS = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
FILE_LIMIT = 256
ENTRY_LIMIT = 2048
DOC_LIMIT = 256 * 1024
TOTAL_LIMIT = 16 * 1024 * 1024
MAX_DEPTH = 8
SEGMENT = re.compile(r"[A-Za-z0-9_.-]+\Z")


class InvalidInput(ValueError):
    """A fixed diagnostic; do not copy uncontrolled URLs or file paths."""


def safe_path(path):
    if not path.startswith("/") or path.startswith("//") or "://" in path:
        raise InvalidInput("URL_OUT_OF_SCOPE")
    parts = path.split("/")[1:]
    if parts[-1:] == [""]:
        parts.pop()
    if any(part in {".", ".."} or not SEGMENT.fullmatch(part) for part in parts):
        raise InvalidInput("URL_OUT_OF_SCOPE")
    if len(parts) > MAX_DEPTH + 1:
        raise InvalidInput("INPUT_LIMIT")
    scoped = not parts or (len(parts) == 1 and not path.endswith("/")
                           and parts[0].endswith(".html")) or parts[0] in {"projects", "panels"}
    if not scoped:
        raise InvalidInput("URL_OUT_OF_SCOPE")
    return path


def path_from_url(value):
    if not isinstance(value, str) or not value.startswith(ORIGIN + "/"):
        raise InvalidInput("URL_OUT_OF_SCOPE")
    path = safe_path(value[len(ORIGIN):])
    if not (path.endswith("/") or path.endswith(".html")):
        raise InvalidInput("URL_OUT_OF_SCOPE")
    return path


@contextmanager
def directory(name, parent=None):
    fd = os.open(name, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=parent)
    try:
        yield fd
    finally:
        os.close(fd)


@contextmanager
def open_snapshot(path):
    # Open path components, not a resolved link target, then keep the root fd.
    parts = Path(path).absolute().parts
    if ".." in parts:
        raise InvalidInput("INPUT_UNAVAILABLE")
    with directory(parts[0]) as first:
        current = os.dup(first)
        try:
            for part in parts[1:]:
                with directory(part, current) as subdir:
                    next_fd = os.dup(subdir)
                os.close(current)
                current = next_fd
            yield current
        finally:
            os.close(current)


class Budget:
    def __init__(self):
        self.entries = self.files = self.bytes = 0

    def read(self, parent, name):
        self.files += 1
        if self.files > FILE_LIMIT:
            raise InvalidInput("INPUT_LIMIT")
        fd = os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=parent)
        with os.fdopen(fd, "rb") as handle:
            info = os.fstat(handle.fileno())
            if not stat.S_ISREG(info.st_mode):
                raise InvalidInput("INPUT_UNAVAILABLE")
            limit = min(DOC_LIMIT, TOTAL_LIMIT - self.bytes)
            if info.st_size > limit:
                raise InvalidInput("INPUT_LIMIT")
            raw = handle.read(limit + 1)
            if len(raw) > limit:
                raise InvalidInput("INPUT_LIMIT")
            self.bytes += len(raw)
        try:
            return raw.decode("utf-8")
        except UnicodeError:
            raise InvalidInput("INVALID_UTF8") from None

    def scan(self, fd):
        names = []
        with os.scandir(fd) as entries:
            for entry in entries:
                self.entries += 1
                if self.entries > ENTRY_LIMIT:
                    raise InvalidInput("INPUT_LIMIT")
                names.append(entry.name)
        return sorted(names)


def sitemap(text):
    def forbid(*_):
        raise InvalidInput("UNSUPPORTED_XML_DECLARATION")

    # Reject a DTD before the XML tree parser can expand declared entities.
    guard = expat.ParserCreate()
    guard.StartDoctypeDeclHandler = forbid
    guard.EntityDeclHandler = forbid
    guard.ExternalEntityRefHandler = forbid
    try:
        guard.Parse(text, True)
        tree = ET.fromstring(text)
    except (expat.ExpatError, ET.ParseError, LookupError):
        raise InvalidInput("INVALID_XML") from None
    if tree.tag != NS + "urlset":
        raise InvalidInput("INVALID_SITEMAP")
    paths = []
    for url in tree:
        loc = url.findall(NS + "loc")
        if url.tag != NS + "url" or len(loc) != 1 or len(loc[0]) or loc[0].text is None:
            raise InvalidInput("INVALID_SITEMAP")
        paths.append(path_from_url(loc[0].text))
        if len(paths) > FILE_LIMIT:
            raise InvalidInput("INPUT_LIMIT")
    return Counter(paths)


class PageHead(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.in_head = False
        self.done = False
        self.inert = 0
        self.canonicals = []
        self.noindex = False

    def handle_starttag(self, tag, attrs):
        if self.done:
            return
        if self.inert:
            if tag in {"template", "noscript"}:
                self.inert += 1
            return
        if tag == "head":
            self.in_head = True
        elif tag == "body":
            self.done = True
        elif self.in_head:
            if tag in {"template", "noscript"}:
                self.inert += 1
            items = dict(attrs)
            if tag == "link" and "canonical" in (items.get("rel") or "").lower().split():
                hrefs = [value for key, value in attrs if key == "href"]
                self.canonicals.extend(hrefs or [None])
            if tag == "meta" and (items.get("name") or "").lower() == "robots":
                tokens = re.split(r"[\s,]+", (items.get("content") or "").lower())
                self.noindex |= "noindex" in tokens or "none" in tokens

    def handle_endtag(self, tag):
        if self.inert:
            if tag in {"template", "noscript"}:
                self.inert -= 1
        elif tag == "head":
            self.done = True


def pages(fd, budget, prefix=(), result=None):
    if result is None:
        result = {}
    if len(prefix) > MAX_DEPTH:
        raise InvalidInput("INPUT_LIMIT")
    for name in budget.scan(fd):
        if not prefix and name not in {"projects", "panels"} and not name.endswith(".html"):
            continue
        mode = os.stat(name, dir_fd=fd, follow_symlinks=False).st_mode
        if stat.S_ISLNK(mode):
            raise InvalidInput("INPUT_UNAVAILABLE")
        if stat.S_ISDIR(mode):
            if prefix or name in {"projects", "panels"}:
                with directory(name, fd) as child:
                    pages(child, budget, (*prefix, name), result)
        elif not prefix and name in {"projects", "panels"}:
            raise InvalidInput("INPUT_UNAVAILABLE")
        elif name.endswith(".html"):
            path = safe_path("/" + "/".join((*prefix, "" if name == "index.html" else name)))
            head = PageHead()
            document = budget.read(fd, name)
            try:
                head.feed(document)
                head.close()
            except AssertionError:
                raise InvalidInput("INVALID_HTML") from None
            result[path] = (head.noindex, [path_from_url(url) if url not in {None, ""} else None
                                            for url in head.canonicals])
    return result


def audit(root):
    budget = Budget()
    with open_snapshot(root) as fd:
        listed = sitemap(budget.read(fd, "sitemap.xml"))
        local = pages(fd, budget)

    reports = []
    for path, count in listed.items():
        if count > 1:
            reports.append((path, "DUPLICATE_LOC"))
        if path not in local:
            reports.append((path, "MISSING_DESTINATION"))
            continue
        noindex, canon = local[path]
        if noindex:
            reports.append((path, "LISTED_NOINDEX"))
        if len(canon) > 1:
            reports.append((path, "CANONICAL_AMBIGUOUS"))
        elif not canon or canon[0] is None:
            reports.append((path, "CANONICAL_MISSING"))
        elif canon[0] != path:
            reports.append((path, "CANONICAL_MISMATCH"))
    rc = 1 if reports else 0
    for path, (noindex, canon) in local.items():
        if path not in listed and not noindex and canon == [path]:
            reports.append((path, "REVIEW_UNLISTED"))
    return rc, [{"path": path, "code": code} for path, code in sorted(reports)]


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", required=True, type=Path)
    args = parser.parse_args(argv)
    try:
        rc, findings = audit(args.root)
    except (OSError, AttributeError, ValueError) as error:
        rc = 2
        code = str(error) if isinstance(error, InvalidInput) else "INPUT_UNAVAILABLE"
        findings = [{"path": "/", "code": code}]
    print(json.dumps({"schema": SCHEMA, "result": ("OK", "CONTRADICTION", "INVALID")[rc],
                      "findings": findings}, sort_keys=True, separators=(",", ":")))
    return rc


if __name__ == "__main__":
    raise SystemExit(main())
