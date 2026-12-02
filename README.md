# TubeHaus MGU V3.1 — rebuild

**Active development project. Not an installable release.** The previous experimental implementation and Store beta are retired. This branch starts with a clean source tree, retaining only selected UI, localization, library, queue, native keyboard and media input modules for revalidation.

## Architecture and acceptance
- BMW M-inspired 1920 × 720 interface: carbon, rounded controls, fixed icon rail, top search, Back and Power. No Shorts shelf on Home. Library contains favorites, history, watch later, downloads and playlists.
- BMW native keyboard, touch and iDrive navigation. No BUBE runtime.
- Audio session with queue, background playback and steering-wheel skip only while the app owns the active audio source. Power closes its session and releases owned resources.
- Rebuild media playback around documented native media interfaces. Do not modify BMW firmware, vehicle settings, factory video restrictions, or renderer gates. Verify that native video presentation respects factory restrictions before enabling it.
- Revalidate fullscreen, synchronized audio/video, resume, storage and sleep/wake on the actual MGU. Android 2.5.0 settings are the feature baseline; implement only working controls.
- Preserve Portuguese (Portugal) and other locales.
- No Store publication until a verified installable candidate has passed tests and the owner approves in-car testing.

## Development
Node 22 for test runner; portable modules target Node 8.16.2. Run `npm test`.
The archived implementation is available in `legacy-v3.1`; its experimental Store catalog is retired. No previous playback engine or packaging workflow is part of this source tree.

Independent project; not affiliated with BMW, TubeHaus or YouTube. Review upstream licenses before reusing code.
