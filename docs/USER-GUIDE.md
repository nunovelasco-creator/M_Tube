# M_Tube — Illustrated user manual

**M_Tube V1.6.1 and M_Tube G V1.6.G · shared Player 1.2.0**

All physical vehicle tests reported to date were performed on BMW ID7. ID8 has not been validated. The latest editions passed automated package and local decoder tests, but still need in-car regression testing. Current V1.6.1 settings images are rendered from the published application code. Any promotional concepts are explicitly labeled AI-generated and are not photographs of installed hardware.

[Back to project](../README.md) · [Full visual gallery](GALLERY.md) · [Store release](https://github.com/nunovelasco-creator/M_Tube/releases/tag/catalog)

<!-- mtube-concepts:start -->
## Visual overview (concept artwork)

**AI-generated promotional illustrations — not vehicle photographs, actual screenshots, or proof of working playback.** Exact UI, controls, instrument indications and display placement may differ. Video playback and HUD adjustments are for parked use only.

### Cockpit and player concept

![Cockpit and player concept](gallery/concepts/01-cockpit-concept.jpg)

### DKOMBI media card concept

![DKOMBI media card concept](gallery/concepts/02-dkombi-concept.jpg)

### HUD media card concept

![HUD media card concept](gallery/concepts/03-hud-concept.jpg)

### Portuguese four-panel concept

![Portuguese four-panel concept](gallery/concepts/04-pt-concept-collage.jpg)

### English four-panel concept

![English four-panel concept](gallery/concepts/05-en-concept-collage.jpg)

<!-- mtube-concepts:end -->

## 1. Installation and first launch

1. Open the MGU Store on a compatible ID7 system with the M_Tube repository catalogue configured.
2. Select **M_Tube V1.6.1** for the standard edition or **M_Tube G V1.6.G** for the experimental Google account edition.
3. Ensure the shared **M_Tube Player 1.2.0** dependency is installed. There is only one shared Player.
4. Open the chosen application. Both editions can coexist with separate local settings and libraries; use one playback session at a time.

Use the published Store packages, not SDK-free development previews. Video playback and display adjustments are for parked use only. No ID8 support is claimed.

## 2. Search, music and library

Use the touchscreen or iDrive controller to select **Search** and enter a query with the BMW keyboard. Select a title to start video while parked, or the music-note action for audio only.

| Action | Purpose |
| --- | --- |
| Heart | Add or remove a local Favorite |
| Like | Add or remove an item from the local M_Tube Library |
| Music | History of audio-only tracks |
| Resume | Video playback history and saved playback position |
| Previous / Next | Move through the current queue |
| Autoplay | Continue to the next item in the selected list |

The queue follows the order of the selected collection: search results, Favorites or another list. The next track may be prepared in advance when the connection and audio session permit it.

## 3. Windowed video and fullscreen

With the vehicle parked, tap the video or press iDrive to toggle between windowed mode and fullscreen. Previous and Next are shown in windowed mode. Use supported steering-wheel media controls to change tracks. In fullscreen, push iDrive up to fill the screen and down to restore the original aspect ratio; the selected zoom is remembered.

Audio may continue while navigating other BMW menus, subject to the platform's audio focus. Returning to the app restores video when permitted by the vehicle display system. Use Shutdown to stop the session and release its resources.

## 4. Settings and appearance

Open **Settings**. The V1.6 interface groups features in a single settings page, with separate submenus for display, playback, quality, music, HUD/DKOMBI, sidebar, home, language, data, logs and About. The Google account menu appears only in the G edition.

![Settings — actual published V1.6.1 renderer capture](gallery/v161/settings-v161-en.png)

[Portuguese settings capture](gallery/v161/settings-v161-pt-PT.png)

Open **Display & theme** to select a theme or wallpaper. Wallpapers are fitted proportionally. Use **Color palette** to adjust the progress bar, buffer bar and media text independently. The M-color gradient is the default for the bars.

![Display and theme — actual V1.6.1](gallery/v161/display-v161-en.png)

![Color palette — actual V1.6.1](gallery/v161/palette-v161-en.png)

Open **Sidebar buttons** to enable or disable optional shortcuts. The sidebar compacts automatically; Settings remains available.

## 5. Player 1.2 adaptive buffer

Open **Settings → Quality → Adaptive video cache**. The choices specify the maximum decoded-frame cache rather than a fixed network download size.

![Quality and adaptive cache — actual V1.6.1](gallery/v161/quality-v161-en.png)

| Frames | Approximate capacity at 30 fps |
| ---: | ---: |
| 12 | 0.4 seconds |
| 24 (default) | 0.8 seconds |
| 36 | 1.2 seconds |
| 48 | 1.6 seconds |

Start with 24 frames. Changes apply to the next playback session. Increasing the limit can increase memory use and does not guarantee smoother streaming. The adaptive OAP decoder starts with a small buffer and can increase its target during stalls. The experimental PCM route is not covered by this adaptive setting. The thinner buffer indicator reports available measured cache information, not an estimate of internet speed.

## 6. HUD and DKOMBI media cards

Open **Settings → Cluster and HUD**. Select HUD only, DKOMBI only, both, or off; configure artwork, shade, title, artist, time, size and position where available. Use the preview and parked HUD visual position editor to adjust placement without obscuring original instrument information.

The card follows the selected track, with playback time and buffer information when available. The HUD has a configurable visibility timer; DKOMBI is independent of that timer. Both are subject to BMW display permissions and original navigation, gauge and alert priorities. Neither is intended for video playback.

## 7. Google account — M_Tube G only

The G edition contains official Google OAuth device authorization. Before using it, a valid OAuth client for limited-input devices must be provisioned privately by an authorized administrator. See the [Google edition configuration guide](https://github.com/nunovelasco-creator/M_Tube/blob/8110eb4a6335db6083d157454df60337ed33c5f4/GOOGLE-EDITION-V16G.md).

1. Open **Settings → Google account → Sign in with Google**.
2. Scan the QR code with your phone, or open the displayed Google URL.
3. Enter the displayed code on Google's official page and approve read-only YouTube account access.
4. The app checks the authorization and displays account/channel status.

Do not enter your Google password into M_Tube or share OAuth credentials. Live Google sign-in is not yet qualified; the current session is cleared at Shutdown. Google authorization does not guarantee or override media playback availability. A verified screenshot of this new flow is not yet available.

## 8. Background audio, Android Auto and Shutdown

Back is not Shutdown. Leaving the app can retain the audio session when permitted. Shutdown ends M_Tube playback and releases its cards and owned resources. BMW controls whether a previous audio source resumes; Android Auto arbitration remains dependent on hardware and platform behavior. Calls, navigation prompts and vehicle warnings retain priority.

## 9. Troubleshooting and diagnostics

Open **Settings → Technical logs** to review timestamps and diagnostic codes, or clear the local journal. **About** includes the version, a local sound test and read-only MGU diagnostics when supported.

| Diagnostic | Meaning |
| --- | --- |
| AUTH_REQUIRED | Provider requested authorization; a live source was not verified |
| audio-http-403 / media-http-403 | Provider refused the media request |
| BUBE_FIRST_FRAME_TIMEOUT | The first video frame did not arrive within its allowed interval |
| NEXT_AUDIO_REUSED / NEXT_SOURCE_REUSED | Prepared next-track data was reused |
| FOCUS_PORT_UNVERIFIED | Native music-focus adapter not qualified |

For support, open a [Discussion](https://github.com/nunovelasco-creator/M_Tube/discussions) or [Issue](https://github.com/nunovelasco-creator/M_Tube/issues). Include iDrive generation, app and Player versions, steps, and sanitized logs or parked screenshots. Remove private account details, VINs and navigation information.

## 10. Community and source

The code is available for inspection and improvement under the project license. Share ideas and patches in discussion or issue comments. See [the exact release source](https://github.com/nunovelasco-creator/M_Tube/tree/8110eb4a6335db6083d157454df60337ed33c5f4).

ID7 is the only physically tested generation so far. ID8 users are invited to contribute compatibility evidence; compatibility is not promised.
