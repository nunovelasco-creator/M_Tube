#!/usr/bin/env python3
"""Stage a private, unvalidated Store source-tree candidate; never install or publish."""
import argparse, base64, json, pathlib, shutil, subprocess
PIN = "3ec77496db8683bb3d24ad3ac6facb05022625c4"
ROOT = pathlib.Path(__file__).resolve().parents[1]
def main():
    p=argparse.ArgumentParser()
    p.add_argument("--kit", required=True, type=pathlib.Path)
    p.add_argument("--out", required=True, type=pathlib.Path)
    a=p.parse_args()
    kit=a.kit.resolve(); out=a.out.resolve()
    if out.exists(): raise SystemExit("Output must not exist")
    actual=subprocess.check_output(["git","-C",str(kit),"rev-parse","HEAD"],text=True).strip()
    if actual!=PIN: raise SystemExit("Wrong App Kit revision")
    if subprocess.check_output(["git","-C",str(kit),"status","--porcelain"],text=True).strip(): raise SystemExit("App Kit checkout must be clean")
    out.mkdir(parents=True)
    shutil.copytree(kit/"kit",out/"kit",ignore=shutil.ignore_patterns("__pycache__","oap-sdk",".git","node_modules"))
    shutil.copy2(kit/"LICENSE",out/"LICENSE-AppKit")
    shutil.copytree(ROOT/"apps"/"tubehaus_mgu",out/"apps"/"tubehaus_mgu")
    shutil.copy2(ROOT/"packaging"/"mgu-repo.json",out/"mgu-repo.json")
    shutil.copy2(ROOT/"packaging"/"README.md",out/"README.md")
    icon=out/"apps"/"tubehaus_mgu"/"icon.png.b64"
    data=base64.b64decode(icon.read_text(encoding="ascii").strip(),validate=True)
    if not data.startswith(b"\x89PNG\r\n\x1a\n") or len(data)>128*1024: raise SystemExit("Invalid Store icon")
    icon.with_name("icon.png").write_bytes(data)
    icon.unlink()
    spec=out/"apps"/"tubehaus_mgu"/"app.json"
    app=json.loads(spec.read_text(encoding="utf-8"))
    app["title"]="TubeHaus MGU — UI Preview"
    app["description"]="Experimental UI only. Native video and audio disabled. Not a validated in-car release."
    spec.write_text(json.dumps(app,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    subprocess.run(["python3",str(out/"kit"/"tools"/"build.py"),"--preview-only","tubehaus_mgu"],cwd=out,check=True)
    shutil.rmtree(out/"dist",ignore_errors=True)
    print("Staged source candidate; not an installable release:",out)
if __name__=="__main__": main()
