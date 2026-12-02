# Native application source — 0.1.0-dev
The native App Kit app is under apps/tubehaus_mgu. UI uses documented mgu.run, ctx.canvas, ui.image, ui.onClick and ctx.loop APIs. It has a library, selection, details page and manual refresh using TubeHaus/Invidious-compatible metadata search. Only metadata is consumed; no stream extraction or playback enabled. The upstream kit is required separately; no stock SDK bundled. No Store catalog or installer yet.

To test in a separate local checkout of https://github.com/cauliflowermossgrape/idrive7-apps, copy apps/tubehaus_mgu into its apps/ directory; follow the upstream SDK and emulator documentation. Do not copy any BMW SDK into our repository. For offline staging use python kit/tools/build.py --preview-only tubehaus_mgu. For the live emulator consult its SDK prerequisites. Neither build nor live emulator has been executed here.

For authorized self-hosted metadata only, set tubehaus.json in the app-specific dataDir: {"server":"https://your-server.example/","query":"example"}. TLS validation stays enabled, redirects are rejected, requests are bounded and cancel on hide; no tokens stored. Actual server compatibility not tested. No automatic network request. Do not deploy on the car until trusted park/lifecycle integration, renderer/audio pipeline and package validation are complete. No video on cluster/HUD, no inputgate modifications or wake timers.

References:
- https://github.com/biolend83/tubehaus
- https://github.com/cauliflowermossgrape/idrive7-apps
- https://github.com/leschi/mgu-media-client
