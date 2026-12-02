# Android feature parity — release requirements

Reference: [official Android branch](https://github.com/biolend83/tubehaus/tree/android-app), README blob `03c4e2938c3fb6798b342cfa8094ab1dea35f789`, advertising app 2.5.0 at review time. This is a requirements baseline, not a claim of completed functionality or exhaustive source audit. The Android branch README declares GPL-3.0; the web/server main branch is AGPL-3.0. Preserve license notices and verify exact revisions before reuse.

The native Android app uses shared Kotlin code and platform-specific players. It is not a mandatory server client: optional library sync is distinct from media access. Our existing HTTPS metadata prototype is not a verified TubeHaus Android API integration. The target is a native MGU equivalent using existing Store connectivity, not an APK or mandatory server installed in the head unit. Actual playback must use supported, authorized sources. Platform-specific functions require equivalent MGU behavior where safe and permitted.

| Feature | Status | Acceptance requirement |
| --- | --- | --- |
| Home / local recommendations | partial | Home shows locally saved items; real recommendations, preference reset and diversity pending. |
| Search / filters | partial | Native canvas keyboard and metadata search; mock input verified. Server URL required; real provider, filters and pagination pending. |
| Channels / topic pages / related videos | pending | Browse, search channel, trending and topic navigation. |
| Subscriptions / groups / feed | partial | Local channel subscribe/unsubscribe and listing implemented; groups, feed and sync pending. |
| Shorts | pending | Parked-only viewer, separate recommendations; focus switch. |
| Playlists / likes / watch later | partial | Local favorites, watch later and default saved playlist UI; persistent model supports more playlists. Full playlist management, ordering and sync pending. |
| History / resume | partial | Local data model and list view; real playback events, resume integration and privacy controls pending. |
| Player | partial | Desktop local video and native UI preview only; play/pause, seek, queue, chapters, speed and error recovery require native decoder. |
| Fullscreen / fit / fill / stretch | partial | Desktop preview accepted by owner; native mock layout only; adapt supported CID viewport. |
| Adaptive quality / codecs | pending | Start with verified 720p H.264; VP9, AV1, 1080p or higher only where hardware supports them. |
| Captions / translation | pending | Supported caption source, language choice and accessibility. |
| Live streams | pending | Only supported authorized streams, buffering and reconnect while foreground. |
| Comments / metadata | pending | Supported read-only comments alongside player, privacy settings. |
| Calm / focus mode | pending | Hide counts, thumbnails, Shorts, comments, related videos, feeds and autoplay independently. |
| Library sync | pending | Optional compatible TubeHaus server, offline queue, conflict handling and authenticated TLS; not mandatory. |
| Import / export | pending | TubeHaus backups, Invidious, CSV, OPML; inspect Android supported import formats and validate sizes. |
| Offline downloads | conditional | Only media for which downloading is permitted; bounded storage, foreground/manual jobs, clean removal. |
| SponsorBlock / DeArrow / dislike metadata | review | Confirm exact Android release feature set and service policies, optional lookups and privacy. |
| Background audio / external links / TV remote | adapt | Background audio subject to BMW power and audio focus; PiP explicitly excluded by owner. No background video or wake timers. Adapt input to iDrive and touch. |
| Settings / language / update | partial | Eight language options in native manifest; current canvas and buttons localized, mock navigation verified. Real settings persistence, fonts, framework localization, optional sync, diagnostics and Store update/rollback pending. |

## Non-negotiable MGU adaptations
- Motorsport-inspired original interface and icon; no climate controls, no cluster/HUD video. Fullscreen means the permitted foreground CID region; preserve OEM safety overlays and original Back/Home behavior.
- Strict parked-only foreground video; stop video on UI exit. Background audio may continue while power and audio focus are valid; stop all on shutdown or sleep. No permanent daemon, inputgate changes, or vehicle Wi-Fi configuration.
- No unsupported promise of 4K/8K, automatic playback while driving, DRM circumvention or unauthorized stream/download integration.
- Public source release needs license/name audit and documented independent affiliation. Before an installable release: build and test in emulator/bench, verify native audio/video, power management and uninstall.

## Validation
Owner reported Windows preview appeared to work on 2026-12-02. That is qualitative feedback, not a formal native test report. Native visual theme and preview page have been committed; actual playback, upstream API compatibility, and Store package remain unverified. Approved icon is now a staging asset. Seven simulated local library and UI scenarios passed. Track all rows and add concrete test evidence before claiming parity.
