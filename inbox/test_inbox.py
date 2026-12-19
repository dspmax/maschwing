"""Rehearse with disposable local files only."""
import hashlib
import errno
import http.client
import io
import json
import os
import sys
from pathlib import Path
import runpy
import tempfile
import threading
import unittest
from unittest.mock import patch, Mock
import wave

app = runpy.run_path(str(Path(__file__).with_name("rehearse.py")))
Inbox, Stop = app["Inbox"], app["Stop"]
scope = Inbox.receive.__globals__


def tone(width=2, frames=40000):
    buf = io.BytesIO()
    with wave.open(buf, "wb") as out:
        out.setparams((1, width, 44100, 0, "NONE", ""))
        out.writeframes(b"\0"*frames*width)
    return buf.getvalue()


DATA = tone()


def meta(name="Beat.wav", data=DATA):
    return dict(name=name, size=len(data), sha256=hashlib.sha256(data).hexdigest())


class Tests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)/"Inbox"
        self.root.mkdir()
        self.box = Inbox(self.root)

    def prepare(self, item=None):
        return self.box.plan([item or meta()])["rows"][0]["ticket"]

    def send(self, ticket, data=DATA):
        return self.box.receive(ticket, len(data), io.BytesIO(data))

    def empty(self):
        self.assertEqual(list(self.root.iterdir()), [])
        self.assertFalse(self.box.receipts)

    def test_saved_and_reconciled(self):
        # Simulate a lost reply by discarding the receipt. Recheck without resending.
        t = self.prepare(meta("Écho.wav"))
        self.send(t)
        result = self.box.plan([meta("e\u0301cho.WAV")])
        self.assertEqual(result["rows"], [dict(state="present", existing="Écho.wav")])
        with self.assertRaisesRegex(Stop,"stale"):
            self.send(t)
        self.assertEqual((self.root/"Écho.wav").read_bytes(), DATA)
        other = meta("ÉCHO.wav", DATA[:-1]+b"x")
        self.assertEqual(self.box.plan([other])["reason"], "conflict")
        self.assertEqual(len(list(self.root.iterdir())), 1)

    def test_same_size_corruption(self):
        with self.assertRaisesRegex(Stop,"mismatch"):
            self.send(self.prepare(), DATA[:-1]+b"x")
        self.empty()

    def test_partial_network(self):
        with self.assertRaisesRegex(Stop,"interrupted"):
            self.box.receive(self.prepare(), len(DATA), io.BytesIO(DATA[:550]))
        self.empty()

    def test_short_write(self):
        with patch.dict(scope, write_block=lambda out, b: scope["require"](out.write(b[:5])==len(b),"short-write")):
            with self.assertRaisesRegex(Stop,"short-write"):
                self.send(self.prepare())
        self.empty()

    def test_space_and_flush(self):
        with patch.object(self.box, "free", return_value=3):
            self.assertEqual(self.box.plan([meta()])["reason"], "space")
        ticket = self.prepare()
        with patch.object(self.box, "free", return_value=3), self.assertRaisesRegex(Stop,"space"):
            self.send(ticket)
        with patch.object(os,"fsync",side_effect=OSError("disk full")), self.assertRaises(OSError):
            self.send(self.prepare())
        self.empty()

    def test_stale_selection(self):
        t = self.prepare()
        u = self.prepare(meta("Other.wav"))
        with self.assertRaisesRegex(Stop,"stale"):
            self.send(t)
        self.box.until = 0
        with self.assertRaisesRegex(Stop,"stale"):
            self.send(u)
        self.empty()

    def test_changed_volume(self):
        t = self.prepare()
        self.root.rename(self.root.with_name("Original"))
        self.root.mkdir()
        with self.assertRaisesRegex(Stop,"target-changed"):
            self.send(t)
        self.empty()

    def test_conflict_blocks_whole_selection(self):
        for group in ([meta("a.wav"),meta("A.WAV"),meta()], [meta(),meta("A.wav"),meta("a.wav")]):
            plan = self.box.plan(group)
            self.assertEqual(plan["reason"], "conflict")
            self.assertFalse(self.box.pending)
        self.empty()

    def test_exclusive_publication(self):
        t = self.prepare()
        original = scope["publish"]
        def race(src, dest, identity):
            dest.write_bytes(b"other")
            original(src,dest,identity)
        with patch.dict(scope,publish=race), self.assertRaisesRegex(Stop,"conflict"):
            self.send(t)
        self.assertEqual((self.root/"Beat.wav").read_bytes(),b"other")
        self.assertEqual(len(list(self.root.iterdir())),1)
        self.assertFalse(self.box.receipts)

    def test_unsupported_filesystem(self):
        action = "rename" if os.name == "nt" else "link"
        refusal = (patch.dict(scope, linux_publish=Mock(side_effect=OSError()))
                   if sys.platform=="linux" else patch.object(os,action,side_effect=OSError()))
        with refusal, self.assertRaisesRegex(Stop,"publish-unavailable"):
            self.send(self.prepare())
        self.empty()

    def test_linux_publication_contract_with_stub(self):
        # Exercise the Linux adapter on desktop systems without invoking a native filesystem.
        os_api = Mock(O_RDONLY=0, O_DIRECTORY=1, O_NOFOLLOW=2, fsencode=os.fsencode, strerror=os.strerror)
        os_api.open.return_value = 71
        os_api.path.samestat.return_value = True
        libc = Mock()
        src, dst = self.root/".stage-one", self.root/"Beat.wav"
        with patch.dict(scope, os=os_api), patch("ctypes.CDLL", return_value=libc):
            libc.renameat2.return_value = 0
            scope["linux_publish"](src, dst, self.box.identity)
            libc.renameat2.assert_called_once_with(71, b".stage-one", 71, b"Beat.wav", 1)
            os_api.fsync.assert_called_once_with(71)
            os_api.close.assert_called_once_with(71)
            libc.renameat2.return_value = -1
            with patch("ctypes.get_errno", return_value=errno.EEXIST), self.assertRaises(FileExistsError):
                scope["linux_publish"](src, dst, self.box.identity)
            with patch("ctypes.get_errno", return_value=errno.EOPNOTSUPP), self.assertRaises(OSError):
                scope["linux_publish"](src, dst, self.box.identity)
            libc.renameat2.return_value = 0
            os_api.fsync.side_effect = OSError()
            with self.assertRaisesRegex(Stop,"unconfirmed"):
                scope["linux_publish"](src, dst, self.box.identity)
            os_api.rename.assert_not_called()
            os_api.replace.assert_not_called()
            self.assertEqual(os_api.close.call_count, 4)

    def test_recover_after_losing_receipts(self):
        self.send(self.prepare())
        stage = self.root/".stage-incomplete"
        stage.write_bytes(b"interrupted")
        self.box = Inbox(self.root)
        plan = self.box.plan([meta("BEAT.wav"), meta("New.wav")])
        self.assertEqual(plan["rows"][0],dict(state="present",existing="Beat.wav"))
        self.assertIn("ticket",plan["rows"][1])
        self.assertEqual(stage.read_bytes(),b"interrupted")
        self.assertEqual(self.box.plan([meta("beat.wav",DATA[:-1]+b"x")])["reason"],"conflict")
        self.assertEqual((self.root/"Beat.wav").read_bytes(),DATA)

    def test_recovery_refuses_invalid_wav(self):
        path = self.root/"Invalid.wav"
        path.write_bytes(b"x"*60)
        with self.assertRaisesRegex(Stop,"format"):
            Inbox(self.root)
        self.assertEqual(path.read_bytes(),b"x"*60)

    def test_lost_final_acknowledgment(self):
        original = scope["publish"]
        def lose_reply(*args):
            original(*args)
            raise Stop("unconfirmed")
        with patch.dict(scope,publish=lose_reply), self.assertRaisesRegex(Stop,"unconfirmed"):
            self.send(self.prepare())
        self.assertTrue(self.box.needs_scan)
        self.assertFalse(self.box.pending)
        self.assertEqual(self.box.plan([meta()])["rows"][0]["state"],"present")
        self.assertFalse(self.box.needs_scan)
        self.assertEqual(len(list(self.root.iterdir())),1)

    def test_bad_metadata(self):
        for name in ("../escape.wav","firmware.bin","C:foo.wav","NUL.wav","a/b.wav",
                     "sub\\b.wav",".tmp.wav","a.wav ",".wav","b\x00.wav","COM1.demo.wav"):
            with self.subTest(name=name), self.assertRaises(Stop):
                self.prepare(meta(name))
        for item in (dict(meta(),size=2**30),dict(meta(),path="outside"),dict(meta(),sha256="")):
            with self.assertRaises(Stop):
                self.prepare(item)
        self.empty()

    def test_pcm(self):
        for content in (b"x"*64,tone(1),DATA[:-1],DATA[:36]+b"JUNK"+DATA[40:],
                        DATA[:32]+b"\x03"+DATA[33:]):
            with self.assertRaisesRegex(Stop,"format"):
                self.send(self.prepare(meta(data=content)),content)
        self.empty()
        audio = tone(3)
        self.send(self.prepare(meta(data=audio)),audio)
        self.assertEqual((self.root/"Beat.wav").read_bytes(),audio)

    def test_partial_batch(self):
        a,b = self.box.plan([meta(),meta("Other.wav")])["rows"]
        self.send(a["ticket"])
        with self.assertRaises(Stop):
            self.send(b["ticket"],DATA[:-1]+b"z")
        self.assertEqual((self.root/"Beat.wav").read_bytes(),DATA)
        self.assertFalse((self.root/"Other.wav").exists())

    def test_fresh_batches(self):
        card = app["batches"]["Batches"](self.root)
        files = [meta(), meta("Two.wav")]
        plan = card.plan(dict(files=files, review=None))
        ticket = plan["rows"][0]["ticket"]
        card.receive(ticket, len(DATA), io.BytesIO(DATA))
        key = ("Maschwing Imports", plan["batch"], "Beat.wav")
        self.assertEqual(card.read(key), DATA)
        again = card.plan(dict(files=files, review=plan["review"]))
        self.assertEqual([r["state"] for r in again["rows"]], ["present", "ready"])
        with self.assertRaises(Stop):
            card.plan(dict(files=[meta("Other.wav")], review=plan["review"]))
        fresh = card.plan(dict(files=[meta()], review=None))
        self.assertNotEqual(fresh["batch"], plan["batch"])
        with self.assertRaises(Stop):
            card.receive(again["rows"][1]["ticket"], len(DATA), io.BytesIO(DATA))
        card.receive(fresh["rows"][0]["ticket"], len(DATA), io.BytesIO(DATA))
        self.assertEqual(len(card.saved), 2)
        self.assertLessEqual(card.free(), scope["MAX_SESSION"]-2*len(DATA))
        with self.assertRaises(KeyError):
            card.read(("..", "Beat.wav"))
        (self.root.joinpath(*key)).write_bytes(DATA[:-1]+b"x")
        with self.assertRaises(ValueError):
            card.read(key)

    def test_local_http(self):
        with app["server"](self.root) as s:
            worker=threading.Thread(target=s.serve_forever, args=(0.05,), daemon=True)
            worker.start()
            def call(route,body=b"",extra=None,method="POST"):
                headers={"Content-Type":"application/json","X-Maschwing":s.key.decode(),
                         "Origin":"http://"+s.address,**(extra or {})}
                conn=http.client.HTTPConnection(*s.server_address, timeout=4)
                try:
                    conn.request(method,route,body=body,headers=headers)
                    r=conn.getresponse()
                    return r.status,r.read()
                finally:
                    conn.close()
            try:
                self.assertEqual(call("/",method="GET")[0],200)
                self.assertEqual(call("/store.py",method="GET")[0],404)
                for header in ({"Origin":"null"},{"Host":"localhost"},{"X-Maschwing":"wrong"}):
                    self.assertEqual(call("/plan",b"[]",header)[0],403)
                self.assertEqual(call("/file",b"{}")[0],400)
                self.assertEqual(call("/upload",b"{}")[0],404)
                self.assertEqual(call("/plan",b'{"files":[],"review":null,"path":"bad"}')[0],409)
                data=json.dumps(dict(files=[meta()],review=None)).encode()
                status,body=call("/plan",data)
                self.assertEqual(status,200)
                plan=json.loads(body)
                ticket=plan["rows"][0]["ticket"]
                self.assertFalse(list(s.card.root.iterdir()))
                data=json.dumps(dict(files=[meta()],review=plan["review"])).encode()
                h={"Content-Type":"audio/wav","X-Ticket":ticket}
                status,body=call("/send",DATA,h)
                self.assertEqual(status,200)
                self.assertEqual(json.loads(body),dict(meta(),state="verified"))
                self.assertEqual(call("/send",DATA,h)[0],409)
                self.assertEqual(json.loads(call("/plan",data)[1])["rows"][0]["state"],"present")
                path=["Maschwing Imports",plan["batch"],"Beat.wav"]
                self.assertEqual(call("/file",json.dumps(dict(path=path,q="")).encode()),(200,DATA))
                self.assertEqual(call("/file",b'{"path":["..","Beat.wav"],"q":""}')[0],400)
                self.assertEqual(call("/end",b'{"path":[],"q":""}')[0],200)
                self.assertTrue(s.done)
            finally:
                s.shutdown()
                worker.join()


if __name__ == "__main__":
    unittest.main(verbosity=2)
