# TubeHaus upstream integration

Upstream: https://github.com/biolend83/tubehaus/tree/63ccbfaa25f43c389a53efee94e8e420e0c45939 (ios-app, engine version 12). `engine.js` is the unmodified upstream file from `ios/engine/engine.js`; `LICENSE` is the GPLv3 license at that exact revision. Embedded third-party notices are retained. The repository's default branch may use a different license; do not assume it applies to this pinned revision.

The V1.7 build verifies the pinned blob and packages the original core before the optional EJS solver. The MGU host calls the original search and stream() functions with a single WEB profile, only for clear media that the provider explicitly permits. The host rejects denied, age-restricted, private and protected sources rather than switching client identities or deciphering access challenges. This is a genuine but constrained upstream-core integration; it is not the complete upstream stream() identity/solver/SABR stack. The optional direct SABR candidate uses provider-issued WEB metadata for compatible clear fragmented MP4, with no identity switching or solver.

The external option supports a user-configured HTTPS TubeHaus origin (including custom ports), the native health/search/video endpoints, and exact companion videoplayback media URLs issued by that instance. It preserves TLS validation and blocks external media redirects. Browser device pairing uses the upstream app start/poll endpoints; bearer sessions are private, origin-bound and never included in logs or preferences. The UI offers local sign-out. No credentials are embedded in either package.

Automatic currently selects the previously qualified Bube-style M_Tube engine. No fallback is attempted after a provider denial. Both app editions share the same source, while PCM and the Player release are preserved. Automated fixture qualification is not evidence of live playback on the BMW or on a particular external server.

The dedicated TubeHaus controller retains the authorized 360p/480p/720p alternatives sharing the same audio track. It can prepare one muted standby video decoder, synchronize it to the existing BMW audio clock and commit only after a new frame is drawn. Buffer-based downshifts and cautious upshifts use this picture-only path; failed standby preparation retains the existing picture and sound. Network failure recovery remains a separate, potentially interrupting restart. The two-decoder resource budget and frame continuity still require physical MGU verification.

## V1.7 direct SABR and codecs

The published experimental direct mode connects a multi-window, contiguous byte/time checked transport to a private loopback video range bridge and native AAC validation. It stages video on disk with a user-selected limit of 256, 512 (default), 1024 or 2048 MiB and audio up to 64 MiB per file, with additional bounded AAC validation/remux copies. It retains the full track on disk for seeking; this is not yet a production rolling eviction buffer.

Progressive OAP audio can start with a validated partial AAC file (2, 3, 4 or 8 seconds of initial media, default 4) and extend it through same-route file replacements. The automated test validates actual fragmented AAC before EOF using a simulated BMW route. Uninterrupted sound during native replacements and startup latency on the MGU remain unverified.

Next-track prefetch warms one direct SABR session, pauses at the startup buffer or byte threshold, and transfers ownership to playback on selection without a second metadata request. Unused sessions are cancelled and cleaned up. It does not open a second native audio route.

The codec selector admits H.264, VP9 and AV1 according to the installed FFmpeg decoder capability check. Direct SABR requires compatible fragmented MP4; non-SABR direct playback also admits supported WebM video. The effective quality ceiling remains 720p. Actual VP9/AV1 decoding performance and seamless live SABR variant changes remain unverified.

No server, Docker, credentials or privileged audio route is added for direct SABR. See the [published release qualification](https://github.com/nunovelasco-creator/M_Tube/actions/runs/49039123128) and [main project README](https://github.com/nunovelasco-creator/M_Tube#readme) for installation and current limitations.
