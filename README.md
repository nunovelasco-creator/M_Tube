# TubeHaus MGU V3.4

TubeHaus for BMW iDrive 7. The MGU Store reads the [store branch](https://github.com/nunovelasco-creator/TubeHaus-mgu/tree/store), not the source branch.

V3.4 routes touch and iDrive presses through the App Kit target rectangles; uses a Latin font atlas with Portuguese accents; displays implemented settings only; supports thumbnails through the software or native recorder; and closes on the original MGU Node runtime without Promise.finally.

Run `npm test` with FFmpeg installed. `TUBEHAUS_FFMPEG` can point at the distributed static decoder. For a reproducible SDK-free package use `tools/stage-rebuild.py --kit /path/to/pinned/idrive7-apps --out /new/staging/path --photo /path/to/approved/photo.jpg --package` and `tools/verify-rebuild-package.py`. See the staging script for the pinned kit revision; do not redistribute the BMW SDK. The V3.3 CI on the historical v3.1-rebuild branch is not the V3.4 release process.

Verified in the lab: Node 8.16.2 app launch with a staged App Kit host fixture, Portuguese glyphs, targets and close, OAP package structure, and independent AV playback pipeline with local media and the distributed decoder. Live YouTube resolution, native audio output, physical touch/rotary, and fullscreen placement require verification on a parked MGU. App Kit owns the available display surface; there is no firmware or factory protection change.

Independent project; not affiliated with BMW, TubeHaus or YouTube.

## Follow-up to the V3.4 vehicle test

The published V3.4 is not vehicle-validated: the user saw `authorization-lost`, `video-presentation-unavailable`, `audio-unavailable`, empty thumbnails, the BMW header still visible, and dead controls after reopening. Do not treat successful desktop A/V as proof of in-car playback.

This follow-up separates page close from permanent shutdown, restores the M mark, keeps the renderer session alive between UI changes, transmits images in the correct native dialect and distinguishes failure conditions without relaxing the presentation checks. Native audio and online video output, in-vehicle thumbnails and final fullscreen geometry still need confirmation. Do not promote this branch to the Store based on bench tests alone.
