"""Check both launchers and decode the sent assets without running remote code."""
import ast
import io
import json
from pathlib import Path
import runpy
import os
import subprocess
import tempfile
import zipfile

kit = runpy.run_path(str(Path(__file__).with_name("starter.py")))
raw = kit["build"]()
assert raw == kit["build"]()
with zipfile.ZipFile(io.BytesIO(raw)) as z:
    assert z.testzip() is None
    files = {name.split("/")[1]:z.read(name) for name in z.namelist()}
    assert set(files)=={"START-HERE.html","Start-Maschwing.cmd","Start-Maschwing.sh","session.py","SAFETY.txt"}
    assert len(z.namelist())==5
    for name in ("Start-Maschwing.cmd","Start-Maschwing.sh"):
        command=files[name].decode("ascii")
        assert command.count(kit["OPTIONS"])==1
        assert 'StrictHostKeyChecking=yes' in command and 'session.py' in command
    guide=files["START-HERE.html"].decode("utf8")
    assert "permanent" in guide and "Start-Maschwing.sh" in guide and "<script" not in guide
    source=files["session.py"].decode("ascii")
    assert "mirror=False" in source and "sys.stdin.buffer.readline" not in source
    parsed=ast.parse(source)
    calls=[n.value for n in parsed.body if isinstance(n,ast.Assign)
           and getattr(n.targets[0],"id",None)=="payload"]
    assert len(calls)==1
    assets=json.loads(ast.literal_eval(calls[0].args[0]))
    assert assets==json.loads(kit["launch"]["bundle"](False))
    assert not {"capture.py","store.py","inbox.js","sketch.js","maschwing.py"}.intersection(assets)
    if os.name=="posix":
        # Substitute a local, inert stdin recorder for ssh. Never run a network client.
        with tempfile.TemporaryDirectory(prefix="kit space ") as tmp:
            root=Path(tmp)
            z.extractall(root)
            fake=root/"ssh"
            fake.write_text('#!/bin/sh\ncat\n',encoding="ascii")
            fake.chmod(0o700)
            result=subprocess.check_output(["/bin/sh",str(root/"Maschwing-Start/Start-Maschwing.sh")],
                                           cwd=root,env={"PATH":str(root)+":/usr/bin:/bin"})
            assert result.split(b"\n",1)[1]==files["session.py"]
print("Starter archive, launcher options and read-only device payload verified offline.")
