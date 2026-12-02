# Additional fullscreen renderer references

Review date: 2026-12-02. Based on upstream public documentation, not a source audit or independent vehicle tests.

| Project | Documented approach | Implication |
| --- | --- | --- |
| [leschi/mgu-media-client](https://github.com/leschi/mgu-media-client) | MIT project; Jellyfin HLS with H.264 Baseline and AAC; shared-memory video for centre display; native media player; temporary controls; tests also run on Node 8.16 | Strong reference for authorized personal media, fullscreen UI, audio synchronization and bounded cache. Default 480x270 is not evidence of 720p or 1080p decoding. |
| [noth4m4d/mgu-hamadstools](https://github.com/noth4m4d/mgu-hamadstools) | AirPlay receiver uses FFmpeg for H.264/HEVC, I420 frames and shared memory; app-controlled receiver lifecycle | Alternative decoder architecture. AirPlay is GPL-3.0-or-later; Waze Cards MIT. No mirroring integration selected. |
| [JustAnotherPU/ridetube](https://github.com/JustAnotherPU/ridetube) | Hardware H.264/VP9 profile 0 decode up to 720p; native audio; OAP Node 8 and Node 22 companion; fit/fill | Main reference for higher-quality playback. Author documents G05 test, not G31. Optional full-width touch tool and controller gate are not selected for our first build. |
| [NamelsMissing/mgu-apps](https://github.com/NamelsMissing/mgu-apps) | Video Hub 0.2.1 experimental; local video and web links | Explore local test clip playback and native playback tooling. |
| [shjeladze/JLTube-MGU](https://github.com/shjeladze/JLTube-MGU) | 0.4.0 development, local broker, shared frame output, explicit stop and freshness checks; audio not implemented and no real vehicle testing | Reference for lifecycle, least privilege and negative tests, not a ready-made player. Public README now accessible, correcting earlier review. |
| [waliworld/iDrive8-RideTube](https://github.com/waliworld/iDrive8-RideTube) | ID8 renderer and audio adaptation | Defer until ID7 validated. |
| [tiraUnderCode23/AQ_MGU](https://github.com/tiraUnderCode23/AQ_MGU) | Community catalog | Discovery only; inspect individual original repos and licenses. |
| [FidelisClayton/awesome-bmw-mgu](https://github.com/FidelisClayton/awesome-bmw-mgu) | Community directory | Track available implementations and compatibility reports. |

## Selected direction (proposal)
Start with an independently implemented OAP interface and authorized local test clips. Use documented existing renderer interfaces; prefer shared-memory frame transport where supported. Try a hardware decoder for 720p/30 if validated, with a conservative lower-resolution fallback. 1920x720 is a candidate display size, not a confirmed value for this G31. Fullscreen means the available foreground application area; no overriding OEM alerts, cameras, overlays or controller safety mechanisms. Do not patch inputgate or touch drivers. Strict parked-only playback, stop on exit/sleep or stale/unknown vehicle state, no wake timers. Inspect actual firmware capabilities before selecting a renderer or dependency version. Test controls and audio before implementing network media providers. YouTube access remains subject to applicable terms; no unauthorized download or stream extraction integration.

No upstream code has been copied; individual component licenses, exact revisions, security and redistribution obligations must be audited before reuse. No new runtime or vehicle installation is included in this commit.
