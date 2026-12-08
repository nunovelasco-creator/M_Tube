# M_Tube · BMW iDrive 7

**Independent multimedia application for BMW MGU / iDrive 7.** M-inspired design, windowed and fullscreen playback, audio mode, local media collections, customizable themes, and media cards in the HUD and DKOMBI.

[![Store catalogue](https://img.shields.io/badge/MGU_Store-V1.6.1_%2B_V1.6.G-blue)](https://github.com/nunovelasco-creator/M_Tube/releases/tag/catalog) [![License](https://img.shields.io/badge/license-GPL--3.0-blue)](LICENSE)

[Installation & user manual](docs/USER-GUIDE.md) · [Image gallery](docs/GALLERY.md) · [Community discussions](https://github.com/nunovelasco-creator/M_Tube/discussions) · [Report an issue](https://github.com/nunovelasco-creator/M_Tube/issues)

## Compatibility and release status

| Platform | Status |
| --- | --- |
| BMW MGU / ID7 | All vehicle testing reported to date has been on ID7. Earlier releases have been tested in an ID7 BMW; the latest Player 1.2 and editions still require physical regression testing. |
| BMW ID8 | Not validated. Compatibility is not confirmed. |
| Automated testing | Both V1.6 editions and Player 1.2 passed package qualification and local decoder tests. The live source, owner approved the release. |

Video and HUD adjustments are for parked use only. BMW navigation, gauges, warnings and other safety indications retain priority.

## Two independent editions

| | M_Tube V1.6.1 | M_Tube G V1.6.G |
| --- | --- | --- |
| Application ID | `m_tube` | `m_tube_g` |
| Google account | Not included | Experimental OAuth device authorization with QR code; private client provisioning required |
| Player | Shared Player 1.2.0 | Shared Player 1.2.0 |
| Local preferences and collections | Separate | Separate |

Both editions are listed in the [MGU Store release catalogue](https://github.com/nunovelasco-creator/M_Tube/releases/tag/catalog). They can be installed separately, but simultaneous playback is not supported. The Google edition is not affiliated with Google. Live Google login and persistent sessions remain unvalidated.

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

The current V1.6.1 settings captures below come from the published application renderer. The separate [promotional gallery](docs/GALLERY.md) distinguishes AI-generated concepts from actual software-rendered captures.

### New settings menu — V1.6.1

![Actual V1.6.1 settings renderer capture](docs/gallery/v161/settings-v161-en.png)

*Captured directly from the published V1.6.1 code; offline rendering, not a vehicle photograph.*

[View the complete gallery](docs/GALLERY.md) · [Illustrated user manual](docs/USER-GUIDE.md)

## Features

- Search, thumbnails, local Favorites, Library, audio-only Music history and video Resume history.
- Windowed/fullscreen playback while parked, remembered iDrive zoom, next/previous and autoplay.
- Player 1.2 adaptive video frame cache: selectable limits of 12, 24, 36 or 48 frames (24 default).
- Media selection cards for HUD and DKOMBI with customizable elements, placement, time and buffer colors.
- Themes, proportionally fitted wallpapers, a single Settings page with organized submenus and configurable sidebar shortcuts.
- Local logs, sound test, version details and an offline user guide.

Actual media availability and display/audio behavior depend on provider authorization and BMW hardware. See the [release notes](https://github.com/nunovelasco-creator/M_Tube/releases/tag/catalog) for the latest qualification status.

## Open source and community improvements

The source code is publicly available for inspection, learning and improvement under the project's [license](LICENSE). Contributions are welcome.

Please share suggested improvements, optimizations, compatibility reports and screenshots in the **comments of a [GitHub Discussion](https://github.com/nunovelasco-creator/M_Tube/discussions)** or a relevant [Issue](https://github.com/nunovelasco-creator/M_Tube/issues). For code changes, include a link to your proposed patch or pull request so the community can review it. Include your iDrive generation, app and Player versions, and reproducible steps. Never publish account tokens, passwords, VINs or private navigation details.

### Source of the published editions

- [Exact V1.6.1 / V1.6.G qualified source](https://github.com/nunovelasco-creator/M_Tube/tree/8110eb4a6335db6083d157454df60337ed33c5f4)
- [App source](https://github.com/nunovelasco-creator/M_Tube/tree/8110eb4a6335db6083d157454df60337ed33c5f4/apps/m_tube)
- [Player build source](https://github.com/nunovelasco-creator/M_Tube/blob/8110eb4a6335db6083d157454df60337ed33c5f4/tools/build-bube-target.py)
- [Google edition provisioning](https://github.com/nunovelasco-creator/M_Tube/blob/8110eb4a6335db6083d157454df60337ed33c5f4/GOOGLE-EDITION-V16G.md)
- [Architecture (development reference)](ARCHITECTURE.md) · [Historical validation record](VALIDATION.md) · [Credits and third-party licenses](NOTICE.md)

M_Tube is an independent project, not affiliated with BMW, Google or YouTube.
