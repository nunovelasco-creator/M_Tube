#!/usr/bin/env python3
"""Stage isolated V2 source candidates on a disposable, pinned V1.7.3 checkout.
No provider, player, V1 source, or catalog changes are made in main.
"""
import json,pathlib,shutil,sys,hashlib
core=pathlib.Path(__file__).resolve().parents[1]
root=pathlib.Path(sys.argv[1]).resolve()
source=root/'apps/m_tube'
assert json.loads((source/'app.json').read_text())['version']=='1.7.3'
def replace(p,old,new):
    s=p.read_text(encoding='utf-8-sig')
    if s.count(old)!=1: raise RuntimeError('source anchor changed: '+str(p)+' '+old[:100])
    p.write_text(s.replace(old,new),encoding='utf-8')
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
original={p.name:digest(p) for p in source.iterdir() if p.is_file()}
for app_id,google in [('m_tube_v2',False),('m_tube_v2_g',True)]:
    dest=root/'apps'/app_id
    if dest.exists():raise RuntimeError('candidate already exists')
    shutil.copytree(source,dest)
    for name in ['dkombi-settings.js','dkombi-layout.js','display-visibility.js','mgu-display-adapter.js']:
        shutil.copyfile(core/'src'/name,dest/name)
    spec=json.loads((dest/'app.json').read_text())
    title='M_Tube V2 G Alpha 3' if google else 'M_Tube V2 Alpha 3'
    spec.update(id=app_id, title=title, version='2.0.0-alpha.3', loggingId='MT2G' if google else 'MTV2', description='Experimental V2 candidate; physical qualification pending.')
    for screen in spec['screens']:screen['title']=title
    (dest/'app.json').write_text(json.dumps(spec,indent=2)+'\n')
    (dest/'version.js').write_text("'use strict';\nmodule.exports="+json.dumps(title.replace('M_Tube ',''))+";\n")
    (dest/'edition.js').write_text("'use strict';\nmodule.exports=Object.freeze("+json.dumps(dict(google=google,title=title,displayVersion=title.replace('M_Tube ','')))+");\n")
    p=dest/'settings-model.js'
    replace(p,"const all=Object.keys(rows)", "rows.clusterMedia=rows.clusterMedia.concat(require('./mgu-display-adapter').rows());\nconst all=Object.keys(rows)")
    p=dest/'screen.js'
    replace(p,'["clusterMediaDestination","kombiCover","kombiShade","kombiProgress","kombiPreview"]','["v2_enabled","v2_dkombiEnabled","v2_hudEnabled","kombiCover","kombiShade"]')
    replace(p,'["Pré-visualização na app","In-app preview",[]]];', '["Pré-visualização na app","In-app preview",[]],["DKOMBI · Texto","Cluster · Text",["v2_showTitle","v2_showArtist","v2_titlePx","v2_artistPx","v2_textMode"]],["DKOMBI · Tempo","Cluster · Time",["v2_showProgress","v2_showTime","v2_timePx","v2_barWidthPercent","v2_barHeightPx"]],["DKOMBI · Limites","Cluster · Limits",["v2_minTextPercent","v2_maxTitleChars","v2_maxArtistChars","kombiPreview"]]];')
    replace(p,"category==='hudSettings'?[1,2,3,5]:[0,4,5]","category==='hudSettings'?[1,2,3,5]:[0,6,7,8,4,5]")
    replace(p,'settingsPage===clusterPages.length-1','settingsPage===5')
    replace(p,'(settingsPage===0||settingsPage===4)','(settingsPage===0||settingsPage===4||settingsPage===8)')
    p=dest/'cluster-media.js'
    replace(p,"const mode=prefs.clusterMediaDestination,prefix=","const bridge=require('./mgu-display-adapter');\n if(!bridge.allowed(prefs,target))return null;\n prefs=bridge.effective(prefs);\n const mode=prefs.clusterMediaDestination,prefix=")
    replace(p,"return c.cover||c.shadow||c.progress||c.showTitle||c.showArtist?c:null;","const result=target==='panel'?bridge.track(prefs,c):c;\n return result.cover||result.shadow||result.progress||result.showTitle||result.showArtist||result.showTime?result:null;")
    p=dest/'cluster-media-controller.js'
    replace(p,"aligning=alignment===true;","const bridge=require('./mgu-display-adapter');\n  prefs=bridge.effective(prefs);\n  aligning=alignment===true&&bridge.allowed(prefs,'hud');")
    replace(p,"const calibrating=alignment===true&&target==='hud';","if(!bridge.allowed(prefs,target)){drop(target);if(target==='panel'){drop('panel-shade');shadeStatus='SHADE_OFF';}continue;}\n    const calibrating=alignment===true&&target==='hud';")
    replace(p,"if(!calibrating&&!track.progress&&!track.showTitle&&!track.showArtist","if(!calibrating&&!track.progress&&!track.showTitle&&!track.showArtist&&!track.showTime")
    replace(p,"track.progress?track.duration:null,track.progress?Math.floor(track.position):null","track.progress||track.showTime?track.duration:null,track.progress||track.showTime?Math.floor(track.position):null")
    replace(p,"track.textSize,picture&&","track.textSize,track.v2Metadata,picture&&")
    replace(p,"if(closed)return false;\n  const hudVisible", "if(closed)return false;\n  prefs=require('./mgu-display-adapter').effective(prefs);\n  const hudVisible")
    p=dest/'cluster-media-card.js'
    replace(p,"(titleOn||artistOn||track.progress)","(titleOn||artistOn||track.progress||track.showTime)")
    replace(p,"  function centered(value,n,y,color){","  if(track.v2Metadata){require('./mgu-display-adapter').draw(cv,w,h,track,size,white,dim,require('./m-progress'));return cv;}\n  function centered(value,n,y,color){")
    # Keep every existing source/provider file byte-identical except the explicit integration files.
    changed={'app.json','version.js','edition.js','settings-model.js','screen.js','cluster-media.js','cluster-media-controller.js','cluster-media-card.js'}
    assert all(digest(dest/name)==sha for name,sha in original.items() if name not in changed)
assert all(digest(source/name)==sha for name,sha in original.items())
# Adapt the disposable packaging tool to treat both candidate IDs as the same licensed app family.
p=root/'kit/tools/build.py'
s=p.read_text()
old="('m_tube', 'm_tube_g')"
assert s.count(old)>=3
p.write_text(s.replace(old,"('m_tube', 'm_tube_g', 'm_tube_v2', 'm_tube_v2_g')"))
print('Staged both V2 candidates; original and provider files preserved.')
