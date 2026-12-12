# TubeHaus upstream integration reference

Upstream: https://github.com/biolend83/tubehaus/tree/63ccbfaa25f43c389a53efee94e8e420e0c45939 (ios-app, engine version 12). `engine.js` is the unmodified upstream file from `ios/engine/engine.js`; `LICENSE` is the GPLv3 license at that exact revision. Embedded third-party notices are retained. The repository's default branch may use a different license; do not assume it applies to this pinned revision.

This directory is an integration reference only, outside the application package. It does not activate or provide a working playback engine. M_Tube's existing local-direct experimental adapter is a separate implementation and must not be presented as TubeHaus.

Acceptance criteria: validate licensing and runtime compatibility; implement a constrained host bridge for authorized requests with cancellation, TLS and provider-denial handling; validate audio/video metadata and transport with the existing player and preserve all vehicle display and audio permissions; validate supported streaming modes including whether SABR needs a separate transport adapter; package and test Standard and Google only. PCM and the shared Player release must remain unchanged unless separately approved. Do not publish the new motor until it is genuinely wired and tested. No automatic alternate identities or retries to evade provider access denials.
