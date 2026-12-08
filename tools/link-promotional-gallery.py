#!/usr/bin/env python3
"""Insert concept images only when all three approved asset files exist."""
from pathlib import Path
root=Path(__file__).resolve().parents[1]
folder=root/'docs/gallery/concepts'
names=('01-cockpit-concept.jpg','02-dkombi-concept.jpg','03-hud-concept.jpg')
if not all((folder/n).is_file() and (folder/n).stat().st_size>10000 for n in names):
    print('Waiting for all three approved concept illustrations; documentation left unchanged.')
    raise SystemExit(0)
for n in names:
    assert (folder/n).read_bytes()[:3]==b'\xff\xd8\xff',n
start='<!-- mtube-concepts:start -->'
end='<!-- mtube-concepts:end -->'
caption='**AI-generated promotional illustrations — not vehicle photographs, actual screenshots, or proof of working playback.** Exact UI and display placement may differ.'
for filename,anchor,prefix,heading in [
 ('README.md','## Interface gallery','docs/gallery/concepts/','## Promotional illustrations'),
 ('docs/GALLERY.md','## Software captures','gallery/concepts/','## Promotional illustrations'),
 ('docs/USER-GUIDE.md','## 1. Installation and first launch','gallery/concepts/','## Visual overview (concept artwork)'),
 ('docs/gallery/concepts/README.md','Approved asset filenames:','','## Approved illustrations')]:
    p=root/filename
    t=p.read_text()
    if start in t: t=t[:t.index(start)]+t[t.index(end)+len(end):].lstrip('\n')
    assert anchor in t,filename
    block=f'{start}\n{heading}\n\n{caption}\n\n![Cockpit concept]({prefix}{names[0]})\n\n| DKOMBI concept | HUD concept |\n| --- | --- |\n| ![DKOMBI concept]({prefix}{names[1]}) | ![HUD concept]({prefix}{names[2]}) |\n\n{end}\n\n'
    p.write_text(t.replace(anchor,block+anchor,1))
print('All three concept illustrations linked in the public README, gallery and user guide.')
