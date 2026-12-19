"""Build a desktop-Python-free starter kit from the reviewed read-only service."""
from pathlib import Path
import html
import io
import json
import re
import runpy
import zipfile

ROOT = Path(__file__).resolve().parents[1]
launch = runpy.run_path(str(ROOT/"device/launch.py"))
check = runpy.run_path(str(ROOT/"tools/check_public.py"))
HOST = "maschine-plus.local"
OPTIONS = ("-4 -T -F none -oStrictHostKeyChecking=yes -oUpdateHostKeys=no "
           "-oClearAllForwardings=yes -oForwardAgent=no -oForwardX11=no "
           "-oPermitLocalCommand=no -oConnectTimeout=10 -oServerAliveInterval=10 "
           "-oServerAliveCountMax=2 root@" + HOST + ' "python3 -I -B -S -"')


def program():
    # The desktop streams this file verbatim. Only the instrument runs Python.
    payload = launch["bundle"](False).decode("ascii").strip()
    boot = launch["BOOT"]
    old = 'payload=json.loads(sys.stdin.buffer.readline(512000))'
    answer = 'print(json.dumps({"ip":ip,"key":key,"folders":len(roots)}))'
    if boot.count(old) != 1 or boot.count(answer) != 1:
        raise ValueError("Review the bootstrap before updating the starter.")
    boot = boot.replace(answer, '''print("Read-only session ready. Open this private link in your browser.")
    print("http://"+ip+":8765/#"+key)
    print("Select End session when finished. Turn SSH Access off on Maschine+.")''')
    boot = boot.replace(old, 'payload=json.loads(' + repr(payload) + ')')
    text = ("# Runs on the instrument only. Generated from device/launch.py and web/.\n"
            "mirror=False\nhost=" + repr(HOST) + "\nallowed=" + repr(launch["ROOTS"]) + "\n" + boot)
    compile(text, "session.py", "exec")
    return text


def guide():
    # Deliberately small Markdown subset. No JavaScript, external assets or forms.
    raw = (ROOT/"device/START.md").read_text(encoding="utf8")
    parts = ['''<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Start Maschwing</title>
<style>
*{box-sizing:border-box}body{max-width:760px;margin:0 auto;padding:32px 6% 80px;
font:17px/1.6 system-ui,sans-serif;background:#151719;color:#e3e6e4}
h1,h2{letter-spacing:-.04em;line-height:1.16}h1{font-size:2.35em}
h2{color:#ffa366;border-top:1px solid #424443;margin:34px 0 15px;padding-top:24px}
code{font:90% ui-monospace,monospace;color:#93e0cd;overflow-wrap:anywhere}
pre{padding:16px;border-radius:8px;background:#070908;white-space:pre-wrap;user-select:all}
a{color:#93e0cd}strong{color:white}p{margin:14px 0}
@media print{body,h1,h2,strong,code,a,pre{background:white;color:black}}
</style><main>''']
    for line in raw.splitlines():
        if not line or line.startswith("~~~"):
            continue
        text = html.escape(line)
        text = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", text)
        text = re.sub(chr(96)+"(.+?)"+chr(96), r"<code>\1</code>", text)
        text = re.sub(r"\[([^]]+)\]\((https://[^)]+)\)", r'<a href="\2">\1</a>', text)
        if line.startswith("# "):
            parts.append("<h1>"+text[2:]+"</h1>")
        elif line.startswith("## "):
            parts.append("<h2>"+text[3:]+"</h2>")
        elif line.startswith("ssh "):
            parts.append("<pre><code>"+text+"</code></pre>")
        else:
            parts.append("<p>"+text.removeprefix("- ")+"</p>")
    return "\n".join(parts)+"</main></html>\n"


def build():
    win = ('@echo off\nsetlocal DisableDelayedExpansion\n'
           'echo Maschwing - temporary read-only session. Read START-HERE.html first.\n'
           'if not exist "%~dp0session.py" (echo Extract all files first. & pause & exit /b 1)\n'
           '"%SystemRoot%\\System32\\OpenSSH\\ssh.exe" '+OPTIONS+' < "%~dp0session.py"\n'
           'if errorlevel 1 (echo Start failed. Check SSH and the pairing step in START-HERE.html. & pause & exit /b 1)\n'
           'pause\n').replace("\n","\r\n")
    unix = ('#!/bin/sh\nset -eu\n'
            'cd -P "$(dirname "$0")"\n'
            'echo "Maschwing - temporary read-only session. Read START-HERE.html first."\n'
            'exec ssh '+OPTIONS+' < ./session.py\n')
    files = {"START-HERE.html":guide(), "Start-Maschwing.cmd":win, "Start-Maschwing.sh":unix,
             "session.py":program(), "SAFETY.txt":(ROOT/"SAFETY.md").read_text(encoding="utf8")}
    data = io.BytesIO()
    with zipfile.ZipFile(data,"w") as z:
        for name, content in files.items():
            raw = content.encode("utf8")
            check["scan"](name,raw)
            info = zipfile.ZipInfo("Maschwing-Start/"+name)
            info.create_system = 3
            info.external_attr = (0o100755 if name.endswith(".sh") else 0o100644) << 16
            z.writestr(info,raw,compress_type=zipfile.ZIP_DEFLATED)
    return data.getvalue()
