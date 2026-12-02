# Native protocol milestone — 0.0.4-dev

Based on [mgu-render protocol](https://github.com/cauliflowermossgrape/idrive7-apps/blob/main/kit/renderd/PROTOCOL.md), native dialect mgu-render/1, and its documented I420 frame-file format. Independently implemented; no upstream code copied.

- Node 8-era CommonJS codec for little-endian message framing, X_READY capability parsing and MGVF video header/slot validation.
- Offline 720p fixture writer, three slots, BT.709 limited-range; no shared-memory writes or live connection.
- Desktop FFmpeg helper takes a user-owned local clip and writes a new .mgvf fixture; it is not a streaming decoder. CLI not exercised against FFmpeg in this milestone. Twelve equivalent assertions against the actual codec passed in a JS environment; native Node 8, renderer interoperability, live decoding and audio remain untested.

Run `npm test` on Node 22+; optionally `node tools/frame-fixture.mjs my-video.mp4 sample.mgvf` on desktop with FFmpeg installed. No SDK files included.

Native integration blockers:
1. Confirm real firmware/runtime and renderer installation, using read-only commands in tools/mgu-probe.sh. Do not start/replace a renderer or alter inputgate.
2. Use a lawful local BMW OAP SDK from the user's unit; upstream instructions: https://github.com/cauliflowermossgrape/idrive7-apps#31-get-the-sdk-from-your-unit . Keep BMW SDK and built artifacts containing it out of GitHub. Prefer SDK-free source releases with local linking.
3. Validate X_READY capabilities with a renderer emulator/bench and implement authorized foreground application placement. Never cover OEM camera/safety overlays. No movement playback. A real trusted parked state adapter and independent shutdown/watchdog must precede live output.
4. Implement synchronized live frame transport, native audio, controlled decoder shutdown and sleep/wake validation. Offline fixture is not a live shared-memory writer.
5. Native UI plus lawful TubeHaus media-provider integration remain separate milestones. No installation package or Store catalog yet.
