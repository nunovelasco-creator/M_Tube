#!/usr/bin/env python3
"""Package the original TubeHaus GPLv3 core, without its optional solver."""
import pathlib,hashlib
root=pathlib.Path(__file__).resolve().parents[1]
vendor=root/'vendor/tubehaus'
src=vendor/'engine.js'
raw=src.read_bytes()
assert hashlib.sha1(b'blob '+str(len(raw)).encode()+b'\0'+raw).hexdigest()=='53d9c6c0abcc85fe032deacb84f3c8e470ef03f7'
marker=b"// ------------------------------------------------------------------------------ yt-dlp's EJS solver"
assert raw.count(marker)==1
app=root/'apps/m_tube'
(app/'tubehaus-core.js').write_bytes(raw.split(marker)[0])
notice=app/'NOTICE'
text=notice.read_text() if notice.exists() else ''
notice.write_text(text+'\nTubeHaus engine V13 (GPLv3), upstream biolend83/tubehaus, commit 63ccbfaa25f43c389a53efee94e8e420e0c45939. Original core with optional solver omitted; source and license: https://github.com/nunovelasco-creator/M_Tube/tree/candidate/tubehaus-upstream-engine/vendor/tubehaus\n')
