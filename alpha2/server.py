"""Read-only file service. No SSH, commands, arbitrary RPC, write methods or static file fallback."""
import contextlib
import hmac
from http.server import BaseHTTPRequestHandler, HTTPServer
import ipaddress
import json
import os
from pathlib import Path
import re
import secrets
import stat
import time

PORT = 8765
MAX = 64 * 1024 * 1024
TYPES = frozenset("wav aif aiff flac mp3 ogg mid midi mxprj mxgrp mxsnd mxfx mxinst mxpreset mxkit mxpat mxscene nksf nksfx mprj mgrp msnd".split())
ORGANIZER = TYPES.difference("wav aif aiff flac mp3 ogg mid midi".split())
ASSETS = {"index.html":"text/html; charset=utf-8", "app.js":"text/javascript; charset=utf-8",
          "folders.js":"text/javascript; charset=utf-8",
          "health.js":"text/javascript; charset=utf-8",
          "verify.js":"text/javascript; charset=utf-8",
          "kit.js":"text/javascript; charset=utf-8", "organizer.js":"text/javascript; charset=utf-8",
          "recovery.js":"text/javascript; charset=utf-8", "library.js":"text/javascript; charset=utf-8",
          "views.js":"text/javascript; charset=utf-8", "projects.js":"text/javascript; charset=utf-8", "tiles.js":"text/javascript; charset=utf-8",
          "mirror.js":"text/javascript; charset=utf-8", "player.js":"text/javascript; charset=utf-8", "style.css":"text/css; charset=utf-8"}
BLOCKED = {"maschine resources","custom","built-in","ni resources","vst","vst3","plugins","firmware","system","native instruments"}

def local(ip):
    return any(ipaddress.ip_address(ip) in ipaddress.ip_network(cidr)
               for cidr in ("10.0.0.0/8","172.16.0.0/12","192.168.0.0/16"))

def require(ok):
    if not ok:
        raise ValueError("Refused")

def safe(part):
    return (isinstance(part,str) and 0<len(part)<=255 and not part.startswith(".")
            and part.strip().casefold() not in BLOCKED and part[-1] not in " ."
            and not re.search(r'[/\\:\x00-\x1f\x7f\ud800-\udfff\u202a-\u202e\u2066-\u2069]',part))

def music(name):
    return safe(name) and "." in name and name.rsplit(".",1)[1].casefold() in TYPES

from contextvars import ContextVar

# A paged iterator must consult the current request, never retain the old session.
_scan_live=ContextVar("scan_live",default=None)

class ScanBusy(Exception):
    """Yield a repeatable listing to a waiting browser."""

class ScanEnded(Exception):
    """The controller closed this scan. Discard partial results."""

def check_scan():
    live=_scan_live.get()
    if live is not None and not live():
        raise ScanEnded

def scan_entries(iterator):
    # Test before advancing, and again before asking for per-entry metadata.
    while True:
        check_scan()
        entry=next(iterator,None)
        if entry is None:return
        check_scan()
        yield entry

