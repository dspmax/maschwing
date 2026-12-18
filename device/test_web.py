"""Synthetic Linux card and HTTP checks. No hardware or local network access."""
import base64
import io
from types import SimpleNamespace
from unittest.mock import patch
import http.client
import json
import os
from pathlib import Path
import runpy
import tempfile
import threading
import unittest

HERE=Path(__file__).parent
srv=runpy.run_path(str(HERE/"server.py"))
launch=runpy.run_path(str(HERE/"launch.py"))
Library=srv["Library"]

class Tests(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.parent=Path(tmp.name)
        self.root=self.parent/"Samples"
        self.root.mkdir()
        (self.root/"Bass").mkdir()
        (self.root/"Bass"/"Dub.wav").write_bytes(b"fixture")
        (self.root/"script.lua").write_bytes(b"test")
        (self.root/"Custom").mkdir()
        (self.root/"Custom"/"Private.wav").write_bytes(b"excluded")
        (self.parent/"External.wav").write_bytes(b"outside")
        self.lib=Library({"Samples":str(self.root)})

    def test_bundle(self):
        b=json.loads(launch["bundle"]())
        self.assertEqual(set(b),set(srv["ASSETS"])|{"server.py"})
        self.assertNotIn("demoCard()",b["demo.js"])
        for name in ("sketch.js","midi.js"):
            self.assertNotIn(name,b)
            self.assertNotIn(name,b["index.html"])
        for marker in ("Beat sketch","Use in beat","demo-only"):
            self.assertNotIn(marker,b["index.html"])
        self.assertIn('id="transfers"',b["index.html"])
        self.assertIn('projects.js',b)
        self.assertIn('views.js',b)
        self.assertIn('id="openViews"',b['index.html'])
        self.assertIn('id="handoff"',b['index.html'])
        self.assertNotIn("subprocess",b["server.py"])
        self.assertNotIn("systemctl",b["server.py"])
        compile(launch["BOOT"],"remote","exec")
        compile(b["server.py"],"server","exec")
        self.assertLess(len(launch["bundle"]()),512000)
        for name in launch["ROOTS"]:
            self.assertNotIn("Resources",name)
            self.assertNotIn("VST",name)

        mirror=json.loads(launch["bundle"](True))
        self.assertEqual(set(mirror),set(b)|{"capture.py"})
        self.assertNotIn("capture.py",b)
        self.assertLess(len(launch["bundle"](True)),512000)

    def test_capture(self):
        capture=runpy.run_path(str(HERE/"capture.py"))
        image=runpy.run_path(str(HERE.parent/"tools"/"preview.py"))["Pattern"]().frame()
        events=[]
        class Response(io.BytesIO):
            status=200
            def getheader(self,k,default=None):
                return {"Content-Type":self.kind,"Mcp-Session-Id":"test-session"}.get(k,default)
        class Connection:
            def __init__(self,host,port,timeout):
                self.target=host,port
            def request(self,method,path,body=None,headers=None):
                self.req=json.loads(body) if body else {}
                events.append((self.target,method,path,self.req,headers))
            def getresponse(self):
                req=self.req
                init=req.get("method")=="initialize"
                result={"protocolVersion":"2025-03-26"} if init else {"content":[
                    {"type":"image","mimeType":"image/png","data":base64.b64encode(image).decode()}]}
                raw=json.dumps({"jsonrpc":"2.0","id":req.get("id"),"result":result}).encode()
                r=Response(raw if init else b"event: message\ndata: "+raw+b"\n\n")
                r.kind="application/json" if init else "text/event-stream"
                return r
            def close(self):pass
        with patch("http.client.HTTPConnection",Connection):
            cam=capture["Capture"]()
            self.assertEqual(cam.frame(),image)
            self.assertEqual(cam.frame(),image)
            self.assertEqual(len(events),3)
            self.assertTrue(all(e[0]==("127.0.0.1",3009) and e[2]=="/mcp" for e in events))
            self.assertEqual(events[2][3]["params"],{"name":"get_hardware_screenshot","arguments":{}})
            self.assertEqual(events[2][4]["Mcp-Session-Id"],"test-session")
            image=b"not a display"
            cam.next_capture=0
            self.assertIsNone(cam.frame())
            self.assertEqual(events[-1][1],"DELETE")
            self.assertFalse(cam.ready)

    def test_names(self):
        for bad in ["","..",".ssh","/etc","a/b","X:\\","a\x00b","a.","custom","BUILT-IN","VST","NI Resources","a\nb"]:
            self.assertFalse(srv["safe"](bad),bad)
        for bad in ["x.lua","x.so","x.wav.txt","x.py","x.zip","x.key","x.sh","x.log"]:
            self.assertFalse(srv["music"](bad),bad)
        self.assertTrue(srv["music"]("Bass 01.WAV"))

    def test_routes(self):
        class TestServer(srv["Server"]):
            def verify_request(self,*args):return True
        with TestServer(("127.0.0.1",0),srv["Handler"]) as server:
            server.assets={"/index.html":(b"page","text/html")}
            server.library=self.lib
            server.key=b"test"
            server.hosts={"localhost"}
            def send(route,method="POST",path=None,**extra):
                headers={"Host":"localhost","Origin":"http://localhost","X-Maschwing":"test",
                         "Content-Type":"application/json",**extra}
                c=http.client.HTTPConnection(*server.server_address,timeout=3)
                t=threading.Thread(target=server.handle_request,daemon=True)
                t.start()
                try:
                    c.request(method,route,json.dumps({"path":path or [],"q":""}),headers)
                    res=c.getresponse()
                    return res.status,res.read()
                finally:c.close();t.join(timeout=3)
            self.assertEqual(send("/","GET"),(200,b"page"))
            self.assertEqual(send("/list")[0],200)
            self.assertEqual(send("/list",Origin="https://other.example")[0],403)
            self.assertEqual(send("/list",Host="other.example")[0],403)
            self.assertEqual(send("/file",**{"X-Maschwing":"bad"})[0],403)
            for name in ("/upload","/rename","/delete","/shell","/mcp","/screen","/file/../../etc/passwd"):
                self.assertEqual(send(name)[0],404)
            for name in ("/../server.py","/session.json","/secret","/etc/passwd"):
                self.assertEqual(send(name,"GET")[0],404)
            self.assertEqual(send("/list","PUT")[0],501)
            self.assertEqual(send("/file",path=["Samples","..","External.wav"])[0],400)
            if os.name=="posix":
                self.assertEqual(send("/file",path=["Samples","Bass","Dub.wav"]),(200,b"fixture"))
            server.camera=SimpleNamespace(frame=lambda:b"frame")
            self.assertEqual(send("/screen"),(200,b"frame"))
            self.assertEqual(send("/screen",path=["anything"])[0],400)
            self.assertEqual(send("/screen",**{"X-Maschwing":"bad"})[0],403)
            self.assertEqual(send("/mcp")[0],404)
            server.camera.frame=lambda:None
            self.assertEqual(send("/screen")[0],503)
            self.assertEqual(send("/end")[0],200)
            self.assertTrue(server.done)

    @unittest.skipUnless(os.name=="posix","needs Linux directory descriptors")
    def test_real_directories(self):
        (self.root/"Escape").symlink_to(self.parent,target_is_directory=True)
        (self.root/"Alias.wav").symlink_to(self.parent/"External.wav")
        self.assertEqual([r["path"] for r in self.lib.listing([],"dUb")["rows"]],[["Samples","Bass","Dub.wav"]])
        self.assertEqual(len(self.lib.listing(["Samples"],"")["rows"]),1)
        self.assertFalse(self.lib.listing([],".lua")["rows"])
        for parts in [["Samples","Alias.wav"],["Samples","Escape","External.wav"],
                      ["Samples","..","External.wav"],["Samples","Custom","Private.wav"],
                      ["etc","Private.wav"],["Samples","script.lua"]]:
            with self.assertRaises((OSError,ValueError)),self.lib.read(parts):pass
        with self.lib.read(["Samples","Bass","Dub.wav"]) as (f,n):
            self.assertEqual(f.read(n),b"fixture")
            self.assertFalse(f.writable())

if __name__=="__main__":unittest.main(verbosity=2)
