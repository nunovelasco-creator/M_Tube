# M_Tube V1 — native engine integration / Store gate

Upstream original Bube 0.1.10 / ytplay 0.1.16 (00e3c02), archive verified SHA-256 feec375d27f8bba7e21ff99594a5ab0ea6f5023c6baceb08f04278636fb16f5a. Original GPL source and licenses are preserved under third_party/bube-review. See https://github.com/Drake1804/bube-releases/releases.

This branch refreshes the current main interface, preserves source and adds an M_Tube ring adapter and an actual native-decoder bench test. It compiles the original C code and exercises it with locally generated media, checks advancing position/duration, real ring frames and drop/re-registration under display revocation. No root service, device permission modifications, account relay, remote logs or real audio device is invoked. The adapter is not yet wired to production; no claim of live YouTube success.

Before Store publication: qualify the native decoder executable on the target ABI and SDK, app-owned process and ring transport, normal authorized source acquisition, genuine BMW audio ownership and audio/video synchronization, background playback and shutdown, both cards with HUD-only timeout, Android Auto arbitration and existing vehicle presentation constraints. The original Bube privileged sound-lock helper cannot simply be installed unchanged. Retain the existing normal BMW audio route until a qualified alternative is established. Build only an SDK-free bench package in this workflow; keep m_tube excluded from the Store catalogue until an installable package and appropriate smoke-test gate exist.

Current main revision: a09a2c6aa0f3a46f717c30b5b968d684c03f71ee.

## Actual M_Tube playback entry

`id7-video` can select `bube-session` when an independently qualified engine port is supplied; this path does not silently fall back to the old resolver. `native-host` accepts the port. The bench now drives original ytplay + ytaudio through this actual ID7 entry point using local HTTPS media with AAC and upstream fake ALSA in a temporary directory. It verifies nonzero PCM, real frames, session clock, background audio, picture restoration and release. This is not BMW audio-route qualification: the fixture supplies simulated route ownership, and production `main.js` does not yet supply the port. No upstream privileged audio helper or service is installed in the vehicle package. Actual source authorization, target ABI, audio arbitration and the public Store gate remain outstanding.

## OapGenericMedia hybrid (owner-selected)

The user confirmed the existing local AAC test sounds correctly on their BMW. Preserve this native file route rather than installing upstream ytaudio's privileged device access. `bube-native-clock.js` is selected by the ID7 entry point for a qualified engine port with `audioMode: oap-file`; it calls the existing track audio adapter, keeps sound off in ytplay, uses the native player clock for both cards, suppresses out-of-sync pictures and seeks only the video decoder. It retains the same audio handle when the central display loses focus. The bench adds real original video + a complete validated AAC fixture with simulated BMW signals. This route still requires full AAC preparation, not continuous PCM; production engine port and live source remain unqualified. The upstream PCM bench passed in run 47587182175. No Store publication.

## Installed runtime candidate

The main entry now selects the app-owned Bube-derived decoder, with no silent fallback to the old video player. The approved existing media resolver selects one authorized audio/video pair; the private local relay feeds the C video decoder and the same audio selection feeds OapGenericMedia. The target build verifies x86-64, glibc <= 2.27 and MGU loader. The native component remains free of systemd services. The decoder refuses root mode and direct external media, and does not retry premature relay failure. The finite AAC route still needs full-file preparation; no live YouTube success or physical installability is claimed until tests complete. Public Store exclusion remains in place.
