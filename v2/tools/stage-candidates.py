#!/usr/bin/env python3
"""Stage isolated V2 source candidates on a disposable, pinned V1.7.3 checkout.
No provider, player, V1 source, or catalog changes are made in main.
"""
import json,pathlib,shutil,sys,hashlib
core=pathlib.Path(__file__).resolve().parents[1]
root=pathlib.Path(sys.argv[1]).resolve()
source=root/'apps/m_tube'
version=sys.argv[2] if len(sys.argv)>2 else '2.0.0-alpha.3'
assert version in ('2.0.0-alpha.3','2.0.3')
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
    for name in ['dkombi-settings.js','dkombi-layout.js','display-visibility.js','mgu-display-adapter.js','next-audio-cache.js','playback-policy.js','recovery-adapter.js','metrics.js']:
        shutil.copyfile(core/'src'/name,dest/name)
    # Normalize the external server metadata only in the two disposable V2 apps.
    replace(dest/'tubehaus-external.js'," const formats=(Array.isArray(d.adaptiveFormats)?d.adaptiveFormats:[]).filter(f=>f&&f.url&&!f.signatureCipher&&!f.cipher&&!f.drmFamilies&&!f.licenseInfos&&!f.hasDrm).map(f=>{const type=String(f.type||f.mimeType||'');const mime=type.split(';')[0],codec=/codecs=\"([^\"]+)\"/.exec(type),height=Number(f.height)||Number(String(f.resolution||'').replace(/p.*$/,''))||0;let url=f.url;let isSabr=false;try{isSabr=new URL(url,o.server).pathname==='/companion/sabr';if(isSabr!==!!o.sabrTransport)return null;url=media.register(url,new URL(o.server).origin,{id,itag:f.itag});}catch(e){if(isSabr||o.sabrTransport)return null;}return {url,mime,codecs:codec?codec[1]:String(f.encoding||''),width:Number(f.width)||0,height,fps:Number(f.fps)||30,bitrate:Number(f.bitrate)||0,contentLength:Number(f.clen||f.contentLength)||0};}).filter(Boolean);\n // Only clear direct URLs and exact registered companion URLs are admitted.\n trace(o,'SERVER_FORMATS_'+Math.min(999,formats.length));\n"," const adaptive=Array.isArray(d.adaptiveFormats)?d.adaptiveFormats:[];\n const streams=Array.isArray(d.formatStreams)?d.formatStreams:[];\n const sabr=o.sabrTransport===true;\n const formats=[],seen=new Set(),counts={sabr:0,plain:0,policy:0,route:0,metadata:0};\n for(const f of adaptive.slice(0,128).concat(streams.slice(0,128))){\n  if(!f||typeof f.url!=='string'||f.signatureCipher||f.cipher||f.drmFamilies||f.licenseInfos||f.hasDrm){counts.policy++;continue;}\n  let u;try{u=new URL(f.url,o.server);}catch(e){counts.route++;continue;}\n  const isSabr=u.pathname==='/companion/sabr';\n  counts[isSabr?'sabr':'plain']++;\n  if(isSabr!==sabr)continue;\n  const type=String(f.type||f.mimeType||'');\n  const mime=type.split(';')[0].trim().toLowerCase();\n  const codec=/codecs\\s*=\\s*(?:\"([^\"]+)\"|([^;\\s]+))/i.exec(type);\n  const codecs=(codec?(codec[1]||codec[2]):String(f.encoding||'')).trim().toLowerCase();\n  if(!['audio/mp4','video/mp4','video/webm'].includes(mime)||!codecs){counts.metadata++;continue;}\n  let url=f.url;\n  try{url=media.register(url,new URL(o.server).origin,{id,itag:f.itag});}\n  catch(e){if(isSabr){counts.route++;continue;}}\n  const key=url+'|'+mime+'|'+codecs;\n  if(seen.has(key))continue;\n  seen.add(key);\n  formats.push({url,mime,codecs,width:Number(f.width)||0,height:Number(f.height)||Number(String(f.resolution||'').replace(/p.*$/,''))||0,fps:Number(f.fps)||30,bitrate:Number(f.bitrate)||0,contentLength:Number(f.clen||f.contentLength)||0});\n }\n trace(o,'SERVER_ADAPTIVE_'+Math.min(999,adaptive.length));\n trace(o,'SERVER_FORMATSTREAMS_'+Math.min(999,streams.length));\n trace(o,'SERVER_SABR_ADVERTISED_'+counts.sabr);\n trace(o,'SERVER_PLAIN_ADVERTISED_'+counts.plain);\n trace(o,'SERVER_POLICY_REJECTED_'+counts.policy);\n trace(o,'SERVER_ROUTE_REJECTED_'+counts.route);\n trace(o,'SERVER_METADATA_REJECTED_'+counts.metadata);\n trace(o,'SERVER_FORMATS_'+formats.length);\n if(sabr&&counts.sabr===0)trace(o,'SERVER_SABR_NOT_ADVERTISED','ERROR');\n else if(sabr&&formats.length===0)trace(o,'SERVER_SABR_NONE_USABLE','ERROR');\n")
    replace(dest/'audio-spool.js'," const expected=o.bytes,started=Date.now();"," const expected=o.bytes,started=Date.now();\n trace(registered?(u.pathname==='/companion/sabr'?'AUDIO_ROUTE_SERVER_SABR':'AUDIO_ROUTE_SERVER_PROXY'):'AUDIO_ROUTE_ORIGIN');")
    replace(dest/'audio-spool.js',"   trace('HTTP_'+r.statusCode);","   trace('HTTP_'+r.statusCode);\n   trace('AUDIO_HEADERS_MS_'+Math.min(999999,Date.now()-started));")
    replace(dest/'audio-spool.js',"    if(!accepted){firstAt=Date.now();trace('AUDIO_FIRST_BYTES');}","    if(!accepted){firstAt=Date.now();trace('AUDIO_FIRST_BYTES');trace('AUDIO_FIRST_BYTES_MS_'+Math.min(999999,firstAt-started));}")
    replace(dest/'audio-spool.js',"  trace('AUDIO_RATE_KBPS_'+Math.min(999999,Math.round(p.bytesPerSecond/1024)));","  trace('AUDIO_RATE_KBPS_'+Math.min(999999,Math.round(p.bytesPerSecond/1024)));\n  trace('AUDIO_RATE_BYTES_S_'+Math.min(999999999,p.bytesPerSecond));")
    replace(dest/'aac-file.js',"      if(typeof o.beforePlay==='function'){update('video-buffer');await o.beforePlay();}","      trace('OAP_AAC_PREFIX_READY_MS_'+Math.min(999999,Date.now()-startedAt));\n      if(typeof o.beforePlay==='function'){const wait=Date.now();update('video-buffer');await o.beforePlay();trace('OAP_VIDEO_WAIT_MS_'+Math.min(999999,Date.now()-wait));}")
    replace(dest/'aac-file.js',"   if(typeof o.beforePlay==='function'){update('video-buffer');await o.beforePlay();if(!allowed())return {reason:reason};}","   trace('OAP_AAC_FULL_READY_MS_'+Math.min(999999,Date.now()-startedAt));\n   if(typeof o.beforePlay==='function'){const wait=Date.now();update('video-buffer');await o.beforePlay();trace('OAP_VIDEO_WAIT_MS_'+Math.min(999999,Date.now()-wait));if(!allowed())return {reason:reason};}")
    replace(dest/'tubehaus-direct-engine.js'," const formats=[];\n for(const f of Array.from(v.video||[]).concat(Array.from(v.audio||[]))){"," const formats=[],diagnostics={audioAac:0,audioOther:0,audioUnknownLength:0,videoEligible:0};\n for(const f of Array.from(v.video||[]).concat(Array.from(v.audio||[]))){")
    replace(dest/'tubehaus-direct-engine.js',"  if(!a&&!p)continue;\n  const bytes=Number(f.contentLength);if(a&&(!Number.isSafeInteger(bytes)||bytes<=0||bytes>require('./audio-spool').MAX_BYTES))continue;","  if(a)diagnostics.audioAac++;else if(f.mime.indexOf('audio/')===0)diagnostics.audioOther++;\n  if(p)diagnostics.videoEligible++;\n  if(!a&&!p)continue;\n  const bytes=Number(f.contentLength);if(a&&(!Number.isSafeInteger(bytes)||bytes<=0||bytes>require('./audio-spool').MAX_BYTES)){diagnostics.audioUnknownLength++;continue;}")
    replace(dest/'tubehaus-direct-engine.js'," if(!audios.length||kind==='av'&&!videos.length)throw fail('tubehaus-format-unavailable');"," trace(options||{},'SERVER_AAC_RECOGNIZED_'+diagnostics.audioAac);\n trace(options||{},'SERVER_OTHER_AUDIO_CODEC_'+diagnostics.audioOther);\n trace(options||{},'SERVER_AAC_SIZE_REJECTED_'+diagnostics.audioUnknownLength);\n trace(options||{},'SERVER_VIDEO_ELIGIBLE_'+diagnostics.videoEligible);\n if(!audios.length||kind==='av'&&!videos.length)throw fail('tubehaus-format-unavailable');")
    replace(dest/'tubehaus-external.js',"  if(!['audio/mp4','video/mp4','video/webm'].includes(mime)||!codecs){counts.metadata++;continue;}","  if(mime==='audio/webm'&&codecs==='opus'){trace(o,'SERVER_AUDIO_OPUS_WEBM_UNSUPPORTED','INFO');}\n  if(!['audio/mp4','video/mp4','video/webm'].includes(mime)||!codecs){counts.metadata++;continue;}")
    spec=json.loads((dest/'app.json').read_text())
    title='M_Tube V2 G Alpha 3' if google else 'M_Tube V2 Alpha 3'
    spec.update(id=app_id, title=title, version=version, loggingId='MT2G' if google else 'MTV2', description='M_Tube Playback Engine 2.0; existing TubeHaus V13 provider unchanged; experimental candidate; physical qualification pending.')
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
    p=dest/'application.js'
    replace(p,"return Object.assign(prefs.snapshot(),alignmentActive()&&hudDraft||{},shadeActive()&&shadeDraft||{});","return require('./mgu-display-adapter').effective(Object.assign(prefs.snapshot(),alignmentActive()&&hudDraft||{},shadeActive()&&shadeDraft||{}));")
    replace(p,"cluster.wantsArtwork(prefs.snapshot(),snap","cluster.wantsArtwork(effectivePrefs(),snap")
    replace(p,"openAudio:o.openAudio,nativePresentation:o.nativePresentation,","openAudio:o.openAudio,nativePresentation:o.nativePresentation,retryIdentity:()=>JSON.stringify([prefs.get('streamEngine'),prefs.get('tubehausServer'),prefs.get('sabrTransport'),prefs.get('audioTransport'),prefs.get('oapProgressive'),prefs.get('pcmProgressive'),prefs.get('quality')]),")
    p=dest/'cluster-installed-host.js'
    replace(p,"new ClusterRender('m_tube')","new ClusterRender("+json.dumps(app_id)+")")
    p=dest/'screen.js'
    replace(p,"label(version,1352,pageY(198),20,quiet);","label(version,1352,pageY(198),20,quiet);label('M_Tube Playback Engine 2.0',650,pageY(198),20,quiet);")
    p=dest/'native-host.js'
    replace(p,"const nextTrack=require('./next-track-prebuffer').create({root:","let nextDisk=null;try{nextDisk=require('./next-audio-cache').create(ctx.dataDir,8*1024*1024);}catch(e){}\n const nextTrack=require('./next-track-prebuffer').create({disk:nextDisk,root:")
    replace(p,"nextTrack.take(item,kind,{...opts,streamEngine:streamEngine()})","nextTrack.take(item,kind,{...opts,streamEngine:streamEngine(),allowed:audioAllowed})")
    p=dest/'next-track-prebuffer.js'
    replace(p,"j.source=null;j.audio=null;","j.source=null;j.audio=null;if(o.disk)try{o.disk.clear();}catch(e){}")
    replace(p,"j.audio=fs.readFileSync(file);trace('NEXT_AUDIO_READY');","const bytes=fs.readFileSync(file);if(o.disk){try{j.audio=o.disk.put(j.key,bytes,allowed)?true:null;}catch(e){j.audio=null;}}else j.audio=bytes;trace(j.audio?'NEXT_AUDIO_READY':'NEXT_AUDIO_CACHE_UNAVAILABLE');")
    replace(p,"const source=Object.assign({},j.source,j.audio?{preparedAudio:j.audio}:{});trace(j.audio?'NEXT_AUDIO_REUSED':'NEXT_SOURCE_REUSED');","let audio=j.audio;if(o.disk&&audio===true)try{audio=o.disk.get(j.key,opts.allowed);}catch(e){audio=null;}const source=Object.assign({},j.source,Buffer.isBuffer(audio)?{preparedAudio:audio}:{});trace(Buffer.isBuffer(audio)?'NEXT_AUDIO_REUSED':'NEXT_SOURCE_REUSED');")
    p=dest/'session.js'
    replace(p,"retried:retrying===true,","retryCount:Number.isInteger(retrying)?retrying:0,retryIdentity:typeof o.retryIdentity==='function'?o.retryIdentity():null,")
    replace(p,"if(!a.retried&&!a.item.localProbe&&r&&RETRYABLE_AUDIO.has(r.reason)&&permitted(a.kind)){\n   const retryAt=Number.isFinite(a.lastPosition)?a.lastPosition:a.retryPosition;\n   log('AUDIO','STREAM_RETRY_ONCE','INFO');request(a.item,a.kind,retryAt,a.historyKind,true,true).catch(()=>{});return;\n  }","const identity=()=>typeof o.retryIdentity==='function'?o.retryIdentity():null;\n  const delay=!a.item.localProbe&&r&&RETRYABLE_AUDIO.has(r.reason)?require('./recovery-adapter').delay(r.reason,a.retryCount,permitted(a.kind)&&identity()===a.retryIdentity):null;\n  if(delay!==null){\n   const retryAt=Number.isFinite(a.lastPosition)?a.lastPosition:a.retryPosition;state='opening';notify();log('AUDIO','V2_NETWORK_RETRY_'+(a.retryCount+1),'INFO');\n   const timer=setTimeout(()=>{if(closed||revision!==a.token)return;if(!permitted(a.kind)||identity()!==a.retryIdentity){desired=null;state='error';lastError='retry-cancelled';notify();return;}request(a.item,a.kind,retryAt,a.historyKind,true,a.retryCount+1).catch(()=>{});},delay);if(timer.unref)timer.unref();return;\n  }")
    p=dest/'bube-native-clock.js'
    replace(p,"const signed=snap&&snap.position!==null?p-snap.position:null,delta=signed===null?Infinity:Math.abs(signed);","const signed=snap&&snap.position!==null?p-snap.position:null,delta=signed===null?Infinity:Math.abs(signed);\n     if(signed!==null&&Number.isFinite(signed)){const decision=require('./playback-policy').sync(p*1000,snap.position*1000);avMetrics.set('audioVideoDeltaMs',decision.deltaMs);}")
    replace(p,"const clock=status.create(o.id);","const clock=status.create(o.id),avMetrics=require('./metrics').create();")
    # Keep every existing source/provider file byte-identical except the explicit integration files.
    changed={'app.json','version.js','edition.js','settings-model.js','screen.js','cluster-media.js','cluster-media-controller.js','cluster-media-card.js','application.js','cluster-installed-host.js','native-host.js','next-track-prebuffer.js','session.js','bube-native-clock.js','tubehaus-external.js','audio-spool.js','aac-file.js','tubehaus-direct-engine.js'}
    assert all(digest(dest/name)==sha for name,sha in original.items() if name not in changed)
assert all(digest(source/name)==sha for name,sha in original.items())
# Adapt the disposable packaging tool to treat both candidate IDs as the same licensed app family.
p=root/'kit/tools/build.py'
s=p.read_text()
old="('m_tube', 'm_tube_g')"
assert s.count(old)>=3
p.write_text(s.replace(old,"('m_tube', 'm_tube_g', 'm_tube_v2', 'm_tube_v2_g')"))
print('Staged both V2 candidates; original and provider files preserved.')
