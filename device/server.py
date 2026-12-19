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
          "health.js":"text/javascript; charset=utf-8",
          "verify.js":"text/javascript; charset=utf-8",
          "kit.js":"text/javascript; charset=utf-8", "organizer.js":"text/javascript; charset=utf-8",
          "demo.js":"text/javascript; charset=utf-8", "library.js":"text/javascript; charset=utf-8",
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

class Library:
    def __init__(self, roots):
        self.roots = roots

    def inventory(self):
        """Yield one step per entry. At most one open directory between requests."""
        pending=[[label] for label in reversed(self.roots)]
        while pending:
            path=pending.pop()
            try:
                with self.directory(path) as fd, os.scandir(fd) as entries:
                    dev=os.fstat(fd).st_dev
                    for entry in entries:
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
    def read(self,path):
        require(type(path) is list and len(path)>=2 and music(path[-1]))
        with self.directory(path[:-1]) as fd:
            flags=os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK
            with os.fdopen(os.open(path[-1],flags,dir_fd=fd),"rb") as f:
                s=os.fstat(f.fileno())
                require(s.st_dev==os.fstat(fd).st_dev and stat.S_ISREG(s.st_mode) and 0<s.st_size<=MAX)
                yield f,s.st_size

    def listing(self,path,q):
        require(isinstance(path,list) and isinstance(q,str) and len(q)<=80)
        q=q.strip().casefold()
        rows=[]
        partial=False
        remaining=80000
        end=time.monotonic()+8
        class Limit(Exception):pass
        def add(p,d,n,modified=None):
            if not q or q in p[-1].casefold():
                if len(rows)>=(250 if q else 2500):raise Limit()
                rows.append({"path":p,"dir":d,"size":n,"modified":modified})
        def walk(p):
            nonlocal remaining,partial
            if len(p)>32:
                partial=True
                return
            with self.directory(p) as fd, os.scandir(fd) as items:
                dev=os.fstat(fd).st_dev
                for entry in items:
                    remaining-=1
                    if remaining<0 or time.monotonic()>end:raise Limit()
                    if not safe(entry.name):continue
                    try:
                        # Skip irrelevant music files before asking exFAT for their metadata.
                        if not entry.is_dir(follow_symlinks=False):
                            if q and q not in entry.name.casefold():continue
                            if not music(entry.name):continue
                        s=entry.stat(follow_symlinks=False)
                        if s.st_dev!=dev:continue
                        sub=p+[entry.name]
                        if stat.S_ISDIR(s.st_mode):
                            if len(sub)>32:
                                partial=True
                                continue
                            add(sub,True,0,int(s.st_mtime))
                            if q:walk(sub)
                        elif stat.S_ISREG(s.st_mode) and music(entry.name):
                            add(sub,False,s.st_size,int(s.st_mtime))
                    except OSError:partial=True
        try:
            if path:walk(path)
            else:
                for label in self.roots:
                    add([label],True,0)
                    if q:walk([label])
        except Limit:partial=True
        rows.sort(key=lambda r:(not r["dir"],r["path"][-1].casefold()))
        result={"rows":rows,"partial":partial,"upload":False}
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

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def setup(self):
        super().setup()
        self.connection.settimeout(5)
    def headers_for(self,n,kind,code=200):
        self.send_response(code)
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
        path="/index.html" if self.path=="/" else self.path
        if not self.host() or path not in self.server.assets:return self.reply(code=404)
        self.reply(*self.server.assets[path])
    def do_POST(self):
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
            if self.path=="/list" and type(data) is dict and set(data)=={"scan","cancel"}:
                if not hasattr(self.server,"inventory"):
                    self.server.inventory=Inventory(self.server.library)
                result=self.server.inventory.page(data["scan"],data["cancel"])
                return self.reply(json.dumps(result).encode(),"application/json")
            require(type(data) is dict and set(data)=={"path","q"})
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
                result=self.server.library.listing(data["path"],data["q"])
                result["mirror"]=camera is not None
                if drift is not None:result["tileDrift"]=True
                result["remaining"]=max(0,int(getattr(self.server,"until",0)-time.monotonic()))
                return self.reply(json.dumps(result).encode(),"application/json")
            with self.server.library.read(data["path"]) as (stream,left):
                started=True
                self.headers_for(left,"audio/wav" if data["path"][-1].lower().endswith(".wav") else "application/octet-stream")
                while left:
                    block=stream.read(min(65536,left))
                    if not block:break
                    left-=len(block)
                    self.wfile.write(block)
        except (ValueError,TypeError,KeyError,OSError,RecursionError):
            if not started:self.reply(b"Unavailable or outside allowed music folders.",code=400)

class Server(HTTPServer):
    def verify_request(self,request,client_address):
        return local(client_address[0])
    def handle_error(self,*args):pass

def start():
    base=Path(__file__).parent
    cfg=json.loads((base/"session.json").read_text())
    key=(Path(os.environ["CREDENTIALS_DIRECTORY"])/"key").read_bytes()
    require(os.getuid()!=0 and local(cfg["ip"]) and len(key)>=32)
    require(not Path("/dev/mmcblk0").exists() and not Path("/dev/mmcblk1").exists())
    roots=cfg["roots"]
    for path in roots.values():
        require(os.statvfs(path).f_flag & os.ST_RDONLY)
        with os.scandir(path):pass
    with Server((cfg["ip"],PORT),Handler) as srv:
        srv.camera=None
        if cfg.get("tileDrift") is True:
            import runpy
            srv.drift=runpy.run_path(str(base/"drift_link.py"))["connect"](key)
            require(srv.drift(b'{}')[0]==200)
        if cfg.get("mirror") is True:
            import importlib.util
            spec=importlib.util.spec_from_file_location("capture",base/"capture.py")
            module=importlib.util.module_from_spec(spec)
            spec.loader.exec_module(module)
            srv.camera=module.Capture()
        srv.key=key
        srv.hosts={host+":"+str(PORT) for host in cfg["hosts"]}
        srv.assets={"/"+p:((base/p).read_bytes(),kind) for p,kind in ASSETS.items()}
        srv.library=Library(roots)
        srv.done=False
        srv.timeout=1
        srv.until=time.monotonic()+1800
        try:
            while not srv.done and time.monotonic()<srv.until:
                srv.handle_request()
                if hasattr(srv,"inventory"):srv.inventory.expire()
        finally:
            if hasattr(srv,"inventory"):srv.inventory.close()
            if srv.camera:srv.camera.close()
            if hasattr(srv,'drift'):srv.drift.close()

if __name__=="__main__":
    start()
