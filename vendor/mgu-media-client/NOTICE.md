# Imported upstream component

Source: https://github.com/leschi/mgu-media-client/blob/main/apps/media/shmvideo.js
Git blob SHA: 7c96f38c98c7e8d3f9941aa1b2e6d0d880621f9a
License: MIT, copyright (c) 2026 Leopold Pöchinger / IbexData GmbH.
License blob: 6d0843b70f0c7431d70f8134dd5018f67bbcab37

The original file is unmodified. It is not a standalone safety interlock, and does not check parked state, foreground, frame length, file ownership, or full writes. Only use behind an audited adapter. No other upstream components imported, including parkgate.js, cluster/HUD output, AirPlay, inputgate, or proprietary SDK. The reviewed upstream parkgate.js blob 87da03a3df756aa12f3dfc753c4c752633fc898c contains a forced-park test override; it must not be used. The application does not permit live deployment at this stage.