class Library:
    def __init__(self, roots):
        self.roots = roots

    def inventory(self):
        """Yield one step per entry. At most one open directory between requests."""
        pending=[[label] for label in reversed(self.roots)]
        while pending:
            check_scan()
            path=pending.pop()
            try:
                with self.directory(path) as fd, os.scandir(fd) as entries:
                    dev=os.fstat(fd).st_dev
                    for entry in scan_entries(entries):
                        result=None
                        try:
                            name=entry.name
                            if safe(name):
                                if entry.is_dir(follow_symlinks=False):
                                    if len(path)>=32 or len(pending)>=2048:
                                        result=False
                                    elif entry.stat(follow_symlinks=False).st_dev==dev:
                                        pending.append(path+[name])
                                elif music(name) and name.rsplit(".",1)[1].casefold() in ORGANIZER:
                                    info=entry.stat(follow_symlinks=False)
                                    if info.st_dev==dev and stat.S_ISREG(info.st_mode):
                                        result=dict(path=path+[name],dir=False,size=info.st_size,modified=int(info.st_mtime))
                        except OSError:
                            result=False
                        yield result
            except OSError:
                yield False
            yield None

    @contextlib.contextmanager
    def directory(self,path):
        require(type(path) is list and 1<=len(path)<=32 and all(map(safe,path)))
        require(path[0] in self.roots)
        flags=os.O_DIRECTORY|os.O_RDONLY|os.O_NOFOLLOW
        fd=os.open(self.roots[path[0]],flags)
        try:
            dev=os.fstat(fd).st_dev
            for name in path[1:]:
                child=os.open(name,flags,dir_fd=fd)
                os.close(fd)
                fd=child
                require(os.fstat(fd).st_dev==dev)
            yield fd
        finally:
            os.close(fd)

    @contextlib.contextmanager
    def read(self,path,song=False):
        require(type(path) is list and len(path)>=2 and music(path[-1]))
        with self.directory(path[:-1]) as fd:
            flags=os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK
            with os.fdopen(os.open(path[-1],flags,dir_fd=fd),"rb") as f:
                s=os.fstat(f.fileno())
                require(s.st_dev==os.fstat(fd).st_dev and stat.S_ISREG(s.st_mode) and 0<s.st_size<=(128*1024**2 if song else MAX))
                yield f,s.st_size

    @contextlib.contextmanager
    def master(self,path):
        # Deliberately narrow: direct child, stereo PCM24 with optional ID3.
        require(type(path) is list and len(path)==2 and all(map(safe,path)))
        require(str(self.roots.get(path[0]))=='/run/media/mmcblk0p1/Native Instruments/Maschine 2/Exports')
        require(path[1].lower().endswith('.wav'))
        with self.read(path,song=True) as (f,size):
            require(size>MAX)
            master_frames(f,size)
            def stamp():
                st=os.fstat(f.fileno())
                require(st.st_nlink==1 and st.st_size==size)
                return st.st_dev,st.st_ino,size,st.st_mtime_ns,st.st_ctime_ns
            f.seek(0)
            yield f,size,stamp

    def change_hint(self,entry,info):
        # A difference can invalidate a plan. Equality never proves file contents.
        # Hash local metadata rather than exposing filesystem IDs to the browser.
        import hashlib
        require(os.name=='posix')
        return hashlib.sha256(repr((info.st_dev,info.st_ino,info.st_ctime_ns,
                                    info.st_mtime_ns,info.st_size)).encode()).hexdigest()[:32]

    def listing(self,path,q,hints=False):
        require(isinstance(path,list) and isinstance(q,str) and len(q)<=80)
        q=q.strip().casefold()
        rows=[]
        partial=False
        excluded=0
        remaining=80000
        end=time.monotonic()+8
        class Limit(Exception):pass
        def add(p,d,n,modified=None):
            if not q or q in p[-1].casefold():
                if len(rows)>=(250 if q else 2500):raise Limit()
                rows.append({"path":p,"dir":d,"size":n,"modified":modified})
        def walk(p):
            nonlocal remaining,partial,excluded
            check_scan()
            if len(p)>32:
                partial=True
                return
            with self.directory(p) as fd, os.scandir(fd) as items:
                dev=os.fstat(fd).st_dev
                for entry in scan_entries(items):
                    remaining-=1
                    if remaining<0 or time.monotonic()>end:raise Limit()
                    if not safe(entry.name):
                        excluded+=1
                        continue
                    try:
                        # Skip irrelevant music files before asking exFAT for their metadata.
                        if not entry.is_dir(follow_symlinks=False):
                            if q and q not in entry.name.casefold():continue
                            if not music(entry.name):
                                excluded+=1
                                continue
                        s=entry.stat(follow_symlinks=False)
                        if s.st_dev!=dev:
                            excluded+=1
                            continue
                        sub=p+[entry.name]
                        if stat.S_ISDIR(s.st_mode):
                            if len(sub)>32:
                                partial=True
                                continue
                            add(sub,True,0,int(s.st_mtime))
                            if q:walk(sub)
                        elif stat.S_ISREG(s.st_mode) and music(entry.name):
                            add(sub,False,s.st_size,int(s.st_mtime))
                            if hints:
                                check_scan()
                                rows[-1]["change"]=self.change_hint(entry,s)
                        else:excluded+=1
                    except OSError:partial=True
        try:
            if path:walk(path)
            else:
                for label in self.roots:
                    add([label],True,0)
                    if not q:
                        prefix='/run/media/mmcblk0p1/'
                        source=str(self.roots[label])
                        if source.startswith(prefix):rows[-1]['location']=source[len(prefix):]
                    if q:walk([label])
        except Limit:partial=True
        check_scan()
        rows.sort(key=lambda r:(not r["dir"],r["path"][-1].casefold()))
        result={"rows":rows,"partial":partial,"upload":False,"excluded":excluded}
        check_scan()
        if self.roots and hasattr(os,'statvfs'):
            # Optional storage metadata must not mask a readable directory.
            with contextlib.suppress(OSError):
                v=os.statvfs(next(iter(self.roots.values())))
                result.update(free=v.f_bavail*v.f_frsize,total=v.f_blocks*v.f_frsize)
        return result

