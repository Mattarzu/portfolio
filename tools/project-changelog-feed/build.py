"""Build a draft Atom feed from explicit editorial inputs."""
import datetime as dt
import json
import os
import re
import stat
import sys
import uuid
import xml.etree.ElementTree as ET

NS = "http://www.w3.org/2005/Atom"
ORIGIN = "https://mattarzu-portfolio.pages.dev"
LIMIT = 64 * 1024


class Invalid(ValueError):
    pass


def unique(pairs):
    out = {}
    for key, value in pairs:
        if key in out:
            raise Invalid("duplicate_key")
        out[key] = value
    return out


def read(path):
    fd = os.open("/", os.O_RDONLY | os.O_DIRECTORY)
    try:
        parts = os.path.abspath(path).strip("/").split("/")
        for part in parts[:-1]:
            nxt = os.open(part, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
            os.close(fd)
            fd = nxt
        leaf = os.open(parts[-1], os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=fd)
        with os.fdopen(leaf, "rb") as stream:
            st = os.fstat(stream.fileno())
            if not stat.S_ISREG(st.st_mode) or st.st_size > LIMIT:
                raise Invalid("input_limit_or_type")
            raw = stream.read(LIMIT + 1)
            if len(raw) > LIMIT:
                raise Invalid("input_limit_or_type")
    finally:
        os.close(fd)
    def constant(_):
        raise Invalid("invalid_json")
    try:
        return json.loads(raw.decode("utf-8"), object_pairs_hook=unique, parse_constant=constant,
                          parse_int=constant, parse_float=constant)
    except (json.JSONDecodeError, UnicodeError, RecursionError) as exc:
        raise Invalid("invalid_json") from exc


def object_keys(value, keys, reason):
    if not isinstance(value, dict) or value.keys() != set(keys.split()):
        raise Invalid(reason)


def slug(value):
    if not isinstance(value, str) or not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", value) or len(value) > 64:
        raise Invalid("invalid_slug")
    return value


def plain(value, limit):
    if (not isinstance(value, str) or not value.strip() or len(value) > limit
            or any(not (c in "\t\n\r" or 32 <= ord(c) <= 0xD7FF
                        or 0xE000 <= ord(c) <= 0xFFFD or 0x10000 <= ord(c) <= 0x10FFFF) for c in value)):
        raise Invalid("invalid_text")
    return value


def utc(value):
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z", value):
        raise Invalid("invalid_date")
    try:
        dt.datetime.fromisoformat(value)
    except ValueError as exc:
        raise Invalid("invalid_date") from exc
    return value


def build(manifest, catalog):
    object_keys(manifest, "schema entries", "invalid_manifest")
    object_keys(catalog, "schema slugs", "invalid_catalog")
    entries, slugs = manifest["entries"], catalog["slugs"]
    if manifest["schema"] != "allfiction-changelog/v1" or not isinstance(entries, list) or not 1 <= len(entries) <= 20:
        raise Invalid("invalid_manifest")
    if catalog["schema"] != "allfiction-project-slugs/v1" or not isinstance(slugs, list) or not 1 <= len(slugs) <= 200:
        raise Invalid("invalid_catalog")
    allowed = {slug(s) for s in slugs}
    if len(allowed) != len(slugs):
        raise Invalid("duplicate_slug")
    seen, approved = set(), []
    for row in entries:
        object_keys(row, "id slug title summary updated status", "invalid_entry")
        key = row["id"]
        if not isinstance(key, str) or len(key) != 36:
            raise Invalid("invalid_id")
        try:
            if str(uuid.UUID(key)) != key:
                raise ValueError
        except ValueError as exc:
            raise Invalid("invalid_id") from exc
        if key in seen:
            raise Invalid("duplicate_id")
        seen.add(key)
        project = slug(row["slug"])
        title, summary = plain(row["title"], 140), plain(row["summary"], 1200)
        updated = utc(row["updated"])
        if row["status"] not in ("approved", "draft"):
            raise Invalid("invalid_status")
        if row["status"] == "approved":
            if project not in allowed:
                raise Invalid("unknown_project")
            approved.append((updated, key, project, title, summary))
    if not approved:
        raise Invalid("no_approved_entries")
    approved.sort(key=lambda row: row[1])
    approved.sort(key=lambda row: row[0], reverse=True)
    root = ET.Element("feed", xmlns=NS)
    ET.SubElement(root, "id").text = "urn:uuid:d73039b4-9a82-40c0-b73c-f893a0912434"
    ET.SubElement(root, "title").text = "ALLFICTION · Cambios de proyectos"
    ET.SubElement(root, "updated").text = approved[0][0]
    ET.SubElement(ET.SubElement(root, "author"), "name").text = "ALLFICTION"
    for updated, key, project, title, summary in approved:
        item = ET.SubElement(root, "entry")
        ET.SubElement(item, "id").text = "urn:uuid:" + key
        ET.SubElement(item, "title", type="text").text = title
        ET.SubElement(item, "updated").text = updated
        ET.SubElement(item, "link", rel="alternate", href=f"{ORIGIN}/projects/{project}.html")
        ET.SubElement(item, "summary", type="text").text = summary
    return ET.tostring(root, encoding="utf-8", xml_declaration=True) + b"\n"


def main(argv):
    if len(argv) == 1 and argv[0] in ("--help", "-h"):
        print("Uso: python3 tools/project-changelog-feed/build.py MANIFEST CATALOGO\n"
              "  MANIFEST   JSON con entradas del changelog.\n"
              "  CATALOGO   JSON con los slugs de proyectos permitidos.")
        return 0
    try:
        if len(argv) != 2:
            raise Invalid("usage")
        result = build(read(argv[0]), read(argv[1]))
    except Invalid as exc:
        print(f"INVALID: {exc}", file=sys.stderr)
        return 2
    except OSError:
        print("INVALID: input_unreadable", file=sys.stderr)
        return 2
    sys.stdout.buffer.write(result)
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
