"""Start a temporary, read-only Maschwing session from the trusted studio computer."""
import argparse
import json
import os
from pathlib import Path
import shlex
import subprocess
import sys
import webbrowser
import ipaddress
import re

BASE=Path(__file__).resolve().parents[1]
ROOTS=["Samples","Music","Recordings","Loops","One Shots","Maschwing Imports","Projects","Sounds","Groups","Presets","Drums","Kits","Audio","User Samples"]
ROOTS+=[f"Native Instruments/Maschine {v}/{folder}" for v in (2,3)
        for folder in ("Samples","Projects","Groups","Sounds","Recordings","Presets","Exports","Audio")]
ROOTS+=["Native Instruments/User Content","Native Instruments/Samples"]

BOOT=r'''
from pathlib import Path
import os,sys,subprocess,ipaddress,json,http.client,secrets,tempfile,time
def require(test,msg):
    if not test:sys.exit(msg)
require(b"watchdog" in Path("/AGENTS.md").read_bytes().lower(),"Read the device guide first.")
release=Path("/etc/os-release").read_text().replace('"','').splitlines()
require("ID=nativeos-mas" in release and "VERSION_ID=2.4.0" in release,"Expected NativeOS 2.4.0 release.")
sd=Path("/run/media/mmcblk0p1")
rows=[s.split() for s in Path("/proc/self/mountinfo").read_text().splitlines() if s.split()[4]==str(sd)]
require(len(rows)==1,"No card. Leave USB Storage mode off.")
r=rows[0]
require(r[3]=="/" and r[r.index("-")+1:][:2]==["exfat","/dev/mmcblk0p1"],"Unexpected storage device.")
card=sd.stat().st_dev
ip=os.environ["SSH_CONNECTION"].split()[2]
require(any(ipaddress.ip_address(ip) in ipaddress.ip_network(n) for n in ("10.0.0.0/8","172.16.0.0/12","192.168.0.0/16")),"Use private IPv4 on a trusted LAN.")
payload=json.loads(sys.stdin.buffer.readline(512000))
expected={"server.py","index.html","app.js","demo.js","style.css","library.js","player.js","mirror.js","tiles.js","projects.js","views.js","kit.js","organizer.js","verify.js","health.js"}
if mirror:expected.add("capture.py")
require(set(payload)==expected,"Incomplete web bundle.")
roots={}
for rel in allowed:
    folder=sd/rel
    if folder.is_dir() and folder.resolve()==folder and folder.stat().st_dev==card:
        roots[rel.replace("Native Instruments/","").replace("/"," - ")]=str(folder)
require(roots,"No supported music folders found. No service started.")
key=secrets.token_urlsafe(32)
hosts=list(dict.fromkeys([ip,host]))
props=["DynamicUser=yes","SupplementaryGroups=disk","PrivateDevices=yes","ProtectSystem=strict",
       "ProtectHome=yes","InaccessiblePaths=/ni","NoNewPrivileges=yes","CapabilityBoundingSet=",
       "ProtectKernelTunables=yes","ProtectControlGroups=yes","ProtectKernelModules=yes","PrivateTmp=yes",
       "RestrictAddressFamilies=AF_INET","ReadOnlyPaths="+str(sd),"RestrictSUIDSGID=yes",
       "RuntimeMaxSec=30min","MemoryMax=96M","TasksMax=4","Nice=15","UMask=0077",
       "CPUQuota=30%","Restart=no","TimeoutStopSec=5s"]
with tempfile.TemporaryDirectory(prefix="maschwing-",dir="/run") as tmp:
    base=Path(tmp)
    for name,text in payload.items():
        (base/name).write_text(text,encoding="utf8")
        (base/name).chmod(0o644)
    (base/"session.json").write_text(json.dumps(dict(ip=ip,hosts=hosts,roots=roots,mirror=mirror)))
    (base/"session.json").chmod(0o644)
    (base/"secret").write_text(key)
    (base/"secret").chmod(0o600)
    base.chmod(0o755)
    props.append("LoadCredential=key:"+str(base/"secret"))
    unit="maschwing-web.service"
    subprocess.run(["systemd-run","--quiet","--collect","--unit="+unit,"--service-type=exec",
         *["--property="+p for p in props],sys.executable,"-I","-B","-S",str(base/"server.py")],
         check=True,stdin=subprocess.DEVNULL)
    ok=False
    for _ in range(30):
        conn=http.client.HTTPConnection(ip,8765,timeout=1)
        try:
            conn.request("GET","/")
            resp=conn.getresponse()
            if resp.status==200 and resp.read(65536)==payload["index.html"].encode():
                ok=True
                break
        except (OSError,http.client.HTTPException):pass
        finally:conn.close()
        time.sleep(.2)
    if not ok:
        subprocess.run(["systemctl","stop",unit],stdin=subprocess.DEVNULL)
        sys.exit("Startup check failed. On the unit, inspect journalctl -u maschwing-web -n 20 --no-pager")
    print(json.dumps({"ip":ip,"key":key,"folders":len(roots)}))
'''

