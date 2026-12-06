# M_Tube V1 — native engine integration / Store gate

Upstream original Bube 0.1.10 / ytplay 0.1.16 (00e3c02), archive verified SHA-256 feec375d27f8bba7e21ff99594a5ab0ea6f5023c6baceb08f04278636fb16f5a. Original GPL source and licenses are preserved under third_party/bube-review. See https://github.com/Drake1804/bube-releases/releases.

This branch refreshes the current main interface, preserves source and adds an M_Tube ring adapter and an actual native-decoder bench test. It compiles the original C code and exercises it with locally generated media, checks advancing position/duration, real ring frames and drop/re-registration under display revocation. No root service, device permission modifications, account relay, remote logs or real audio device is invoked. The adapter is not yet wired to production; no claim of live YouTube success.

Before Store publication: qualify the native decoder executable on the target ABI and SDK, app-owned process and ring transport, normal authorized source acquisition, genuine BMW audio ownership and audio/video synchronization, background playback and shutdown, both cards with HUD-only timeout, Android Auto arbitration and existing vehicle presentation constraints. The original Bube privileged sound-lock helper cannot simply be installed unchanged. Retain the existing normal BMW audio route until a qualified alternative is established. Build only an SDK-free bench package in this workflow; keep m_tube excluded from the Store catalogue until an installable package and appropriate smoke-test gate exist.

Current main revision: a09a2c6aa0f3a46f717c30b5b968d684c03f71ee.
