"""Maschwing. Windows browser for one verified Maschine+ on NativeOS 2.4.0. No installer or persistent device service."""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import re
import shlex
import subprocess
import sys
import tempfile

# The remote process accepts fixed actions and current listing indices only.
COMMON = r'''
import hashlib, json, os, stat, sys
MAX = 64 * 1024 * 1024
EXT = (".wav",".aif",".aiff",".flac",".mp3",".ogg",".mid",".midi",".mxprj",".mxgrp",".mxsnd",".mxfx",".mxinst",".mxpreset",".mxkit",".mxpat",".mxscene",".mxmod",".nki",".nksf",".nksfx",".nksn",".nksr",".nksd",".nksm",".nrkt",".ens",".fxp",".fxb",".vstpreset",".mfxp",".mprj",".mgrp",".msnd")
def allowed(name, size):
    return 0 < size <= MAX and name.lower().endswith(EXT)

def snapshot(s):
    return (s.st_dev, s.st_ino, s.st_size, s.st_mtime_ns, s.st_ctime_ns)

def valid(name):
    return isinstance(name,str) and name not in ("",".","..") and not any(
        ord(c)<32 or c in "/\\" or 0xd800<=ord(c)<=0xdfff for c in name)
'''
exec(COMMON)
PROBE = COMMON + r'''
import select
SD = "/run/media/mmcblk0p1"
def require(test, msg):
    if not test:
        raise ValueError(msg)

def mount():
    with open("/proc/self/mountinfo","rb") as stream:
        rows = [line.split() for line in stream if line.split()[4]==SD.encode()]
    require(len(rows)==1,"Card unavailable. Close USB Storage mode and check the card.")
    row=rows[0]
    fs,device=row[row.index(b"-")+1:][:2]
    require((fs,device)==(b"exfat",b"/dev/mmcblk0p1") and row[3]==b"/","Unexpected card mount.")
    return row[0],row[2]

def emit(obj):
    sys.stdout.buffer.write(json.dumps(obj,ensure_ascii=True,separators=(",",":")).encode()+b"\n")
    sys.stdout.buffer.flush()

def sendfile(folder,name,tag,identity):
    with os.fdopen(os.open(name,FLAGS,dir_fd=folder),"rb") as f:
        st=os.fstat(f.fileno())
        require(stat.S_ISREG(st.st_mode) and snapshot(st)==tag and allowed(name,st.st_size),"File changed or unsupported.")
        h=hashlib.sha256()
        emit({"type":"data","size":st.st_size})
        left=st.st_size
        while left:
            piece=f.read(min(left,131072))
            if not piece:
                raise OSError("Short read")
            h.update(piece)
            sys.stdout.buffer.write(piece)
            left-=len(piece)
        require(snapshot(os.fstat(f.fileno()))==tag and mount()==identity,"File or card changed.")
        require(snapshot(os.stat(name,dir_fd=folder,follow_symlinks=False))==tag,"File replaced.")
        emit({"type":"end","sha256":h.hexdigest()})

import re, subprocess, time
TERMS = ("easter egg","easteregg","konami","cheatcode","cheat code","secret combo","hidden game",
         "page_snake","snakepage","gameshelper","pongpage","tetris","fireplace","swarm","screensaver","insertcredits","mdnshostname")
def announced():
    try:
        q=subprocess.run(["/usr/bin/busctl","--system","call","org.freedesktop.Avahi","/",
                          "org.freedesktop.Avahi.Server","GetHostNameFqdn"],
                          capture_output=True,stdin=subprocess.DEVNULL,timeout=3)
        m=re.fullmatch(r's "([a-zA-Z0-9.-]{1,160}\.local\.?)"',q.stdout.decode().strip())
        return m.group(1) if m else None
    except (OSError,UnicodeError,subprocess.TimeoutExpired):
        return None

def metadata(root):
    v=os.fstatvfs(root)
    return {"type":"unit","announced":announced(),"free":v.f_bavail*v.f_frsize,"total":v.f_blocks*v.f_frsize}

def survey(root,device,identity):
    # Limit scope to vendor documentation and previously exported Built-in scripts.
    # No arbitrary strings, scripts, file bodies, project names or paths leave the device.
    hits=[]
    stats={"type":"survey","files":0,"unreadable":0,"skipped":0,"entries":0,"limited":False,
           "versions":[],"builtIn":False,"hits":hits,"bytes":0,"lua":0}
    end=time.monotonic()+18
    class Limit(Exception):pass
    def scan(fd,label,depth,dev,export):
        if depth>14:
            stats["skipped"]+=1
            return
        with os.scandir(fd) as items:
            for item in items:
                stats["entries"]+=1
                if stats["entries"]>16000 or stats["bytes"]>=24000000 or time.monotonic()>end:
                    raise Limit()
                name=item.name
                if not valid(name) or name.startswith("."):continue
                try:
                    s=os.stat(name,dir_fd=fd,follow_symlinks=False)
                    if s.st_dev!=dev:continue
                    if stat.S_ISDIR(s.st_mode):
                        if export and depth==0:
                            if not re.fullmatch(r'\d+(\.\d+){1,3}',name):continue
                            stats["versions"].append(name)
                        if export and depth==1 and name.lower()!="scripts":continue
                        child=os.open(name,FLAGS|os.O_DIRECTORY,dir_fd=fd)
                        try:
                            scan(child,label+"/"+name,depth+1,dev,export)
                        finally:os.close(child)
                    elif stat.S_ISREG(s.st_mode) and name.lower().endswith((".lua",) if export else (".md",".txt")):
                        if s.st_size>524288:
                            stats["skipped"]+=1
                            continue
                        with os.fdopen(os.open(name,FLAGS,dir_fd=fd),"rb") as f:
                            if os.fstat(f.fileno()).st_dev!=dev:continue
                            raw=f.read(524288)
                        stats["files"]+=1
                        stats["bytes"]+=len(raw)
                        stats["lua"]+=int(export)
                        blob=raw.lower()
                        for word in TERMS:
                            pos=blob.find(word.encode("ascii"))
                            if pos<0:continue
                            if len(hits)>=180:
                                stats["limited"]=True
                                break
                            hits.append([word,label+"/"+name,1+blob.count(b"\n",0,pos)])
                except OSError:stats["unreadable"]+=1
    for folder in ("ni-maschine-plus-lab","ni-login-banner","ni-system","ni-system-tools"):
        try:
            fd=os.open("/usr/share/doc/"+folder,FLAGS|os.O_DIRECTORY)
            try:scan(fd,folder,0,os.fstat(fd).st_dev,False)
            finally:os.close(fd)
        except OSError:stats["unreadable"]+=1
        except Limit:stats["limited"]=True;break
    opened=[]
    try:
        fd=root
        for d in ("Native Instruments","Maschine Resources","Built-in"):
            fd=os.open(d,FLAGS|os.O_DIRECTORY,dir_fd=fd)
            opened.append(fd)
            require(os.fstat(fd).st_dev==device,"Unexpected mount.")
        stats["builtIn"]=True
        scan(fd,"Built-in",0,device,True)
    except FileNotFoundError:pass
    except Limit:stats["limited"]=True
    except OSError:stats["unreadable"]+=1
    finally:
        for fd in reversed(opened):os.close(fd)
    require(mount()==identity,"Card changed while scanning.")
    return stats


import atexit, base64, http.client
ALLOW_TRANSPORT=False
LIMIT=3*1024*1024

def result(response,ident):
    stream=response.getheader("Content-Type","").lower().startswith("text/event-stream")
    def unpack(payload):
        obj=json.loads(payload)
        require(obj.get("jsonrpc")=="2.0","Protocol error")
        if obj.get("id")!=ident:return None
        require("error" not in obj and isinstance(obj.get("result"),dict),"MCP error")
        return obj["result"]
    if not stream:
        data=response.read(LIMIT+1)
        require(len(data)<=LIMIT,"Too large")
        value=unpack(data)
        require(value is not None,"Unexpected ID")
        return value
    left=LIMIT
    end=time.monotonic()+5
    lines=[]
    while left>0 and time.monotonic()<end:
        raw=response.readline(left+1)
        left-=len(raw)
        require(left>=0,"Too large")
        line=raw.rstrip(b"\r\n")
        if line.startswith(b"data:"):
            lines.append(line[5:].lstrip())
        elif not line and lines:
            value=unpack(b"\n".join(lines))
            if value is not None:return value
            lines=[]
        if not raw:break
    raise ValueError("Incomplete event")

class Monitor:
    def __init__(self):
        self.session=None
        self.ready=False
        self.count=0
        self.version="2025-03-26"
    def headers(self):
        h={"Content-Type":"application/json","Accept":"application/json, text/event-stream"}
        if self.session:h["Mcp-Session-Id"]=self.session
        if self.ready:h["MCP-Protocol-Version"]=self.version
        return h
    def close(self):
        if self.session:
            conn=http.client.HTTPConnection("127.0.0.1",3009,timeout=1)
            try:
                conn.request("DELETE","/mcp",headers=self.headers())
                conn.getresponse().close()
            except Exception:pass
            finally:conn.close()
        self.session=None
        self.ready=False
    def rpc(self,method,params=None):
        req={"jsonrpc":"2.0","method":method}
        if params is not None:
            self.count+=1
            req.update(id=self.count,params=params)
        conn=http.client.HTTPConnection("127.0.0.1",3009,timeout=4)
        try:
            conn.request("POST","/mcp",json.dumps(req),self.headers())
            with conn.getresponse() as resp:
                require(200<=resp.status<300,"Unavailable")
                if method=="initialize":
                    sid=resp.getheader("Mcp-Session-Id")
                    require(not sid or re.fullmatch(r"[!-~]{1,256}",sid),"Invalid session")
                    self.session=sid
                if params is not None:return result(resp,self.count)
        finally:conn.close()
    def call(self,name):
        if not self.ready:
            hello=self.rpc("initialize",{"protocolVersion":"2025-03-26","capabilities":{},
                                        "clientInfo":{"name":"maschwing","version":"0.1.0"}})
            version=hello["protocolVersion"]
            require(re.fullmatch(r"\d{4}-\d{2}-\d{2}",version),"Invalid version")
            self.version=version
            self.ready=True
            self.rpc("notifications/initialized")
        reply=self.rpc("tools/call",{"name":name,"arguments":{}})
        require(not reply.get("isError"),"Command failed")
        return reply.get("content",[])
    def handle(self,action):
        out={"type":"monitor"}
        if action!=b"screen":
            if not ALLOW_TRANSPORT or action not in (b"play",b"stop"):
                return dict(out,error="Transport disabled.")
            try:
                self.call({b"play":"start_transport",b"stop":"stop_transport"}[action])
                return dict(out,ack=True)
            except Exception:
                self.close()
                return dict(out,error="Transport unconfirmed. Check the device before trying again.")
        try:
            image=next(i for i in self.call("get_hardware_screenshot") if i.get("type")=="image")
            data=image["data"]
            raw=base64.b64decode(data,validate=True)
            require(image.get("mimeType","image/png")=="image/png" and
                    raw[:24]==b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x03\xc0\x00\x00\x01\x10","Unexpected image")
            out["image"]=data
        except Exception:
            self.close()
            return dict(out,error="No 960 x 272 PNG received. Check MCP Server on Maschine+ and refresh.")
        try:
            info=self.call("get_transport")
            out["status"]=next(i["text"][:500] for i in info if i.get("type")=="text")
        except Exception:
            out["status"]="Transport status unavailable."
        return out

monitor=Monitor()
atexit.register(monitor.close)

def serve():
    with open("/AGENTS.md","rb") as g:
        require(b"watchdog" in g.read(65536).lower(),"Review device instructions first.")
    with open("/etc/os-release","rb") as f:
        info=f.read(16384).replace(b'"',b'').splitlines()
        require(b"ID=nativeos-mas" in info and b"VERSION_ID=2.4.0" in info,"Expected NativeOS 2.4.0 release.")
    identity=mount()
    root=os.open(SD,FLAGS|os.O_DIRECTORY)
    device=os.fstat(root).st_dev
    require(("%d:%d"%(os.major(device),os.minor(device))).encode()==identity[1],"Unexpected device.")
    emit(metadata(root))
    stack=[("",root)]
    while True:
        require(mount()==identity,"Card changed. Reconnect.")
        folder=stack[-1][1]
        rows=[]
        # Reopen "." so a refresh always starts at the beginning.
        scan=os.open(".",FLAGS|os.O_DIRECTORY,dir_fd=folder)
        try:
            with os.scandir(scan) as entries:
                for item in entries:
                    name=item.name
                    if name.startswith(".") or not valid(name):
                        continue
                    s=os.stat(name,dir_fd=folder,follow_symlinks=False)
                    isdir=stat.S_ISDIR(s.st_mode)
                    if s.st_dev!=device or not (isdir or stat.S_ISREG(s.st_mode)):
                        continue
                    rows.append((name,isdir,s.st_size,snapshot(s)))
                    require(len(rows)<=5000,"More than 5000 entries. Choose a smaller folder in a future build.")
        finally:
            os.close(scan)
        rows.sort(key=lambda row:(not row[1],row[0].casefold()))
        emit({"type":"list","path":[n for n,d in stack[1:]],"rows":[r[:3] for r in rows]})
        while True:
            if not select.select([sys.stdin],[],[],600)[0]:
                return
            action=sys.stdin.buffer.readline(32).strip()
            if action in (b"",b"quit"):
                return
            require(mount()==identity,"Card changed. Reconnect.")
            if action not in (b"screen",b"play",b"stop"):break
            emit(monitor.handle(action))
        if action==b"survey":
            emit(survey(root,device,identity))
            continue
        if action==b"up":
            if len(stack)>1:
                os.close(stack.pop()[1])
            continue
        if action==b"refresh":
            continue
        require(action.isdigit() and int(action)<len(rows),"Invalid selection.")
        name,isdir,size,tag=rows[int(action)]
        if isdir:
            require(len(stack)<40,"Folder depth limit.")
            sub=os.open(name,FLAGS|os.O_DIRECTORY,dir_fd=folder)
            require(snapshot(os.fstat(sub))==tag,"Folder changed. Refresh.")
            stack.append((name,sub))
        else:
            sendfile(folder,name,tag,identity)
            continue
try:
    FLAGS=os.O_RDONLY|os.O_NOFOLLOW|os.O_NOATIME|os.O_NONBLOCK
    serve()
except Exception as exc:
    emit({"type":"error","message":str(exc)[:180]})
    sys.exit(1)
'''

