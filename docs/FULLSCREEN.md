# Fullscreen player design

2026-12-02 — geometry prototype only, not a vehicle-ready build.

## UX
Fit (default), Fill (center crop), Stretch (optional). Use renderer-reported available viewport, not a hardcoded resolution. Fullscreen means the largest allowed video region while parked and the app is in foreground, never cover camera, safety warnings or OEM overlays. Touch and iDrive can reveal controls; Back/Home and camera must keep their original behavior. No inputgate changes. Exit or stale/unknown vehicle state immediately blanks video and stops workers. No video-in-motion option.

For a 1920x720 panel and 1920x1080 source, Fit is 1280x720 centered; Fill crops the middle 1920x720 of the source; Stretch distorts aspect. UI module returns source and destination rectangles; actual renderer crop support and coordinate rounding (including chroma alignment for I420) are not implemented. Use an embedded page first and fall back only to a supported safe viewport, not an unrestricted overlay.

## References
- https://github.com/JustAnotherPU/ridetube — fit/fill, GPU decoding, Store integration.
- https://github.com/cauliflowermossgrape/idrive7-apps/blob/main/kit/renderd/README.md — Node 8 client, embedded rendering, capability detection, video frames.
- https://github.com/biolend83/tubehaus — inspiration for library and playback UX; no upstream code copied.
- https://github.com/shjeladze/JLTube-MGU — documented broker/worker separation; evaluate exact revision and license before reuse.

## Validation
10 geometry tests passed in Node 22 on desktop, with ES2017-compatible CommonJS UI module; Node 8 runtime execution is not yet verified. Next: read-only firmware/renderer capability inventory, emulator with authorized sample clips, verify foreground and parked-only lifecycle, then bench tests of decoder, audio, control focus and sleep. Target 720p/30 first; 1080p only after hardware validation. No SDK, real media backend, OAP application, or installation package included yet.
