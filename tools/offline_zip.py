"""Build the two offline previews from the public web assets and synthetic pairing adapter."""
import io
import re
import runpy
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"
PAIR = ROOT / "examples/pairing"
POLICY = """<meta http-equiv="Content-Security-Policy" content="default-src 'none'; connect-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: blob:; media-src blob:; base-uri 'none'; form-action 'none'">"""

def read(path):
    return path.read_text(encoding="utf8")

def offline(html, name):
    html = re.sub(r' href="https?://[^"]*"', '', html)
    html = re.sub(r'<title>.*?</title>', '<title>Maschwing | '+name+' | Offline</title>', html)
    html = html.replace("<head>", "<head>"+POLICY, 1)
    if POLICY not in html or re.search(r'<(?:script[^>]*src=|link )', html):
        raise ValueError("Preview must be self-contained")
    return html.encode("utf8")

def pairing():
    html = re.sub(r"<!--demo-only-->.*?<!--/demo-only-->", "", read(WEB/"index.html"), flags=re.S)
    html = html.replace("<body>", "<body data-session-pairing data-locked data-tile-editor>"+read(PAIR/"session.html"))
    html = html.replace('id="driftRemote"', 'id="driftRemote" data-test="true"')
    html = html.replace("Saved on Maschine+", "Saved in demo").replace("Apply over Wi-Fi", "Apply in demo")
    html = html.replace("Open a new private link from the launcher to reconnect.", "Reload this page to try the demo again.")
    html = html.replace('<link rel="stylesheet" href="style.css">',
                        "<style>"+read(WEB/"style.css")+"\n"+read(PAIR/"session.css")+"</style>")
    scripts = [read(WEB/"scenes.js"), read(PAIR/"demo.js")]
    def bundle(match):
        name = match[1]
        if name == "app.js":
            scripts.extend([read(PAIR/"session.js"), read(PAIR/name)])
        elif name == "tiles.js":
            scripts.append(read(PAIR/name))
        elif name != "demo.js":
            scripts.append(read(WEB/name))
        return ""
    html = re.sub(r'<script defer src="([a-z]+\.js)"></script>', bundle, html)
    if any("</script" in script.lower() for script in scripts):
        raise ValueError("Unexpected script terminator")
    html = html.replace("</body>", "".join("<script>\n"+s+"\n</script>" for s in scripts)+"</body>")
    if not all(x in html for x in ("Show demo code","window.fixturePost","Apply in demo","id=\"tileLake\"","function pairSession")):
        raise ValueError("Missing demo controls")
    return offline(html, "Pairing")

def verifier():
    panel = re.search(r'<dialog id="copyBatch".*?</dialog>', read(WEB/"index.html"), re.S)[0]
    if not all(token in panel for token in ('id="projectZip"', 'id="chooseZip"', 'id="batchPicker"')):
        raise ValueError("Missing project verification controls")
    scripts = [read(WEB/name) for name in ("library.js","projects.js","verify.js")]
    if any("</script" in s.lower() for s in scripts):
        raise ValueError("Unexpected script terminator")
    shell = """<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Maschwing</title><style>""" + read(WEB/"style.css") + """
body{display:grid;place-items:center;min-height:100svh;padding:20px}
</style></head><body><article><h1>Maschwing</h1><p>Offline project verification</p>
<button id="openVerify">Check project copy</button></article>"""
    boot = """
let busy=false;
const ended=false;
async function task(label,fn){
 if(busy)return;
 busy=true;
 try{await fn()}finally{busy=false}
}
batchWorkflow();
$('openVerify').click();
"""
    return offline(shell + panel + "<script>" + "\n".join(scripts) + boot + "</script></body></html>", "Check project copy")

def build(drift, scan):
    community = runpy.run_path(str(ROOT/"tools/community.py"))
    files = {"Maschwing-Verify.html": verifier(), **community["extras"](read, offline),
             "Pairing.html": pairing(), "Tile-Drift.html": offline(drift.decode("utf8"), "Tile Drift")}
    out = io.BytesIO()
    with ZipFile(out, "w") as z:
        for name, data in files.items():
            scan(name, data)
            item = ZipInfo("Maschwing-Preview/"+name)
            item.create_system = 3
            item.external_attr = 0o100644 << 16
            z.writestr(item, data, compress_type=ZIP_DEFLATED)
        changed = ZipInfo("Maschwing-Preview/Changed-sample.zip")
        changed.create_system = 3
        changed.external_attr = 0o100644 << 16
        z.writestr(changed, community["changed_sample"](), compress_type=ZIP_DEFLATED)
    return out.getvalue()
