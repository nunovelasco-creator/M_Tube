#!/usr/bin/env python3
"""Import the first <=10 seconds of a media file you have permission to reproduce."""
import argparse, json, pathlib, re, subprocess, tempfile, shutil, wave
def prepare(source,root,vid,seconds):
    if not re.fullmatch(r"[A-Za-z0-9_-]{11}",vid) or not 0<seconds<=10:raise ValueError("Invalid id or duration")
    source=source.resolve(strict=True)
    if not source.is_file():raise ValueError("Local file required")
    root.mkdir(parents=True,exist_ok=True)
    target=root/vid
    if target.exists():raise FileExistsError(target)
    d=pathlib.Path(tempfile.mkdtemp(prefix=".prepare-",dir=root))
    try:
        common=["ffmpeg","-nostdin","-hide_banner","-loglevel","error","-protocol_whitelist","file,pipe","-i",str(source),"-t",str(seconds)]
        subprocess.run(common+["-map","0:v:0","-an","-sn","-dn","-vf","fps=10,scale=320:176:force_original_aspect_ratio=decrease,pad=320:176:(ow-iw)/2:(oh-ih)/2,setsar=1","-c:v","libx264","-profile:v","baseline","-pix_fmt","yuv420p","-g","10","-bf","0","-f","mpegts",str(d/"clip.ts")],check=True,timeout=60)
        pcm=subprocess.check_output(common+["-map","0:a:0","-vn","-sn","-dn","-ac","2","-ar","44100","-f","s16le","pipe:1"],timeout=60)
        if not pcm or len(pcm)>1764000 or len(pcm)%4:raise ValueError("Invalid audio")
        with wave.open(str(d/"audio.wav"),"wb") as w:
            w.setnchannels(2);w.setsampwidth(2);w.setframerate(44100);w.writeframes(pcm)
        if not 0<(d/"clip.ts").stat().st_size<=4*1024*1024:raise ValueError("Clip exceeds limit")
        prefix="mgu/media/"+vid+"/"
        meta={"schema":1,"id":vid,"authorized":True,"seconds":len(pcm)/176400,"videoTs":prefix+"clip.ts","audioUrl":prefix+"audio.wav"}
        (d/"manifest.json").write_text(json.dumps(meta,indent=2)+"\n",encoding="utf-8")
        d.rename(target)
    finally:
        if d.exists():shutil.rmtree(d)
    return target
if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("source",type=pathlib.Path);p.add_argument("id");p.add_argument("--root",type=pathlib.Path,required=True);p.add_argument("--seconds",type=float,default=10);p.add_argument("--authorized",action="store_true",required=True);a=p.parse_args()
    print(prepare(a.source,a.root,a.id,a.seconds))
