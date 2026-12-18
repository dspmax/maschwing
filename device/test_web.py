"""Synthetic Linux card and HTTP checks. No hardware or local network access."""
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
        self.assertNotIn("subprocess",b["server.py"])
        self.assertNotIn("systemctl",b["server.py"])
        compile(launch["BOOT"],"remote","exec")
        compile(b["server.py"],"server","exec")
        self.assertLess(len(launch["bundle"]()),512000)
        for name in launch["ROOTS"]:
            self.assertNotIn("Resources",name)
            self.assertNotIn("VST",name)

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