def frame(stream):
    raw=stream.readline(10_000_001)
    if not raw.endswith(b"\n") or len(raw)>10_000_000:
        raise ValueError("Connection closed or invalid response. Reopen the browser.")
    obj=json.loads(raw)
    if not isinstance(obj,dict):
        raise ValueError("Invalid reply.")
    if obj.get("type")=="error":
        raise ValueError(str(obj.get("message","Device error"))[:180])
    return obj

def listing(stream):
    obj=frame(stream)
    rows,path=obj.get("rows"),obj.get("path")
    if (obj.get("type")!="list" or not isinstance(rows,list) or len(rows)>5000 or
        not isinstance(path,list) or len(path)>40 or not all(valid(n) for n in path)):
        raise ValueError("Invalid folder response.")
    for name,folder,size in rows:
        if not valid(name) or type(folder) is not bool or type(size) is not int or size<0:
            raise ValueError("Invalid item.")
    return path,rows

def windows_name(name):
    if (not valid(name) or re.search(r'[<>:"|?*\x7f\u202a-\u202e\u2066-\u2069]',name)
        or name.endswith((" ",".")) or len(name)>150 or
        re.fullmatch(r"(?i)(CON|PRN|AUX|NUL|COM[0-9���]|LPT[0-9���])",name.split(".")[0].rstrip())
        or getattr(os.path,"isreserved",lambda _:False)(name)):
        raise ValueError("This filename cannot be saved safely on Windows.")
    return name

