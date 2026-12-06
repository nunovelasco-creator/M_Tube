"""Optional exact-runtime stdlib overlay, without modifying installed Python."""
import sys
import os

ROOT='/var/opt/m-tube-player/current'
SOURCE='/var/opt/mgu-python/current/lib/python312.zip'

def activate(root=ROOT, source=SOURCE):
    def stage(code):
        print('MTUBE_STAGE:'+code,file=sys.stderr,flush=True)
    # No overlay if the exact zip is not the active source of the stdlib.
    try:
        index=next(i for i,p in enumerate(sys.path) if os.path.realpath(p)==os.path.realpath(source))
        manifest=os.path.join(root,'stdlib-overlay.manifest')
        overlay=os.path.join(root,'stdlib-overlay.zip')
        if not os.path.isfile(overlay) or os.path.getsize(overlay)>32*1024*1024:
            raise ValueError('missing overlay')
        import hashlib
        with open(manifest,encoding='ascii') as f:
            version,source_hash,overlay_hash=f.read(256).split()
        if version!='.'.join(str(x) for x in sys.version_info[:3]):
            raise ValueError('different version')
        def digest(p):
            h=hashlib.sha256()
            with open(p,'rb') as f:
                while True:
                    data=f.read(262144)
                    if not data:break
                    h.update(data)
            return h.hexdigest()
        if digest(source)!=source_hash or digest(overlay)!=overlay_hash:
            raise ValueError('different archive')
        sys.path[index]=overlay
        stage('RESOLVER_STDLIB_READY')
        return True
    except (OSError,ValueError,StopIteration,ImportError):
        stage('RESOLVER_STDLIB_FALLBACK')
        return False
