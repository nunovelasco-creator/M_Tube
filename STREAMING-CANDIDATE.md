# Streaming candidate: scope and remaining blocker

The installed V5.0.2 returned SABR HTTP 403. The live audit of the actual bundled resolver on Node 8 returned PROVIDER_AUTH_REQUIRED for both audio and AV. The upstream Android player uses a different, browser-backed SABR architecture with continuous buffering. The exact reason for the physical MGU's 403 is not established by the available logs.

This candidate preserves provider errors at the UI boundary instead of hiding them under audio-source-unavailable. It corrects the test fixture's destroy/end race on Node 8. It does not change the provider's acceptance of requests, add alternate client identities, suppress ads, bypass authentication, or introduce the official embedded player. No functional streaming fix has been demonstrated. Do not publish this candidate as V5.1 or present it as a working streaming release. The Store branch and existing HUD, DKOMBI, renderer and player are unchanged.
