"""Offline checks for Maschwing listings. No links are fetched."""
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1] / "catalog"
FIELDS = set("id name kind author source release version license firmware permissions install remove limitations status reports".split())

def check(ok, reason):
    if not ok:
        raise ValueError(reason)

def unique(pairs):
    obj = {}
    for key, value in pairs:
        check(key not in obj, "duplicate field " + key)
        obj[key] = value
    return obj

def link(url, example=False):
    check(type(url) is str and url.startswith("https://") and url.isascii() and
          not re.search(r'[\s\\<>]',url), "expected HTTPS link")
    part = urlsplit(url)
    check(part.hostname and "." in part.hostname and part.username is None and
          part.password is None and part.port is None and not part.query, "invalid link or credentials")
    check(example or part.hostname not in ("example.org","example.com","example.net"), "replace example URL")

def validate(entry, example=False):
    check(type(entry) is dict and set(entry)==FIELDS, "unexpected or missing fields")
    for field in FIELDS - {"reports","firmware"}:
        val = entry[field]
        check(type(val) is str and val.strip() and len(val)<=2000, "invalid " + field)
    check(re.fullmatch("[a-z0-9]+(-[a-z0-9]+)*",entry["id"]), "invalid id")
    check(entry["kind"] in ("instrument","effect","script","tool"), "invalid kind")
    check(entry["status"] in ("experimental","community-tested","paused"), "invalid status")
    for key in ("source","release"):
        link(entry[key],example)
    check(entry["source"]!=entry["release"], "link a specific release separately")
    versions = entry["firmware"]
    check(type(versions) is list and versions and all(type(v) is str and
          re.fullmatch(r"\d+\.\d+\.\d+",v) for v in versions), "expected exact firmware versions")
    check(len(versions)==len(set(versions)), "duplicate firmware")
    check(type(entry["reports"]) is list,"reports must be a list")
    covered = set()
    for report in entry["reports"]:
        check(type(report) is dict and set(report)=={"firmware","url"} and
              report["firmware"] in versions, "bad report")
        link(report["url"],example)
        covered.add(report["firmware"])
    if entry["status"]=="community-tested":
        check(covered==set(versions),"attach hardware evidence for each firmware version")

def load(path):
    check(not path.is_symlink() and path.is_file() and path.stat().st_size<=32768,"invalid file")
    return json.loads(path.read_text(encoding="utf8"),object_pairs_hook=unique)

def main():
    sample = load(ROOT/"example.json")
    validate(sample, True)
    for delta in ({"status":"community-tested"}, {"release":"http://example.org/"},
                  {"firmware":["latest"]}, {"command":"invalid"}, {"source":"https://user@example.org"}):
        try:
            validate({**sample,**delta}, True)
        except ValueError:
            continue
        raise AssertionError("accepted invalid sample")
    validate(dict(sample,status="community-tested", reports=[
        {"firmware":"2.4.0","url":"https://example.org/issue/1"}]),True)
    seen = set()
    folder = ROOT/"entries"
    check(not folder.is_symlink(), "invalid directory")
    for path in sorted(folder.glob("*")):
        try:
            item = load(path)
            validate(item)
            check(path.name==item["id"]+".json","filename must match id")
            key = item["source"].casefold().rstrip("/")
            check(key not in seen,"duplicate source")
            seen.add(key)
        except (ValueError,OSError) as e:
            raise SystemExit(f"{path.name}: {e}") from e
    print(f"Catalog validator self-tests passed. {len(seen)} listings checked.")

if __name__=="__main__":
    main()
