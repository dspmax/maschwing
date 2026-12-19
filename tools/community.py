"""Offline project comparison and a deliberate one-byte sample change for the ZIP verifier."""
from hashlib import sha256
import io
import runpy
import json
from pathlib import Path
import struct
from zipfile import ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
EXAMPLE = ROOT / "examples/community"


def changed_sample():
    # Use the browser writer's exact store-only format, including the UTF-8 name flag.
    class Entry(ZipInfo):
        def _encodeFilenameFlags(self):
            return self.filename.encode("utf8"), self.flag_bits | 0x800

    pcm = bytes(range(256)) * 32
    sound = struct.pack("<4sI4s4sIHHIIHH4sI", b"RIFF", 36+len(pcm), b"WAVE", b"fmt ",
                        16, 1, 1, 22050, 22050, 1, 8, b"data", len(pcm)) + pcm
    wav = "Projects/Night Drive/Samples/Half Light.wav"
    data = {"Projects/Night Drive/Night Drive.mxprj": b"Example only",
            wav: sound, "Projects/Live/Night Drive.mxprj": b"Second version",
            "Projects/Live/Glass VIP.mxprj": b"Shared folder"}
    entries = [{"path": name.split("/"), "size": len(raw), "sha256": sha256(raw).hexdigest()}
               for name, raw in data.items()]
    data[wav] = sound[:-1] + bytes([sound[-1] ^ 1])
    data["Maschwing-copy.json"] = json.dumps({"version": 1, "files": entries},
                                            separators=(",", ":")).encode()
    buf = io.BytesIO()
    with ZipFile(buf, "w") as out:
        for name, raw in data.items():
            entry = Entry(name)
            entry.create_system = 0
            out.writestr(entry, raw)
            entry.external_attr = 0
    with ZipFile(buf) as check:
        changed = [r["path"] for r in entries
                   if sha256(check.read("/".join(r["path"]))).hexdigest() != r["sha256"]]
        if check.testzip() or changed != [wav.split("/")]:
            raise ValueError("Expected one altered example")
    return buf.getvalue()


def extras(read, offline):
    start = read(EXAMPLE/"index.html")
    for name in ("library", "projects"):
        tag = f'<script src="../../web/{name}.js"></script>'
        script = read(ROOT/"web"/(name+".js"))
        if start.count(tag)!=1 or "</script" in script.lower():
            raise ValueError("Check project comparison scripts")
        start = start.replace(tag, "<script>\n"+script+"\n</script>")
    start = start.replace("script-src 'self' file: 'unsafe-inline'", "script-src 'unsafe-inline'")
    start = start.replace("../../web/index.html","Maschwing-Library.html")
    start = start.replace("<!--pack-links-->", """
<a href="Maschwing-Verify.html"><span>↗</span><b>Check a project ZIP</b><p>Choose Changed-sample.zip to spot the altered WAV.</p></a>
<a href="Pairing.html"><span>↗</span><b>Try a six-digit code</b><p>Pair a simulated instrument, change a setting and undo it.</p></a>
<a href="Tile-Drift.html"><span>↗</span><b>Personalize Tile Drift</b><p>Frame a photo across the two simulated displays.</p></a>""")
    if "../../" in start or "<script src=" in start:
        raise ValueError("Expected a standalone start page")
    demo = runpy.run_path(str(ROOT/"tools/pack_demo.py"))["build"]()
    return {"START-HERE.html": start.encode(), "Maschwing-Library.html": offline(demo,"Library"),
            "Manager-Pairing.html": (EXAMPLE/"Manager-Pairing.html").read_bytes(),
            "Guide.txt": (EXAMPLE/"Guide.txt").read_bytes(),
            "liquid-drums.json": (ROOT/"examples/views/liquid-drums.json").read_bytes()}
