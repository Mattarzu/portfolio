"""Synthetic fixtures; no public files or network needed."""
import json
import os
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
import zlib

import check


def png(w=1200, h=630):
    chunk = b"IHDR" + struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)
    # The contract stops at IHDR; this is deliberately not a full PNG.
    return check.SIGNATURE + struct.pack(">I", 13) + chunk + struct.pack(">I", zlib.crc32(chunk))


def image(url="preview.png"):
    if "://" not in url:
        url = check.ORIGIN + "/" + url
    return f'<meta property="og:image" content="{url}">'


def prop(k, v):
    return f'<meta property="og:image:{k}" content="{v}">'


class ReviewTests(unittest.TestCase):
    def setUp(self):
        own = tempfile.TemporaryDirectory()
        self.addCleanup(own.cleanup)
        self.root = Path(own.name) / "site"
        self.root.mkdir()
        (self.root / "projects").mkdir()
        self.preview = self.root / "preview.png"
        self.preview.write_bytes(png())
        for page in check.PAGES:
            self.page(image() + prop("width", 1200) + prop("height", 630) + prop("alt", "Una imagen"), page)

    def page(self, head, page="index.html", body=""):
        (self.root / page).write_text(f"<!doctype html><head>{head}</head><body>{body}</body>",
                                      encoding="utf-8")

    def invoke(self, rc, expected):
        cmd = [sys.executable, str(Path(check.__file__).resolve()), "--root", str(self.root)]
        first = subprocess.run(cmd, capture_output=True, check=False, timeout=4)
        self.assertEqual(first.returncode, rc, first.stderr)
        self.assertEqual(first.stderr, b"")
        self.assertEqual(subprocess.run(cmd, capture_output=True, timeout=4).stdout, first.stdout)
        self.assertNotIn(str(self.root).encode(), first.stdout)
        parsed = json.loads(first.stdout)
        self.assertEqual(parsed["schema"], "allfiction-og-preview-audit/v1")
        self.assertEqual(parsed["result"], ("OK", "CONTRADICTION", "INVALID")[rc])
        self.assertEqual([f["code"] for f in parsed["findings"]], expected)
        return parsed

    def test_coherent_png_and_optional_dimensions(self):
        self.page(image() + prop("alt", "Alt"))
        r = self.invoke(0, [])
        self.assertEqual(r["pages"][0]["dimensions"], {"width": 1200, "height": 630})

    def test_first_only_with_body_template_and_twitter_mismatch(self):
        self.page(prop("alt", "No first image yet") +
                  "<template>" + image("https://ignored.invalid/wrong.png") + "</template>" +
                  image() + prop("alt", " ") + image("https://ignored.invalid/wrong.png") +
                  prop("alt", "Second") + '<meta name="twitter:image" content="https://ignored.invalid/x.png">',
                  body=prop("alt", "Body"))
        self.invoke(0, ["REVIEW_ALT", "REVIEW_TWITTER_IMAGE"])

    def test_image_url_alias(self):
        self.page(image().replace('property="og:image"', 'property="og:image:url"') + prop("alt", "Alt"))
        self.invoke(0, [])

    def test_each_dimension_mismatch(self):
        for key, val in [("width", 1199), ("height", 629)]:
            with self.subTest(key=key):
                self.page(image() + prop("alt", "Alt") + prop(key, val))
                self.invoke(1, ["PNG_" + key.upper() + "_MISMATCH"])

    def test_missing_png(self):
        self.page(image("missing.png") + prop("alt", "Alt"))
        self.invoke(1, ["PNG_MISSING"])

    def test_invalid_dimensions_are_not_omitted(self):
        for val in ["0", "", "4294967295", "3.1"]:
            with self.subTest(val=val):
                self.page(image() + prop("alt", "Alt") + prop("width", val))
                self.invoke(2, ["DECLARED_DIMENSION_INVALID"])

    def test_bad_png_headers(self):
        good = png()
        for data, code in [
            (good[:32], "PNG_HEADER"),
            (bytes(33), "PNG_HEADER"),
            (good[:11] + b"\x0c" + good[12:], "PNG_IHDR"),
            (good[:-1] + bytes([good[-1] ^ 1]), "PNG_IHDR_CRC"),
            (png(0, 1), "PNG_DIMENSIONS"),
            (png(1 << 31, 1), "PNG_DIMENSIONS"),
        ]:
            with self.subTest(code=code, data=data):
                self.preview.write_bytes(data)
                self.invoke(2, [code] * 3)

    def test_unsafe_url_rejected_before_any_image_read(self):
        for url, code in [
            ("https://outside.invalid/preview.png", "IMAGE_ORIGIN"),
            (check.ORIGIN + ".invalid/preview.png", "IMAGE_ORIGIN"),
            (check.ORIGIN + "/../preview.png", "IMAGE_PATH"),
            (check.ORIGIN + "/%2e%2e/preview.png", "IMAGE_PATH"),
            (check.ORIGIN + "/preview.png?x=1", "IMAGE_PATH"),
            (check.ORIGIN + "/preview.png#z", "IMAGE_PATH"),
            (check.ORIGIN + "//preview.png", "IMAGE_PATH"),
        ]:
            with self.subTest(url=url):
                self.page(image(url) + prop("alt", "Alt"))
                with patch.object(check, "read_local", wraps=check.read_local) as read:
                    with check.open_root(self.root) as fd:
                        with self.assertRaisesRegex(check.Invalid, code):
                            check.inspect_page(fd, "index.html")
                    self.assertEqual(read.call_count, 1)
                    self.assertEqual(read.call_args.args[1], ["index.html"])
                self.invoke(2, [code])

    def test_symlink_leaf_directory_and_root(self):
        outside = self.root.parent / "outside"
        outside.mkdir()
        (outside / "copy.png").write_bytes(png())
        leaf = self.root / "as-file.png"
        leaf.symlink_to(outside / "copy.png")
        (self.root / "as-dir").symlink_to(outside, target_is_directory=True)
        for target in ["as-file.png", "as-dir/copy.png"]:
            with self.subTest(target=target):
                self.page(image(target) + prop("alt", "Alt"))
                self.invoke(2, ["IMAGE_INPUT"])
        alias = self.root.parent / "alias"
        alias.symlink_to(self.root, target_is_directory=True)
        self.root = alias
        self.invoke(2, ["SNAPSHOT_INPUT"])

    def test_fifo_rejected_without_blocking(self):
        os.mkfifo(self.root / "fifo.png")
        self.page(image("fifo.png") + prop("alt", "Alt"))
        self.invoke(2, ["NON_REGULAR_INPUT"])

    def test_html_limit_and_first_property_ambiguity(self):
        self.page(image() + prop("alt", "Alt") + prop("width", 1) + prop("width", 2))
        self.invoke(2, ["AMBIGUOUS_IMAGE_PROPERTY"])
        (self.root / "index.html").write_bytes(b" " * (check.HTML_LIMIT + 1))
        self.invoke(2, ["HTML_TOO_LARGE"])


if __name__ == "__main__":
    unittest.main()
