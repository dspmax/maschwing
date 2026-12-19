"""Integrated, disposable loopback rehearsal. No configurable host or storage path."""
import contextlib
import hmac
from http.server import HTTPServer
import io
import json
from pathlib import Path
import re
import runpy
import secrets
import tempfile
import time

HERE = Path(__file__).resolve().parent
batches = runpy.run_path(str(HERE/"batches.py"))
Inbox, Stop = batches["Inbox"], batches["Stop"]
preview = runpy.run_path(str(HERE.parent/"tools"/"preview.py"))
device = preview["module"]


class Saved:
    """A size for the synthetic listing, without retaining sample bytes."""
    def __init__(self, size):
        self.size = size

    def __len__(self):
        return self.size


class Library(preview["Synthetic"]):
    def __init__(self, card):
        super().__init__()
        self.card = card

    def listing(self, path, q):
        for key, (_, item) in self.card.saved.items():
            self.files[key] = Saved(item["size"])
        result = super().listing(path, q)
        for row in result["rows"]:
            if row["path"][0] == batches["IMPORTS"]:
                row["modified"] = None  # Synthetic preview dates do not describe imports.
        if not path and not q and not any(r["path"] == [batches["IMPORTS"]] for r in result["rows"]):
            result["rows"].append(dict(path=[batches["IMPORTS"]], dir=True, size=0))
        result.update(total=batches["store"]["MAX_SESSION"],
                      free=self.card.free())
        return result

    def read(self, path):
        if type(path) is not list:
            raise ValueError()
        if tuple(path) not in self.card.saved:
            return super().read(path)
        try:
            body = self.card.read(tuple(path))
        except Stop:
            raise ValueError() from None
        return contextlib.nullcontext((io.BytesIO(body), len(body)))


class Handler(device["Handler"]):
    def single(self, key):
        values = self.headers.get_all(key, [])
        return values[0] if len(values) == 1 else ""

    def send(self, value, status=200):
        self.reply(json.dumps(value).encode(), "application/json", status)

    def do_POST(self):
        s = self.server
        if (self.single("Host") != s.address or self.single("Origin") != "http://" + s.address
                or not hmac.compare_digest(self.single("X-Maschwing").encode(), s.key)
                or "Transfer-Encoding" in self.headers or "Content-Encoding" in self.headers
                or s.done or time.monotonic() >= s.until):
            return self.send({"error":"session"}, 403)
        if self.path not in ("/plan", "/send"):
            return super().do_POST()
        length = self.single("Content-Length")
        if not re.fullmatch("[0-9]{1,8}", length):
            return self.send({"error":"size"}, 400)
        n = int(length)
        kind = self.single("Content-Type")
        try:
            if self.path == "/plan" and kind == "application/json" and 0 < n <= 32768:
                result = s.card.plan(json.loads(self.rfile.read(n)))
                s.card.box.until = min(s.until, s.card.box.until)
            elif self.path == "/send" and kind == "audio/wav":
                result = s.card.receive(self.single("X-Ticket"), n, self.rfile)
            else:
                return self.send({}, 400)
        except Stop as e:
            return self.send({"error":str(e)}, 409)
        except (ValueError, RecursionError):
            return self.send({"error":"metadata"}, 400)
        except OSError:
            return self.send({"error":"io"}, 503)
        self.send(result)


def assets():
    bundle = json.loads(preview["bundle"](False))
    result = {"/"+name:(bundle[name].encode(), mime) for name, mime in device["ASSETS"].items()}
    for name, kind in (("inbox.js", "text/javascript"), ("inbox.css", "text/css")):
        result["/"+name] = ((HERE/name).read_bytes(), kind+"; charset=utf-8")
    html = bundle["index.html"].replace("</head>", '<link rel="stylesheet" href="inbox.css"></head>')
    html = html.replace('<script defer src="app.js">',
                        '<script defer src="inbox.js"></script><script defer src="app.js">')
    html = html.replace("</body>", (HERE/"index.html").read_text("utf8")+"</body>")
    result["/index.html"] = (html.encode(), device["ASSETS"]["index.html"])
    return result


def server(root):
    card = batches["Batches"](root)
    library, pages = Library(card), assets()
    s = HTTPServer(("127.0.0.1", 0), Handler)
    s.card, s.library, s.assets = card, library, pages
    s.key = secrets.token_urlsafe(24).encode()
    s.address = "127.0.0.1:" + str(s.server_port)
    s.hosts = {s.address}
    s.until = time.monotonic() + 1800
    s.done = False
    s.timeout = 1
    return s


def main():
    with tempfile.TemporaryDirectory(prefix="maschwing-rehearsal-") as root, server(root) as s:
        print("Temporary local library. Ends after 30 minutes. Keep this link private.", flush=True)
        print("http://" + s.address + "/#" + s.key.decode(), flush=True)
        try:
            while not s.done and time.monotonic() < s.until:
                s.handle_request()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
