"""Run the paired download UI on loopback with a fixed set of synthetic files."""
import contextlib
import io
from pathlib import Path
import runpy
import struct
import tempfile
import time
import wave

HERE = Path(__file__).resolve().parent
web = HERE / "web"
server = runpy.run_path(str(HERE / "server.py"))
gate = runpy.run_path(str(HERE / "session_gate.py"))
BASE = "Native Instruments/Maschine 2/"
CARD = "/run/media/mmcblk0p1/" + BASE
SONG = ("Exports", "Sunroom.wav")
PAYLOAD = 240 * 48000 * 6


def project(sample):
    # Just the observed short reference. No native song or pattern data.
    name = sample.encode()
    root = CARD.rstrip("/").encode()
    return (b"Demo\0\x01\x01\x01" + bytes([len(name)]) + name +
            bytes([1, len(root)]) + root + b"\0")


def sample(value):
    data = io.BytesIO()
    with wave.open(data, "wb") as out:
        out.setparams((1, 2, 44100, 0, "NONE", ""))
        out.writeframes(struct.pack("<h", value) + bytes(8818))
    return data.getvalue()


def make_files(folder):
    entries = {
        ("Projects", "Sunroom.mxprj"): project("Samples/Glass.wav"),
        ("Projects", "Studio", "Sunroom.mxprj"): project("Samples/Glass.wav"),
        ("Samples", "Glass.wav"): sample(300),
        SONG: None,
    }
    paths = {}
    for i, (key, data) in enumerate(entries.items()):
        # Only server-generated names ever reach the filesystem.
        paths[key] = file = folder / str(i)
        with file.open("xb") as out:
            if data is not None:
                out.write(data + (b"Studio" if "Studio" in key else b""))
                continue
            tag = b"ID3 " + struct.pack("<I", 10) + b"ID3\x04" + bytes(6)
            out.write(struct.pack("<4sI8sIHHIIHH4sI", b"RIFF", 36 + PAYLOAD + len(tag),
                                  b"WAVEfmt ", 16, 1, 2, 48000, 288000, 6, 24, b"data", PAYLOAD))
            out.seek(PAYLOAD - 6, 1)
            out.write(b"\x01\0\0\xff\xff\xff" + tag)
    return paths


class Demo(server["Library"]):
    def __init__(self, paths):
        super().__init__({key: CARD + key for key in ("Projects", "Samples", "Exports")})
        self.files = paths

    def directory(self, path):
        raise ValueError("No access to music folders")

    @contextlib.contextmanager
    def read(self, path, song=False):
        if type(path) is not list or tuple(path) not in self.files:
            raise ValueError("Unknown fixture")
        file = self.files[tuple(path)]
        size = file.stat().st_size
        if size > (2 if song else 1) * server["MAX"]:
            raise ValueError("Outside download limit")
        with file.open("rb") as stream:
            yield stream, size

    def listing(self, path, q, hints=False):
        rows = {}
        for key, source in self.files.items():
            if list(key[:len(path)]) != path:
                continue
            for depth in range(len(path) + 1, len(key) + 1):
                name = key[:depth]
                directory = name != key
                if q.casefold() in name[-1].casefold():
                    row = dict(path=list(name), dir=directory, modified=1710000000,
                               size=0 if directory else source.stat().st_size)
                    if depth == 1:
                        row["location"] = BASE + name[0]
                    rows[name] = row
                if not q:
                    break
        return dict(rows=list(rows.values()), partial=False, excluded=0, upload=False)

    def inventory(self):
        for key, file in self.files.items():
            if key[-1].endswith(".mxprj"):
                yield dict(path=list(key), dir=False, modified=1710000000, size=file.stat().st_size)


class LocalServer(server["PanelServer"]):
    def verify_request(self, request, client_address):
        return client_address[0] == "127.0.0.1"


@contextlib.contextmanager
def preview():
    with tempfile.TemporaryDirectory() as folder:
        library = Demo(make_files(Path(folder)))
        with LocalServer(("127.0.0.1", 0), server["Handler"]) as host:
            host.hosts = {"127.0.0.1:" + str(host.server_port)}
            host.library = library
            host.assets = {"/" + name: ((web / name).read_bytes(), mime)
                           for name, mime in server["ASSETS"].items()}
            pairing = gate["SessionGate"](capacity=3)
            gate["enable"](host, pairing, web)
            pairing.open_pairing("Maschwing demo")
            try:
                yield host
            finally:
                pairing.revoke()


if __name__ == "__main__":
    with preview() as demo:
        print("Open http://127.0.0.1:%d/ on this computer." % demo.server_port)
        print("Pair within two minutes using", demo.sessions.visible_pairing()["code"])
        print("Synthetic files only. Ctrl+C closes the preview. Limit 15 minutes.", flush=True)
        demo.timeout = 0.5
        deadline = time.monotonic() + 900
        try:
            while time.monotonic() < deadline:
                demo.handle_request()
        except KeyboardInterrupt:
            pass
