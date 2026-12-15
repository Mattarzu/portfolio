import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET


CLI = Path(__file__).with_name("build.py").resolve()
HELP = ("Uso: python3 tools/project-changelog-feed/build.py MANIFEST CATALOGO\n  MANIFEST   JSON con entradas del changelog.\n  CATALOGO   JSON con los slugs de proyectos permitidos.\n").encode("utf-8")
USAGE = b"INVALID: usage\n"


class AyudaTest(unittest.TestCase):
    def setUp(self):
        self.cwd = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.manifest = self.cwd / "manifest.json"
        self.catalog = self.cwd / "catalogo.json"
        row = dict(id="00000000-0000-4000-a000-000000000001", slug="luz",
                   title="Ejemplo", summary="Nota sintética", status="approved",
                   updated="2026-12-01T12:00:00Z")
        self.manifest.write_text(json.dumps({"schema": "allfiction-changelog/v1", "entries": [row]}))
        self.catalog.write_text(json.dumps({"schema": "allfiction-project-slugs/v1", "slugs": ["luz"]}))

    def cli(self, *args):
        proc = subprocess.run([sys.executable, str(CLI), *map(str, args)],
                              cwd=self.cwd, capture_output=True, timeout=5, check=False)
        return proc.returncode, proc.stdout, proc.stderr

    def test_aliases_solos(self):
        for flag in ("--help", "-h"):
            with self.subTest(flag=flag):
                self.assertEqual(self.cli(flag), (0, HELP, b""))

    def test_variantes_no_son_ayuda(self):
        for flag in ("--HELP", "--help=1"):
            with self.subTest(flag=flag):
                self.assertEqual(self.cli(flag), (2, b"", USAGE))

    def test_otras_invocaciones_conservan_salida(self):
        self.assertEqual(self.cli(), (2, b"", USAGE))
        for flag in ("--help", "-h"):
            with self.subTest(flag=flag):
                self.assertEqual(self.cli(flag, self.manifest, self.catalog), (2, b"", USAGE))
                self.assertEqual(self.cli(self.manifest, self.catalog, flag), (2, b"", USAGE))
                self.assertEqual(self.cli(flag, self.catalog), (2, b"", b"INVALID: input_unreadable\n"))
        rc, xml, stderr = self.cli(self.manifest, self.catalog)
        self.assertEqual((rc, stderr), (0, b""))
        self.assertEqual(ET.fromstring(xml).findtext(".//{http://www.w3.org/2005/Atom}entry/{http://www.w3.org/2005/Atom}title"),
                         "Ejemplo")
