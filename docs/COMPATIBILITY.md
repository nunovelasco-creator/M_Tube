# Compatibility policy — ID7

Target: BMW MGU with ID7 HMI and supported MGU Store installation, not a particular VIN, model, engine, address, screen size or coding profile. No claims of ID8, NBT Evo, MGU21/22 or every I-Step. No proprietary SDK in GitHub or vehicle credentials. Do not modify inputgate or require users to change vehicle coding.

## Reference projects
- [RideTube](https://github.com/JustAnotherPU/ridetube): Node 8 UI; separate Node 22 service, GPU H.264/VP9 decoder, Store catalog dependency installation, health check, language packs, and Node 8 syntax tests. Its README currently identifies one tested G05 (firmware P18_23w44.2-1-3). Do not assume its testing covers all cars, reuse video-in-motion override, or import GPL code without licensing review.
- [Media Client](https://github.com/leschi/mgu-media-client): MIT app; HLS TS demux and tinyh264 Apache-2.0 WebAssembly Baseline decoder, BMW local-file audio. Node 8 tests; Store repo-tree build with donor SDK. No assumption of system FFmpeg. No use of its parking override or other unsafe modifications.
- [iDrive7 Apps](https://github.com/cauliflowermossgrape/idrive7-apps): App Kit, emulator, renderer, donor SDK build.
- [MGU Store](https://github.com/robertnisipeanu/mgu-store/blob/main/docs/PUBLISHING.md): repo-tree and catalog layouts; dependencies installed by Store, SDK obtained locally from stock BMW application.
- [JustAnotherPU/mgu-apps](https://github.com/JustAnotherPU/mgu-apps): separately packaged Node 22 runtime.
- [CADE](https://github.com/jayloncade/CADE-iDrive7-Apps): ID7 tools, build and test workflow.

## Implementation and evidence
The in-app Compatibility section shows Node version, renderer-advertised viewport and video/front-gate support, FFmpeg executable presence, SOME/IP API, observed speed, selector and power signals and presence of independent authorization API. "Detected" is not "validated". No network requests, telemetry, credential reads, VIN, IP or raw power-state data. Unknown features stay unverified. It is not a permission provider. Renderer checks never force a new mode.

CI adds an actual Node 8.16.2 syntax and module-load job alongside desktop Node 22 tests. Six compatibility assertions against simulated capabilities passed (including 1280x480 and 1920x720 example viewports). They verify detection, not visual layout or actual screens. Previous 0.1.8: 97/97 tests and Store preview source staging passed. New CI pending.

## Compatibility matrix (targets, not certifications)

| Dimension | Planned coverage | Evidence |
|---|---|---|
| ID7 MGU Node 8.16.2 | native UI | Node 8 CI added, pending |
| Node 22 | desktop test harness / possible separate service | 97 prior tests passed |
| Native renderer with video + front gate | video candidate | protocol/desktop file tests; real renderer pending |
| Unsupported or missing video capability | browser remains available, video disabled | detection simulation |
| Different screen sizes | renderer-reported area, adaptive layout | detection only; visual layout pending |
| Multiple ID7 I-Steps / vehicle families / BEV / PHEV / ICE | firmware capabilities, no model-specific assumptions | real compatibility unverified |
| Media source and decoder | self-contained packaged codec or Store-managed companion, no assumption of system FFmpeg | architecture decision open; present backend still depends on FFmpeg |
| BMW audio and lifecycle | own audio connection, verified power/focus, shutdown | adapter and mock tests only |
| ID8 / NBT Evo | excluded | no support claim |

## Public release gates
1. Select and bundle a licensed, verified decoder and media provider. HLS + WebAssembly is the lightest candidate for authorized Baseline H.264, not an implemented replacement. For higher profiles or resolutions consider a Store-managed separately packaged companion rather than system modifications. Validate RAM, CPU, bitrate, audio clock, process cleanup and end-to-end playback.
2. Keep unknown vehicle state fail-closed; validate independent power/focus and parked-video interlock. No video in motion or PiP, no forced wake.
3. Build from pinned source with the Store's donor SDK, verify generated artifacts and clean install/update/uninstall/rollback. The present staged artifact is not a verified installable release.
4. Exercise UI and lifecycle on emulator, Node 8 and Node 22, then opt-in bench/parked-car reports across multiple firmware versions. Publish evidence per configuration, not a blanket claim.
5. Confirm project name/affiliation, upstream license compatibility and source obligations, add license, privacy/security policy, and public issue process before changing repository visibility. No telemetry by default. Share only redacted logs after explicit consent.
