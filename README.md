# TubeHaus-MGU — 0.1.9-dev

Experimental independent development scaffold for BMW iDrive 7 MGU. Not a TubeHaus release; not affiliated with BMW, TubeHaus or YouTube. A desktop browser preview plays user-selected local video files. Native OAP browser source and a metadata-only HTTPS client are included, but native build and playback are not validated. No installable MGU application or trusted vehicle adapter is included. Do not deploy this version to the car.

## Run on a development computer
Node.js 22+, no dependencies. `npm test` and `npm run demo`.

Open [`preview/index.html`](preview/index.html) from a local checkout in a modern desktop browser to try the local video library, fullscreen, Fit/Fill/Stretch and transport controls. See [desktop preview](docs/DESKTOP-PREVIEW.md). Browser script syntax and ten simulated controller scenarios checked; real browser playback and Node 8 runtime not independently tested.

The session model denies playback unless parked status is fresh, cancels sessions on motion, sleep, unknown status, or expiry checked by `tick()`. This is a simulation, not a production safety interlock. A future adapter must use verified vehicle state, call tick periodically while active, close video output and child processes upon abort, and preserve the original vehicle restrictions. No autostart, scheduled downloads or persistent daemon.

## Upstream review
- https://github.com/biolend83/tubehaus — AGPL-3.0 on main (web/server), GPL-3.0 on android-app; study library/API architecture and comply with license when integrating code.
- https://github.com/JustAnotherPU/ridetube — GPL-3.0; study OAP, video, audio, state and packaging integration. Confirm exact commits and third-party licenses before reuse.
- https://github.com/shjeladze/JLTube-MGU — access not verified; no dependency on this project.

The MIT ShmVideo module is vendored with its license. Choose and document compatible license and attribution before combining code; do not copy code with unknown license.

## Next implementation gates
1. Run read-only `tools/mgu-probe.sh` manually via SSH on an awake, parked MGU (Linux/QNX compatibility to be confirmed); review output before sharing. No secrets required.
2. Review upstream sources, pinned revisions and packaging requirements. Confirm OS/CPU, runtime and real OAP interfaces; no guessed service names.
3. Implement a sandboxed UI with demo content; test controller and touch. Implement verified parked-only video interlock and fail-closed handling independent of the UI.
4. Add approved media provider, audio integration, bounded storage and stop hooks. No bypass of access restrictions. Verify process shutdown and no wake timers.
5. Test on bench / parked car; compare sleep behavior and 12 V/HV measurements against baseline. Verify recovery after repeated sleep/wake cycles and loss of connectivity.
6. Only then create a MGU Store package and documented uninstall/rollback. Do not modify inputgate or BMW system files.

## Native renderer protocol

The independent MGVF/I420 codec and offline fixture helper implement the documented renderer format without connecting to a vehicle. See [native protocol milestone](docs/NATIVE-PROTOCOL.md). Twelve simulated codec assertions passed; actual renderer and FFmpeg CLI interoperability have not been tested.

## Upstream reuse

The original MIT ShmVideo module is vendored with its license and source blob SHA. Five 720p frames, stale reference rejection and cleanup passed with an in-memory filesystem substitute. Run `node tools/shm-bench.cjs` on a desktop for the real filesystem check (not executed yet). See [integration notes](docs/UPSTREAM-INTEGRATION.md). Store source builds can link against the stock BMW SDK on the unit; an installable source manifest is not ready.

## Android feature parity

See [ANDROID-PARITY.md](docs/ANDROID-PARITY.md) for the documented Android 2.5.0 baseline and release requirements. The target includes optional server sync, not a mandatory TubeHaus server. The existing metadata endpoint is experimental, not verified against the Android client.

## Release status
0.1.9-dev: native motorsport-inspired browser and fullscreen preview, desktop local video preview, experimental HTTPS metadata catalog, fail-closed adapter contract and offline native frame codec. Owner reports Windows preview appears to work; no native build or real video playback verified. Approved optimized icon is committed as a build asset and decoded during Store staging. No native firmware validation or YouTube integration yet; Store candidate manifest exists, but build is unverified.

## Language selection
Eight selectable locales (English, Portuguese Portugal, Spanish, French, German, Italian, Dutch and Polish) in the native App Kit settings, default English. Current canvas and application buttons use translations; settings labels from the framework may retain the build language. Native glyph rendering, persistence on MGU and settings integration remain unverified. Eight locale navigation scenarios passed against a mock canvas. No video-in-motion override.

## Background audio and online backend
See [MINI-PLAYER.md](docs/MINI-PLAYER.md) and [Store candidate](packaging/README.md). PiP was removed at the owner's request. Fullscreen and audio-only layouts are previews, not live playback. Background audio session state is independent of page visibility, but native audio/power/focus adapters are not connected. Direct HTTPS MP4 decoder module exists, no native renderer connection. Store staging workflow added, build status unverified. No installable release.

## Local library and search
Ten navigation sections, translated in eight locales; search keyboard, metadata results, local favorites, watch later, saved playlist and channel subscriptions are wired into the canvas. Library model includes multiple playlists and history/resume APIs, but only the default saved playlist is exposed and history awaits real playback. Home recommendations, Shorts, downloads, comments, sync and full native audio/video remain pending. A server URL is still required for the experimental metadata provider. Seven mock filesystem/network/canvas scenarios passed; no native build or real provider tested. The Store staging tool embeds the approved PNG icon. No installable release.

## Native integration
See [NATIVE-INTEGRATION.md](docs/NATIVE-INTEGRATION.md). Video decoder-to-renderer file pipeline passed desktop tests; BMW native audio adapter passed mock tests. Store staging applies pinned renderer transport patch. Actual UI playback wiring, trusted vehicle authorization/power/focus inputs and OAP build validation are still missing. Do not deploy.

## Playback wiring and verified CI
See [PLAYBACK-WIRING.md](docs/PLAYBACK-WIRING.md). Previous milestone CI: 82/82 tests passed, shared-memory bench passed, offline Store source candidate staged. Version 0.1.7 connects playback buttons to guarded adapters with explicit authorized media sources. The platform authorization port is still unavailable, so real playback remains blocked. No installable OAP bundle.

## Read-only vehicle state
See [VEHICLE-STATE.md](docs/VEHICLE-STATE.md). Native speed and gearbox observation with strict expiry, provider-loss handling, and visible status. Power state is observed without interpreting unknown enum values. Independent platform authorization is still unavailable. Ten mocked signal/model checks passed; no actual vehicle validation or installable release.

## Compatibility
See [COMPATIBILITY.md](docs/COMPATIBILITY.md). Automatic local capability diagnostics and Node 8.16.2 CI, with community compatibility report template. No individual BMW configuration required by the source. Real decoder packaging, platform authorization and multi-firmware testing remain release gates. No installable release.
