#!/usr/bin/env python3
"""Stage an experimental Store source tree with a reproducible SDK-free package check."""
import argparse, base64, hashlib, json, pathlib, shutil, subprocess
PIN = "3ec77496db8683bb3d24ad3ac6facb05022625c4"
CODEC_PIN = "78b3a951da22ba338959b92ccbc83ede7cc6289c"
ROOT = pathlib.Path(__file__).resolve().parents[1]
def patch_video_kit(out):
    manifest=json.loads((ROOT/"packaging"/"video-kit-patch.json").read_text(encoding="utf-8"))
    if manifest["baseRevision"]!=PIN: raise SystemExit("Video patch revision mismatch")
    for item in manifest["files"]:
        target=out/item["path"]
        raw=target.read_bytes()
        blob=hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\x00"+raw).hexdigest()
        if blob!=item["baseBlob"]: raise SystemExit("Unexpected App Kit file: "+item["path"])
        content=raw.decode("utf-8")
        for op in item["operations"]:
            if content.count(op["old"])!=op["count"]: raise SystemExit("Video patch does not apply: "+item["path"])
            content=content.replace(op["old"],op["new"])
        target.write_bytes(content.encode("utf-8"))
def main():
    p=argparse.ArgumentParser()
    p.add_argument("--kit", required=True, type=pathlib.Path)
    p.add_argument("--out", required=True, type=pathlib.Path)
    p.add_argument("--codec", required=True, type=pathlib.Path)
    p.add_argument("--beta", action="store_true")
    p.add_argument("--player", type=pathlib.Path, help="Verified standalone tool files; required for a publishable V2.6B")
    a=p.parse_args()
    kit=a.kit.resolve(); out=a.out.resolve()
    if out.exists(): raise SystemExit("Output must not exist")
    actual=subprocess.check_output(["git","-C",str(kit),"rev-parse","HEAD"],text=True).strip()
    if actual!=PIN: raise SystemExit("Wrong App Kit revision")
    if subprocess.check_output(["git","-C",str(kit),"status","--porcelain"],text=True).strip(): raise SystemExit("App Kit checkout must be clean")
    codec=a.codec.resolve()
    if subprocess.check_output(["git","-C",str(codec),"rev-parse","HEAD"],text=True).strip()!=CODEC_PIN: raise SystemExit("Wrong codec revision")
    if subprocess.check_output(["git","-C",str(codec),"status","--porcelain"],text=True).strip(): raise SystemExit("Codec checkout must be clean")
    wasm=(codec/"apps"/"media"/"h264.wasm").read_bytes()
    if not wasm.startswith(b"\x00asm\x01\x00\x00\x00") or len(wasm)>1024*1024: raise SystemExit("Invalid decoder WASM")
    blob=hashlib.sha1(b"blob "+str(len(wasm)).encode()+b"\x00"+wasm).hexdigest()
    if blob!=subprocess.check_output(["git","-C",str(codec),"rev-parse",CODEC_PIN+":apps/media/h264.wasm"],text=True).strip(): raise SystemExit("Codec binary hash mismatch")
    out.mkdir(parents=True)
    shutil.copytree(kit/"kit",out/"kit",ignore=shutil.ignore_patterns("__pycache__","oap-sdk",".git","node_modules"))
    shutil.copy2(kit/"LICENSE",out/"LICENSE-AppKit")
    patch_video_kit(out)
    # Bake Latin glyphs before distribution; no font rasterizer needed on the MGU.
    import importlib.util
    bake_path=out/'kit'/'tools'/'bake_fonts.py'
    spec_bake=importlib.util.spec_from_file_location('bake_latin',bake_path)
    baker=importlib.util.module_from_spec(spec_bake); spec_bake.loader.exec_module(baker)
    font=pathlib.Path('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf')
    if not font.is_file(): raise SystemExit('DejaVu Sans build font missing')
    chars=baker.TEXT+''.join(chr(c) for c in range(0xc0,0x250))+'⏻'
    sizes=[baker.bake(str(font),None,n,chars) for n in (18,24,32,44)]
    assert all(all(ord(c) in v['glyphs'] and v['glyphs'][ord(c)][2]>0 for c in 'ãõÃÕáàâéêíóôúçÇ') for v in sizes)
    (out/'kit'/'runtime'/'fonts'/'latin.json').write_text(json.dumps({'family':'latin','source':'DejaVu Sans','cacheKey':'tubehaus-latin-v1','sizes':sizes},separators=(',',':')),encoding='utf-8')
    shutil.copy2('/usr/share/doc/fonts-dejavu-core/copyright',out/'LICENSE-LatinAtlas')
    shutil.copy2(ROOT/"packaging"/"LICENSE-MediaClient",out/"LICENSE-MediaClient")
    shutil.copytree(ROOT/"apps"/"tubehaus_mgu",out/"apps"/"tubehaus_mgu")
    adir=out/"apps"/"tubehaus_mgu"
    for legacy in ("bube-client.js", "bube-video.js"):
        (adir/legacy).unlink(missing_ok=True)
    (adir/"h264.wasm").write_bytes(wasm)
    (adir/"NOTICE").write_text("Bundled decoder code: MGU Media Client, MIT; tinyh264 WASM, Apache-2.0.\nPinned source: "+CODEC_PIN+"\n\n"+(ROOT/"packaging"/"LICENSE-MediaClient").read_text(encoding="utf-8")+"\n"+(ROOT/"packaging"/"LICENSE-tinyh264").read_text(encoding="utf-8"),encoding="utf-8")
    shutil.copy2(ROOT/"packaging"/"LICENSE-tinyh264",out/"LICENSE-tinyh264")
    shutil.copy2(ROOT/"packaging"/"mgu-repo.json",out/"mgu-repo.json")
    if a.player:
        src=a.player.resolve()
        dst=out/"native"/"tubehaus-player"
        dst.mkdir(parents=True)
        component=json.loads((ROOT/"native"/"tubehaus-player"/"component.json").read_text())
        for entry in component["files"]:
            name=entry["path"]
            data=src/name
            if not data.is_file() or data.is_symlink() or data.stat().st_size>16*1024*1024: raise SystemExit("Invalid independent player file: "+name)
            shutil.copy2(data,dst/name)
        shutil.copy2(ROOT/"native"/"tubehaus-player"/"component.json",dst/"component.json")
    shutil.copy2(ROOT/"packaging"/"README.md",out/"README.md")
    # The upstream builder copies .js only, so stage the CommonJS local decoder under that extension.
    decoder=out/"apps"/"tubehaus_mgu"/"local-player.cjs"
    if decoder.exists(): decoder.rename(decoder.with_suffix(".js"))
    icon=out/"apps"/"tubehaus_mgu"/"icon.png.b64"
    data=base64.b64decode(icon.read_text(encoding="ascii").strip(),validate=True)
    if not data.startswith(b"\x89PNG\r\n\x1a\n") or len(data)>128*1024: raise SystemExit("Invalid Store icon")
    icon.with_name("icon.png").write_bytes(data)
    icon.unlink()
    spec=out/"apps"/"tubehaus_mgu"/"app.json"
    app=json.loads(spec.read_text(encoding="utf-8"))
    app["title"]=app["title"] if a.beta else "TubeHaus MGU — UI Preview"
    app["description"]="Experimental ID7: independent thumbnails and TubeHaus video worker. No Bube runtime dependency; vehicle playback and synchronized audio unverified." if a.beta else "Experimental media source candidate; not validated on a vehicle."
    spec.write_text(json.dumps(app,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    # Keep normal builds dependent on the real donor SDK. The desktop path omits it,
    # as permitted by the Store publishing protocol; it never creates a fake SDK.
    builder=out/"kit"/"tools"/"build.py"
    code=builder.read_text(encoding="utf-8")
    def replace_once(old,new):
        nonlocal code
        if code.count(old)!=1: raise SystemExit("Unexpected builder source: "+old)
        code=code.replace(old,new)
    replace_once("def build(app_id, language='en', preview_only=False):","def build(app_id, language='en', preview_only=False, sdk_free=False):")
    replace_once("if not preview_only and not all(","if not preview_only and not sdk_free and not all(")
    replace_once("    if spec.get('autostart'):\n","    pkg['mguHmi'] = spec.get('mguHmi', ['ID7'])\n    if spec.get('internet'):\n        pkg['mguInternet'] = True\n    if spec.get('autostart'):\n")
    replace_once("    shutil.copy(os.path.join(SDK, 'index.js'), os.path.join(src, 'node_modules', 'oap-sdk', 'index.js'))\n    shutil.copy(os.path.join(SDK, 'package.json'), os.path.join(src, 'node_modules', 'oap-sdk', 'package.json'))","    if sdk_free:\n        shutil.rmtree(os.path.join(src, 'node_modules'))\n    else:\n        shutil.copy(os.path.join(SDK, 'index.js'), os.path.join(src, 'node_modules', 'oap-sdk', 'index.js'))\n        shutil.copy(os.path.join(SDK, 'package.json'), os.path.join(src, 'node_modules', 'oap-sdk', 'package.json'))")
    replace_once("    parser.add_argument('--preview-only',","    parser.add_argument('--sdk-free', action='store_true', help='Build archives without redistributing BMW SDK')\n    parser.add_argument('--preview-only',")
    replace_once("build(i, args.language, preview_only=args.preview_only)","build(i, args.language, preview_only=args.preview_only, sdk_free=args.sdk_free)")
    builder.write_text(code,encoding="utf-8")
    subprocess.run(["python3",str(builder),"--preview-only","tubehaus_mgu"],cwd=out,check=True)
    shutil.rmtree(out/"dist",ignore_errors=True)
    print("Staged source candidate; not an installable release:",out)
if __name__=="__main__": main()
