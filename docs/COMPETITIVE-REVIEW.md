# Community app benchmark and public release gates

Reviewed: 2026-12-02. Based on public project documentation, not independent vehicle testing.

| Project | Relevant capability | Lesson |
| --- | --- | --- |
| [RideTube](https://github.com/JustAnotherPU/ridetube) | ID7, Node 8 OAP UI, Node 22 companion service, GPU video, account and library, Store distribution | Separate UI and companion runtime; test lifecycle, playback and rendering |
| [TubeHaus](https://github.com/biolend83/tubehaus) | Self-hosted and multiplatform privacy-oriented client | Consider a modular, optional external media backend; no server required on MGU |
| [iDrive7-apps](https://github.com/cauliflowermossgrape/idrive7-apps) | OAP/RHMI kit, renderer and runtime | Use documented interfaces and verify actual firmware compatibility |
| [MGU Store](https://github.com/robertnisipeanu/mgu-store/blob/main/docs/PUBLISHING.md) | Releases/catalog/repo-tree, dependencies, rollback, SDK linked locally | Unique app ID, ID7 target, explicit dependencies and SDK-free release |
| [Noahbg/mgu-apps](https://github.com/Noahbg/mgu-apps) | Source validation, package checksums, docs and tests | Reproducible releases and compatibility documentation |

JLTube-MGU could not be verified and is not a dependency.

## Current gap
The 0.0.1-dev session model is a desktop simulation. It has no OAP interface, playback, trusted vehicle adapter, companion process or Store package. Expiry is enforced only when tick is called. No real vehicle results yet.

## Proposed differentiators
- Strict parked-only video, fail closed when vehicle state is missing or stale, never override OEM safety constraints.
- No mandatory persistent daemon, no unattended downloads or wake scheduling; verify stop on sleep and vehicle shutdown.
- Optional user-controlled media server and authorized media sources; no mandatory account or telemetry.
- Low resource use measured on actual hardware; bounded cache, normal TLS validation, least privilege, local IPC access controls.
- English and Portuguese initially, compatibility matrix, straightforward rollback and transparent privacy controls.

## Architecture
OAP UI compatible with Node 8 -> scoped local IPC -> separately packaged media backend, only if needed. Confirm exact runtime and supported rendering/audio interfaces on ID7. Use authorized media test assets first. YouTube integration is conditional on a supported playback approach and compliance with [YouTube API policies](https://developers.google.com/youtube/terms/developer-policies). Do not implement unauthorized downloading, audio separation or background playback of YouTube content.

## Publication gates
1. Select an independent name or obtain permission to avoid confusion with upstream TubeHaus. No claims of official affiliation.
2. Select project license before publication. TubeHaus is AGPL-3.0; RideTube is GPL-3.0-or-later; individual components may differ. Audit exact revisions, notices, license compatibility and corresponding source obligations before reuse. No BMW SDK, firmware, VIN, SSH keys, tokens, private logs or other credentials in source or artifacts.
3. Build SDK-free OAP demo and validate install/rollback on a bench or parked test vehicle. Use a verified state adapter and test lost/stale signal, UI exit, moving transition and sleep.
4. Verify CPU/RAM/storage, no unexpected wake events and no additional parasitic drain compared to baseline over repeated sleep cycles. Validate uninstall removes app-owned state and stops processes.
5. CI tests, checksums, changelog, privacy/security docs, issue templates, compatibility matrix and explicit experimental disclaimer. Public source may precede an installable alpha if labeled and audited.
6. Only publish an installable prerelease after gates pass; no unsupported ID8 compatibility claims.

Repository remains private pending owner decision. No vehicle changes performed by this review.
