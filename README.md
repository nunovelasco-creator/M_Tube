# TubeHaus MGU V3.4

TubeHaus for BMW iDrive 7. The MGU Store reads the [store branch](https://github.com/nunovelasco-creator/TubeHaus-mgu/tree/store), not the source branch.

V3.4 routes touch and iDrive presses through the App Kit target rectangles; uses a Latin font atlas with Portuguese accents; displays implemented settings only; supports thumbnails through the software or native recorder; and closes on the original MGU Node runtime without Promise.finally.

Run `npm test` with FFmpeg installed. `TUBEHAUS_FFMPEG` can point at the distributed static decoder. For a reproducible SDK-free package use `tools/stage-rebuild.py --kit /path/to/pinned/idrive7-apps --out /new/staging/path --photo /path/to/approved/photo.jpg --package` and `tools/verify-rebuild-package.py`. See the staging script for the pinned kit revision; do not redistribute the BMW SDK. The V3.3 CI on the historical v3.1-rebuild branch is not the V3.4 release process.

Verified in the lab: Node 8.16.2 app launch with a staged App Kit host fixture, Portuguese glyphs, targets and close, OAP package structure, and independent AV playback pipeline with local media and the distributed decoder. Live YouTube resolution, native audio output, physical touch/rotary, and fullscreen placement require verification on a parked MGU. App Kit owns the available display surface; there is no firmware or factory protection change.

Independent project; not affiliated with BMW, TubeHaus or YouTube.

## Follow-up to the V3.4 vehicle test

The published V3.4 is not vehicle-validated: the user saw `authorization-lost`, `video-presentation-unavailable`, `audio-unavailable`, empty thumbnails, the BMW header still visible, and dead controls after reopening. Do not treat successful desktop A/V as proof of in-car playback.

This follow-up separates page close from permanent shutdown, restores the M mark, keeps the renderer session alive between UI changes, transmits images in the correct native dialect and distinguishes failure conditions without relaxing the presentation checks. Native audio and online video output, in-vehicle thumbnails and final fullscreen geometry still need confirmation. Do not promote this branch to the Store based on bench tests alone.

## ID7 reference comparison

RideTube's native playback uses the CommandControl `listOfMainConnections` field, not a mandatory application-specific list method, and opens an AAC file through BMW's OapGenericMedia route. TubeHaus now supports that field and the known ID7 route if discovery is unavailable, with ownership checks and without disconnecting other apps. TubeHaus does not depend on RideTube's service or BUBE. Its current AAC staging already makes the file readable by the media player; this does not prove that the BMW service can read the entire path on every MGU.

RideTube uses the compositor-provided area and suppresses its own header while playing. eDrive uses the App Kit geometry and targets for ordinary navigation. TubeHaus now uses the compositor dimensions in its expanded player; the windowed UI continues to use the App Kit geometry. This is not a request for a larger system surface or a change to the parking/renderer interlock.

References: [RideTube source](https://github.com/JustAnotherPU/ridetube/tree/3aa3667ee1e3d3543cb69e4885b1dc6fd28632b2); [eDrive source](https://github.com/cauliflowermossgrape/idrive7-apps/tree/main/apps/edrive); [BUBE releases](https://github.com/Drake1804/bube-releases).

V3.4.1 is published to the Store for the owner's in-car test. It is not a claim that playback or fullscreen have been verified on the car.

## V3.4.1 vehicle result

The user confirmed `video-park-signal` before video presentation and `audio-source-unavailable` before the native speaker route was opened. Search worked, but thumbnails were blank. The fullscreen player was not reached, so the photos are not a test of the fullscreen renderer.

This development branch removes the app's vehicle power read from the audio-only path (normal native media ownership and app shutdown still apply), adds a manually invoked offline AAC sound probe in Settings > About, and uses validated thumbnail URLs from the search results with JPEG CDN fallback. Video retains its parking and foreground checks. No new Store publication. Public audio source availability and physical playback are unverified.

## Whole-app layout after the V3.4.1 test

The published BUBE source (00e3c02, `src/drawn.js`) draws browsing in the renderer's reported app area and tries an extended surface only for playback, falling back when the renderer refuses. eDrive uses the App Kit's native geometry and touch dispatch. TubeHaus now draws its own browsing chrome inside the reported area, keeps the system region outside it, and transforms hit targets into App Kit coordinates. The M-style mark is drawn as three large slanted shapes with no extra text glyph. No reuse of BUBE code or service and no changes to vehicle/video authorization. In-car display coverage still needs confirmation.

V3.4.2 is prepared for the requested vehicle test: larger mark, app-area layout, local sound check and alternative thumbnail URLs. Online audio and physical video playback are not yet verified.

## V3.4.2 vehicle result

The user confirmed the M mark, but reported a lower-right drawing offset and loss of the iDrive press. The app-drawn page had left the App Kit handling press state while the app drew and tracked a different focus. This branch delivers rotary events to the app's own focus while visible and balances content within the available area. An App Kit fixture exercises the real adapter's first press and repeated-press filtering. The physical screen extent, audio and the parked-video signal are unresolved on the target unit; no Store release.

## Media fixes for the next vehicle validation

Based on the documented ID7 selector enums in leschi/mgu-media-client, video now recognizes either positive selector field as sufficient only with fresh zero speed and no contradictory selector. NP is ambiguous and never permits video on its own. Missing/stale speed, movement, renderer and background checks still block presentation. The app does not request parking-brake or vehicle-condition reads for this path.

Audio can now extract AAC from an unencrypted muxed MP4 if the source has no separate compatible audio track. Only the validated audio file is handed to BMW's media service, and the old direct audio-only path remains available. The integration fixture uses a real file and the shipped decoder.

## No vehicle telemetry development build

This branch retains centred navigation, touch, iDrive controls, native audio and preview work. The native app no longer requests speed, selector, power or steering-wheel vehicle signals. Existing BMW audio commands/status and the app's iDrive UI events remain. Local media regression fixtures still exercise demuxing, the packaged video decoder and simulated fullscreen output. The live MGU video path is deliberately unavailable in this branch until an independent, verified native presentation adapter exists. This build is not a Store release.

HTTPS requests use the existing Store CA bundle when present and continue to validate hostnames. The media client forwards only the provider's plain User-Agent, never tokens or cookies. This is not a mechanism to bypass a source's 403 or DRM.

## BUBE comparison and the release gate

Reference: BUBE GPL source release 00e3c02, `native/ytplay/README.md` and `apps/drake1804_youtube/src/drawn.js`. It uses separate FFmpeg paths for picture and audio, a shared I420 frame file and the renderer's video operation. Its direct PCM output is performed by a separately installed privileged service. TubeHaus retains BMW's native audio route and does not add that service. The video pipeline now prepares picture and audio concurrently and holds its first frame until audio sets the playback clock. This is tested off-vehicle and does not enable video in the no-telemetry MGU application.

A bench run must install/verify one package and exercise the real app entry point with a controlled BMW-service substitute: native iDrive press, search, thumbnail upload, audio handshake, close and reopen. A Store release is not treated as end-to-end verified until the exact package also passes a real MGU run and a media transfer from the real provider.

The staged acceptance run caught a real preview defect: `visible()` yielded the image map instead of a strict boolean, so the HTTPS client refused the request before touching the network. The package now reaches the JPEG decoder and emits a native IMAGE packet in the end-to-end fixture. Run `node tools/verify-staged-release.js <staged>/dist/tubehaus_mgu/source/javascript` (FFmpeg on PATH). The same run checks the native audio adapter boundary with controlled AAC, not real YouTube availability or sound on physical speakers.

V3.4.3 is a separate audio/UI validation app (`tubehaus_mgu_check`) published via the `store-check` branch. It does not replace the ordinary Store app. The separate Store tree renames the app folder and manifest id to match that test tile. Video is not enabled in the test. The e2e test uses real package code and simulated BMW services.
