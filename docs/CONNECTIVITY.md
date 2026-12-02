# Connectivity — existing Store internet uplink

TubeHaus-MGU uses the existing mgu-uplink service provided by MGU Store. The native App Kit app.json declares internet: true and autostart: false. At packaging, verify the generated package.json declares mguInternet: true and targets ID7. No independent Wi-Fi manager, hotspot, route changes, credentials, proxy reconfiguration or background connectivity probes are included.

References:
- https://github.com/robertnisipeanu/mgu-store/blob/main/README.md#internet
- https://github.com/robertnisipeanu/mgu-store/blob/main/docs/PUBLISHING.md

The Store can supply the connection from Wi-Fi (home or phone hotspot), supported USB tethering, Ethernet or LTE adapters. The app uses normal Node HTTPS requests with certificate validation, no redirects and no persistent connection pool. A working Store connection does not by itself prove the configured media server is reachable. The catalog request is user-initiated only, bounded to 8 seconds and 512 KiB, and cancelled when the native page is hidden. Native Node 8 execution and DNS/routing on the G31 remain to be tested.

Acceptance tests: search using Wi-Fi; disconnect while requesting and verify timeout/cancel; reconnect in the Store and manually retry; close the app and confirm no requests or retained sockets; verify normal vehicle sleep against baseline. Real playback adaptation must implement the same cancellation for all media requests. No video playback or MGU Store installation package is enabled yet.
