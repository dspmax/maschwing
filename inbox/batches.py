"""Single-owner rehearsal card. Paths are generated here, never supplied by the browser."""
from pathlib import Path
import hashlib
import os
import runpy
import secrets
import shutil
import stat
import time

store = runpy.run_path(str(Path(__file__).with_name("store.py")))
Inbox, Stop, require = store["Inbox"], store["Stop"], store["require"]
IMPORTS = "Maschwing Imports"


class Batches:
    def __init__(self, root):
        self.root = Path(root)/IMPORTS
        self.root.mkdir()
        self.identity = self.root.stat()
        self.empty = Path(root)/".review"
        self.empty.mkdir()
        self.saved = {}
        self.box = None
        self.token = None
        self.locked = None

    def check(self):
        require(os.path.samestat(self.identity, self.root.lstat()) and
                not self.root.is_symlink(), "target-changed")

    def record(self):
        for item in self.box.receipts.values():
            self.saved[(IMPORTS, self.batch, item["name"])] = (self.box, item)

    def free(self):
        used = sum(item["size"] for _, item in self.saved.values())
        available = max(0, shutil.disk_usage(self.root).free - store["RESERVE"])
        return max(0, min(available, store["MAX_SESSION"] - used))

    def plan(self, data):
        self.check()
        require(type(data) is dict and set(data) == {"files", "review"}, "metadata")
        if self.box and self.box.needs_scan:
            self.box.recover()
            self.record()
        files = data["files"]
        if data["review"] is None:
            # Review against an empty sandbox. No batch is created until confirmation.
            self.box = Inbox(self.empty)
            require(not self.box.receipts, "target-changed")
            self.token = secrets.token_hex(16)
            self.batch = "Batch " + secrets.token_hex(5)
            self.locked = None
        else:
            require(self.box and self.token == data["review"], "stale")
            require(self.locked is None or self.locked == files, "stale")
        plan = self.box.plan(files)
        self.selection = files
        plan.update(free=self.free(), batch=self.batch, review=self.token)
        todo = self.box.pending.values()
        if len(self.saved) + len(self.box.pending) > 128:
            plan["reason"] = "batch"
        elif sum(i["size"] for i in todo) > plan["free"]:
            plan["reason"] = "space"
        if plan["reason"]:
            self.box.pending.clear()
            for row in plan["rows"]:
                row.pop("ticket", None)
        return plan

    def receive(self, ticket, size, stream):
        self.check()
        box = self.box
        require(box and ticket in box.pending and time.monotonic() < box.until, "stale")
        require(len(self.saved) < 128 and size <= self.free(), "space")
        require(size == box.pending[ticket]["size"], "size")
        if box.root == self.empty:
            path = self.root/self.batch
            path.mkdir(exist_ok=False)
            self.box = Inbox(path)
            self.box.pending, self.box.until = box.pending, box.until
            self.locked = self.selection
        try:
            receipt = self.box.receive(ticket, size, stream)
        except (OSError, Stop):
            self.box.pending.clear()
            raise
        self.record()
        return receipt

    def read(self, key):
        # Resolve only a verified receipt. Check the published file again on library reads.
        box, item = self.saved[key]
        self.check()
        box.check_root()
        path = box.root/item["name"]
        info = path.lstat()
        if not (stat.S_ISREG(info.st_mode) and info.st_nlink == 1 and info.st_size == item["size"]):
            raise ValueError("changed")
        with path.open("rb") as stream:
            if not os.path.samestat(info, os.fstat(stream.fileno())):
                raise ValueError("changed")
            data = stream.read(item["size"]+1)
        if hashlib.sha256(data).hexdigest() != item["sha256"]:
            raise ValueError("changed")
        return data