def receive(stream, name, expected, root, progress, finish, unit="M01"):
    name=windows_name(name)
    header=frame(stream)
    if (header.get("type")!="data" or header.get("size")!=expected or not allowed(name,expected)):
        raise ValueError("Unexpected file type or size.")
    root.mkdir(parents=True,exist_ok=True)
    dest=Path(tempfile.mkdtemp(prefix=unit+"-",dir=root))
    partial=dest/".incoming"
    h=hashlib.sha256()
    try:
        with partial.open("xb") as out:
            left=expected
            while left:
                data=stream.read(min(left,131072))
                if not data:
                    raise ValueError("Transfer interrupted.")
                h.update(data)
                out.write(data)
                left-=len(data)
                progress(expected-left)
            out.flush()
            os.fsync(out.fileno())
        receipt=frame(stream)
        if receipt!={"type":"end","sha256":h.hexdigest()}:
            raise ValueError("Device checksum failed.")
        finish()
        with partial.open("rb") as f:
            disk=hashlib.sha256()
            for chunk in iter(lambda:f.read(131072),b""):
                disk.update(chunk)
        if disk.digest()!=h.digest():
            raise ValueError("PC checksum failed.")
        final=dest/name
        if final.exists():
            raise FileExistsError(name)
        partial.rename(final)
        return final,h.hexdigest()
    except BaseException:
        partial.unlink(missing_ok=True)
        try:
            dest.rmdir()
        except OSError:
            pass
        raise



