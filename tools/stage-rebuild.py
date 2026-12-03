#!/usr/bin/env python3
"""Stage an SDK-free UI/audio trial. No video playback or in-car validation claimed."""
import argparse, base64, json, pathlib, shutil, subprocess
PIN = "3ec77496db8683bb3d24ad3ac6facb05022625c4"
ROOT = pathlib.Path(__file__).resolve().parents[1]
def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--kit", required=True, type=pathlib.Path)
    parser.add_argument("--out", required=True, type=pathlib.Path)
    parser.add_argument("--package", action="store_true", help="Build a complete SDK-free OAP trial archive")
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
    for font in (ROOT/"packaging"/"fonts").iterdir():
        shutil.copy2(font, out/"kit"/"runtime"/"fonts"/font.name)
    subprocess.run(["python3", str(ROOT/"tools"/"patch-av-transport.py"), str(out)], check=True)
    subprocess.run(["python3", str(ROOT/"tools"/"patch-native-images.py"), str(out)], check=True)
    subprocess.run(["python3", str(ROOT/"tools"/"patch-app-area.py"), str(out)], check=True)
    subprocess.run(["python3", str(ROOT/"tools"/"patch-app-controller.py"), str(out)], check=True)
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
    if args.package:
        if not args.photo:
            raise SystemExit("Approved background required for trial package")
        builder = out/"kit"/"tools"/"build.py"
        code = builder.read_text(encoding="utf-8")
        def patch(old,new):
            nonlocal code
            if code.count(old)!=1:
                raise SystemExit("Unexpected pinned builder source: "+old)
            code = code.replace(old,new)
        patch("def build(app_id, language='en', preview_only=False):","def build(app_id, language='en', preview_only=False, sdk_free=False):")
        patch("if not preview_only and not all(","if not preview_only and not sdk_free and not all(")
        patch("    if spec.get('autostart'):\n","    pkg['mguHmi'] = spec.get('mguHmi', ['ID7'])\n    if spec.get('internet'):\n        pkg['mguInternet'] = True\n    if spec.get('autostart'):\n")
        patch("    shutil.copy(os.path.join(SDK, 'index.js'), os.path.join(src, 'node_modules', 'oap-sdk', 'index.js'))\n    shutil.copy(os.path.join(SDK, 'package.json'), os.path.join(src, 'node_modules', 'oap-sdk', 'package.json'))","    if sdk_free:\n        shutil.rmtree(os.path.join(src, 'node_modules'))\n    else:\n        shutil.copy(os.path.join(SDK, 'index.js'), os.path.join(src, 'node_modules', 'oap-sdk', 'index.js'))\n        shutil.copy(os.path.join(SDK, 'package.json'), os.path.join(src, 'node_modules', 'oap-sdk', 'package.json'))")
        patch("    parser.add_argument('--preview-only',","    parser.add_argument('--sdk-free', action='store_true', help='Build archive without redistributing BMW SDK')\n    parser.add_argument('--preview-only',")
        patch("build(i, args.language, preview_only=args.preview_only)","build(i, args.language, preview_only=args.preview_only, sdk_free=args.sdk_free)")
        builder.write_text(code, encoding="utf-8")
    # No modifications to vehicle firmware, display authorization or the donor SDK.
    subprocess.run(["python3", str(out/"kit"/"tools"/"build.py"), "--sdk-free" if args.package else "--preview-only", "tubehaus_mgu"], cwd=out, check=True)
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
    print("SDK-free trial archive built; verify archive before delivery." if args.package else "Validated offline UI staging; NOT an installable Store package.")
if __name__ == "__main__":
    main()
