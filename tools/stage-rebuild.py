#!/usr/bin/env python3
"""Stage a reproducible SDK-free UI preview. Never publish this as a Store release."""
import argparse, base64, json, pathlib, shutil, subprocess
PIN = "3ec77496db8683bb3d24ad3ac6facb05022625c4"
ROOT = pathlib.Path(__file__).resolve().parents[1]
def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--kit", required=True, type=pathlib.Path)
    parser.add_argument("--out", required=True, type=pathlib.Path)
    parser.add_argument("--photo", type=pathlib.Path, help="Owner-approved BMW dashboard source image")
    args = parser.parse_args()
    kit, out = args.kit.resolve(), args.out.resolve()
    if out.exists():
        raise SystemExit("Output must not exist")
    actual = subprocess.check_output(["git", "-C", str(kit), "rev-parse", "HEAD"], text=True).strip()
    if actual != PIN:
        raise SystemExit("Unexpected App Kit revision")
    if subprocess.check_output(["git", "-C", str(kit), "status", "--porcelain"], text=True).strip():
        raise SystemExit("App Kit checkout must be clean")
    out.mkdir(parents=True)
    shutil.copytree(kit/"kit", out/"kit", ignore=shutil.ignore_patterns("__pycache__", "oap-sdk", ".git", "node_modules"))
    shutil.copy2(kit/"LICENSE", out/"LICENSE-AppKit")
    app = out/"apps"/"tubehaus_mgu"
    shutil.copytree(ROOT/"apps"/"tubehaus_mgu", app)
    if args.photo:
        subprocess.run(["python3", str(ROOT/"tools"/"prepare-dashboard.py"), "--photo", str(args.photo.resolve()), "--out", str(app/"bmw-dashboard-photo.js")], check=True)
    icon = app/"icon.png.b64"
    data = base64.b64decode(icon.read_text(encoding="ascii").strip(), validate=True)
    if not data.startswith(b"\x89PNG\r\n\x1a\n") or len(data)>128*1024:
        raise SystemExit("Invalid app icon")
    (app/"icon.png").write_bytes(data)
    icon.unlink()
    spec = json.loads((app/"app.json").read_text(encoding="utf-8"))
    assert spec["id"] == "tubehaus_mgu" and spec["screens"][0]["kind"] == "canvas"
    # Preserve the SDK and platform protections. Only the upstream offline preview is requested.
    subprocess.run(["python3", str(out/"kit"/"tools"/"build.py"), "--preview-only", "tubehaus_mgu"], cwd=out, check=True)
    staged = out/"dist"/"tubehaus_mgu"/"source"
    assert (staged/"javascript"/"app.js").is_file()
    assert (staged/"javascript"/"native-host.js").is_file()
    assert (staged/"javascript"/"application.js").is_file()
    assert (staged/"javascript"/"kit"/"mgu.js").is_file()
    assert (staged/"package.json").is_file()
    if args.photo:
        assert (staged/"javascript"/"bmw-dashboard-photo.js").is_file()
        subprocess.run(["node", "-e", "const c=require(process.argv[1]); if(!c.hasPhoto()||c.generate(1600,600,\'m-dashboard\').length!==3840000||c.generate(320,120,\'m-dashboard\').length!==153600)process.exit(1);", str(staged/"javascript"/"carbon-texture.js")], check=True)
    shutil.copy2(ROOT/"STATUS.json", out/"STATUS.json")
    print("Validated offline UI staging; NOT an installable Store package.")
if __name__ == "__main__":
    main()
