#!/usr/bin/env python3
"""Stage a local Store-format validation bundle, not a public release."""
import hashlib
import json
import pathlib
import tarfile
import shutil
import stat
import sys
import gzip

root = pathlib.Path(__file__).resolve().parents[1]
out = pathlib.Path(sys.argv[1]).resolve()
out.mkdir(parents=True, exist_ok=True)
app = json.loads((root / "apps/m_tube/app.json").read_text())
repo = json.loads((root / "mgu-repo.json").read_text())
assert app["id"] == "m_tube" and app["version"] in ("1.1.0", "1.2.0") and app["mguHmi"] == ["ID7"]
assert app["autostart"] is False
assert "m_tube" in repo["apps"]["exclude"], "Do not publish an unqualified candidate"
appname = f'{app["id"]}@{app["version"]}.tgz'
shutil.copyfile(root / "dist" / appname, out / appname)
with tarfile.open(out / appname, "r:gz") as t:
    names = t.getnames()
    assert all(not pathlib.PurePosixPath(n).is_absolute() and ".." not in pathlib.PurePosixPath(n).parts for n in names)
    assert not any(n == "package/node_modules/oap-sdk" or n.startswith("package/node_modules/oap-sdk/") for n in names)
    pkg = json.load(t.extractfile("package/package.json"))
    assert pkg["name"] == app["id"] and pkg["version"] == app["version"]
    assert pkg["mguHmi"] == ["ID7"] and pkg["mguInternet"] is True
    assert "package/" + pkg["main"] in names
    assert "package/rhmiData/application.json" in names
    assert 'package/javascript/bube-ring-port.js' in names
    assert 'package/javascript/bube-installed-engine.js' in names
    assert 'package/javascript/bube-native-clock.js' in names
    assert 'package/javascript/bube-local-resolver.py' in names
    assert 'package/javascript/bube-authorized-resolver.py' in names
    assert 'package/javascript/resolver_stdlib.py' in names
    assert 'package/javascript/google-account.js' in names
    assert 'bubeApi:true,continuous:false' in t.extractfile('package/javascript/app.js').read().decode('utf-8')
    assert 'package/javascript/search-history.js' in names
    assert 'bube-installed-engine' in t.extractfile('package/javascript/app.js').read().decode('utf-8')

toolroot = root / "native/m-tube-player"
tool = json.loads((toolroot / "component.json").read_text())
assert tool['id'] == 'm-tube-player' and tool['version'] == '0.1.7'
assert any(f['path'] == 'm-tube-ytplay' for f in tool['files'])
assert tool["units"] == [] and tool["enable"] == [] and tool["restart"] == []
assert repo["apps"]["requires"][tool["id"]] == tool["version"]
toolname = f'{tool["id"]}@{tool["version"]}.tgz'
with gzip.GzipFile(out / toolname, "wb", mtime=0) as gz:
    with tarfile.open(fileobj=gz, mode="w") as t:
        packed = dict(tool)
        packed["files"] = [dict(f, sha256=hashlib.sha256((toolroot / f["from"]).read_bytes()).hexdigest()) for f in tool["files"]]
        import io
        manifest = json.dumps(packed, indent=2).encode()
        info = tarfile.TarInfo("component.json")
        info.size = len(manifest)
        info.mode = 0o644
        t.addfile(info, io.BytesIO(manifest))
        for item in tool["files"]:
            src = toolroot / item["from"]
            dst = pathlib.PurePosixPath(item["path"])
            assert not dst.is_absolute() and ".." not in dst.parts
            assert src.is_file() and not src.is_symlink() and toolroot.resolve() in src.resolve().parents
            info = t.gettarinfo(str(src), "files/" + str(dst))
            info.mode = int(item["mode"], 8)
            info.uid = info.gid = info.mtime = 0
            info.uname = info.gname = ""
            with src.open("rb") as f:
                t.addfile(info, f)

with tarfile.open(out / toolname, "r:gz") as t:
    m=json.load(t.extractfile("component.json"))
    assert {"yt-dlp-py312.zip","stdlib-overlay.zip","stdlib-overlay.manifest","PYTHON-LICENSES.txt"} <= {f["path"] for f in m["files"]}
    for f in m["files"]:
        assert hashlib.sha256(t.extractfile("files/"+f["path"]).read()).hexdigest()==f["sha256"]

def artifact(name):
    p = out / name
    return {"name": name, "size": p.stat().st_size, "sha256": hashlib.sha256(p.read_bytes()).hexdigest(), "url": name}

icon = root / "apps/m_tube/icon.png"
iconfields = {}
if icon.is_file() and icon.stat().st_size <= 128 * 1024:
    shutil.copyfile(icon, out / "m_tube.png")
    iconfields = {"icon": "m_tube.png", "iconSha256": hashlib.sha256(icon.read_bytes()).hexdigest()}
catalog = {"schema": 2, "components": [
    {"id": app["id"], "kind": "app", "title": "M_Tube (validation candidate)",
     "description": "ID7 Bube-derived video decoder with BMW native AAC route. Stationary vehicle validation only.",
     "version": app["version"], "mguHmi": ["ID7"], "uninstallable": True,
     "requires": repo["apps"]["requires"], "artifact": artifact(appname), **iconfields},
    {"id": tool["id"], "kind": "tool", "title": tool["title"], "description": tool["description"],
     "version": tool["version"], "mguHmi": ["ID7"], "uninstallable": True,
     "requires": {"mgu-python": "1.0.3"}, "artifact": artifact(toolname)}
]}
# Ship exact corresponding modified GPL source, not just a branch link.
source = root / "local-bube-source"
with gzip.GzipFile(out / "m-tube-ytplay-source.tar.gz", "wb", mtime=0) as gz:
    with tarfile.open(fileobj=gz, mode="w") as t:
        for name in ("ytplay.c", "ring.c", "ring.h", "util.c", "util.h", "BUILD.md"):
            t.add(source / name, arcname=name, recursive=False)
        t.add(toolroot / "BUBE-COPYING", arcname="COPYING", recursive=False)
(out / "catalog.json").write_text(json.dumps(catalog, indent=2) + "\n")
(out / "READ-ME-FIRST.txt").write_text(f"""M_Tube V{app["version"]} — local validation candidate
NOT a public release. Integrated engine candidate; vehicle playback unverified.
The OAP package omits BMW's SDK. The MGU Store supplies it from stock firmware.
The included player launches the Bube-derived decoder as an app-owned process; no privileged service.
The original Bube decoder has passed a separate local HTTPS bench test.
This candidate does not prove live YouTube playback or native Android Auto focus.
Use only for stationary vehicle validation; do not install if the Store reports
incompatible firmware or missing dependencies. No forced installation.
Keep the existing renderer/Python/cluster dependencies on a compatible supported source.
The folder catalog.json is a local Store source; see Store documentation.
If an earlier m_tube 1.0.0 is installed, do not force an overwrite.
Uses Bube's public H264/AAC selection and normal Python API for acquisition, exact-runtime stdlib optimization and optional Google account menu. Google OAuth credentials are not configured. The BMW OapGenericMedia output and complete AAC validation remain unchanged. Continuous BMW PCM playback is NOT included; authorized real source acquisition remains unverified. The source app is not listed in the public repository catalogue.
""")
for a in catalog["components"]:
    f = a["artifact"]
    assert artifact(f["name"]) == f
    print(a["id"], a["version"], f["size"], f["sha256"])
print("SDK-free OAP package and tool archive validated; local catalog staged.")
