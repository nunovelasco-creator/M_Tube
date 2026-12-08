#!/usr/bin/env python3
"""Embed each available approved concept; never link missing files."""
from pathlib import Path
root=Path(__file__).resolve().parents[1]
folder=root/'docs/gallery/concepts'
names=('01-cockpit-concept.jpg','02-dkombi-concept.jpg','03-hud-concept.jpg','04-pt-concept-collage.jpg','05-en-concept-collage.jpg')
labels=('Cockpit and player concept','DKOMBI media card concept','HUD media card concept','Portuguese four-panel concept','English four-panel concept')
available=[(n,label) for n,label in zip(names,labels) if (folder/n).is_file() and (folder/n).stat().st_size>10000]
if not available:
    print('No approved concept files present; documentation left unchanged.')
    raise SystemExit(0)
for n,_ in available:
    assert (folder/n).read_bytes()[:3]==b'\xff\xd8\xff',n
start='<!-- mtube-concepts:start -->'
end='<!-- mtube-concepts:end -->'
caption='**AI-generated promotional illustrations — not vehicle photographs, actual screenshots, or proof of working playback.** Exact UI, controls, instrument indications and display placement may differ. Video playback and HUD adjustments are for parked use only.'
for filename,anchor,prefix,heading in [
 ('README.md','## Interface gallery','docs/gallery/concepts/','## Promotional illustrations'),
 ('docs/GALLERY.md','## V1.6.1 — current settings renderer captures','gallery/concepts/','## Promotional illustrations'),
 ('docs/USER-GUIDE.md','## 1. Installation and first launch','gallery/concepts/','## Visual overview (concept artwork)'),
 ('docs/gallery/concepts/README.md','Approved asset filenames:','','## Approved illustrations')]:
    p=root/filename
    t=p.read_text()
    if start in t: t=t[:t.index(start)]+t[t.index(end)+len(end):].lstrip('\n')
    assert anchor in t,filename
    pictures='\n\n'.join(f'### {label}\n\n![{label}]({prefix}{n})' for n,label in available)
    block=f'{start}\n{heading}\n\n{caption}\n\n{pictures}\n\n{end}\n\n'
    p.write_text(t.replace(anchor,block+anchor,1))
print(f'Linked {len(available)} of {len(names)} approved concept illustrations.')
