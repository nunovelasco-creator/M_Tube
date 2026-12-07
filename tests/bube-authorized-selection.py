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
    fail=set()
    errors=[]
    def __init__(self,opts):
        self.opts=opts
        assert opts['retries']==opts['extractor_retries'] and opts['retries'] in (0,1)
        assert opts['skip_download'] and not opts['check_formats']
        assert not any(k in opts for k in ('cookiefile','cookiesfrombrowser','username','password'))
    def __enter__(self):return self
    def __exit__(self,*args):pass
    def extract_info(self,url,download):
        self.calls.append(self.opts)
        assert url=='https://www.youtube.com/watch?v=DemoVideo01' and not download
        args=self.opts.get('extractor_args')
        client=args['youtube']['player_client'][0] if args else 'default'
        if self.errors:
            error=self.errors.pop(0)
            if error:raise ValueError(error)
        if client in self.fail:raise ValueError('Sign in to confirm you are not a bot')
        return info
class FixtureModule:
    YoutubeDL=FixtureYDL
def clients(recorded):
    return [o['extractor_args']['youtube']['player_client'][0] if 'extractor_args' in o else 'default' for o in recorded]
with tempfile.TemporaryDirectory() as root:
    for kind in ('av','audio'):
        def resolve():return m.acquire_public(FixtureModule,'DemoVideo01',720,kind,'/qjs','http://127.0.0.1:12345',root)
        # Only the first ladder client is tried when it works: one call, fail fast.
        FixtureYDL.calls=[];FixtureYDL.errors=[];FixtureYDL.fail=set()
        assert resolve()['formats']
        assert clients(FixtureYDL.calls)==[m.LADDER[0]]
        assert FixtureYDL.calls[0]['retries']==0
        # A transient error moves to the next ladder client, never to the defaults.
        FixtureYDL.calls=[];FixtureYDL.errors=['temporary error'];FixtureYDL.fail=set()
        assert resolve()['formats']
        assert clients(FixtureYDL.calls)==[m.LADDER[0],m.LADDER[1]]
        # Visitor data is only sent to the clients that accept it.
        FixtureYDL.calls=[];FixtureYDL.errors=[];FixtureYDL.fail=set(m.LADDER[:-1])
        assert resolve()['formats']
        assert clients(FixtureYDL.calls)==list(m.LADDER)
        assert FixtureYDL.calls[-1]['extractor_args']['youtube']['visitor_data']==['fixture-visitor']
        assert 'visitor_data' not in FixtureYDL.calls[0]['extractor_args']['youtube']
        # Every client refused, defaults included: authentication required.
        FixtureYDL.calls=[];FixtureYDL.errors=[];FixtureYDL.fail=set(m.LADDER)|{'default'}
        try:resolve()
        except ValueError as e:
            assert str(e)=='authentication required' and clients(FixtureYDL.calls)==list(m.LADDER)+['default']
        else:raise AssertionError('Expected authentication required after every client')
assert m.failure_category(ValueError('authentication required'))=='AUTH_REQUIRED'
print('Ladder order, fail fast, visitor scope, default fallback and final classification passed.')

assert m.select(dict(info,formats=[dict(v,fps=60),a]),'DemoVideo01',720)['formats'][0]['fps']==60
assert m.select(dict(info,formats=[dict(v,fps=60),v,a]),'DemoVideo01',720)['formats'][0]['fps']==30
print('60 fps source accepted if necessary; 30 fps preferred for target.')

# Opt-in combined source uses the provider's original selected URL unchanged.
combined=dict(v,acodec='mp4a',height=360,filesize=2000000,url=base['url']+'&combined=1')
trial=m.select(dict(info,formats=[v,a,combined]),'DemoVideo01',720,'av-muxed')
assert trial['muxedTrial'] and trial['formats'][0]['url']==combined['url']
assert len(m.select(info,'DemoVideo01',720,'av-muxed')['formats'])==2
assert not m.select(dict(info,duration=181,formats=[v,a,combined]),'DemoVideo01',720,'av-muxed')['muxedTrial']
assert not m.select(dict(info,formats=[v,a,dict(combined,filesize=100000000)]),'DemoVideo01',720,'av-muxed')['muxedTrial']
assert len(m.select(dict(info,formats=[v,a,combined]),'DemoVideo01',720)['formats'])==2
print('Explicit combined MP4 selection, unchanged URL, ordinary fallback and bounded trial passed.')
