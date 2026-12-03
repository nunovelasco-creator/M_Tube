#!/usr/bin/env python3
"""Build a panoramic asset from the owner-approved BMW photo, P90518071."""
import argparse, base64, hashlib, io, json, pathlib
from PIL import Image, ImageOps, ImageEnhance
SOURCE = "https://mediapool.bmwgroup.com/cache/P9/202308/P90518071/P90518071-the-new-bmw-x6-m-competition-08-23-2248px.jpg"
def main():
    p = argparse.ArgumentParser()
    p.add_argument("--photo", required=True, type=pathlib.Path)
    p.add_argument("--out", required=True, type=pathlib.Path)
    a = p.parse_args()
    raw = a.photo.read_bytes()
    if not 20000 <= len(raw) <= 12*1024*1024:
        raise SystemExit("Unexpected source image size")
    with Image.open(io.BytesIO(raw)) as im:
        im = ImageOps.exif_transpose(im).convert("RGB")
        if im.width < 1200 or im.height < 500 or im.width > 6000 or im.height > 6000:
            raise SystemExit("Unexpected source image geometry")
        full = ImageOps.fit(im,(1600,600),method=Image.Resampling.LANCZOS,centering=(.5,.4))
        # No stretching, preserve the illuminated M strip. Subtle darkening keeps menus readable.
        full = ImageEnhance.Brightness(full).enhance(.82)
        preview = full.resize((320,120),Image.Resampling.LANCZOS)
    def jpeg(im,quality):
        b=io.BytesIO()
        im.save(b,format="JPEG",quality=quality,optimize=True)
        if b.tell()>512*1024: raise SystemExit("Dashboard image too large")
        return base64.b64encode(b.getvalue()).decode("ascii")
    payload={"source":SOURCE,"sourceSHA256":hashlib.sha256(raw).hexdigest(),"full":jpeg(full,85),"preview":jpeg(preview,80)}
    a.out.write_text("'use strict';\nmodule.exports="+json.dumps(payload,separators=(",",":"))+";\n",encoding="utf-8")
    print("Prepared exact BMW PressClub photograph P90518071; SHA256:",payload["sourceSHA256"])
if __name__=="__main__":
    main()
