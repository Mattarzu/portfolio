import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

CLI = Path(__file__).with_name("check.py")
ORIGIN = "https://mattarzu-portfolio.pages.dev"
PREFIX = '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
CLEAN = ["/", "/projects/", "/projects/listed.html"]


class SitemapCLI(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        for disk, url in [("index.html", "/"), ("projects/index.html", "/projects/"),
                          ("projects/listed.html", "/projects/listed.html"),
                          ("projects/unlisted.html", "/projects/unlisted.html")]:
            self.page(disk, url)
        self.page("projects/excluded.html", "/projects/excluded.html", "NOINDEX, follow")
        self.sitemap(CLEAN)

    def page(self, disk, url=None, robots="", extra="", body=""):
        target = self.root / disk
        target.parent.mkdir(parents=True, exist_ok=True)
        canonical = f'<link rel="CANONICAL" href="{ORIGIN}{url}">' if url else ""
        target.write_text(f'<!doctype html><html><head>{canonical}'
                          f'<meta name="ROBOTS" content="{robots}">{extra}</head>'
                          f'<body>{body}</body></html>', encoding="utf-8")

    def sitemap(self, paths):
        return self.raw(PREFIX + "".join(f"<url><loc>{p if p.startswith('http') else ORIGIN + p}</loc></url>"
                                         for p in paths) + "</urlset>")

    def raw(self, text):
        (self.root / "sitemap.xml").write_text(text, encoding="utf-8")

    def run_cli(self, rc, root=None):
        proc = subprocess.run([sys.executable, str(CLI), "--root", str(root or self.root)],
                              capture_output=True, timeout=4)
        self.assertEqual(proc.returncode, rc, (proc.stdout, proc.stderr))
        self.assertEqual(proc.stderr, b"")
        result = json.loads(proc.stdout)
        self.assertEqual(result["schema"], "allfiction-sitemap-index-audit/v1")
        self.assertEqual(result["result"], ["OK", "CONTRADICTION", "INVALID"][rc])
        return {(x["path"], x["code"]) for x in result["findings"]}, proc.stdout

    def test_golden_review_only_and_stable_bytes(self):
        first, golden = self.run_cli(0)
        self.assertEqual(first, {("/projects/unlisted.html", "REVIEW_UNLISTED")})
        self.sitemap(list(reversed(CLEAN)))
        target = self.root / "projects/unlisted.html"
        target.unlink()  # change directory-entry order without changing scope
        self.page("projects/unlisted.html", "/projects/unlisted.html", extra=
                  '<meta property="og:title" content="editorial">'
                  '<link rel="alternate" hreflang="en" href="https://irrelevant.invalid/">')
        self.assertEqual(self.run_cli(0)[1], golden)

    def test_listed_noindex_and_none(self):
        path = "/projects/excluded.html"
        self.sitemap(CLEAN + [path])
        self.assertIn((path, "LISTED_NOINDEX"), self.run_cli(1)[0])
        self.page("projects/excluded.html", path, "NONE follow")
        self.assertIn((path, "LISTED_NOINDEX"), self.run_cli(1)[0])

    def test_duplicate_and_missing_destination(self):
        self.sitemap(CLEAN + ["/projects/listed.html", "/panels/missing.html"])
        self.assertEqual(self.run_cli(1)[0], {
            ("/projects/listed.html", "DUPLICATE_LOC"), ("/panels/missing.html", "MISSING_DESTINATION"),
            ("/projects/unlisted.html", "REVIEW_UNLISTED"),
        })

    def test_canonical_mismatch_existing_target_and_malformed_head(self):
        path = "/projects/listed.html"
        self.page("projects/listed.html", "/projects/unlisted.html")
        self.assertIn((path, "CANONICAL_MISMATCH"), self.run_cli(1)[0])
        self.page("projects/listed.html", body=f'<link rel="canonical" href="{ORIGIN}{path}">')
        self.assertIn((path, "CANONICAL_MISSING"), self.run_cli(1)[0])
        self.page("projects/listed.html", path, extra=f'<link rel="canonical" href="{ORIGIN}{path}">')
        self.assertIn((path, "CANONICAL_AMBIGUOUS"), self.run_cli(1)[0])

    def test_unsafe_urls_denied_without_echo(self):
        for url in [ORIGIN + "/projects/../test.html", ORIGIN + "/projects/%41.html",
                    ORIGIN + "/projects/x.html?x=1", ORIGIN + "/projects/x.html#part",
                    ORIGIN + r"/projects\a.html", ORIGIN + ":443/projects/x.html",
                    "https://name@mattarzu-portfolio.pages.dev/projects/x.html",
                    "http://mattarzu-portfolio.pages.dev/", "https://another.invalid/projects/x.html",
                    ORIGIN + "//projects/x.html", ORIGIN + "/unknown/x.html"]:
            with self.subTest(url=url):
                self.sitemap([url])
                findings, output = self.run_cli(2)
                self.assertEqual(findings, {("/", "URL_OUT_OF_SCOPE")})
                self.assertNotIn(url.encode(), output)

    def test_xml_shape_and_declarations_denied(self):
        for xml, code in [(PREFIX, "INVALID_XML"),
                          ('<!DOCTYPE urlset>' + PREFIX + '</urlset>', "UNSUPPORTED_XML_DECLARATION"),
                          (PREFIX + '<url><loc>one</loc><loc>two</loc></url></urlset>', "INVALID_SITEMAP"),
                          ("<urlset/>", "INVALID_SITEMAP")]:
            with self.subTest(code=code):
                self.raw(xml)
                self.assertEqual(self.run_cli(2)[0], {("/", code)})

    def test_symlink_root_and_nested_file_and_fifo(self):
        path = self.root / "projects/listed.html"
        outside = self.root / "index.html"
        path.unlink()
        path.symlink_to(outside)
        self.assertEqual(self.run_cli(2)[0], {("/", "INPUT_UNAVAILABLE")})
        path.unlink()
        os.mkfifo(path)
        self.assertEqual(self.run_cli(2)[0], {("/", "INPUT_UNAVAILABLE")})
        path.unlink()
        path.symlink_to(outside)
        link = self.root / "snapshot-link"
        link.symlink_to(self.root, target_is_directory=True)
        self.assertEqual(self.run_cli(2, link)[0], {("/", "INPUT_UNAVAILABLE")})

    def test_per_document_limit_including_exact_boundary(self):
        file = self.root / "index.html"
        before = file.read_bytes()
        size = 256 * 1024
        file.write_bytes(before.ljust(size, b" "))
        self.run_cli(0)
        file.write_bytes(before.ljust(size + 1, b" "))
        self.assertEqual(self.run_cli(2)[0], {("/", "INPUT_LIMIT")})

    def test_file_count_limit(self):
        for i in range(256):
            self.page(f"panels/extra-{i}.html")
        self.assertEqual(self.run_cli(2)[0], {("/", "INPUT_LIMIT")})


if __name__ == "__main__":
    unittest.main()