import datetime
import ipaddress
import secrets
import time
import webbrowser
import http.server
import socket
from urllib.parse import urlsplit

def target(value):
    value=value.lower().strip()
    if re.fullmatch(r'maschine-plus(?:-[1-9][0-9]{0,3})?\.local',value):
        return value
    ip=ipaddress.IPv4Address(value)
    if not any(ip in ipaddress.IPv4Network(net) for net in ("192.168.0.0/16","172.16.0.0/12","10.0.0.0/8")):
        raise ValueError("Expected a private LAN address.")
    return str(ip)

def probe_source(transport):
    return PROBE.replace("ALLOW_TRANSPORT=False","ALLOW_TRANSPORT=True",1) if transport else PROBE

def ssh_command(host,unit,transport=False):
    exe = Path(os.environ.get("SystemRoot", r"C:\Windows")) / "System32/OpenSSH/ssh.exe"
    if unit not in (1,2,3,4):raise ValueError("Unknown unit")
    # The label controls the expected host key even if the mDNS name changes.
    alias="maschine-plus.local" if unit==1 else "maschine-plus-lab-"+str(unit)
    options=("StrictHostKeyChecking=yes","UpdateHostKeys=no","ClearAllForwardings=yes",
             "ForwardAgent=no","ForwardX11=no","PermitLocalCommand=no","ControlMaster=no",
             "ControlPath=none","PubkeyAuthentication=no","ConnectTimeout=10",
             "PreferredAuthentications=password,keyboard-interactive","NumberOfPasswordPrompts=1",
             "ServerAliveInterval=10","ServerAliveCountMax=2","HostKeyAlias="+alias)
    return [str(exe),"-F","none","-T",*["-o"+opt for opt in options],
            "root@"+target(host),"python3 -I -B -S -u -c "+shlex.quote(probe_source(transport))]

def record(unit,meta,scan,folder):
    # Only bounded vendor file references and counts are retained on the PC.
    keys=("files","entries","skipped","unreadable","limited","versions","builtIn","hits","bytes","lua")
    data={k:scan[k] for k in keys}
    data.update(label=unit,mdns=meta.get("announced"),utc=datetime.datetime.now(datetime.timezone.utc).isoformat())
    folder.mkdir(exist_ok=True,parents=True)
    dest=Path(tempfile.mkdtemp(prefix=unit+"-",dir=folder))/"survey.json"
    dest.write_text(json.dumps(data,indent=2,ensure_ascii=True),encoding="utf8")
    return str(dest)

class Session:
    def __init__(self,proc,unit,transport=False):
        self.transport=transport
        self.proc=proc
        self.unit=unit
        self.meta=frame(proc.stdout)
        if self.meta.get("type")!="unit":raise ValueError("Expected hardware identity.")
        self.survey=None
        self.problem=None
        self.read()
    def read(self):
        self.path,self.rows=listing(self.proc.stdout)
        self.revision=secrets.token_hex(10)
    def state(self):
        return {"transport":self.transport,"unit":self.unit,"meta":self.meta,"path":self.path,
                "rows":[[n,d,s,allowed(n,s) and not d] for n,d,s in self.rows],
                "revision":self.revision,"survey":self.survey,"problem":self.problem}
    def send(self,cmd):
        self.proc.stdin.write((cmd+"\n").encode("ascii"))
        self.proc.stdin.flush()
    def request(self,msg):
        op=msg.get("op")
        if op=="state":return self.state()
        if self.problem:raise ValueError(self.problem)
        if msg.get("revision")!=self.revision:raise ValueError("The folder changed in another tab. Refresh the page.")
        row=msg.get("row")
        if op in ("open","download","preview"):
            if type(row)!=int or not 0<=row<len(self.rows):raise ValueError("Invalid row.")
            name,d,size=self.rows[row]
            if (op=="open")!=d:raise ValueError("Wrong item type.")
            if not d:
                windows_name(name)
                if not allowed(name,size):raise ValueError("Unsupported type or size.")
                if op=="preview" and not name.lower().endswith(".wav"):raise ValueError("Choose a WAV.")
            cmd=str(row)
        elif op=="screen" or (self.transport and op in ("play","stop")):cmd=op
        elif op in ("refresh","up","survey"):cmd=op
        else:raise ValueError("Unknown action.")
        try:
            self.send(cmd)
            if op in ("screen","play","stop"):
                value=frame(self.proc.stdout)
                if value.get("type")!="monitor":raise ValueError("Unexpected display response.")
                return value
            if op=="survey":
                data=frame(self.proc.stdout)
                if data.get("type")!="survey":raise ValueError("Unexpected scan result.")
                self.read()
                self.survey=data
                data["saved"]=record(self.unit,self.meta,data,Path.home()/"Downloads"/"Maschwing"/"Surveys")
                print("Survey saved:",data["saved"],flush=True)
            elif op=="download":
                root=Path.home()/"Downloads"/("Maschine-"+self.unit)
                f,digest=receive(self.proc.stdout,name,size,root,lambda n:None,self.read,self.unit)
                print("Verified download:",digest,flush=True)
                return dict(self.state(),saved=str(f),sha256=digest)
            elif op=="preview":
                h=frame(self.proc.stdout)
                if h!={"type":"data","size":size}:raise ValueError("Unexpected WAV size.")
                raw=self.proc.stdout.read(size)
                if len(raw)!=size or frame(self.proc.stdout)!={"type":"end","sha256":hashlib.sha256(raw).hexdigest()}:
                    raise ValueError("Preview failed verification.")
                self.read()
                if raw[:4] not in (b"RIFF",b"RF64") or raw[8:12]!=b"WAVE":
                    return dict(self.state(),warning="This file has no supported WAV header.")
                return raw
            else:self.read()
            return self.state()
        except Exception as e:
            self.problem="Session stopped. Relaunch from PowerShell. "+str(e)[:180]
            raise ValueError(self.problem) from e

