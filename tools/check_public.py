"""Check the intended public text files without logging matched lines or values."""
from pathlib import Path, PurePosixPath
import re
import zipfile
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "tools" / "source-files.txt"
PATTERNS = {
    "private key": r"-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----",
    "SSH key material": r"(?:ssh-(?:ed25519|rsa)|ecdsa-sha2-\S+)\s+AAAA[0-9A-Za-z+/]{24,}",
    "provider credential": r"(?:gh[pousr]_|github_pat_|sk-(?:proj-|ant-)?|xox[baprs]-|AIza)[A-Za-z0-9_-]{22,}|\b(?:AKIA|ASIA)[A-Z0-9]{16}\b",
    "bearer credential": r"(?i)\bBearer\s+[A-Za-z0-9._~+/-]{20,}",
    "credential literal": r"""(?i)\b(?:password|passwd|api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|secret[_-]?key|private[_-]?key|authorization)\b['"]?\s*[:=]\s*['"][^\s'"]{4,}['"]""",
    "URL credentials": r"(?i)https?://[^\s:/]+:[^\s/@]+@|https?://[^\s]+:8765/#[A-Za-z0-9_-]{20,}",
    "private network address": r"(?<![\d.])(?:10\.\d+|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d+\.(?:[1-9]\d{0,2})(?![\d.])",
    "home directory": r"(?i)(?:[a-z]:[/\\]Users[/\\]|/Users/|/home/)[\w.-]+[/\\]",
}
RULES = {name: re.compile(expr) for name, expr in PATTERNS.items()}

def scan(name, data):
    if len(data) > 1024 * 1024 or b"\x00" in data:
        raise ValueError(f"{name}: oversized or binary file")
    try:
        text = data.decode("utf8")
    except UnicodeError:
        raise ValueError(f"{name}: expected UTF-8") from None
    for number, line in enumerate(text.splitlines(), 1):
        for label, pattern in RULES.items():
            if pattern.search(line):
                raise ValueError(f"{name}:{number}: review possible {label}. Value withheld.")

def manifest():
    names = PUBLIC.read_text(encoding="utf8").splitlines()
    if names != sorted(set(names)) or not names:
        raise ValueError("Source manifest must be sorted, unique and nonempty.")
    return names

def sources():
    files = {}
    for name in manifest():
        relative = PurePosixPath(name)
        if (not re.fullmatch(r"[A-Za-z0-9._/-]+",name) or relative.is_absolute()
            or relative.as_posix()!=name or ".." in relative.parts
            or any(p.startswith(".") and p not in (".gitignore",".github") for p in relative.parts)
            or (name!=".gitignore" and relative.suffix not in {".md",".js",".cjs",".json",".py",".yml",".css",".html",".txt"})):
            raise ValueError("Unsafe entry in source manifest.")
        path = ROOT / name
        if path.resolve()!=path or path.is_symlink() or not path.is_file():
            raise ValueError(f"{name}: expected a regular source file.")
        data = path.read_bytes()
        scan(name,data)
        files[name] = data
    return files

def check_archive(file, files):
    with zipfile.ZipFile(file) as archive:
        if archive.namelist()!=["maschwing/"+name for name in files]:
            raise ValueError("Unexpected source archive contents.")
        for name, data in files.items():
            if archive.read("maschwing/"+name)!=data:
                raise ValueError(f"{name}: source archive mismatch.")

def self_test():
    for example in [b"ghp_"+b"A"*34,b"password"+b" = 'example-value'",b"-----BEGIN "+b"PRIVATE KEY-----"]:
        try:
            scan("synthetic",example)
        except ValueError:
            continue
        raise AssertionError("Credential scanner self-test failed")

def tracked():
    # Keep filenames out of CI error text. A private filename can itself be sensitive.
    paths = subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT).decode("utf8").split("\0")
    if set(paths)-{""}!=set(manifest()):
        raise ValueError("Tracked paths differ from the public manifest. Review git status privately.")

if __name__=="__main__":
    if "--tracked" in sys.argv:tracked()
    self_test()
    print("Checked",len(sources()),"public source files.")
