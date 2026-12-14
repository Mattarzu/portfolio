import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET

import build


class TestAtom(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.manifest = self.root / "manifest.json"
        self.catalog = self.root / "catalog.json"
        self.catalog.write_text(json.dumps({"schema": "allfiction-project-slugs/v1", "slugs": ["luz"]}))
        self.rows = [dict(id=f"00000000-0000-4000-a000-00000000000{i}", slug="luz",
                          title="Árbol & <flor>", summary="Texto <b>plano</b>", status="approved",
                          updated=f"2026-12-0{i}T12:00:00Z") for i in range(1, 4)]
        self.rows[2]["status"] = "draft"

    def run_cli(self, raw=None):
        if raw is None:
            raw = json.dumps({"schema": "allfiction-changelog/v1", "entries": self.rows})
        self.manifest.write_text(raw)
        return subprocess.run([sys.executable, str(Path(build.__file__)), self.manifest, self.catalog],
                              capture_output=True, timeout=3)

    def test_editorial_maximum_and_escape(self):
        r = self.run_cli()
        self.assertEqual(r.returncode, 0, r.stderr)
        root = ET.fromstring(r.stdout)
        ns = {"a": build.NS}
        self.assertEqual(root.findtext("a:updated", namespaces=ns), self.rows[1]["updated"])
        es = root.findall("a:entry", ns)
        self.assertEqual(len(es), 2)
        title = es[0].find("a:title", ns)
        self.assertEqual(title.text, "Árbol & <flor>")
        self.assertEqual(len(title), 0)
        self.assertEqual(es[0].find("a:summary", ns).attrib["type"], "text")

    def test_stable_bytes_and_id(self):
        self.rows[0]["updated"] = self.rows[1]["updated"]
        first = self.run_cli().stdout
        self.rows.reverse()
        self.assertEqual(self.run_cli().stdout, first)
        self.rows[1]["summary"] = "Otro texto"
        second = self.run_cli().stdout
        ns = {"a": build.NS}
        ids = lambda doc: [n.text for n in ET.fromstring(doc).findall("a:entry/a:id", ns)]
        self.assertNotEqual(first, second)
        self.assertEqual(ids(first), ids(second))

    def test_reject_invalid_rows_without_output(self):
        import copy
        for field, value, reason in [
            ("id", self.rows[1]["id"], "duplicate_id"),
            ("slug", "otro", "unknown_project"),
            ("slug", "https://fixture.invalid/", "invalid_slug"),
            ("updated", "2026-02-30T00:00:00Z", "invalid_date"),
            ("summary", " ", "invalid_text"),
            ("summary", "z" * 1201, "invalid_text"),
        ]:
            with self.subTest(reason=reason):
                old = copy.deepcopy(self.rows)
                self.rows[0][field] = value
                r = self.run_cli()
                self.assertEqual((r.returncode, r.stdout), (2, b""))
                self.assertEqual(r.stderr.decode().strip(), "INVALID: " + reason)
                self.rows = old

    def test_no_approved_and_duplicate_json(self):
        for row in self.rows:
            row["status"] = "draft"
        self.assertEqual(self.run_cli().stderr, b"INVALID: no_approved_entries\n")
        self.assertEqual(self.run_cli('{"schema":"a","schema":"b"}').stderr, b"INVALID: duplicate_key\n")
        numeric = self.run_cli('{"schema":' + '9' * 5000 + ',"entries":[]}')
        self.assertEqual((numeric.returncode, numeric.stdout, numeric.stderr),
                         (2, b"", b"INVALID: invalid_json\n"))


    def test_bounds_and_symlink(self):
        self.assertEqual(self.run_cli(" " * (build.LIMIT + 1)).stderr, b"INVALID: input_limit_or_type\n")
        real = self.root / "target"
        self.catalog.rename(real)
        self.catalog.symlink_to(real)
        r = self.run_cli()
        self.assertEqual((r.returncode, r.stdout, r.stderr), (2, b"", b"INVALID: input_unreadable\n"))


if __name__ == "__main__":
    unittest.main()