def bundle(mirror=False, *, screensavers=False):
    files={p:(BASE/"web"/p).read_text(encoding="utf8") for p in ("index.html","app.js","style.css","demo.js","library.js","player.js","mirror.js","tiles.js","projects.js","views.js","kit.js","organizer.js","verify.js","health.js")}
    files["server.py"]=(BASE/"device"/"server.py").read_text(encoding="utf8")
    if mirror:files["capture.py"]=(BASE/"device"/"capture.py").read_text(encoding="utf8")
    # Omit the standalone sequencing experiment from the instrument.
    files["index.html"]=re.sub(r"<!--demo-only-->.*?<!--/demo-only-->","",files["index.html"],flags=re.S)
    files["demo.js"]=""
    if screensavers:
        files["demo.js"]=(BASE/"web"/"scenes.js").read_text(encoding="utf8")
        files["index.html"]=files["index.html"].replace("<body>","<body data-tile-editor>")
    else:
        files["index.html"]=re.sub(r"<!--scenes-->.*?<!--/scenes-->","",files["index.html"],flags=re.S)
    return (json.dumps(files,ensure_ascii=True)+"\n").encode()

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host",default="maschine-plus.local",help="Already trusted Maschine mDNS name or private IPv4 address")
    parser.add_argument("--stop",action="store_true")
    parser.add_argument("--check",action="store_true",help="Inspect packaging offline")
    parser.add_argument("--mirror",action="store_true",help="Include read-only screenshots. Requires MCP on trusted Wi-Fi.")
    args=parser.parse_args()
    host=args.host.lower()
    if not re.fullmatch(r"maschine-plus(?:-[1-9][0-9]{0,3})?\.local",host):
        if not any(ipaddress.IPv4Address(host) in ipaddress.ip_network(n) for n in ("10.0.0.0/8","172.16.0.0/12","192.168.0.0/16")):
            sys.exit("Expected a trusted local Maschine+ address.")
    program="mirror="+repr(args.mirror)+"\nhost="+repr(host)+"\nallowed="+repr(ROOTS)+"\n"+BOOT
    compile(program,"bootstrap","exec")
    data=bundle(args.mirror)
    if args.check:
        print("Offline bundle checked.",len(data),"bytes. No connection attempted.")
        return
    exe=str(Path(os.environ["SystemRoot"])/"System32/OpenSSH/ssh.exe") if os.name=="nt" else "ssh"
    cmd=[exe,"-4","-T","-F","none","-oStrictHostKeyChecking=yes","-oUpdateHostKeys=no","-oConnectTimeout=10",
         "-oClearAllForwardings=yes","-oForwardAgent=no","-oForwardX11=no","-oServerAliveInterval=10",
         "-oServerAliveCountMax=2","root@"+host]
    if args.stop:
        subprocess.run(cmd+["systemctl stop maschwing-web.service"],check=True)
        return
    print("Experimental community software. Use at your own risk. Save and back up first. See SAFETY.md.",flush=True)
    print("Read-only web session for 30 minutes. HTTP is unencrypted. Use trusted private Wi-Fi only.")
    if args.mirror:print("Mirror enabled. NI MCP has no password. Enable it only on a trusted LAN and turn it off after use.")
    print("Keep USB Storage off. Leave the card inserted until End session. Enter the password only at the SSH prompt.",flush=True)
    p=subprocess.run(cmd+["python3 -I -B -S -u -c "+shlex.quote(program)],input=data,stdout=subprocess.PIPE)
    if p.returncode:sys.exit("Could not confirm launch. Do not share passwords or session links.")
    result=json.loads(p.stdout)
    ip=str(ipaddress.IPv4Address(result["ip"]))
    token=result["key"]
    if not re.fullmatch("[A-Za-z0-9_-]{43}",token):sys.exit("Invalid session response.")
    url="http://"+ip+":8765/#"+token
    print("Read-only. Keep the complete link private. Use it on your phone or computer.")
    print(url)
    if host!=ip:print("Also available if mDNS resolves to this unit: http://"+host+":8765/#"+token)
    webbrowser.open(url)

if __name__=="__main__":main()
