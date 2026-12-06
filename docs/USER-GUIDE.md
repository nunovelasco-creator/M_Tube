# M_Tube — User guide (English)

**V1.0.0 preview documentation.** This guide describes the intended user experience and existing interface. The streaming engine and physical vehicle behavior remain under validation; installation instructions will be finalized only after a supported Store release.

## Quick start

```mermaid
flowchart TD
 A[Open M_Tube] --> B[Search or open a saved item]
 B --> C{Playback mode}
 C -->|Parked video| D[Windowed or fullscreen]
 C -->|Audio only| E[Music playback]
 D --> F[Leave app: retain audio]
 E --> F
 F --> G[HUD and DKOMBI media information]
 G --> H{Finished listening?}
 H -->|No| B
 H -->|Yes| I[Shutdown: release audio and cards]
```

## Navigation and library

- Use the touchscreen or iDrive rotary controller to select a visible item. Use Back to return; the power button is Shutdown.
- Search using the BMW keyboard, select a video or the audio-only action. Favorites and Save manage the local library. Resume opens viewing history.
- Home, Subscriptions, Music, Library, Favorites and Resume are optional sidebar shortcuts. Settings is always available.
- The sidebar automatically closes gaps when shortcuts are disabled; the selected wallpaper stays visible behind it. The current implementation does not support arbitrary drag-and-drop ordering.

## Playback

Select a video while parked. Select the video window to toggle fullscreen and select it again to return. Autoplay and Resume are available in Settings → Player & playback. Select audio-only playback for music. The available stream quality depends on the provider, decoder and vehicle; 4K is not certified.

The intended background behavior is to keep the same audio session when you switch BMW menus, hiding only the central video surface. Returning restores video where presentation is permitted. The physical result, next-track behavior and steering-wheel controls must still pass vehicle validation.

## HUD and DKOMBI

Open Settings → Cluster & HUD. Choose Cluster only, HUD only, both or off. Artwork, shade and title/progress can be configured independently. Use the cluster sample and the parked HUD alignment tools to check placement.

| Setting | HUD | DKOMBI |
| --- | --- | --- |
| Content | Static artwork, title, artist, time and progress | Static artwork, title, artist, time and progress |
| Display time | Always, 5, 10, 15, 20, 30 or 60 seconds | No timer: remains during playback |
| Next track | Starts a new HUD timer | Updates immediately |
| BMW alerts/navigation | Retain priority | Retain priority |

**The HUD display timer never hides the DKOMBI card.** Neither display is a video player; the DKOMBI card is compact and leaves the original gauges and navigation intact. These are display overlays, not touch playback controls.

## Personalization

Settings → Display & theme: choose Carbon, Dark or Light, select a wallpaper, text size and logo. Settings → Sidebar buttons: enable or disable individual shortcuts; Restore all buttons restores defaults. Settings → Language & region: choose language and supported regional preferences.

## Android Auto and Shutdown

The intended music policy pauses the previous musical source when M_Tube opens, retains focus through navigation and releases it after Shutdown. Native Android Auto arbitration is not yet verified. Calls, navigation prompts and vehicle alerts must not be suppressed. Shutdown stops the M_Tube session and removes its cards; the system may allow the previous source to resume. Back is not Shutdown.

## Troubleshooting

Open Settings → Technical logs. The journal stores up to 120 local events, with timestamps, stage and controlled diagnostic codes. Photograph the relevant entries while parked. Clear log removes the local record. Audio diagnostics queries the currently announced front audio route without changing it.

| Event | Meaning |
| --- | --- |
| DIRECT_START / DIRECT_RESOLVED | Source resolution attempt / resolved |
| audio-http-403 or video-media-http-403 | Provider refused the media request |
| BACKGROUND_CONTINUED / PICTURE_RESTORED | Background audio transition / picture restoration |
| FOCUS_PORT_UNVERIFIED | Native music-focus adapter not qualified |
| ROUTE_CATALOG_UNAVAILABLE | Read-only audio inventory unavailable |

Report the app version, MGU variant, steps to reproduce and sanitized log codes. Remove map locations, personal account information and credentials before sharing photographs.

See [validation status](../VALIDATION.md) before reporting a feature as working on a specific vehicle.
