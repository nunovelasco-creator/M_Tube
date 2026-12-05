# drake1804_youtube

The app the car shows as **Bube**; its id stays `drake1804_youtube`. The screens. An OAP app runs under MainApp's CPU limit (30 %) and its crash ladder, so this draws and sends commands and the
[`drake1804-ytplay`](../../native/ytplay/README.md) tool does the rest. It runs on the unit's Node 8.

| File | Holds |
|---|---|
| `src/youtube.js` | the oap-sdk's side: the tile, the RHMI host states and their proxies, FrontCCU, shutdown |
| `src/controller.js` | what a press means, the tabs, signing in, and the model the screens draw. No sdk, no renderer |
| `src/drawn.js` | the renderer: placement, showing and hiding, the page stack, touch, the dial |
| `src/ui.js` | one frame of a page, and what can be pressed on it. No I/O |
| `src/player_client.js` | the player's socket |
| `src/appdata.js` | settings and history in the data folder, and `app.log` there, which the log collector picks up |
| `src/kit_*.js`, `src/font_*.js`, `src/speller.js`, `src/qrcodegen.js`, `lib/mgu_render_client.js` | from mgu-store, copied. `kit_fonts.js` has its Chinese font taken out, and the fonts have letters added |
| `tools/gen_rhmi.js`, `tools/make_icon.js` | the staged tree's generated files. Run both after a change there: `make assets` |
| `tools/add_glyphs.py` | adds letters to `src/font_*.js` from Inter 4.1. It needs the font files, which aren't kept here, so it isn't part of `make assets`: run it only to change which letters there are |

## How it holds together

The screens are the ones in the [designs](https://claude.ai/artifact/H3Wz5uEuy2UXCVePEpPnXD): touch targets at least 80 px with 24 px between them, text at least 25 px, one row of large cards. They are laid out on the logical 1790 x 638 of iDrive 7's app area, and any other box gets that fitted in. The player's are in [a canvas of their own](https://claude.ai/artifact/EUbUDoAPQcVoj36rGFp4ap).

It draws in the renderer's **layer** over three HMI states: browse, a page such as search results or Settings, then the player. BACK belongs to the HMI: it closes the state on top, which is how the app learns the driver left the player, and playback stops with it. The HMI hides a state before it shows the next, so the layer stays up for half a second when it lets go of one: otherwise the plain state and its buttons show for that moment. A popup waits that long too, as it starts the same way. Each state's focusable buttons are the proxies of what the drawn page can press, so the HMI moves its own focus over them. An app has no way to move that focus, so it starts on the first thing on a page, Search.

The player's layer goes over iDrive's top bar, 1812 x 720 from the app area's left edge to the screen's right, so a 16:9 video is 1280 x 720, a 720p frame shown pixel for pixel, and iDrive's Home and Back stay on the strip to its left. A renderer that answers that placement with an error, or by going away, leaves the player on the app area until the app restarts. No car has shown yet whether it allows it: docs/CAR_TEST.md asks.

The controls go over the picture, in flat bands: the name along its top, the time and the position bar along its bottom, and Play or Pause in the middle. They show while the video is not simply playing, and for 2 s once it starts to, seeks, or one of them is pressed. During a seek the last frame stays up, with a spinner in place of Pause, until the next one comes; only a seek of more than 3 s says so over it. When another try is on offer, a tap on the picture and the dial's push are Try again. A tap on the picture is Play/Pause, 300 ms later in case a second tap is coming. A second tap seeks 10 s, back on the layer's left half and forward on its right, and each tap right after it goes 10 s more. The player has one proxy, Play, so the HMI's focus stays put and FrontCCU's dial can seek: a detent is 10 s, and detents in a row make one seek. The position bar and Subtitles, at the end of the name's band, are touch only. A line of subtitles sits at the foot of the picture, and above the bar while that shows.

Signed in, the tabs are Home, Subscriptions, Playlists, Liked and History. Signed out there is only History: Home needs an account. Sign-in happens on the driver's phone; the player tool holds the tokens, and this app only hears who is signed in. YouTube's API offers no recommendations, so Home is what is unfinished, then new uploads from subscriptions and what is popular, in turn.

A tab opened again within five minutes shows what it has. Pressed again while it shows, it is fetched now, past the player's ten-minute cache, and so is a tab's Try again. The cards stay while the new ones come, and if they don't. A line under them says which: how long ago they came and that pressing the tab again refreshes them, `Refreshing…`, or `Could not refresh` and why. A list from a time still to come by the car's clock counts as old, here and in the player: a clock that went back once kept the same cards on a car for days. Each list that comes, or doesn't, is a line in `app.log`.

While the picture does not show (a popup, HOME, the reversing camera, the speller), the player pauses, and goes on when it shows again. A pause of the driver's own stays. That goes for the sound too: a pause lets go of the sound device.

Nothing starts while the picture does not show. A press that gets to the app then only says what happens when it shows again: on a video the app paused it is a pause of the driver's, and on the driver's own pause it means go on then. A press on a video that ended or failed changes nothing. A player that restarts, a seek back from the end, a row or Try again hold at the first frame and go on when the picture shows.

Sound is always on, at `loud`, with nothing to press: the app tells the player so each time it connects, and ignores a level an older version kept in the settings. The page mentions it only when it fails, and says why. See [docs/AUDIO_CARPLAY.md](../../docs/AUDIO_CARPLAY.md).

The **Subtitles** button goes on and off, is kept in the settings, and is off until pressed. It is touch only, like the seek buttons. The player fetches a video's lines the first time they are wanted, so a video played without them costs nothing. They are drawn at the foot of the picture, the one thing that covers it, and never with the status words. There is no timer for them: a status comes twice a second, and the line is picked a quarter of a second ahead, so it is at most that far from the picture. The button says `on`, `…` on the way, `none` if the video has none the fonts can draw, or `failed`, when off and on again tries again. [The player](../../native/ytplay/README.md#subtitles) says which track it takes.

The fonts hold Latin with its accents, and Cyrillic, at the sizes text is drawn at, up to 44. Larger sizes hold ASCII, for fixed words such as the sign-in code; other letters at such a size come from the 44 scaled up. Emoji are left out of what is drawn, and other letters, such as Chinese or Arabic, show as `?`.

**Send logs online**, in Settings, sends the logs to the developer for 24 hours, then turns itself off. It is off until pressed. The row shows the ID to quote, 8 digits made at the first press that say nothing about the car, and how many lines have gone. The app stays off the network: it hands `app.log` to the player a piece at a time, from the file, so a crash's last line goes at the next start. [The player](../../native/ytplay/README.md#sending-them-online) says what is sent and what is cleaned out first.

A shown app must send the renderer something at least once a second or it is hidden after 3 s: the frame is sent again if nothing else went.

## Testing

`make -C ../../native/ytplay host && node tools/test_app.js` runs the real modules, flat as the linker sees them, against stand-ins for the oap-sdk, the RHMI and the speller, a stand-in renderer that speaks `PROTOCOL.md` (`tools/fake_renderer.js`), and the real player daemon. `tools/simulator/test_sim.js` at the top of the repo drives the whole app as a driver would. A donor SDK is needed to link the app, and the head unit has that: nothing off the car has linked it yet.
