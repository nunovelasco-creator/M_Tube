#!/usr/bin/env python3
"""Build a separate installable MGU tool, without modifying Player 1.2.0."""
import hashlib,io,json,pathlib,tarfile
root=pathlib.Path(__file__).resolve().parents[1]
src=root/'native/m-tube-sabr-player'
out=root/'dist';out.mkdir(exist_ok=True)
controller=(root/'apps/m_tube/tubehaus-adaptive-player.js').read_text()
old="const native=require('./bube-native-clock');"
assert controller.count(old)==1
controller=controller.replace(old,"const native={start:o=>{throw Error('sabr-native-port-required');}};")
payload={'player.js':controller.encode(),'segment-queue.js':(src/'segment-queue.js').read_bytes(),'version.json':b'{"id":"m-tube-sabr-player","version":"1.0.0","abi":1}\n'}
license=root/'vendor/tubehaus/LICENSE'
payload['COPYING']=license.read_bytes()
payload['SOURCE.txt']=b'M_Tube SABR Player 1.0.0, GPL-3.0-only. Corresponding source and build: https://github.com/nunovelasco-creator/M_Tube/tree/candidate/tubehaus-upstream-engine\nUses the existing Player 1.2 decoder and authorized BMW audio port. No service or privileged operation.\n'
m=dict(id='m-tube-sabr-player',kind='tool',version='1.0.0',title='M_Tube SABR Player 1.0',description='TubeHaus playback controller and experimental rolling segment architecture',mguHmi=['ID7'],files=[dict(path=k,mode='0644',size=len(v),sha256=hashlib.sha256(v).hexdigest()) for k,v in payload.items()],units=[],enable=[],recmgr=[],restart=[],crashNames=[])
with tarfile.open(out/'m-tube-sabr-player@1.0.0.tgz','w:gz') as t:
    for name,data in [('component.json',json.dumps(m,indent=2).encode())]+[('files/'+k,v) for k,v in payload.items()]:
        info=tarfile.TarInfo(name);info.size=len(data);info.mode=0o644;t.addfile(info,io.BytesIO(data))
print('SABR Player 1.0.0 tool staged')
