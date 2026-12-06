import importlib.util
spec=importlib.util.spec_from_file_location('bube_source','apps/m_tube/bube-authorized-resolver.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
base={'protocol':'https','url':'https://fixture.googlevideo.com/videoplayback?fixture=1'}
v=dict(base,ext='mp4',vcodec='avc1',acodec='none',height=720,fps=30)
a=dict(base,ext='m4a',vcodec='none',acodec='mp4a',abr=128)
info={'id':'DemoVideo01','duration':20,'formats':[v,a,dict(v,has_drm=True),dict(a,url='https://invalid.example/videoplayback')]}
assert len(m.select(info,'DemoVideo01',720)['formats'])==2
for field,val in [('has_drm',True),('availability','private'),('age_limit',18)]:
    try:m.select(dict(info,**{field:val}),'DemoVideo01',720)
    except ValueError:pass
    else:raise AssertionError(field)
assert m.select(info,'DemoVideo01',720,'audio')['formats'][0]['ext']=='m4a'
mux=dict(v,acodec='mp4a')
assert len(m.select(dict(info,formats=[mux]),'DemoVideo01',720)['formats'])==1
assert m.select(dict(info,formats=[mux]),'DemoVideo01',720,'audio')['formats'][0]['acodec']=='mp4a'
print('Bube selection: separate H264/AAC pair, audio-only, muxed compatibility and restricted source rejection passed.')

import os,tempfile,pathlib
with tempfile.TemporaryDirectory() as root:
    p=m.normal_cache(root)
    assert p and pathlib.Path(p).is_dir()
    assert m.normal_cache(root)==p
    os.chmod(p,0o755)
    assert m.normal_cache(root) is False
print('Private normal extractor cache reuse and insecure directory refusal passed.')
