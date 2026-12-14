"""Inspect first-image Open Graph metadata and local PNG headers. Never fetch."""
import argparse
from contextlib import contextmanager
from html.parser import HTMLParser
import json
import os
import re
import stat
import struct
import zlib

ORIGIN = "https://mattarzu-portfolio.pages.dev"
PAGES = ("index.html", "projects/index.html", "projects/ergo-v2.html")
SIGNATURE = b"\x89PNG\r\n\x1a\n"
HTML_LIMIT = 256 * 1024
NUMBER = re.compile(r"[0-9]{1,10}\Z")
SEGMENT = re.compile(r"[A-Za-z0-9_.-]{1,128}\Z")
PROPERTIES = frozenset(("og:image:alt", "og:image:width", "og:image:height"))
ROOT_PROPERTIES = frozenset(("og:image", "og:image:url"))
DEPTH_LIMIT = 8
PIXEL_LIMIT = (1 << 31) - 1


class Invalid(ValueError):
    """Fixed diagnostic, never echoing untrusted paths or metadata."""


class PreviewMeta(HTMLParser):
    def __init__(self):
        super().__init__()
        self.in_head = False
        self.head_seen = False
        self.image_count = 0
        self.image = None
        self.fields = {}
        self.twitter = None
        self.in_template = 0
        self.in_style = False

    def handle_starttag(self, tag, attrs):
        if self.in_template:
            if tag == "template":
                self.in_template += 1
            return
        if tag == "head" and not self.head_seen:
            self.head_seen = True
            self.in_head = True
        elif tag == "body":
            self.in_head = False
        if not self.in_head:
            return
        if tag == "template":
            self.in_template += 1
        elif tag == "style":
            self.in_style = True
        if tag != "meta" or self.in_template or self.in_style:
            return
        kv = {}
        duplicate_attrs = set()
        for key, value in attrs:
            if key in kv:
                duplicate_attrs.add(key)
            else:
                kv[key] = value or ""
        prop = kv.get("property", "").lower()
        name = kv.get("name", "").lower()
        relevant = (
            (self.image_count == 0 and prop in ROOT_PROPERTIES)
            or (self.image_count == 1 and prop in PROPERTIES)
            or (self.twitter is None and name == "twitter:image")
        )
        if relevant and duplicate_attrs.intersection({"property", "name", "content"}):
            raise Invalid("AMBIGUOUS_META")
        content = kv.get("content", "")
        if prop in ROOT_PROPERTIES:
            self.image_count += 1
            if self.image_count == 1:
                self.image = content
        elif self.image_count == 1 and prop in PROPERTIES:
            if prop in self.fields:
                raise Invalid("AMBIGUOUS_IMAGE_PROPERTY")
            self.fields[prop] = content
        if name == "twitter:image" and self.twitter is None:
            self.twitter = content

    def handle_endtag(self, tag):
        if self.in_template:
            if tag == "template":
                self.in_template -= 1
            return
        if tag == "head":
            self.in_head = False
        elif self.in_head and tag == "style":
            self.in_style = False


def image_path(url):
    if not url.startswith(ORIGIN + "/"):
        raise Invalid("IMAGE_ORIGIN")
    parts = url[len(ORIGIN) + 1:].split("/")
    if (not 0 < len(parts) <= DEPTH_LIMIT or
            any(p in {".", ".."} or not SEGMENT.fullmatch(p) for p in parts) or
            not parts[-1].lower().endswith(".png")):
        raise Invalid("IMAGE_PATH")
    return parts


