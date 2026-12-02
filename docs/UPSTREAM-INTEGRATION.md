# Reuse strategy — 0.0.5-dev

First actual upstream import: MIT-licensed ShmVideo from leschi/mgu-media-client, exact Git blob recorded under vendor/. It implements the same I420 triple-buffer frame layout as our offline codec. Five 720p frames, stale reference rejection and cleanup passed against an in-memory filesystem substitute using the imported source and our codec. A desktop-only real filesystem bench is provided (`npm run bench:shm`); it has not been executed. The bench is not a native renderer test. No BMW software is included.

## Store-native source build

The official community Store publishing specification supports a repository tree with mgu-repo.json, a source package with mgu-app.json or a build script, and linking against a stock BMW OAP donor already on the unit. This removes the need to manually copy SDK files into GitHub.
- https://github.com/robertnisipeanu/mgu-store/blob/main/docs/PUBLISHING.md
- https://github.com/robertnisipeanu/mgu-store/tree/main/apps/robertn_store
- https://github.com/leschi/mgu-media-client/blob/main/mgu-repo.json

Do not copy the Media Client's whole dependency list: it requires cluster-render and mgu-inputgate, neither is selected here. The target is CID only. A source build must use the existing supported renderer, unique app id, explicit ID7 compatibility, no bundled BMW SDK, no root service install hooks and no inputgate modifications. No installable mgu-repo.json is published until the RHMI UI, trusted vehicle adapter and real lifecycle checks are implemented.

## Next reusable components

Review the MIT MGU App Kit runtime and build script at a pinned revision; use only the foreground canvas and supported OAP controls. Review RideTube hardware decoder and its GPL obligations before reuse. TubeHaus AGPL source and authorized media providers remain a separate integration. Do not copy upstream parking overrides or offer any video-in-motion option. Retain the strict session controller; implement verified signals and native watchdog before real playback. Source import does not establish hardware compatibility.
