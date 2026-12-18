"""Local pairing rehearsal. The operator terminal stands in for the instrument."""
import hmac
from http.server import HTTPServer
import json
from pathlib import Path
import queue
import re
import runpy
import secrets
import sys
import threading
import time

HERE = Path(__file__).resolve().parent
preview = runpy.run_path(str(HERE / "preview.py"))
device = preview["module"]


class Gate:
    """Single operator and one browser per run. Only the server thread mutates state."""
    def __init__(self, now=time.monotonic, display=print):
        self.now, self.display = now, display
        self.state = "waiting"
        self.deadline = now() + 120
        self.attempts = 5
        self.pin = f"{secrets.randbelow(1000000):06d}"
        self.ticket = self.label = self.key = None

    def close(self):
        self.state = "closed"
        self.pin = self.ticket = self.label = self.key = None

    def expire(self):
        if self.now() >= self.deadline:
            self.close()

    def approve(self, label):
        self.expire()
        if self.state != "pending" or label != self.label:
            return False
        self.state = "approved"
        return True

    def exchange(self, path, body):
        self.expire()
        if self.state in ("closed", "active"):
            return 410, {}
        if path == "/pair":
            if self.state != "waiting":
                return 409, {}
            if not re.fullmatch(rb"[0-9]{6}", body) or not hmac.compare_digest(body, self.pin.encode()):
                self.attempts -= 1
                if self.attempts == 0:
                    self.close()
                    return 410, {}
                return 403, {}
            self.state, self.pin = "pending", None
            self.deadline = self.now() + 60
            self.ticket = secrets.token_urlsafe(32)
            self.label = secrets.token_hex(3).upper()
            self.display("Match " + self.label + " on the browser. Type that label here to approve or STOP to cancel.")
            return 200, {"ticket": self.ticket, "label": self.label}
        if path != "/claim" or not self.ticket or not hmac.compare_digest(body, self.ticket.encode()):
            return 403, {}
        if self.state == "pending":
            return 202, {}
        self.state, self.ticket, self.label = "active", None, None
        self.deadline = self.now() + 900
        self.key = secrets.token_urlsafe(32).encode()
        return 200, {"key": self.key.decode()}


class Handler(device["Handler"]):
    def do_POST(self):
        gate = self.server.gate
        gate.expire()
        if self.path not in ("/pair", "/claim"):
            if gate.state != "active":
                return self.reply(code=403)
            super().do_POST()
            if self.server.done:
                gate.close()
            return
        h = self.headers
        if (not self.host() or h.get_all("Origin") != ["http://" + h["Host"]]
                or h.get_all("Content-Type") != ["application/octet-stream"]
                or "Transfer-Encoding" in h or len(h.get_all("Content-Length", [])) != 1
                or not re.fullmatch(r"[1-9][0-9]?", h["Content-Length"])):
            return self.reply(code=403)
        size = int(h["Content-Length"])
        body = self.rfile.read(size)
        if len(body) != size:
            return self.reply(code=400)
        code, result = gate.exchange(self.path, body)
        self.reply(json.dumps(result).encode(), "application/json", code)


class Rehearsal(HTTPServer):
    @property
    def until(self):
        return self.gate.deadline

    @property
    def key(self):
        return self.gate.key

    def __init__(self, gate):
        assets = json.loads(preview["bundle"](False))
        self.assets = {"/"+n: (assets[n].encode(), kind) for n, kind in device["ASSETS"].items()}
        template = (HERE / "pair.html").read_text(encoding="utf8")
        html = assets["index.html"].replace("<body>", "<body>\n"+template)
        html = html.replace("</head>", '<link rel="stylesheet" href="pair.css">\n</head>')
        html = html.replace('<script defer src="app.js">', '<script defer src="pair.js"></script><script defer src="app.js">')
        # Only this disposable bundle changes. The real launcher remains untouched.
        js = assets["app.js"].replace("let key=location.hash.slice(1);", "let key='';")
        js = js.replace("async function init(){", "async function init(){\n key=await requestPairing();")
        js = js.replace("'Maschine+';", "'Studio 01 · Demo';")
        if "await requestPairing()" not in js or "location.hash" in js or 'src="pair.js"' not in html:
            raise ValueError("Review the preview integration before running")
        self.assets["/index.html"] = html.encode(), "text/html; charset=utf-8"
        self.assets["/app.js"] = js.encode(), "text/javascript; charset=utf-8"
        for name, kind in (("pair.css", "text/css"), ("pair.js", "text/javascript")):
            self.assets["/"+name] = (HERE / name).read_bytes(), kind+"; charset=utf-8"
        self.gate, self.done, self.camera = gate, False, None
        self.library = preview["Synthetic"]()
        super().__init__(("127.0.0.1", 0), Handler)
        self.hosts = {"127.0.0.1:"+str(self.server_port)}
        self.timeout = 0.25

    def handle_error(self, request, client_address):
        print("Rehearsal request failed.", file=sys.stderr)


def main():
    commands = queue.SimpleQueue()

    def operator():
        for line in sys.stdin:
            commands.put(line.strip().upper())
            if line.strip().upper() == "STOP":
                return
        commands.put("STOP")

    gate = Gate(display=lambda msg: print(msg, flush=True))
    with Rehearsal(gate) as server:
        print("Studio 01 | simulated displays | generated files only")
        print("Open http://127.0.0.1:"+str(server.server_port)+"/ on this computer.")
        print("Demo code (2 minutes):", gate.pin, "| Type STOP to end.", flush=True)
        threading.Thread(target=operator, daemon=True).start()
        while not server.done:
            gate.expire()
            while not commands.empty():
                value = commands.get()
                if value == "STOP":
                    gate.close()
                elif gate.approve(value):
                    print("Approved. Return to the browser.", flush=True)
                else:
                    print("No matching request.", flush=True)
            if gate.state == "closed":
                break
            server.handle_request()
        gate.close()
        if hasattr(server, "inventory"):
            server.inventory.close()


if __name__ == "__main__":
    main()
