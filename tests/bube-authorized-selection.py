import importlib.util
spec=importlib.util.spec_from_file_location('bube_source','apps/m_tube/bube-authorized-resolver.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
base={'protocol':'https','url':'https://fixture.googlevideo.com/videoplayback?fixture=1'}
v=dict(base,ext='mp4',vcodec='avc1',acodec='none',height=720,fps=30)
a=dict(base,ext='m4a',vcodec='none',acodec='mp4a',abr=128)
info={'id':'DemoVideo01','duration':20,'formats':[v,a,dict(v,has_drm=True),dict(a,url='https://invalid.example/videoplayback')]}
assert len(m.select(info,'DemoVideo01',720)['formats'])==2
for field,val in [('has_drm',True),('availability','private'),('age_limit',19)]:
    try:m.select(dict(info,**{field:val}),'DemoVideo01',720)
    except ValueError:pass
    else:raise AssertionError(field)
assert m.select(dict(info,age_limit=18),'DemoVideo01',720)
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

# Exercise the exact acquisition entry with an offline provider fixture.
m._visitor_data=lambda proxy:'fixture-visitor'
class FixtureYDL:
    calls=[]
    errors=[]
    def __init__(self,opts):
        self.opts=opts
        assert opts['retries']==opts['extractor_retries']==1
        assert opts['skip_download'] and not opts['check_formats']
        assert not any(k in opts for k in ('cookiefile','cookiesfrombrowser','username','password'))
    def __enter__(self):return self
    def __exit__(self,*args):pass
    def extract_info(self,url,download):
        self.calls.append(self.opts)
        assert url=='https://www.youtube.com/watch?v=DemoVideo01' and not download
        if self.errors:
            error=self.errors.pop(0)
            if error:raise ValueError(error)
        return info
class FixtureModule:
    YoutubeDL=FixtureYDL
with tempfile.TemporaryDirectory() as root:
    for kind in ('av','audio'):
        def resolve():return m.acquire_public(FixtureModule,'DemoVideo01',720,kind,'/qjs','http://127.0.0.1:12345',root)
        FixtureYDL.calls=[];FixtureYDL.errors=[]
        assert resolve()['formats']
        assert len(FixtureYDL.calls)==1
        assert FixtureYDL.calls[0]['extractor_args']['youtube']['visitor_data']==['fixture-visitor']
        FixtureYDL.calls=[];FixtureYDL.errors=['temporary error',None]
        assert resolve()['formats']
        assert len(FixtureYDL.calls)==2 and 'extractor_args' not in FixtureYDL.calls[1]
        FixtureYDL.calls=[];FixtureYDL.errors=['Sign in','authentication required']
        try:resolve()
        except ValueError as e:assert str(e)=='authentication required' and len(FixtureYDL.calls)==2
        else:raise AssertionError('Expected authentication required after both attempts')
assert m.failure_category(ValueError('authentication required'))=='AUTH_REQUIRED'
assert m.failure_category(ValueError('HTTP Error 403'))=='HTTP_403'
assert m.failure_category(ValueError('Requested format is not available'))=='FORMAT'
assert m.failure_category(IndexError('bad visitor response'))=='INVALID_RESPONSE'
assert m.failure_category(TimeoutError('timed out'))=='TIMEOUT'
print('Quick path, default fallback, final failure classification and audio/video selection passed.')

assert m.select(dict(info,formats=[dict(v,fps=60),a]),'DemoVideo01',720)['formats'][0]['fps']==60
assert m.select(dict(info,formats=[dict(v,fps=60),v,a]),'DemoVideo01',720)['formats'][0]['fps']==30
print('60 fps source accepted if necessary; 30 fps preferred for target.')
