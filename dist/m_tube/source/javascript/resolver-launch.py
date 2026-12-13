"""Launch the same bundled yt-dlp CLI with a private import cache.

No network client selection, authentication, cookies or provider policy changes.
The archive is the installed Store-verified native component, not downloaded code.
"""
import hashlib
import os
import pathlib
import shutil
import stat
import sys
import tempfile
import zipfile

def mark(code):
    print("MTUBE_STAGE:" + code, file=sys.stderr, flush=True)

def cached_tree(archive, root):
    root = pathlib.Path(root).resolve(strict=True)
    cache = root / ".resolver-import-cache"
    cache.mkdir(mode=0o700, exist_ok=True)
    st = cache.lstat()
    if not stat.S_ISDIR(st.st_mode) or st.st_uid != os.getuid() or st.st_mode & 0o077:
        raise ValueError("unsafe cache")
    p = pathlib.Path(archive)
    if p.stat().st_size > 16 * 1024 * 1024:
        raise ValueError("archive limit")
    key = hashlib.sha256(p.read_bytes()).hexdigest() + "-" + sys.implementation.cache_tag
    dst = cache / key
    if dst.exists():
        st = dst.lstat()
        if not stat.S_ISDIR(st.st_mode) or st.st_uid != os.getuid() or st.st_mode & 0o077:
            raise ValueError("unsafe cache entry")
        if (dst / "yt_dlp" / "__init__.py").is_file() and (dst / ".ready").is_file():
            mark("RESOLVER_CACHE_HIT")
            return dst
        raise ValueError("incomplete cache")
    mark("RESOLVER_CACHE_MISS")
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="stage-", dir=str(cache)))
    try:
        with zipfile.ZipFile(p) as z:
            infos = z.infolist()
            if len(infos) > 4000 or sum(i.file_size for i in infos) > 32*1024*1024:
                raise ValueError("archive limit")
            for i in infos:
                rel = pathlib.PurePosixPath(i.filename)
                mode = i.external_attr >> 16
                if rel.is_absolute() or ".." in rel.parts or "\\" in i.filename or stat.S_ISLNK(mode):
                    raise ValueError("archive member")
                if not rel.parts or rel.parts[0] not in ("yt_dlp","yt_dlp_ejs","__main__.py"):
                    raise ValueError("archive member")
                dest = tmp.joinpath(*rel.parts)
                if i.is_dir():
                    dest.mkdir(parents=True,exist_ok=True)
                else:
                    dest.parent.mkdir(parents=True,exist_ok=True)
                    with z.open(i) as src, dest.open("xb") as out:
                        shutil.copyfileobj(src,out)
        (tmp / ".ready").write_text(key)
        try:
            tmp.rename(dst)
        except OSError:
            if not (dst / ".ready").is_file():
                raise
        return dst
    finally:
        if tmp.exists():
            shutil.rmtree(tmp)

def main():
    archive, root = sys.argv[1:3]
    args = sys.argv[3:]
    try:
        tree = str(cached_tree(archive, root))
    except Exception:
        mark("RESOLVER_CACHE_FALLBACK")
        tree = archive
    sys.path.insert(0,tree)
    sys.argv = [archive] + args
    import yt_dlp
    mark("RESOLVER_PY_READY")
    yt_dlp.main()

if __name__ == "__main__":
    main()
