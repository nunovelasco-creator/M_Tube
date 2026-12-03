import json,pathlib,hashlib,sys
root=pathlib.Path(sys.argv[1])
patch=json.loads(pathlib.Path(__file__).resolve().parents[1].joinpath("packaging/av-transport-patch.json").read_text())
for item in patch["files"]:
    f=root/item["path"]
    raw=f.read_bytes()
    assert hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\x00"+raw).hexdigest()==item["baseBlob"],f
    s=raw.decode()
    for op in item["operations"]:
        assert s.count(op["old"])==op["count"],(f,op["old"])
        s=s.replace(op["old"],op["new"])
    f.write_text(s)
