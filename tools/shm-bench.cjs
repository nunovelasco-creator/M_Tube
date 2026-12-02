'use strict';
// Desktop-only integration test of the actual MIT upstream writer.
// No /dev/shm, renderer socket, BMW signals, or vehicle connection.
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const {ShmVideo} = require('../vendor/mgu-media-client/shmvideo.js');
const codec = require('../ui/mgu-frame-codec.js');
const base = fs.realpathSync(os.tmpdir());
if (base === '/dev/shm' || base.startsWith('/dev/shm/') || base.startsWith('/run/')) throw Error('Use desktop temporary directory');
const dir = fs.mkdtempSync(path.join(base,'tubehaus-bench-'));
const file = path.join(dir,'frame.mgvf');
const writer = new ShmVideo(file);
try {
  const ref = writer.video({vw:1280,vh:720});
  assert.ok(ref);
  const bytes = 1280*720*3/2;
  for (let i=1;i<=5;i++) {
    const frame = Buffer.alloc(bytes, i);
    assert.strictEqual(writer.frame(ref,frame),true);
    const data=fs.readFileSync(file);
    const header=codec.decodeHeader(data,data.length);
    assert.strictEqual(header.seq,i);
    assert.strictEqual(data[header.offset],i);
    assert.strictEqual(data[header.offset+bytes-1],i);
  }
  assert.strictEqual(writer.frame(ref+1,Buffer.alloc(bytes)),false);
  writer.close();
  assert.strictEqual(fs.existsSync(file),false);
  console.log('Upstream ShmVideo interoperability: five 720p frames, stale reference rejection and cleanup passed.');
} finally {
  writer.close();
  fs.rmdirSync(dir);
}
