# Chromium continuous SABR candidate

New candidate-only path: accepted SABR windows are parsed, checked for contiguous byte/time ranges, and delivered through a private loopback MSE page to the existing browser session. Requests stop on refusal or malformed data. No authentication or advertising changes. The existing native host still requires verified browser/audio ports; main.js has not been changed to activate them on a physical car. No real YouTube success, no Store publication. Initial HTTP 403 remains unresolved.

## Native runtime selection

The candidate now activates its browser path only if the pinned Chromium runtime, native display contract, system aplay and existing unprivileged mgu_alsa/SmartX access are present. Actual AudioManager ownership is still acquired and monitored by native-pcm-port. No privilege, group, lock or system configuration changes are made. If prerequisites are absent the legacy path remains selected. The physical PCM route is unverified. The read-only AudioManager report now waits for provider availability and reads sequentially. Provider refusal remains unsolved; this is not a final release.
