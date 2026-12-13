# TubeHaus V13 port — Phase 1 audit and provider foundation

Status: partial implementation, not a V13 engine release. No Store publication.

## Provenance inspected

- M_Tube audit baseline: `39340e914ce3b46cc24605099bc8835df01dfc53`.
- Implementation branch base: published V1.7.2, `7cf52e823c39e98d4bc7a752cacf349ce80352fd`, preserving the released diagnostics rather than the unpublished UI changes.
- TubeHaus reference: [ios/engine/engine.js](https://github.com/biolend83/tubehaus/blob/68f434a7e6ce0fd8cba33f0c52812b87ab030268/ios/engine/engine.js), commit `68f434a7e6ce0fd8cba33f0c52812b87ab030268`, engine version 13, git blob `31d16093ec6781895db64b954faf942af0d3c810`. GPLv3 license blob `f288702d2fa16d3cdf0035b15a9fcbc552cd88e7`. Inspected, **not vendored** in this branch.
- Desktop Linux/Windows reference: `common/sabr/sabr-page.js`, blob `31addb3cdc9d27ff5de67242b1e20f1e89e0bfb1`; browser IIFE, ES2020 target, not a Node 8 module. The upstream desktop dependencies and embedded notices were inspected but are not incorporated.

## Contract

The existing source contract is `{promise, cancel}`. A selected backend owns acquisition, with no automatic retry via a different identity or backend after a refusal. The provider preserves the source object identity and uses the existing availability waiter. Search and audio/video resolution are mapped; metadata/reference, comments and channel methods require a backend implementing those operations.

## Implemented

- `tubehaus-host.js`: authorized configured HTTPS metadata service, connection pool, bounded gzip/identity response, TLS verification, cancellation, timeout, no redirects.
- `tubehaus-provider.js`: backend-neutral acquisition contract and explicit optional methods.
- Existing external mode uses the new transport and contract; direct WEB, Bube, SABR, audio playback and display/session code remain unchanged.
- App close destroys pooled agents.
- `tests/tubehaus-provider-foundation.js`: isolated fixtures; no real provider requests.
- [Qualification](https://github.com/nunovelasco-creator/M_Tube/actions/runs/49148686526): Node 8.17.0 and Node 22 passed at code commit `75fc95412f1f2cc60f416b61bf7ac574d9e7926a`.

Run offline from repository root with Node 8.17.0:

```sh
node --check apps/m_tube/tubehaus-host.js
node --check apps/m_tube/tubehaus-provider.js
node tests/tubehaus-provider-foundation.js
```

## Pending / not implemented

Engine V13 itself is not integrated. No identity rotation, protection bypass, challenge solver, token minting or switching clients on refusal is implemented. An authorized playback backend must be supplied and qualified separately. The existing external server is an explicit choice, not a fallback for denied content. No unverified remote engine auto-updates. No phase 2–5 work or vehicle validation in this branch. Existing V1.7 baseline already has a separate sequential `sabr-direct-live.js` Range bridge; its sparse random-access transport remains absent. No changes to screen.js, session.js, av-session.js, HUD/DKOMBI, preferences, Chromium installation, or PCM.
