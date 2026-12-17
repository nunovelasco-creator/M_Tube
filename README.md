# M_Tube · BMW iDrive 7

<!-- M-DISTRIBUTION:BEGIN -->
## Distribuição M_STORE / M_STORE distribution

**Estado verificado em 17-12-2026:** A única edição autorizada para instalação pela M_STORE é **V2.0 Alpha 3 (2.0.3)** standard. As restantes edições ficam no histórico; a baseline e os hashes aceites permanecem congelados. A qualificação física geral não está concluída.

[Catálogo atual](https://github.com/nunovelasco-creator/M_STORE/blob/main/catalog.json) · [Estado da sincronização](https://github.com/nunovelasco-creator/M_STORE/blob/main/status.json) · [Política de integração e documentação](https://github.com/nunovelasco-creator/M_STORE/blob/main/UPSTREAM_POLICY.md)

O catálogo atual prevalece sobre este registo datado. A inclusão no catálogo não constitui validação física no MGU.
<!-- M-DISTRIBUTION:END -->

<!-- M-DOCS:BEGIN -->
## Estado atual / Current status

> Secção gerada automaticamente a partir do código, releases e catálogo. Não implica validação física no MGU. As secções descritivas abaixo mantêm o histórico do projeto.

- **Última alteração na main:** [fcd924f6](https://github.com/nunovelasco-creator/M_Tube/commit/fcd924f6746e88de5f8fa826e873f5fc621f8eee) — 2026-12-16
- **Código e histórico:** [Commits](https://github.com/nunovelasco-creator/M_Tube/commits/main) · [Releases](https://github.com/nunovelasco-creator/M_Tube/releases) · [Testes / Actions](https://github.com/nunovelasco-creator/M_Tube/actions)

### Versões no código / Source versions

| Componente | Versão | Fonte |
|---|---|---|
| M&#95;Tube | 1.0.0 | [Manifesto](https://github.com/nunovelasco-creator/M_Tube/blob/main/apps/m_tube/app.json) |
| m-tube-v2-core | 2.0.0-alpha.3 | [Manifesto](https://github.com/nunovelasco-creator/M_Tube/blob/main/v2/package.json) |

### Publicações recentes / Recent releases

- [v2.0.0-alpha.3](https://github.com/nunovelasco-creator/M_Tube/releases/tag/v2.0.0-alpha.3) — 2026-12-13 · pré-release
- [v1.7.3-experimental](https://github.com/nunovelasco-creator/M_Tube/releases/tag/v1.7.3-experimental) — 2026-12-13 · pré-release
- [integration/bube-continuous-v1](https://github.com/nunovelasco-creator/M_Tube/releases/tag/integration%2Fbube-continuous-v1) — 2026-12-07
- [Catálogo de instalação](https://github.com/nunovelasco-creator/M_Tube/releases/tag/catalog)
- [Consultar versões efetivamente disponíveis na M_STORE](https://github.com/nunovelasco-creator/M_STORE#estado-atual--current-status)

### Histórico recente / Recent changes

- [fcd924f6](https://github.com/nunovelasco-creator/M_Tube/commit/fcd924f6746e88de5f8fa826e873f5fc621f8eee) · 2026-12-16 — Automate README status and project homepage after changes and releases
- [6dc1528a](https://github.com/nunovelasco-creator/M_Tube/commit/6dc1528aeb37508d36b2b52cca01aaa32f970624) · 2026-12-14 — V2: measure AAC transfer phases and classify SABR format rejections
- [72c08000](https://github.com/nunovelasco-creator/M_Tube/commit/72c08000d38f280657e9ad015ca8a50d90bd496b) · 2026-12-14 — V2: accept SABR metadata from both TubeHaus format lists
- [ab4957bc](https://github.com/nunovelasco-creator/M_Tube/commit/ab4957bce62540cec649b3b25c87a4e3f8592403) · 2026-12-14 — Release Alpha 3 Store: preserve cross-source dependencies and validate the bundled players
- [e4c35d98](https://github.com/nunovelasco-creator/M_Tube/commit/e4c35d98fad7ccceba092ec93be53bb343f5e74d) · 2026-12-14 — Release Alpha 3 Store: build numeric 2.0.3 and publish independent optional editions after official parser validation
- [b2a90ae9](https://github.com/nunovelasco-creator/M_Tube/commit/b2a90ae9020aa1e70b7894300c6d967be6d44398) · 2026-12-13 — Release V2 Alpha 3 test: publish exact qualified pair as independent experimental prerelease
- [b8637471](https://github.com/nunovelasco-creator/M_Tube/commit/b86374714bcd38b30983fcd5b57f5ebc431e1844) · 2026-12-13 — V2 alpha.3: correct staging newlines and qualify integrated candidates and package identities
- [b7782298](https://github.com/nunovelasco-creator/M_Tube/commit/b7782298c46e59205e95a3a6258660bce6c36654) · 2026-12-13 — V2 alpha.3: M&#95;Tube Playback Engine 2.0 branding, private prefetch disk cache and bounded recovery

<!-- M-DOCS:END -->

**Independent multimedia application for BMW MGU / iDrive 7.** M-inspired design, multiple streaming engines, progressive media playback, local media collections, and customizable HUD and DKOMBI media cards.

[![MGU Store](https://img.shields.io/badge/MGU_Store-V1.7_%2B_V1.7G-blue)](https://github.com/nunovelasco-creator/M_Tube/releases/tag/catalog) [![SABR Player](https://img.shields.io/badge/SABR_Player-1.0-blue)](https://github.com/nunovelasco-creator/M_Tube/releases/tag/catalog) [![License](https://img.shields.io/badge/license-GPL--3.0-blue)](LICENSE)

> **V1.7 / V1.7G — published 12 December 2026.** Both editions and the new SABR Player passed automated package qualification and were uploaded together to the MGU Store catalogue. Direct SABR, native progressive audio, VP9/AV1 performance and seamless quality transitions remain experimental until validated on physical ID7 hardware.

[Installation & user manual](docs/USER-GUIDE.md) · [Image gallery](docs/GALLERY.md) · [Community discussions](https://github.com/nunovelasco-creator/M_Tube/discussions) · [Report an issue](https://github.com/nunovelasco-creator/M_Tube/issues)

## Installation and compatibility

Open the [MGU Store catalogue](https://github.com/nunovelasco-creator/M_Tube/releases/tag/catalog), refresh the component list, and install or update both required player components and your preferred edition using the Store's supported installation process.

| Component | Version | Role |
| --- | --- | --- |
| M_Tube Player | 1.2.0 | Existing native decoder and Bube-style playback |
| M_Tube SABR Player | 1.0.0 | Separate TubeHaus controller; uses Player 1.2.0 decoder and the existing BMW audio port |
| M_Tube Standard | V1.7 (1.7.0) | Standard edition, no Google account integration |
| M_Tube Google | V1.7G (1.7.0) | Separate edition with experimental Google device authorization |

**Both Player 1.2.0 and SABR Player 1.0.0 are mandatory catalogue dependencies for Standard and Google.** Select the streaming engine in the app; the matching player is chosen automatically. No separate TubeHaus app, Docker installation or external server is required for the direct mode. The external-server option requires a compatible, user-configured HTTPS TubeHaus instance.

- Application IDs: `m_tube` and `m_tube_g`; each edition has separate local settings and collections. Simultaneous playback is not supported.
- Google edition: device authorization and QR code with private OAuth client provisioning; live Google login remains unvalidated.
- BMW MGU / ID7: target platform. Earlier releases have been tested in an ID7 BMW; the new V1.7 features still require physical regression tests.
- BMW ID8: not validated.
- PCM experimental edition: unchanged by this release. Shared Player 1.2.0 is also unchanged.

Video playback and HUD adjustments are for parked use only. BMW navigation, gauges, warnings and other safety indications retain priority.

## V1.7 highlights

| Feature | What's new |
| --- | --- |
| Streaming engine selection | Automatic, Bube, direct TubeHaus and external TubeHaus |
| TubeHaus core | Pinned original V12 search and stream orchestration, with a constrained authorized WEB host |
| SABR Player 1.0 | Dedicated installable controller, selected automatically for TubeHaus |
| Progressive SABR | Multi-window direct transport, progressive video range bridge and validated partial AAC audio playback |
| Next-track preparation | Bounded SABR startup buffering and ownership handover without repeating source metadata acquisition |
| Video codecs | H.264, VP9 and AV1 selection, subject to installed FFmpeg decoder support |
| Adaptive quality | 360p / 480p / 720p controller; picture-only transitions when compatible variants share audio |
| Search | Six large video tiles, three columns by two rows, with paging |
| Library | Selected videos saved locally without duplicates; Favorites, Like and audio-only actions in the list |
| Timeline | Always visible in windowed playback; five-second fullscreen overlay, customizable transparency |
| iDrive | Five-second fullscreen seek per rotary detent; zoom and navigation controls retained |
| Settings | Playback-related settings grouped under Player & playback; separate HUD and DKOMBI menus |
| Visuals | New M-inspired launcher icon, existing in-app styling preserved; ASCII +/- adjustment labels |

Local Likes are independent of Library membership; they are not synchronized YouTube likes.

## Streaming engines and playback

| Engine | Selected player | Transport |
| --- | --- | --- |
| Automatic | Player 1.2.0 | Currently selects the existing Bube-style engine |
| Bube | Player 1.2.0 | Existing M_Tube playback path |
| TubeHaus direct | SABR Player 1.0 | Authorized direct media; optional experimental SABR |
| TubeHaus external | SABR Player 1.0 | Configured HTTPS server; optional server-provided SABR range media |

The direct integration uses the original TubeHaus Engine V12 from a pinned upstream revision. The host admits only compatible clear media explicitly authorized by the provider. It does not implement every upstream identity, solver or transport path. Provider access refusals are not bypassed.

External server configuration supports an HTTPS origin with a custom port, connection testing, device pairing through a phone/browser and local sign-out. Credentials remain private and bound to the configured origin. See [upstream integration notes](https://github.com/nunovelasco-creator/M_Tube/tree/39340e914ce3b46cc24605099bc8835df01dfc53/vendor/tubehaus/README.md).

### Advanced TubeHaus / SABR settings

Open **Settings → Player & playback → TubeHaus / SABR**.

| Setting | Options / default |
| --- | --- |
| Installed player | SABR Player 1.0 status |
| SABR transport | Off / On; experimental, off by default |
| Startup quality | Auto / 360p / 480p / 720p |
| Maximum quality | Auto / 360p–2160p; current effective TubeHaus ceiling 720p |
| Video codec | Auto / H.264 / VP9 / AV1; decoder capability check |
| Audio quality | Auto / Maximum |
| Adaptive quality | On / Off |
| Next-track prefetch | On / Off |
| Initial audio buffer | 2 / 3 / 4 / 8 seconds of content; default 4 s |
| Video disk limit | 256 / 512 / 1024 / 2048 MiB; default 512 MiB |
| Statistics | Available transfer rate, controller resolution and buffer information |
| Cache | Clear inactive owned session files; reset SABR preferences |

The startup buffer is measured in media seconds, not a guaranteed wall-clock startup time. SABR video staging uses disk rather than holding full tracks in RAM; audio staging is bounded to 64 MiB per file, with additional temporary validation/remux copies. The next-track session pauses after its startup buffer or byte threshold, and releases unused files on cancellation. It does not open a second native BMW audio route.

The current direct SABR bridge supports compatible fragmented MP4 tracks. VP9/WebM is available in the non-SABR direct path when supported; SABR requires compatible MP4 packaging. Adaptive picture-only switching requires compatible variants and a shared audio track; seamless live SABR quality changes and uninterrupted BMW OAP file replacement are not yet established. The 1080p–4K options are requested ceilings, not verified playback resolutions. Some statistics remain unavailable and are marked as not measured.

## Settings navigation

```text
Settings
├── Display & theme
├── Player & playback
│   ├── Streaming engine
│   ├── Autoplay / Resume
│   ├── Fullscreen timeline transparency
│   ├── TubeHaus / SABR
│   ├── Quality
│   ├── Music
│   └── Playback tests
├── DKOMBI
│   ├── Shared playback display destination / content
│   ├── Artwork shade / visual editor
│   └── Preview
├── HUD
│   ├── Content
│   ├── Position & size / visual editor
│   ├── Presentation
│   └── Preview
├── Sidebar buttons
├── Home & feeds
├── Language & region
├── Google account (V1.7G only)
├── Your data
├── Technical logs
└── About
```

The DKOMBI and HUD menus retain the existing preference keys and independent position, size, transparency and presentation controls. The common output destination (off, cluster, HUD, both) remains in DKOMBI. Settings remain available even when other sidebar shortcuts are hidden.

## Qualification and known limitations

| Area | Verified by automated tests | Still to validate |
| --- | --- | --- |
| Release | Both editions and mandatory tool packages, checksums and catalogue dependency preservation | Installation on the vehicle |
| Direct SABR | Multi-window UMP fixtures, progressive ranges, staged AAC and next-track reuse/cancellation | Real provider streaming and latency |
| Progressive audio | Partial fragmented AAC validated before full transfer, with simulated OAP replacements | Continuous sound during real BMW OAP replacements |
| VP9 / AV1 | Codec capability checks and format selection in both editions | Actual MGU decoding performance, thermal and memory budget |
| Quality changes | Controller and standby picture switching fixtures | Physical dual-decoder capacity and seamless SABR variant switching |
| Interface | Six-card grid, independent Library, settings navigation, preference persistence | On-car touch/iDrive/display regression testing |

No guarantee is made about streaming availability, startup times or uninterrupted playback. Actual results depend on provider authorization, network quality and installed hardware.

[Qualification and publication workflow](https://github.com/nunovelasco-creator/M_Tube/actions/runs/49039123128) · [Feature qualification](https://github.com/nunovelasco-creator/M_Tube/actions/runs/49038893863)

## V1.7 interface — actual renderer captures

The following screenshots were generated directly from the published V1.7 application renderer, using offline sample media. These are not AI-generated illustrations or photographs of a physical BMW.

| M_Tube Standard | M_Tube Google |
| --- | --- |
| ![V1.7 launcher](docs/gallery/v17/launcher-standard.png) | ![V1.7G launcher](docs/gallery/v17/launcher-google.png) |

### Six-card search

![V1.7 six-card search](docs/gallery/v17/02-search-six-en.png)

### Library and playback

![V1.7 Library](docs/gallery/v17/03-library-en.png)

![V1.7 windowed player](docs/gallery/v17/04-windowed-en.png)

### New settings and streaming engines

![V1.7 settings](docs/gallery/v17/06-settings-en.png)

![V1.7 engine selection](docs/gallery/v17/08-engines-en.png)

| Advanced TubeHaus / SABR | HUD visual editor |
| --- | --- |
| ![SABR settings](docs/gallery/v17/10-sabr-quality-en.png) | ![HUD editor](docs/gallery/v17/22-hud-editor-en.png) |

**[Explore all 52 images — English and Portuguese](docs/GALLERY.md#v17--v17g--actual-published-ui-renderer-captures)** · [Reproducible capture workflow](https://github.com/nunovelasco-creator/M_Tube/actions/runs/49039822784)

<!-- mtube-concepts:start -->
## Promotional illustrations

**AI-generated promotional illustrations — not vehicle photographs, actual screenshots, or proof of working playback.** Exact UI, controls, instrument indications and display placement may differ. Video playback and HUD adjustments are for parked use only.

### Cockpit and player concept

![Cockpit and player concept](docs/gallery/concepts/01-cockpit-concept.jpg)

### DKOMBI media card concept

![DKOMBI media card concept](docs/gallery/concepts/02-dkombi-concept.jpg)

### HUD media card concept

![HUD media card concept](docs/gallery/concepts/03-hud-concept.jpg)

### Portuguese four-panel concept

![Portuguese four-panel concept](docs/gallery/concepts/04-pt-concept-collage.jpg)

### English four-panel concept

![English four-panel concept](docs/gallery/concepts/05-en-concept-collage.jpg)

<!-- mtube-concepts:end -->

## Interface gallery

The historical V1.6.1 settings captures below come from the published application renderer. The separate [promotional gallery](docs/GALLERY.md) distinguishes AI-generated concepts from actual software-rendered captures.

### Historical settings menu — V1.6.1

![Actual V1.6.1 settings renderer capture](docs/gallery/v161/settings-v161-en.png)

*Captured directly from the published V1.6.1 code; offline rendering, not a vehicle photograph. The V1.7 layout has changed; see the new renderer gallery above.*

[View the complete gallery](docs/GALLERY.md) · [Illustrated user manual](docs/USER-GUIDE.md)

## Open source and community improvements

The source code is publicly available for inspection, learning and improvement under the project's [license](LICENSE). Contributions are welcome.

Please share suggested improvements, optimizations, compatibility reports and screenshots in the **comments of a [GitHub Discussion](https://github.com/nunovelasco-creator/M_Tube/discussions)** or a relevant [Issue](https://github.com/nunovelasco-creator/M_Tube/issues). For code changes, include a link to your proposed patch or pull request so the community can review it. Include your iDrive generation, app and Player versions, and reproducible steps. Never publish account tokens, passwords, VINs or private navigation details.

### Source of the published editions

- [Exact V1.7 / V1.7G / SABR Player 1.0 release source](https://github.com/nunovelasco-creator/M_Tube/tree/39340e914ce3b46cc24605099bc8835df01dfc53)
- [Application source](https://github.com/nunovelasco-creator/M_Tube/tree/39340e914ce3b46cc24605099bc8835df01dfc53/apps/m_tube)
- [SABR Player source](https://github.com/nunovelasco-creator/M_Tube/tree/39340e914ce3b46cc24605099bc8835df01dfc53/native/m-tube-sabr-player) · [Package builder](https://github.com/nunovelasco-creator/M_Tube/blob/39340e914ce3b46cc24605099bc8835df01dfc53/tools/build-sabr-player.py)
- [TubeHaus upstream provenance](https://github.com/nunovelasco-creator/M_Tube/tree/39340e914ce3b46cc24605099bc8835df01dfc53/vendor/tubehaus)
- [Paired Store release workflow](https://github.com/nunovelasco-creator/M_Tube/blob/39340e914ce3b46cc24605099bc8835df01dfc53/.github/workflows/paired-editions.yml)
- [Previous V1.6.1 / V1.6.G source (historical)](https://github.com/nunovelasco-creator/M_Tube/tree/8110eb4a6335db6083d157454df60337ed33c5f4)
- [Google edition provisioning (historical)](https://github.com/nunovelasco-creator/M_Tube/blob/8110eb4a6335db6083d157454df60337ed33c5f4/GOOGLE-EDITION-V16G.md)
- [Architecture](ARCHITECTURE.md) · [Historical validation record](VALIDATION.md) · [Credits and third-party licenses](NOTICE.md)

M_Tube is an independent project, not affiliated with BMW, Google or YouTube.