class Inventory:
    """One short-lived, pull-only scan for this instrument. No card index on disk."""
    def __init__(self,library):
        self.library=library
        self.steps=None
        self.expires=0

    def close(self):
        if self.steps is not None:
            self.steps.close()
            self.steps=None

    def expire(self):
        if time.monotonic()>=self.expires:
            self.close()

    def page(self,cursor,cancel=False):
        self.expire()
        require(isinstance(cursor,str) and type(cancel) is bool)
        if cursor=="begin":
            require(self.steps is None and not cancel)
            self.steps=self.library.inventory()
            self.visited=self.found=self.volume=0
            self.partial=False
        else:
            require(self.steps is not None and cursor==self.cursor)
        if cancel:
            self.close()
            return {}
        rows=[]
        deadline=time.monotonic()+0.05
        used=0
        try:
            for _ in range(1024):
                check_scan()
                item=next(self.steps)
                self.visited+=1
                if item is False:
                    self.partial=True
                elif item is not None:
                    rows.append(item)
                    self.found+=1
                    used+=len(json.dumps(item))
                if self.visited>=80000 or self.found>=20000 or self.volume+used>=8*1024*1024:
                    self.partial=True
                    self.close()
                    break
                if len(rows)>=128 or used>=131072 or time.monotonic()>=deadline:
                    break
        except StopIteration:
            self.close()
        except Exception:
            self.close()
            raise
        self.volume+=used
        self.cursor=secrets.token_hex(16) if self.steps is not None else None
        self.expires=time.monotonic()+20
        return dict(rows=rows,partial=self.partial,cursor=self.cursor,visited=self.visited)

import io,select

