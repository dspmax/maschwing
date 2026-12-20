"""Exercise the paired review build with a synthetic card and a loopback client."""
from contextlib import closing
import hashlib
import http.client
import io
import json
from pathlib import Path
import runpy
import threading
import unittest

demo = runpy.run_path(str(Path(__file__).with_name("preview.py")))


class Downloads(unittest.TestCase):
    def setUp(self):
        context = demo["preview"]()
        self.host = context.__enter__()
        self.addCleanup(context.__exit__, None, None, None)
        worker = threading.Thread(target=self.host.serve_forever, args=(0.03,))
        worker.start()
        self.addCleanup(worker.join)
        self.addCleanup(self.host.shutdown)
        pin = self.host.sessions.visible_pairing()["code"]
        status, data, cookie = self.post("/pair", {"code": pin})
        self.assertEqual(status, 200)
        self.key = json.loads(data)["key"]
        self.cookie = cookie.split(";")[0]

    def post(self, path, payload):
        headers = {"Origin": "http://127.0.0.1:%d" % self.host.server_port,
                   "Content-Type": "application/json"}
        if hasattr(self, "key"):
            headers["X-Maschwing"] = self.key
        with closing(http.client.HTTPConnection(*self.host.server_address, timeout=10)) as conn:
            conn.request("POST", path, json.dumps(payload), headers)
            response = conn.getresponse()
            return response.status, response.read(), response.getheader("Set-Cookie")

    def ticket(self):
        path = demo["SONG"]
        size = self.host.library.files[path].stat().st_size
        status, body, _ = self.post("/song", {"path": path, "size": size})
        self.assertEqual(status, 200)
        return demo["gate"]["RESUME"] + "/song/" + json.loads(body)["ticket"]

    def download(self, path, cookie=True):
        with closing(http.client.HTTPConnection(*self.host.server_address, timeout=10)) as conn:
            conn.request("GET", path, headers={"Cookie": self.cookie} if cookie else {})
            response = conn.getresponse()
            digest = hashlib.sha256()
            while block := response.read(65536):
                digest.update(block)
            return response.status, digest.digest()

    def test_finished_wav(self):
        src = self.host.library.files[demo["SONG"]]
        self.assertEqual(self.post("/file", {"path": demo["SONG"], "q": ""})[0], 400)
        ticket = self.ticket()
        self.assertEqual(self.download(ticket, cookie=False)[0], 401)
        with src.open("rb") as f:
            self.assertEqual(self.download(ticket), (200, hashlib.file_digest(f, "sha256").digest()))
        self.assertEqual(self.download(ticket)[0], 403)
        ticket = self.ticket()
        self.host.sessions.revoke()
        self.assertEqual(self.download(ticket)[0], 401)

    def test_sample_recheck(self):
        key = ("Samples", "Glass.wav")
        status, digest, _ = self.post("/file", {"path": key, "q": "", "mode": "deep-v1"})
        self.assertEqual(status, 200)
        sample = self.host.library.files[key]
        self.assertEqual(digest, hashlib.sha256(sample.read_bytes()).digest())
        sample.write_bytes(demo["sample"](301))
        status, data, _ = self.post("/file", {"path": key, "q": "", "mode": "verified-v1"})
        self.assertEqual(status, 200)
        self.assertEqual(hashlib.sha256(data[:-32]).digest(), data[-32:])
        self.assertNotEqual(data[-32:], digest)

    def test_master_layout(self):
        with self.host.library.files[demo["SONG"]].open("rb") as f:
            check = demo["server"]["master_frames"]
            size = f.seek(0, 2)
            self.assertEqual(check(f, size), 240 * 48000)
            with self.assertRaises(ValueError):
                check(f, size - 1)
            with self.assertRaises(ValueError):
                check(io.BytesIO(b"RIFF"), size)


if __name__ == "__main__":
    unittest.main()
