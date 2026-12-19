"""Synthetic-only checks. No device service, login or outgoing network calls."""
from http.client import HTTPConnection
import json
from pathlib import Path
import runpy
import threading
import unittest

module = runpy.run_path(str(Path(__file__).with_name("pairing.py")))


class Pairing(unittest.TestCase):
    def setUp(self):
        self.clock = 0
        self.g = module["Gate"](lambda: self.clock, lambda _: None)

    def test_expiry_and_lockout(self):
        pin = self.g.pin.encode()
        wrong = b"000000" if pin != b"000000" else b"111111"
        for _ in range(4):
            self.assertEqual(self.g.exchange("/pair", wrong)[0], 403)
        self.assertEqual(self.g.exchange("/pair", wrong)[0], 410)
        self.assertEqual(self.g.exchange("/pair", pin)[0], 410)
        self.assertIsNone(self.g.pin)
        fresh = module["Gate"](lambda: self.clock)
        pin = fresh.pin.encode()
        self.clock = 120
        self.assertEqual(fresh.exchange("/pair", pin)[0], 410)

    def test_late_approval(self):
        _, pending = self.g.exchange("/pair", self.g.pin.encode())
        self.clock = 60
        self.assertFalse(self.g.approve(pending["label"]))
        self.assertEqual(self.g.exchange("/claim", pending["ticket"].encode())[0], 410)

    def test_read_only_session(self):
        with module["Rehearsal"](self.g) as server:
            host = next(iter(server.hosts))
            self.assertEqual(server.server_address[0], "127.0.0.1")
            self.assertIsNone(server.camera)
            def post(path, data=b'{"path":[],"q":""}', key="", origin=None):
                client = HTTPConnection(*server.server_address, timeout=3)
                thread = threading.Thread(target=server.handle_request, daemon=True)
                thread.start()
                try:
                    kind = "application/octet-stream" if path in ("/pair","/claim") else "application/json"
                    client.request("POST",path,data,{"Origin":origin or "http://"+host,
                                   "Content-Type":kind,"X-Maschwing":key})
                    with client.getresponse() as response:
                        return response.status, response.read()
                finally:
                    client.close()
                    thread.join(4)
            pin = self.g.pin.encode()
            self.assertEqual(post("/list")[0],403)
            self.assertEqual(post("/pair",pin,origin="https://other.example")[0],403)
            status, body = post("/pair",pin)
            self.assertEqual(status,200)
            pending=json.loads(body)
            ticket=pending["ticket"].encode()
            self.assertNotIn("key",pending)
            self.assertEqual(post("/pair",pin)[0],409)
            self.assertFalse(self.g.approve("wrong"))
            self.assertEqual(post("/claim",ticket)[0],202)
            self.assertEqual(post("/list",key=pending["ticket"])[0],403)
            self.assertTrue(self.g.approve(pending["label"]))
            self.assertEqual(post("/claim",b"unknown")[0],403)
            status, body=post("/claim",ticket)
            self.assertEqual(status,200)
            key=json.loads(body)["key"]
            self.assertEqual(post("/claim",ticket)[0],410)
            self.assertEqual(post("/list")[0],403)
            self.assertEqual(post("/list",key=key)[0],200)
            for route in ("/screen","/upload","/delete","/mcp"):
                self.assertEqual(post(route,key=key)[0],404)
            self.assertEqual(post("/end",key=key)[0],200)
            self.assertIsNone(self.g.key)
            self.assertEqual(post("/list",key=key)[0],403)
            for source in json.loads(module["preview"]["bundle"](True)).values():
                self.assertNotIn("requestPairing",source)


if __name__=="__main__":
    unittest.main()