class PanelInput(io.RawIOBase):
    """One reader per socket. Keep the ordinary 5 s idle budget, observe STOP sooner."""
    def __init__(self,conn,owner):
        self.conn=conn
        self.owner=owner
    def readable(self):return True
    def readinto(self,buf):
        until=time.monotonic()+5
        while not self.owner.stopping:
            left=until-time.monotonic()
            if left<=0:raise TimeoutError("idle browser")
            if select.select([self.conn],[],[],min(.05,left))[0]:
                if self.owner.stopping:return 0
                return self.conn.recv_into(buf)
        return 0

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def setup(self):
        super().setup()
        self.connection.settimeout(5)
        if isinstance(self.server,PanelServer):
            self.rfile.close()
            self.rfile=io.BufferedReader(PanelInput(self.connection,self.server))
    def headers_for(self,n,kind,code=200):
        self.send_response(code)
        if code==200 and getattr(self,'song_name',None):
            from urllib.parse import quote
            self.send_header('Content-Disposition',"attachment; filename*=UTF-8''"+quote(self.song_name,safe=''))
        if getattr(self,'pair_cookie',None):
            self.send_header('Set-Cookie',self.pair_cookie)
        for k,v in {"Content-Type":kind,"Content-Length":str(n),"Cache-Control":"no-store",
            "X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer",
            "Cross-Origin-Resource-Policy":"same-origin",
            "Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; media-src blob:; img-src blob: data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"}.items():
            self.send_header(k,v)
        self.end_headers()
    def reply(self,body=b"Unavailable",kind="text/plain",code=200):
        self.headers_for(len(body),kind,code)
        self.wfile.write(body)
    def host(self):
        return len(self.headers.get_all("Host",[]))==1 and self.headers["Host"] in self.server.hosts
    def do_GET(self):
        if self.host() and hasattr(self.server,'sessions') and self.path.startswith('/maschwing/resume/song/'):
            return self.server.sessions.download(self)
        path="/index.html" if self.path=="/" else self.path
        if not self.host() or path not in self.server.assets:return self.reply(code=404)
        self.reply(*self.server.assets[path])
    def do_POST(self):
        if hasattr(self.server,"sessions"):
            return self.server.sessions.post(self)
        h=self.headers
        if (not self.host() or h.get("Origin")!="http://"+h["Host"] or
            h.get("Content-Type")!="application/json" or "Transfer-Encoding" in h or
            len(h.get_all("Content-Length",[]))!=1 or
            not hmac.compare_digest(h.get("X-Maschwing","").encode(),self.server.key)):
            return self.reply(b"Open the original private link.",code=403)
        camera=getattr(self.server,"camera",None)
        drift=getattr(self.server,"drift",None)
        edit=self.path=="/tile-drift" and drift is not None
        if not edit and self.path not in ("/list","/file","/end") and not (self.path=="/screen" and camera):
            return self.reply(code=404)
        started=False
        try:
            n=int(h["Content-Length"])
            require(0<n<=16384)
            if edit:
                require(n<=320 and all(len(h.get_all(k,[]))==1 for k in ("Origin","Content-Type","X-Maschwing")))
                code,body=drift(self.rfile.read(n))
                return self.reply(body,"application/json" if code==200 else "text/plain",code)
            data=json.loads(self.rfile.read(n))
        except (ValueError,TypeError,KeyError,OSError,RecursionError):
            return self.reply(code=400)
        self.library_request(data,camera,drift is not None,
                             lambda:max(0,int(getattr(self.server,"until",0)-time.monotonic())))

    def send_payload(self,block,live):
        # Keep the unsent suffix and the five-second stall budget.
        # A blocking Windows sendall may outlive shutdown from another thread.
        if not isinstance(self.server,PanelServer):
            self.wfile.write(block)
            return True
        self.connection.settimeout(.025)
        view=memoryview(block)
        progress=time.monotonic()
        while view:
            if not live():return False
            try:n=self.connection.send(view)
            except socket.timeout:
                if time.monotonic()-progress>=5:return False
                continue
            if not n:return False
            view=view[n:]
            progress=time.monotonic()
        return True



    def verified(self,path,mode,live):
        """Opt-in /file framing: payload then 32-byte digest, or digest only."""
        import hashlib
        require(mode in ('verified-v1','deep-v1'))
        with self.server.library.read(path) as (stream,left):
            def stamp():
                s=os.fstat(stream.fileno())
                require(stat.S_ISREG(s.st_mode) and s.st_nlink==1)
                return s.st_dev,s.st_ino,s.st_size,s.st_mtime_ns,s.st_ctime_ns
            before=stamp()
            require(0<left==before[2]<=MAX)
            if not live():return self.reply(code=401)
            body=mode=='verified-v1'
            self.headers_for((left if body else 0)+32,'application/octet-stream')
            try:
                digest=hashlib.sha256()
                while left:
                    if not live():return
                    block=stream.read(min(left,65536))
                    if not block or not live():return
                    digest.update(block)
                    if body:
                        if not live():return
                        if not self.send_payload(block,live):return
                    left-=len(block)
                if before==stamp() and live():self.wfile.write(digest.digest())
            except (OSError,ValueError):return



    def library_request(self,data,camera,edit,remaining,live=lambda:True):
        started=False
        probe=live
        if (self.path=="/list" and isinstance(self.server,PanelServer)
                and type(data) is dict and 'scan' not in data):
            # Only a stateless listing can be retried transparently by the browser.
            # Let short scans finish. Once both lanes are occupied, give queued
            # requests a worker without interrupting the other browser's file.
            check_at=time.monotonic()+.125
            def probe():
                nonlocal check_at
                if not live():return False
                now=time.monotonic()
                if now>=check_at:
                    check_at=now+.025
                    if self.server.transfer.locked() and not self.server.jobs.empty():
                        raise ScanBusy
                return True
        watch=_scan_live.set(probe) if self.path=="/list" else None
        try:
            if not live():return self.reply(code=401)
            if self.path=="/list" and type(data) is dict and set(data)=={"scan","cancel"}:
                if not hasattr(self.server,"inventory"):
                    self.server.inventory=Inventory(self.server.library)
                result=self.server.inventory.page(data["scan"],data["cancel"])
                if not live():return self.reply(code=401)
                return self.reply(json.dumps(result).encode(),"application/json")
            if (self.path=='/file' and hasattr(self.server,'sessions') and
                    type(data) is dict and set(data)=={'path','q','mode'} and data['q']==''):
                return self.verified(data['path'],data['mode'],live)
            hints=(self.path=="/list" and hasattr(self.server,"sessions") and
                   type(data) is dict and set(data)=={"path","q","changes"} and
                   data["changes"]=="v1" and data["q"]=="" and bool(data["path"]))
            require(hints or (type(data) is dict and set(data)=={"path","q"}))
            if self.path=="/screen":
                require(data=={"path":[],"q":""})
                png=camera.frame()
                if not png:
                    return self.reply(b"No frame received. Check MCP Server on Maschine+ and retry.",code=503)
                return self.reply(png,"image/png")
            if self.path=="/end":
                self.server.done=True
                return self.reply(b"{}","application/json")
            if self.path=="/list":
                lib=self.server.library
                result=lib.listing(data["path"],"",True) if hints else lib.listing(data["path"],data["q"])
                result["mirror"]=camera is not None
                if edit:result["tileDrift"]=True
                result["remaining"]=remaining()
                if not live():return self.reply(code=401)
                return self.reply(json.dumps(result).encode(),"application/json")
            with self.server.library.read(data["path"]) as (stream,left):
                if not live():return self.reply(code=401)
                started=True
                self.headers_for(left,"audio/wav" if data["path"][-1].lower().endswith(".wav") else "application/octet-stream")
                while left and live():
                    block=stream.read(min(65536,left))
                    if not block or not live():break
                    left-=len(block)
                    if not self.send_payload(block,live):return
        except ScanBusy:
            return self.reply(b'{}',"application/json",429)
        except ScanEnded:
            return self.reply(code=401)
        except (ValueError,TypeError,KeyError,OSError,RecursionError):
            if not started:self.reply(b"Unavailable or outside allowed music folders.",code=400)
        finally:
            if watch is not None:_scan_live.reset(watch)

