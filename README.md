# M_Tube · BMW iDrive 7

**Independent multimedia experience for BMW MGU / ID7.** M-inspired carbon styling, compact navigation, and synchronized media information on the centre display, head-up display (HUD) and digital instrument cluster (DKOMBI).

> **V1.0.0 — development candidate.** Not yet available in the MGU Store. Real vehicle streaming, background audio continuity and Android Auto music arbitration are still being qualified. Design previews are not photographs of a released product.

[User guide](docs/USER-GUIDE.md) · [Visual design & gallery](docs/GALLERY.md) · [Architecture](ARCHITECTURE.md) · [Validation status](VALIDATION.md) · [Credits and licenses](NOTICE.md)

## Interface preview

![M_Tube Home — software-rendered sample](docs/gallery/software/01-home.png)

![Windowed player — offline sample artwork](docs/gallery/software/02-windowed.png)

*Software-rendered previews using synthetic media fixtures. These are not live vehicle screenshots.* [See all screens and both media cards](docs/GALLERY.md).

## Experience

| Area | V1 design |
| --- | --- |
| Browse | Search videos, thumbnails, local favorites, saved playlists and resume history |
| Player | Windowed and fullscreen video while parked, audio-only mode, autoplay |
| Background | Retain audio and the same playback clock when leaving the app |
| HUD | Compact artwork/title/time card; configurable display duration |
| DKOMBI | Compact static media card on the right, with progress; no video or replacement gauges |
| Personalization | Carbon/dark/light themes, wallpapers, language, optional sidebar shortcuts; Settings is always visible |
| Diagnostics | Local technical log, clear log, read-only audio route diagnostic |
| Audio focus | Intended to pause Android Auto music at launch and release music focus on Shutdown; native integration pending |

## Preview and availability

The [gallery](docs/GALLERY.md) documents the approved design direction and the reproducible software capture workflow. Synthetic demo playback and artwork in the captures are not evidence of live YouTube playback. See [validation](VALIDATION.md) for what has actually passed.

The current candidate is intentionally excluded from the Store catalogue. Do not install an SDK-free build in a car. Video is for parked use only. BMW navigation, instrument readings and safety alerts retain priority.

## Development

- App: `apps/m_tube` (`m_tube`)
- Native component: `native/m-tube-player`
- Build for bench testing: `python3 kit/tools/build.py --sdk-free m_tube`
- Upstream player integration: [integration/bube-source-v1](https://github.com/nunovelasco-creator/M_Tube/tree/integration/bube-source-v1), review in progress.
- [Hardware validation](VALIDACAO-HARDWARE-DKOMBI-HUD.md) · [GitHub Actions](https://github.com/nunovelasco-creator/M_Tube/actions)

M_Tube is an independent project, not affiliated with BMW or YouTube. Media availability depends on provider authorization and compatible hardware.
