# Mini-player and background audio — 0.1.3-dev

The native canvas now has a mini-player preview, restore-to-fullscreen control, close-video/audio-only view, and shutdown control (header icon and native action). All eight locales include these labels. These controls are layout prototypes, not a connected media player. Closing the preview does not demonstrate uninterrupted audio from a real video.

The separate media-session controller permits a previously started audio session to survive UI navigation only while platform power and audio focus are valid. Unknown power/focus denies starts. Shutdown, power loss and global stop revoke sessions; reopen never restarts one. Native power/focus/audio ports are not connected. Real video requires separate trusted parked-state authorization and must remain within the renderer's permitted foreground region.

At pinned App Kit revision 3ec77496db8683bb3d24ad3ac6facb05022625c4, kit/runtime/display.js checks foreground visibility and focus (including HMI popups); cross-application floating windows are not supported by this integration. Do not bypass the renderer foreground gate, alter inputgate, or cover original BMW safety displays. The mini-player is currently only inside TubeHaus. A cross-app PiP would need an explicitly supported platform surface, independent parked-only enforcement and lifecycle validation.

Mock canvas checks passed: fullscreen to mini, restore, close to audio-only view, restore from audio view, hide resets layout, shutdown closes page; mock audio session survives navigation and stops on shutdown. No native renderer, actual audio continuity or vehicle execution was tested.

Online backend: authorized HTTPS direct MP4 video module added, mock network tests passed (HTTP rejected, denied permission, cancellation, redirects rejected, authorization loss terminates decoder and network). No real online playback yet. Store source candidate staging and CI workflow added, actual source build not verified. Do not deploy.