import socket,threading,queue

class Server(HTTPServer):
    def verify_request(self,request,client_address):
        return local(client_address[0])
    def handle_error(self,*args):pass

class PanelServer(Server):
    """Control + accept + two persistent handlers. At most two waiting requests."""
    def server_bind(self):
        self.lock=threading.Lock()
        self.scan=threading.Lock()
        self.transfer=threading.Lock()
        self.active=set()
        self.stopping=False
        self.jobs=queue.Queue(maxsize=4)
        self.workers=[]
        super().server_bind()

    def server_activate(self):
        super().server_activate()
        for i in range(2):
            worker=threading.Thread(target=self._work,name="panel-http-"+str(i))
            worker.start()
            self.workers.append(worker)

    def process_request(self,request,address):
        with self.lock:
            if not self.stopping and len(self.active)<4:
                self.active.add(request)
                self.jobs.put_nowait((request,address))
                return
        self.shutdown_request(request)

    def _work(self):
        while True:
            job=self.jobs.get()
            if job is None:return
            request,address=job
            try:
                with self.lock:run=not self.stopping
                if run:self.finish_request(request,address)
            except Exception:
                self.handle_error(request,address)
            finally:
                with self.lock:self.active.discard(request)
                self.shutdown_request(request)

    def interrupt(self):
        with self.lock:
            self.stopping=True
            for conn in self.active:
                with contextlib.suppress(OSError):conn.shutdown(socket.SHUT_RDWR)

    def server_close(self):
        if hasattr(self,'workers'):
            self.interrupt()
            for _ in self.workers:self.jobs.put(None)
            for worker in self.workers:worker.join()
            self.workers.clear()
        super().server_close()

"""Structural check for the two supported stereo export layouts. Never decodes tags."""
import struct


def master_frames(stream, size):
    """Return stereo frames. Caller binds size to the open regular file."""
    stream.seek(0)
    head = stream.read(44)
    if len(head) != 44 or head[:40] != struct.pack(
        '<4sI8sIHHIIHH4s', b'RIFF', size - 8, b'WAVEfmt ', 16,
        1, 2, 48000, 288000, 6, 24, b'data'
    ):
        raise ValueError('Expected stereo PCM24 at 48 kHz')
    audio = int.from_bytes(head[40:], 'little')
    tail = size - 44 - audio
    if not audio or audio % 6 or tail < 0:
        raise ValueError('Invalid audio length')
    if tail:
        stream.seek(44 + audio)
        tag = stream.read(8)
        length = int.from_bytes(tag[4:], 'little')
        if (len(tag) != 8 or tag[:4] != b'ID3 ' or not length
                or 8 + length + length % 2 != tail):
            raise ValueError('Unexpected WAV trailer')
    stream.seek(0)
    return audio // 6
