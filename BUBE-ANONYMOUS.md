# Bube comparison — anonymous playback

Bube's original startup optimization covers both yt-dlp and the standard library from the pinned MGU Python build. This revision adds an optional exact-runtime, source-preserving precompiled stdlib overlay and stage markers for anonymous API acquisition. It replaces only the active sys.path zip entry in the resolver process, never installed Python. Activation checks the exact source archive and overlay hashes plus Python version. A missing or mismatched overlay falls back to the original library.

The Store's published Python 1.0.3 and Bube's pinned Python 3.12.15 build are hash-verified in CI. The overlay is a separate bench artifact, not added to the existing public player 0.1.6. A new component version is needed if qualified and released. The additional validation overhead is included in timings.

Anonymous playback is independent of Google account sign-in. The original Bube alternate-client path and cookie relay are not ported. Normal provider authentication refusal remains terminal; no credential transfer or alternative identity. The BMW OapGenericMedia file output is unchanged. The real source test previously returned PROVIDER_AUTH_REQUIRED; the new startup optimization cannot establish access permission or guarantee playback.