@contextmanager
def open_root(path):
    # Reject symbolic links in the root path as well as inside the snapshot.
    absolute = os.path.abspath(path)
    fd = os.open("/", os.O_RDONLY | os.O_DIRECTORY)
    try:
        for part in filter(None, absolute.split("/")):
            nxt = os.open(part, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
            os.close(fd)
            fd = nxt
        yield fd
    finally:
        os.close(fd)


def read_local(root_fd, parts, limit, *, png=False):
    fd = os.dup(root_fd)
    try:
        for part in parts[:-1]:
            nxt = os.open(part, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
            os.close(fd)
            fd = nxt
        leaf = os.open(parts[-1], os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=fd)
        with os.fdopen(leaf, "rb") as src:
            if not stat.S_ISREG(os.fstat(src.fileno()).st_mode):
                raise Invalid("NON_REGULAR_INPUT")
            data = src.read(limit if png else limit + 1)
    finally:
        os.close(fd)
    if not png and len(data) > limit:
        raise Invalid("HTML_TOO_LARGE")
    return data


def png_dimensions(data):
    if len(data) != 33 or data[:8] != SIGNATURE:
        raise Invalid("PNG_HEADER")
    chunk = data[12:29]
    if data[8:12] != b"\x00\x00\x00\x0d" or chunk[:4] != b"IHDR":
        raise Invalid("PNG_IHDR")
    if int.from_bytes(data[29:33], "big") != zlib.crc32(chunk):
        raise Invalid("PNG_IHDR_CRC")
    w, h, depth, color, compression, filtering, interlace = struct.unpack(">IIBBBBB", chunk[4:])
    if not (0 < w <= PIXEL_LIMIT and 0 < h <= PIXEL_LIMIT):
        raise Invalid("PNG_DIMENSIONS")
    depths = {0: (1, 2, 4, 8, 16), 2: (8, 16), 3: (1, 2, 4, 8), 4: (8, 16), 6: (8, 16)}
    if depth not in depths.get(color, ()) or compression or filtering or interlace not in (0, 1):
        raise Invalid("PNG_IHDR_FIELDS")
    return w, h


def inspect_page(root_fd, page):
    meta = PreviewMeta()
    try:
        meta.feed(read_local(root_fd, page.split("/"), HTML_LIMIT).decode("utf-8"))
        meta.close()
    except (OSError, UnicodeError) as exc:
        raise Invalid("HTML_INPUT") from exc
    if not meta.head_seen:
        raise Invalid("HTML_HEAD")
    if meta.image is None or not meta.image:
        return {"page": page, "image": None, "dimensions": None}, [(1, "OG_IMAGE_MISSING")]
    parts = image_path(meta.image)
    claims = {}
    for key in ("width", "height"):
        prop = "og:image:" + key
        if prop in meta.fields:
            val = meta.fields[prop]
            if not NUMBER.fullmatch(val) or not 0 < int(val) <= PIXEL_LIMIT:
                raise Invalid("DECLARED_DIMENSION_INVALID")
            claims[key] = int(val)

    findings = []
    row = {"page": page, "image": "/".join(parts), "dimensions": None}
    if not meta.fields.get("og:image:alt", "").strip():
        findings.append((0, "REVIEW_ALT"))
    if meta.twitter is not None and meta.twitter != meta.image:
        findings.append((0, "REVIEW_TWITTER_IMAGE"))
    try:
        dims = png_dimensions(read_local(root_fd, parts, 33, png=True))
    except FileNotFoundError:
        return row, findings + [(1, "PNG_MISSING")]
    except OSError as exc:
        raise Invalid("IMAGE_INPUT") from exc
    row["dimensions"] = {"width": dims[0], "height": dims[1]}
    for key, actual in row["dimensions"].items():
        if key in claims and claims[key] != actual:
            findings.append((1, "PNG_" + key.upper() + "_MISMATCH"))
    return row, findings


def audit(path):
    rows = []
    findings = []
    rc = 0
    try:
        with open_root(path) as fd:
            for page in PAGES:
                try:
                    row, found = inspect_page(fd, page)
                    rows.append(row)
                except Invalid as exc:
                    found = [(2, str(exc))]
                for severity, code in found:
                    rc = max(rc, severity)
                    findings.append({"page": page, "code": code,
                                     "severity": ("review", "contradiction", "invalid")[severity]})
    except OSError:
        rc = 2
        findings = [{"page": None, "code": "SNAPSHOT_INPUT", "severity": "invalid"}]
    return rc, {
        "schema": "allfiction-og-preview-audit/v1",
        "result": ("OK", "CONTRADICTION", "INVALID")[rc],
        "pages": rows,
        "findings": sorted(findings, key=lambda item: (item["page"] or "", item["code"])),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", required=True, help="Local checkout or static snapshot")
    args = parser.parse_args()
    rc, result = audit(args.root)
    print(json.dumps(result, sort_keys=True, separators=(",", ":")))
    return rc


if __name__ == "__main__":
    raise SystemExit(main())
