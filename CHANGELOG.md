# Changelog

## 0.1.9-dev — 2026-12-02
- In-app, read-only compatibility report in eight languages; runtime, renderer, viewport, decoder and BMW signal availability.
- Node 8.16.2 CI syntax and module-load checks; six simulated compatibility assertions passed, CI pending.
- Public compatibility matrix and privacy-preserving community issue template; no public release or blanket support claim.


## 0.1.8-dev — 2026-12-02
- Read-only SOME/IP observation of speed, both selector/gearbox fields and power state.
- Fresh zero speed plus explicit P in both fields required for the candidate parked state; stale, conflicting and invalid values denied.
- Reject delayed replies after contradictory movement events; release signal proxies on hide and shutdown.
- UI shows observed speed and P; 10 mocked checks passed. Independent platform authorization, power mapping, physical MGU validation and installable package remain pending.


## 0.1.7-dev — 2026-12-02
- Prior CI confirmed 82/82 tests and Store source candidate staging success.
- Connect native Play/Stop/audio/shutdown to playback adapters and explicit authorized source catalog.
- Require real platform authorization; no bypass or guessed state. Current App Kit does not supply this port; actual media starts remain blocked.
- Add controller, source validation and native entrypoint tests; new CI unverified.


## 0.1.6-dev — 2026-12-02
- Patch pinned App Kit with documented native video resource support without replacing original lifecycle or foreground gate.
- Connect authorized HTTPS decoder to guarded I420 video output, add DROP_VIDEO cleanup.
- Add native BMW audio-only adapter and optional OAP audio interfaces; four mock call scenarios passed.
- Three desktop FFmpeg/file integration tests passed on initial output module; no live renderer or BMW audio test.
- Store staging applies verified source patch; package build and real-car UI playback remain unvalidated.


## 0.1.5-dev — 2026-12-02
- Ten Android-inspired navigation sections in all eight languages; native canvas keyboard and user-triggered metadata search.
- Persistent bounded local library, favorites, watch later, saved playlist, channel subscriptions, plus history/resume and multiple-playlist model APIs.
- Seven simulated persistence/navigation/search scenarios passed. Actual filesystem tests are included for CI; MGU runtime, remote provider and real playback not validated.
- Approved M-style PNG included as base64 build asset; Store staging decodes it without proprietary SDK. Source build remains unverified.


## 0.1.4-dev — 2026-12-02
- Remove PiP and mini-player layout and translations at owner request.
- Keep fullscreen, audio-only layout, restore and independent shutdown.
- Native media playback and Store build remain unverified.


## 0.1.3-dev — 2026-12-02
- Native mini-player layout, restore and audio-only preview controls, explicit session shutdown; eight locales.
- Separate background audio session controller; mock navigation and shutdown tests passed, native audio unconnected.
- HTTPS direct MP4 backend for authorized sources; mock cancellation and authorization checks passed; no native online playback.
- Store source candidate manifest, staging tool and CI workflow; build not verified, not installable release.


## 0.1.2-dev — 2026-12-02
- Eight selectable languages in native settings, translation tables and runtime canvas/button updates; fallback English.
- Mock canvas navigation verified in all eight locales; real App Kit runtime, fonts and persistent settings not yet tested.
- Video-in-motion restrictions unchanged; no installable release.


## 0.1.1-dev — 2026-12-02
- Native OAP browser source with motorsport palette and fullscreen preview; no climate controls.
- Experimental metadata-only HTTPS client using existing MGU Store connectivity.
- Owner reported Windows preview appeared to work; no independent native build/renderer tests.
- Android 2.5.0 parity matrix; correct Android GPL-3.0 vs server AGPL-3.0 distinction.
- Actual playback, icon packaging, supported media integration and MGU Store package pending.


## 0.0.5-dev — 2026-12-02
- Imported original MIT-licensed Media Client shared-memory frame writer and license; blob pinned.
- Five 720p frames, stale reference rejection and cleanup verified against mock filesystem, real desktop filesystem bench added but not executed.
- Documented on-unit SDK linking via MGU Store; no installable manifest yet.
- Excluded upstream unsafe parked-state override and unnecessary dependencies.


## 0.0.4-dev — 2026-12-02
- Native renderer message framing and capability parser; offline MGVF/I420 fixture format with 720p support.
- Twelve codec assertions passed in JS; FFmpeg helper not exercised; no live renderer connection.
- Exclude proprietary SDK and local build artifacts from Git.


## 0.0.3-dev — 2026-12-02
- Browser preview with local file library, search, transport controls and fullscreen modes.
- Native adapter contract: parked/foreground/awake checks, cancellation and automatic expiry.
- Ten simulated controller scenarios pass in a JS environment; browser JS syntax checked. Actual DOM, codecs, Node 8 runtime and vehicle behavior not tested.
- No media provider, native renderer adapter or vehicle installer.

## 0.0.2-dev — 2026-12-02
- Fullscreen geometry (Fit, Fill, Stretch) and renderer references.


## 0.0.1-dev — 2026-12-02
- Independent desktop simulation of playback session lifecycle.
- Eight local tests passed; not tested on a vehicle.
- Read-only diagnostic probe.
- No media provider, OAP UI, installation manifest or actual playback yet.