def authorized(headers,origin,token):
    return (headers.get("Host")==origin.split("//")[1] and headers.get("Origin")==origin and
            headers.get("Content-Type")=="application/json" and
            secrets.compare_digest(headers.get("X-Hub","").encode(),token.encode()) and
            "Transfer-Encoding" not in headers)

class Web(http.server.BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def setup(self):
        super().setup()
        self.connection.settimeout(8)
    def reply(self,code,body=b"",kind="text/plain"):
        self.send_response(code)
        self.send_header("Cache-Control","no-store")
        self.send_header("Referrer-Policy","no-referrer")
        self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("Content-Security-Policy","default-src 'none'; frame-ancestors 'none'; connect-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; media-src blob:; img-src data:; base-uri 'none'; form-action 'none'")
        self.send_header("Content-Type",kind)
        self.send_header("Content-Length",str(len(body)))
        self.end_headers()
        self.wfile.write(body)
    def do_GET(self):
        if self.path!="/" or self.headers.get("Host")!=self.server.origin.split("//")[1]:
            return self.reply(404)
        self.reply(200,HTML.encode(),"text/html; charset=utf-8")
    def do_POST(self):
        srv=self.server
        if self.path!="/api" or not authorized(self.headers,srv.origin,srv.token):
            return self.reply(403)
        try:
            length=int(self.headers.get("Content-Length","-1"))
            if not 0<length<=384:return self.reply(400)
            msg=json.loads(self.rfile.read(length))
            if not isinstance(msg,dict):return self.reply(400)
            if msg.get("op")=="close":
                srv.done=True
                return self.reply(200,b"{}","application/json")
            result=srv.link.request(msg)
            if isinstance(result,bytes):
                self.send_response(200)
                self.send_header("Content-Type","audio/wav")
                self.send_header("Cache-Control","no-store")
                self.send_header("X-Content-Type-Options","nosniff")
                self.send_header("Content-Length",str(len(result)))
                self.end_headers()
                self.wfile.write(result)
                return
            self.reply(200,json.dumps(result,ensure_ascii=True).encode(),"application/json")
        except (ValueError,OSError,TypeError) as e:
            self.reply(400,json.dumps({"error":str(e)[:240]}).encode(),"application/json")

def run(args):
    name=f"M{args.unit:02}"
    host=args.host or "maschine-plus.local"
    if args.unit!=1 and not args.host:sys.exit("Specify the verified unit's --host. Check its physical host key first.")
    if args.preview:
        print(probe_source(args.transport))
        return
    if os.name!="nt":sys.exit("Run on the Windows studio PC.")
    print("Experimental community software. Use at your own risk. Save and back up first. See SAFETY.md.",flush=True)
    print(f"{name}  |  {host}   Keep USB Storage mode off. Enter your password at the SSH prompt only.",flush=True)
    with subprocess.Popen(ssh_command(host,args.unit,args.transport),stdin=subprocess.PIPE,stdout=subprocess.PIPE) as proc:
        try:
            link=Session(proc,name,args.transport)
            if args.survey:
                link.request({"op":"survey","revision":link.revision})
                return
            with http.server.HTTPServer(("127.0.0.1",0),Web) as srv:
                srv.link=link
                srv.origin="http://127.0.0.1:"+str(srv.server_port)
                srv.token=secrets.token_urlsafe(32)
                srv.done=False
                srv.timeout=.6
                url=srv.origin+"/#"+srv.token
                print("Use Disconnect to finish. Keep this local URL private.\n"+url,flush=True)
                webbrowser.open(url)
                while not srv.done and proc.poll() is None:
                    srv.handle_request()
        finally:
            if proc.poll() is None:
                try:
                    proc.stdin.write(b"quit\n")
                    proc.stdin.flush()
                    proc.wait(timeout=3)
                except (OSError,subprocess.TimeoutExpired):
                    proc.kill()


HTML=r'''<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Maschwing / Maschine+</title>
<style>
*{box-sizing:border-box}body{font:15px "Segoe UI",system-ui,sans-serif;background:#101316;color:#f7f4eb;margin:0}main{max-width:1110px;margin:auto;padding:27px 32px 72px}header,.bar,.brand,.row,nav{display:flex;align-items:center;gap:12px}header{justify-content:space-between;padding-bottom:20px;border-bottom:1px solid #34383e}.brand{font-size:17px;font-weight:650}.mark{width:24px;height:24px;transform:skew(-12deg);background:repeating-linear-gradient(90deg,#ff9355 0 4px,transparent 4px 7px)}
button,input{font:inherit;border:1px solid #42474b;background:#252a30;color:#f1f2f3;border-radius:6px;padding:9px 14px}button{cursor:pointer;font-weight:600;font-size:14px}button:hover{border-color:#f6a36e;color:#ffbd90}button:disabled{opacity:.5;cursor:default}.accent{color:#ffae76}h1{font-size:clamp(30px,4.8vw,49px);letter-spacing:-1.5px;margin:24px 0 3px}p{margin:4px 0 10px;line-height:1.5;color:#bac3c8}small,#count{color:#adb8be;font-size:13px}nav{gap:24px;border-bottom:1px solid #333a40;margin:18px 0 18px}nav button{font-size:16px;border:none;border-radius:0;background:none;padding:10px 0 12px;color:#aeb8bc;border-bottom:3px solid transparent}nav .on{border-color:#ff9558;color:#fff}
.bar{flex-wrap:wrap}input{min-width:90px;flex:1}#where{font-size:16px;overflow-wrap:anywhere;font-weight:600;color:#e7e7e7;margin-top:16px}.table{margin-top:12px;border-radius:9px;overflow:hidden;border:1px solid #30373e}.row{background:#1a2025;min-height:54px;border-bottom:1px solid #31383e;padding:9px 16px}.row:hover{background:#20272d}.name{flex:1;overflow-wrap:anywhere;min-width:0;font-size:15px}.link{border:0;background:transparent;padding:5px 0;text-align:left;color:#ffbe92}.size{width:110px;text-align:right}.mini{background:#2e363d;padding:6px 11px;font-size:13px}.spacer{flex:1}#note{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.45;font-size:14px;color:#84dbc2;min-height:22px}#summary{white-space:pre-line;overflow-wrap:anywhere}audio{display:block;width:100%;max-width:480px;height:36px}#player{margin:14px 0}#player span{display:block;font-size:13px;color:#9ed9cc;margin-bottom:8px}#read{color:#95d5c5;border:1px solid #325849;border-radius:4px;padding:5px 8px;font-weight:600;letter-spacing:1px;font-size:11px}#go{background:#ff9a5e;color:#161a1c;border:0}.muted{font-size:14px;color:#acb6c0}.path{color:#cfdae3;font-family:Consolas,monospace;font-size:13px;overflow-wrap:anywhere;flex:1}
@media(max-width:660px){main{padding:16px 12px}.row{gap:7px;flex-wrap:wrap;padding:10px}.name{flex-basis:70%}.size{width:75px}button{padding:8px 10px}.brand{font-size:15px}#read{display:none}#count{display:none}.path{flex-basis:95%}}
#displays{width:100%;max-width:960px;margin:18px auto;background:#020406;border:1px solid #454950;border-radius:8px;aspect-ratio:960/272}#screen{display:block;width:100%;height:auto}#screen[hidden]{display:none}#poll{min-width:0;accent-color:#ff9355}#status{white-space:pre-wrap;overflow-wrap:anywhere;color:#a8dfd0}nav{flex-wrap:wrap;gap:16px}label{cursor:pointer}
</style>
<main>
<header><div class="brand"><i class="mark"></i>Maschwing <span class="accent" id="unit"></span></div><div class="bar"><span id="read">READ ONLY</span><button id="close">Disconnect</button></div></header>
<h1 id="title">SD card</h1>
<p id="meta">Waiting for the signed-in Windows session…</p>
<nav><button id="files" class="on">SD card</button><button id="live">Live View</button><button id="discover">NI discoveries</button></nav>
<div id="note" role="status"></div>
<section id="card">
<div class="bar"><button id="back">↑ Up</button><button id="refresh">Refresh</button><input id="filter" type="search" placeholder="Filter this folder" aria-label="Filter this folder"><span id="count"></span></div>
<div id="player" hidden><span id="playing"></span><audio id="audio" controls></audio></div>
<p id="where"></p><small>Preview WAV files or save a verified copy on this PC. Limit 64 MiB per file. Project samples are separate.</small>
<div class="table" id="rows"></div>
</section>
<section id="monitor" hidden>
<p>Both Maschine+ displays in one snapshot. Enable MCP Server only on a trusted network. It has no password. Turn it off when finished.</p>
<div class="bar"><button id="capture">Refresh screens</button><label><input id="poll" type="checkbox"> Every 5 seconds for 2 minutes</label><span class="spacer"></span><small id="stamp"></small></div>
<div id="displays"><img id="screen" hidden alt="Left and right Maschine+ displays" width="960" height="272"></div>
<div id="controls" hidden><div class="bar"><button id="play">Play</button><button id="stop">Stop</button><small>Controls playback on the hardware. Disconnect leaves playback as is.</small></div></div>
<pre id="status"></pre>
</section>
<section id="inspect" hidden>
<h2>Look inside NI’s examples</h2>
<p>Search the system documentation and any previously exported Built-in Lua scripts for game, animation, credits and network references. Only filenames, line numbers and matching keywords go into the report. No project or sample contents are searched.</p>
<div class="bar"><button id="go">Run read-only scan</button><small>Use while playback is stopped.</small></div>
<p id="summary"></p><div id="findings"></div>
</section>
</main>
<script>
'use strict';
const el=id=>document.getElementById(id), token=location.hash.slice(1);
let data=null,busy=false,ended=false,audioUrl;
function text(id,s){el(id).textContent=s}
function create(tag,cls,value){const node=document.createElement(tag);node.className=cls;node.textContent=value;return node}
function btn(title,op,index,cls='mini'){const b=create('button',cls,title);b.onclick=()=>act(op,index);return b}
function stopAudio(){const a=el('audio');a.pause();a.removeAttribute('src');if(audioUrl)URL.revokeObjectURL(audioUrl);audioUrl=null;el('player').hidden=true}
function size(n){return n>1048575?(n/1048576).toFixed(1)+' MiB':Math.ceil(n/1024)+' KiB'}
function list(){
 if(!data)return;
 const q=el('filter').value.toLowerCase(),out=el('rows'),frag=document.createDocumentFragment();
 out.replaceChildren();let count=0;
 data.rows.forEach(([name,dir,n,ok],i)=>{
  if(!name.toLowerCase().includes(q))return;count++;
  const row=create('div','row','');
  row.append(dir?btn('▸  '+name,'open',i,'name link'):create('span','name',name),create('small','size',dir?'Folder':size(n)));
  if(ok&&/\.wav$/i.test(name))row.append(btn('▶ Preview','preview',i));
  if(ok)row.append(btn('Download','download',i));
  frag.append(row)
 });
 if(!count)frag.append(create('div','row muted',q?'No matching items.':'This folder is empty.'));
 out.append(frag);text('count',count+' items')
}
function paint(){
 const m=data.meta;
 el('controls').hidden=!data.transport;
 text('read',data.transport?'SD READ ONLY · TRANSPORT ON':'READ ONLY');
 text('unit',data.unit);text('meta',(m.announced||'mDNS name unavailable')+'   ·   '+(m.free/1073741824).toFixed(1)+' GiB free of '+(m.total/1073741824).toFixed(1)+' GiB   ·   exFAT');
 text('where',['SD'].concat(data.path).join('   /   '));list();
 const s=data.survey;if(!s)return;
 const summary=[s.files+' files checked, including '+s.lua+' Lua scripts. '+s.unreadable+' unreadable, '+s.skipped+' skipped.'+(s.limited?' Scan limit reached.':''),
 s.builtIn?'Export versions: '+(s.versions.join(', ')||'none found'):'No Built-in export found. Results cover available NI documents only.',
 'A keyword match is a lead. Jam and other controller scripts may also appear here.',s.saved];
 text('summary',summary.join('\n'));
 const hits=el('findings');hits.replaceChildren();
 for(const [term,path,line] of s.hits){
  const row=create('div','row','');row.append(create('strong','accent',term),create('span','path',path+' · line '+line));hits.append(row)
 }
 if(!s.hits.length)text('findings','No keyword matches in the scanned files.')
}
async function act(op,row){
 if(ended||busy)return;
 if(!token){text('note','Open the complete local URL printed in PowerShell.');return}
 busy=true;text('note',op==='survey'?'Scanning NI files…':op==='download'?'Downloading and checking the copy…':'Reading…');
 document.querySelectorAll('button').forEach(b=>b.disabled=true);
 if(['preview','survey','close','open','up'].includes(op))stopAudio();
 try{
  const post=(cmd,index)=>fetch('/api',{method:'POST',headers:{'Content-Type':'application/json','X-Hub':token},body:JSON.stringify({op:cmd,row:index,revision:data?.revision})});
  let res=await post(op,row);
  if(op==='close'&&res.ok){ended=true;pause();clearFrame();data=null;el('rows').replaceChildren();el('findings').replaceChildren();text('summary','');text('where','');text('meta','Disconnected');text('note','Session closed. You can close this tab.');return}
  if(res.headers.get('Content-Type')==='audio/wav'){
   audioUrl=URL.createObjectURL(await res.blob());el('player').hidden=false;
   text('playing',data.rows[row][0]);el('audio').src=audioUrl;el('audio').play().catch(()=>{});
   res=await post('state')
  }
  if(!res.ok){let err=await res.text();try{err=JSON.parse(err).error}catch{}throw Error(err||'Session refused. Use the original PowerShell link.')}
  if(['screen','play','stop'].includes(op)){
   const response=await res.json();
   if(response.error)throw Error(response.error);
   if(op!=='screen'){
    text('note',op==='play'?'Play sent.':'Stop sent.');
    text('status','Refresh for the latest transport status.');return
   }
   const screen=el('screen');
   screen.src='data:image/png;base64,'+response.image;
   await screen.decode();
   screen.hidden=false;text('stamp','Captured '+new Date().toLocaleTimeString());
   let status=response.status;
   try{status=JSON.stringify(JSON.parse(status),null,2)}catch{}
   text('status',status);text('note','');return
  }
  data=await res.json();if(['open','up'].includes(op))el('filter').value='';paint();
  text('note',data.warning||data.problem||(data.saved?'Verified copy · '+data.saved+'\nSHA-256 · '+data.sha256:op==='survey'?'Scan complete. Report saved on this PC.':''))
 }catch(err){pause();if(op==='screen')clearFrame();text('note',err.message==='Failed to fetch'?(['play','stop'].includes(op)?'Command unconfirmed. Check the hardware.':'The session ended. Restart the utility in PowerShell.'):err.message)}
 finally{busy=false;if(!ended){document.querySelectorAll('button').forEach(b=>b.disabled=false);el('back').disabled=!data?.path.length}}
}
let timer,deadline;
function clearFrame(){const img=el('screen');img.hidden=true;img.removeAttribute('src');text('status','');text('stamp','')}
function pause(){clearInterval(timer);el('poll').checked=false}
function tab(id){
 pause();text('note','');
 for(const [button,section] of [['files','card'],['live','monitor'],['discover','inspect']]){
  el(button).classList.toggle('on',button===id);el(section).hidden=button!==id
 }
 text('title',el(id).textContent);
 if(id!=='files')stopAudio();
 if(id==='live')act('screen');else clearFrame()
}
for(const id of ['files','live','discover'])el(id).onclick=()=>tab(id);
el('capture').onclick=()=>act('screen');
for(const op of ['play','stop'])el(op).onclick=()=>act(op);
el('poll').onchange=()=>{
 if(!el('poll').checked||ended)return pause();
 deadline=Date.now()+120000;
 timer=setInterval(()=>{
  if(Date.now()>=deadline||document.hidden||el('monitor').hidden||ended)return pause();
  if(!busy)act('screen')
 },5000)
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
el('go').onclick=()=>act('survey');
el('filter').oninput=list;el('refresh').onclick=()=>act('refresh');el('back').onclick=()=>act('up');el('close').onclick=()=>act('close');
act('state')
</script></html>'''

def selftest():
    import unittest
    from types import SimpleNamespace as NS
    from unittest.mock import patch
    def packet(**items):
        return json.dumps(items).encode()+b"\n"
    def make(raw=b"RIFFabcdWAVE1234",tail=None):
        meta=packet(type="unit",announced="maschine-plus-2.local",total=123,free=100)
        listing=packet(type="list",path=[],rows=[["kick.wav",False,len(raw)]])
        data=packet(type="data",size=len(raw))+raw
        end=packet(type="end",sha256=tail or hashlib.sha256(raw).hexdigest())
        return Session(NS(stdin=io.BytesIO(),stdout=io.BytesIO(meta+listing+(data+end+listing)*2)),"M01")
    class Checks(unittest.TestCase):
        def test_alias_and_dev_script(self):
            for i in range(1,5):
                argv=ssh_command("maschine-plus-2.local",i)
                self.assertIn("-oStrictHostKeyChecking=yes",argv)
                self.assertIn("-oHostKeyAlias="+("maschine-plus.local" if i==1 else "maschine-plus-lab-"+str(i)),argv)
                self.assertEqual(shlex.split(argv[-1])[-1],PROBE)
                self.assertLess(len(subprocess.list2cmdline(argv)),30000)
            compile(PROBE,"probe","exec")
            for bad in ["127.0.0.1","8.8.8.8","--foo","machine;pwd","maschine-plus.local x"]:
                with self.assertRaises(ValueError):target(bad)
        def test_monitor(self):
            s=make()
            for cmd in ("play","stop","tools/call"):
                with self.assertRaises(ValueError):s.request(dict(op=cmd,revision=s.revision))
            self.assertFalse(s.proc.stdin.getvalue())
            s.proc.stdout=io.BytesIO(packet(type="monitor",error="Offline")+packet(type="monitor",ack=True))
            self.assertEqual(s.request(dict(op="screen",revision=s.revision))["error"],"Offline")
            self.assertFalse(s.problem)
            s.transport=True
            self.assertTrue(s.request(dict(op="stop",revision=s.revision))["ack"])
            self.assertEqual(s.proc.stdin.getvalue(),b"screen\nstop\n")
            self.assertIn("ALLOW_TRANSPORT=True",shlex.split(ssh_command("maschine-plus.local",1,True)[-1])[-1])
        def test_mcp(self):
            import base64
            ns={}
            exec(PROBE.split("monitor=Monitor()")[0],ns)
            client=ns["Monitor"]()
            image=base64.b64encode(bytes.fromhex("89504e470d0a1a0a0000000d49484452000003c000000110")).decode()
            with patch.object(client,"call",side_effect=[[dict(type="image",data=image)],[dict(type="text",text="Stopped")],[]]) as call:
                self.assertIn("error",client.handle(b"play"))
                self.assertEqual(client.handle(b"screen"),dict(type="monitor",image=image,status="Stopped"))
                ns["ALLOW_TRANSPORT"]=True
                self.assertTrue(client.handle(b"play")["ack"])
                self.assertEqual([c.args[0] for c in call.call_args_list],["get_hardware_screenshot","get_transport","start_transport"])
            for kind in ("application/json","text/event-stream"):
                payload=packet(jsonrpc="2.0",id=1,result={"ok":True})
                if kind=="text/event-stream":payload=b": keepalive\n\ndata: "+payload+b"\n"
                response=io.BytesIO(payload)
                response.getheader=lambda *args:kind
                self.assertEqual(ns["result"](response,1),{"ok":True})
        def test_caller(self):
            origin="http://127.0.0.1:50314"
            values={"Origin":origin,"Host":"127.0.0.1:50314","X-Hub":"ok","Content-Type":"application/json"}
            self.assertTrue(authorized(values,origin,"ok"))
            for k in values:
                self.assertFalse(authorized({**values,k:"unknown"},origin,"ok"))
            self.assertFalse(authorized({**values,"Transfer-Encoding":"chunked"},origin,"ok"))
        def test_preview_twice(self):
            s=make()
            for _ in range(2):
                old=s.revision
                self.assertTrue(s.request(dict(op="preview",row=0,revision=old)).startswith(b"RIFF"))
                with self.assertRaises(ValueError):s.request(dict(op="download",row=0,revision=old))
            self.assertEqual(s.proc.stdin.getvalue(),b"0\n0\n")
        def test_ineligible(self):
            s=make()
            for op,row in (("open",0),("download",-1),("delete",0),("open","/etc"),("preview",True)):
                with self.assertRaises(ValueError):s.request(dict(op=op,row=row,revision=s.revision))
            self.assertFalse(s.proc.stdin.getvalue())
        def test_written(self):
            with tempfile.TemporaryDirectory() as tmp, patch.object(Path,"home",return_value=Path(tmp)):
                s=make()
                for _ in range(2):
                    reply=s.request(dict(op="download",row=0,revision=s.revision))
                    self.assertEqual(hashlib.sha256(Path(reply["saved"]).read_bytes()).hexdigest(),reply["sha256"])
                self.assertEqual(len(list(Path(tmp).rglob("kick.wav"))),2)
        def test_bad_hash(self):
            with tempfile.TemporaryDirectory() as tmp, patch.object(Path,"home",return_value=Path(tmp)):
                for op in ("download","preview"):
                    s=make(tail="wrong")
                    with self.assertRaises(ValueError):s.request(dict(op=op,row=0,revision=s.revision))
                    self.assertTrue(s.problem)
                self.assertFalse([p for p in Path(tmp).rglob("*") if p.is_file()])
        def test_report(self):
            with tempfile.TemporaryDirectory() as tmp:
                obj=dict(files=1,entries=3,skipped=0,unreadable=0,limited=False,versions=["3.7.3"],
                         builtIn=True,hits=[["mdnshostname","Built-in/3.7.3/Scripts/demo.lua",8]],bytes=81,lua=1)
                f=record("M02",{"announced":"maschine-plus-2.local"},dict(obj,other="omit"),Path(tmp))
                self.assertNotIn("omit",Path(f).read_text())
    return unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(Checks)).wasSuccessful()

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--unit",type=int,choices=range(1,5),default=1,help="Select an already trusted unit")
    p.add_argument("--host",type=target,help="Known private IPv4 address or Maschine+ mDNS name")
    p.add_argument("--transport",action="store_true",help="Enable explicit Play and Stop on Maschine+")
    p.add_argument("--preview",action="store_true",help="Print the remote source and exit")
    p.add_argument("--survey",action="store_true",help="Read NI references and exit without opening the browser")
    p.add_argument("--self-test",action="store_true")
    args=p.parse_args()
    if args.self_test:sys.exit(0 if selftest() else 1)
    try:run(args)
    except KeyboardInterrupt:print("Stopped.")
    except (OSError,ValueError,subprocess.SubprocessError) as error:sys.exit(str(error))
