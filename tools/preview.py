"""Run the real HTTP handler on loopback with synthetic data and no physical device."""
import argparse
import io
import json
import math
from pathlib import Path
import runpy
import struct
import time
import wave
import zlib
from http.server import HTTPServer

BASE=Path(__file__).resolve().parents[1]
module=runpy.run_path(str(BASE/"device"/"server.py"))
bundle=runpy.run_path(str(BASE/"device"/"launch.py"))["bundle"]

def tone(freq):
    data=io.BytesIO()
    with wave.open(data,"wb") as f:
        f.setparams((1,2,44100,0,"NONE",""))
        f.writeframes(b"".join(struct.pack("<h",int(8000*math.sin(i*freq*math.tau/44100)*math.exp(-i/7000))) for i in range(44100)))
    return data.getvalue()

class Synthetic:
    def __init__(self):
        self.files={("Samples","Drums","Test Kick.wav"):tone(60),("Samples","Bell.wav"):tone(440),
                    ("Projects","Fixture","Fixture.mxprj"):b"Mock file, not a loadable project",
                    ("Projects","Fixture","Samples","Fixture.wav"):tone(220),
                    ("Projects","Archive","Fixture.mxprj"):b"Older synthetic project",
                    ("Projects","Work","Night Drive.mxprj"):b"Synthetic only",
                    ("User Content","Synth A","Low Orbit.nksf"):b"Example A",
                    ("User Content","Synth B","Low Orbit.nksf"):b"Example B",
                    ("User Content","Drums","Ghost Notes.mxgrp"):b"Example C",
                    ("User Content","FX","Echo.nksfx"):b"Example D"}
    def inventory(self):
        for key,blob in self.files.items():
            if key[-1].rsplit(".",1)[-1] in module["ORGANIZER"]:
                yield dict(path=list(key),dir=False,size=len(blob),modified=1797609600)
    def listing(self,path,q):
        rows={}
        for key,blob in self.files.items():
            if list(key[:len(path)])!=path:continue
            for i in range(len(path),len(key)):
                if q.casefold() in key[i].casefold():
                    part=key[:i+1]
                    rows[part]=dict(path=list(part),dir=i+1<len(key),size=len(blob),modified=1797609600)
                if not q:break
        return dict(rows=list(rows.values()),partial=False,total=1024**3,free=512*1024**2)
    def read(self,path):
        from contextlib import nullcontext
        blob=self.files[tuple(path)]
        return nullcontext((io.BytesIO(blob),len(blob)))

class Pattern:
    """Original alternating test bars, used for testing frame delivery."""
    def __init__(self):self.count=0
    def frame(self):
        self.count+=1
        def chunk(kind,raw):
            return struct.pack(">I",len(raw))+kind+raw+struct.pack(">I",zlib.crc32(kind+raw))
        row=b"\0"+b"".join(bytes.fromhex(c)*120 for c in
            (["f89c57","eb8038","d55c46","122027","1b3037","2e6563","49a394","76ccb8"][::1 if self.count%2 else -1]))
        return (b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",struct.pack(">IIBBBBB",960,272,8,2,0,0,0))+
                chunk(b"IDAT",zlib.compress(row*272))+chunk(b"IEND",b""))

def serve(mirror):
    assets=json.loads(bundle(mirror))
    assets["index.html"]=assets["index.html"].replace("Maschine+</strong>","Test fixture</strong>")
    assets["app.js"]=assets["app.js"].replace("'Maschine+';", "'Test fixture';")
    with HTTPServer(("127.0.0.1",0),module["Handler"]) as s:
        address="127.0.0.1:"+str(s.server_port)
        s.hosts={address};s.key=b"fixture"
        s.assets={"/"+name:(assets[name].encode(),kind) for name,kind in module["ASSETS"].items()}
        s.camera=Pattern() if mirror else None;s.library=Synthetic();s.timeout=1;s.done=False;s.until=time.monotonic()+900
        print("Synthetic data only. http://"+address+"/#fixture",flush=True)
        while not s.done and time.monotonic()<s.until:s.handle_request()
def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--no-mirror',action='store_true',help='Test the default read-only bundle')
    serve(mirror=not parser.parse_args().no_mirror)

if __name__=="__main__":main()
