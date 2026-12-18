"""Offline commands for a downloaded Maschwing checkout. No installs, SSH or device access."""
import argparse
import io
import json
from pathlib import Path
import re
import runpy
import shutil
import subprocess
import sys
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
TOOLS = ROOT / "tools"
CHECK = runpy.run_path(str(TOOLS / "check_public.py"))

def run(*args):
    subprocess.run(args,cwd=ROOT,check=True)

def node():
    exe=shutil.which("node")
    if not exe or int(subprocess.check_output([exe,"-p","process.versions.node.split('.')[0]"]))<20:
        raise ValueError("Use Node.js 20 or newer for tests. The demo runs without Node.")
    return exe

def check():
    js=node()
    CHECK["self_test"]()
    files=CHECK["sources"]()
    if (ROOT/".git").exists():
        CHECK["tracked"]()
    print(f"Checked {len(files)} public source files.",flush=True)
    for args in [
        ("maschwing.py","--self-test"),("tools/check_catalog.py",),
        ("device/test_web.py",),("device/launch.py","--check"),
        ("device/launch.py","--check","--mirror")
    ]:
        run(sys.executable,"-I","-B",*args)
    run(js,"tools/check_ui.cjs")
    run(js,"tools/test_demo.cjs")
    print("Offline checks passed. No instrument contacted.")

def new_view(slug):
    if not re.fullmatch("[a-z][a-z0-9-]{0,39}",slug) or re.fullmatch("(con|prn|aux|nul|com[1-9]|lpt[1-9])",slug):
        raise ValueError("Choose an ID starting with a letter, then lowercase letters, digits or hyphens. Maximum 40 characters.")
    folder=ROOT/"work"
    if folder.resolve()!=folder or folder.is_symlink():
        raise ValueError("Expected a local work folder.")
    folder.mkdir(exist_ok=True)
    dest=folder/(slug+".json")
    example=json.loads((ROOT/"examples/views/liquid-drums.json").read_text(encoding="utf8"))
    example.update(id=slug,name=slug.replace("-"," ").title())
    with dest.open("x",encoding="utf8",newline="\n") as out:
        out.write(json.dumps(example,indent=2)+"\n")
    print(f"Created work/{slug}.json. Edit contains, then open web/index.html and choose Views > Import view.")

def package():
    files=CHECK["sources"]()
    demo=runpy.run_path(str(TOOLS/"pack_demo.py"))["build"]().encode("utf8")
    CHECK["scan"]("Maschwing-Demo.html",demo)
    buf=io.BytesIO()
    with ZipFile(buf,"w") as archive:
        for name,data in files.items():
            info=ZipInfo("maschwing/"+name,date_time=(1980,1,1,0,0,0))
            info.create_system=3
            info.external_attr=0o100644 << 16
            archive.writestr(info,data,compress_type=ZIP_DEFLATED)
    CHECK["check_archive"](buf,files)
    out=ROOT/"build"
    if out.resolve()!=out or out.is_symlink():
        raise ValueError("Expected a local build folder.")
    out.mkdir(exist_ok=True)
    for name,data in [("Maschwing-Demo.html",demo),("Maschwing-Source.zip",buf.getvalue())]:
        target=out/name
        if target.is_symlink() or target.resolve()!=target or (target.exists() and target.stat().st_nlink>1):
            raise ValueError("Expected a regular build output.")
        target.write_bytes(data)
        print(f"Built build/{name} ({len(data):,} bytes)")
    CHECK["check_archive"](out/"Maschwing-Source.zip",files)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    commands=parser.add_subparsers(dest="action",required=True)
    commands.add_parser("check",help="Run source checks and Python and Node tests")
    commands.add_parser("build",help="Build an offline HTML demo and verified source ZIP")
    commands.add_parser("preview",help="Serve the device handler on loopback with synthetic data")
    commands.add_parser("new-view",help="Scaffold a local JSON view").add_argument("id")
    commands.add_parser("check-view",help="Validate and test a JSON file").add_argument("file",type=Path)
    args=parser.parse_args()
    if args.action=="check":check()
    elif args.action=="build":package()
    elif args.action=="preview":runpy.run_path(str(TOOLS/"preview.py"),run_name="__main__")
    elif args.action=="new-view":new_view(args.id)
    elif args.action=="check-view":run(node(),"tools/test_views.cjs",str(args.file.resolve()))

if __name__=="__main__":
    try:main()
    except FileExistsError:sys.exit("That path already exists. Choose a new ID.")
    except (ValueError,subprocess.CalledProcessError) as e:sys.exit(str(e))
