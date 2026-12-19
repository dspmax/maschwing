"""Single-owner temporary WAV inbox for the local rehearsal. No SD card adapter."""
import hashlib
import os
from pathlib import Path
import re
import secrets
import shutil
import stat
import struct
import sys
import tempfile
import time
import unicodedata

MIB = 1024 * 1024
MAX_FILE = 16 * MIB
MAX_SESSION = 64 * MIB
RESERVE = 32 * MIB
BLOCK = 65536


class Stop(Exception):
    """Only fixed codes cross the HTTP boundary."""


def require(condition, code):
    if not condition:
        raise Stop(code)


def label(name):
    require(type(name) is str and 5 <= len(name) <= 120 and name.lower().endswith(".wav")
            and name == name.strip() and not name.startswith(".")
            and not re.search(r'[<>:"/\\|?*\x00-\x1f\x7f\ud800-\udfff\u202a-\u202e\u2066-\u2069]', name)
            and len(name.encode("utf8")) <= 240, "name")
    stem = name.split(".")[0].rstrip().upper()
    require(not re.fullmatch(r"CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³]", stem), "name")
    return unicodedata.normalize("NFC", name).upper()


def pcm(f, size):
    # Strict, bounded RIFF walk. Unknown metadata is skipped. Never decode audio here.
    def read(n):
        data = f.read(n)
        require(len(data) == n, "format")
        return data
    f.seek(0)
    tag, length, kind = struct.unpack("<4sI4s", read(12))
    require(tag == b"RIFF" and length == size - 8 and kind == b"WAVE", "format")
    align = None
    samples = False
    for _ in range(128):
        if f.tell() == size:
            break
        tag, length = struct.unpack("<4sI", read(8))
        end = f.tell() + length + (length & 1)
        require(end <= size, "format")
        if tag == b"fmt ":
            require(align is None and length in (16, 18), "format")
            code, channels, rate, speed, align, bits = struct.unpack("<HHIIHH", read(16))
            require(code == 1 and channels in (1, 2) and bits in (16, 24)
                    and 8000 <= rate <= 192000 and align == channels * (bits // 8)
                    and speed == rate * align and (length == 16 or read(2) == b"\0\0"), "format")
        elif tag == b"data":
            require(align and not samples and length and length % align == 0, "format")
            samples = True
        f.seek(end)
    require(samples and f.tell() == size, "format")


def write_block(out, data):
    require(out.write(data) == len(data), "short-write")


def linux_publish(source, dest, identity):
    """Same-directory rename with RENAME_NOREPLACE. No check-then-rename fallback."""
    try:
        import ctypes as c
        rename = c.CDLL(None, use_errno=True).renameat2
    except (ImportError, AttributeError, OSError):
        raise Stop("publish-unavailable") from None
    rename.argtypes = [c.c_int, c.c_char_p, c.c_int, c.c_char_p, c.c_uint]
    rename.restype = c.c_int
    require(source.parent == dest.parent, "target-changed")
    folder = os.open(source.parent, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        require(os.path.samestat(identity, os.fstat(folder)), "target-changed")
        if rename(folder, os.fsencode(source.name), folder, os.fsencode(dest.name), 1):
            error = c.get_errno()
            raise OSError(error, os.strerror(error))
        try:
            os.fsync(folder)
        except OSError:
            # The entry may exist. Never remove it or retry the transfer.
            raise Stop("unconfirmed") from None
    finally:
        os.close(folder)


def publish(source, dest, identity):
    # Windows rename refuses an existing destination. POSIX rename would replace it.
    try:
        if os.name == "nt":
            os.rename(source, dest)
        elif sys.platform == "linux":
            linux_publish(source, dest, identity)
        else:
            os.link(source, dest)
    except FileExistsError:
        raise Stop("conflict") from None
    except OSError:
        raise Stop("publish-unavailable") from None


class Inbox:
    """One loopback session, one pending batch, one sequential writer."""
    def __init__(self, root):
        self.root = Path(root)
        self.identity = self.root.stat()
        self.pending = {}
        self.until = 0
        self.receipts = {}
        self.recover()

    def recover(self):
        """Rebuild the index after losing memory in the same private rehearsal directory."""
        self.needs_scan = True
        self.check_root()
        total = 0
        self.pending.clear()
        found = {}
        with os.scandir(self.root) as entries:
            for n, entry in enumerate(entries):
                require(n < 160, "batch")
                if entry.name.startswith(".stage-"):
                    continue  # Never promote or remove an earlier writer's partial file.
                key = label(entry.name)
                require(key not in found and len(found) < 128, "conflict")
                # DirEntry's cached metadata on Windows may omit link count and file ID.
                info = os.stat(entry.path, follow_symlinks=False)
                require(stat.S_ISREG(info.st_mode) and info.st_dev == self.identity.st_dev
                        and info.st_nlink == 1, "target-changed")
                total += info.st_size
                require(44 <= info.st_size <= MAX_FILE and total <= MAX_SESSION, "size")
                with open(entry.path, "rb") as f:
                    require(os.path.samestat(os.fstat(f.fileno()), info), "target-changed")
                    pcm(f, info.st_size)
                    f.seek(0)
                    digest = hashlib.file_digest(f, "sha256").hexdigest()
                    require(os.fstat(f.fileno()).st_size == info.st_size, "target-changed")
                found[key] = dict(name=entry.name, size=info.st_size, sha256=digest)
        self.check_root()
        self.receipts = found
        self.needs_scan = False

    def check_root(self):
        try:
            same = os.path.samestat(self.identity, self.root.lstat())
        except OSError:
            same = False
        require(same and not self.root.is_symlink(), "target-changed")

    def free(self):
        self.check_root()
        return max(0, min(MAX_SESSION - sum(r["size"] for r in self.receipts.values()),
                          shutil.disk_usage(self.root).free - RESERVE))

    def inspect(self, item):
        self.check_root()
        prior = self.receipts.get(label(item["name"]))
        if not prior:
            return "ready" if not os.path.lexists(self.root/item["name"]) else "conflict"
        path = self.root/prior["name"]
        require(os.path.lexists(path) and stat.S_ISREG(path.lstat().st_mode), "target-changed")
        if prior["sha256"] != item["sha256"] or prior["size"] != item["size"]:
            return "conflict"
        with path.open("rb") as f:
            require(os.fstat(f.fileno()).st_size == item["size"]
                    and hashlib.file_digest(f, "sha256").hexdigest() == item["sha256"], "target-changed")
        return "present"

    def plan(self, files):
        self.pending.clear()
        if self.needs_scan:
            self.recover()
        require(type(files) is list and 1 <= len(files) <= 16, "batch")
        keys = []
        for item in files:
            require(type(item) is dict and set(item) == {"name", "size", "sha256"}, "metadata")
            keys.append(label(item["name"]))
            require(type(item["size"]) is int and 44 <= item["size"] <= MAX_FILE, "size")
            require(type(item["sha256"]) is str and re.fullmatch("[a-f0-9]{64}", item["sha256"]), "metadata")
        rows = []
        for key, item in zip(keys, files):
            state = "duplicate" if keys.count(key) > 1 else self.inspect(item)
            rows.append(dict(state=state, existing=self.receipts.get(key, {}).get("name")))
        free = self.free()
        todo = [(r, i) for r, i in zip(rows, files) if r["state"] == "ready"]
        reason = None
        if any(r["state"] in ("duplicate", "conflict") for r in rows):
            reason = "conflict"
        elif sum(i["size"] for _, i in todo) > free:
            reason = "space"
        elif len(self.receipts) + len(todo) > 128:
            reason = "batch"
        if not reason:
            for row, item in todo:
                row["ticket"] = secrets.token_hex(16)
                self.pending[row["ticket"]] = item.copy()
        self.until = time.monotonic() + 180
        return dict(rows=rows, free=free, reason=reason)

    def receive(self, ticket, n, stream):
        item = self.pending.pop(ticket, None)
        require(item and time.monotonic() < self.until, "stale")
        require(n == item["size"], "size")
        require(self.inspect(item) == "ready", "conflict")
        require(self.free() >= n, "space")
        dest = self.root/item["name"]
        temp = tempfile.NamedTemporaryFile(dir=self.root, prefix=".stage-", delete=False)
        stage = Path(temp.name)
        deadline = time.monotonic() + 45
        try:
            with temp:
                left = n
                while left:
                    require(time.monotonic() < deadline, "timeout")
                    block = stream.read(min(left, BLOCK))
                    require(block and len(block) <= left, "interrupted")
                    write_block(temp, block)
                    left -= len(block)
                temp.flush()
                os.fsync(temp.fileno())
            self.check_root()
            with stage.open("rb") as saved:
                require(os.fstat(saved.fileno()).st_size == n and
                        hashlib.file_digest(saved, "sha256").hexdigest() == item["sha256"], "mismatch")
                pcm(saved, n)
            require(time.monotonic() < min(self.until, deadline), "stale")
            self.check_root()
            try:
                publish(stage, dest, self.identity)
            except Stop as e:
                if str(e) == "unconfirmed":
                    self.pending.clear()
                    self.needs_scan = True
                raise
            self.receipts[label(item["name"])] = item.copy()
            self.check_root()
            return dict(state="verified", **item)
        finally:
            # Never follow a different directory into cleanup.
            self.check_root()
            stage.unlink(missing_ok=True)
