# Playback views and background audio — 0.1.4-dev

The owner explicitly removed Picture-in-Picture (PiP) from the release scope. No floating window within TubeHaus or over BMW menus. The supported UI layouts are library, details, fullscreen and audio-only. Close video selects the audio-only view; restore selects fullscreen. A separate shutdown action stops the session and closes the page. These are currently previews; the actual audio/video backend is not connected.

Background audio is intended to continue when navigating away, only while the BMW platform permits it and power/audio focus remain valid. No autostart, forced wake or video outside the permitted foreground. Native audio, vehicle state, renderer, streaming playback and Store build are not validated. Do not deploy yet.
