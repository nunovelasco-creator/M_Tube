# YouTube on iDrive 7

A YouTube player for a 2019 X5 (iDrive 7, MGU), installed through [mgu-store](https://github.com/robertnisipeanu/mgu-store):
search or type a link, play at 720p on the centre screen, by touch or the iDrive controller. The car shows it as **Bube**. Sign in with your phone for Home, your subscriptions, playlists and liked videos.

**Sound is experimental, and always on.** No public code plays app audio on an MGU. The player tries what looks like the route the factory CarPlay service uses, and the owner reported on 2026-11-03 that it has started to work on their car: see [docs/AUDIO_CARPLAY.md](docs/AUDIO_CARPLAY.md).

**It has run on one car, a 2019 X5:** it starts, signs in and plays video. How well is still unmeasured: see [Where it stands](#where-it-stands).

```
Internet --> mgu-uplink --> drake1804-ytplay (tool) -- I420 frames, /dev/shm/mgu-video-yt --> mgu-render --> centre screen
                                    ^                                                           ^
                                    +----- control socket ----- drake1804_youtube (app) --------+
                                                                   render.sock: UI + VIDEO op
```

| Part | Where | Does |
|---|---|---|
| Tool `drake1804-ytplay` | [`native/ytplay`](native/ytplay/README.md) | resolves with yt-dlp, decodes with ffmpeg, writes frames; root at start, then uid 3920 |
| App `drake1804_youtube` | [`apps/drake1804_youtube`](apps/drake1804_youtube/README.md) | draws the screens, sends commands; under MainApp's CPU limit, so no decoding here |
| Sound helper `ytaudio` | [`native/ytplay`](native/ytplay/README.md#sound) | plays what a second ffmpeg decodes on the unit's own sound device, in a process of its own, so what fails there costs the sound and not the picture |
| Plumbing check | [`tools/plumbing`](tools/plumbing/plumbing.js) | colour bars through the renderer's video path: run this on the car first |
| App `drake1804_checks`, tool `drake1804-checks` | [`apps/drake1804_checks`](apps/drake1804_checks/README.md), [`native/checks`](native/checks/README.md) | runs the checks and prints the logs on the car's screen, for photos, with no laptop |
| Logs relay | [`services/logs-relay`](services/logs-relay/README.md) | not on the car: a small function on Vercel that takes the logs a driver chose to send, and passes them to Axiom |

## Build and test

```bash
make test
```

Needs `node`, `python3`, a C compiler and `ffmpeg`. It runs the player against real ffmpeg decoding, the app against a stand-in
renderer that speaks mgu-render's protocol, and the packages against mgu-store's formats.

```bash
make sim
```

The app in a browser at http://127.0.0.1:8090, with no car, playing real YouTube. `make sim-demo` is the same with demo videos, and buttons that stand in for your phone during sign-in. [What that does and does not prove](tools/simulator/README.md).

```bash
make release
```

Builds the head unit's binaries in Docker (Ubuntu 18.04, glibc 2.27; a few minutes), runs them as root in a Linux container, and
packs `release/out`: the tool kits, the apps' source packages and `catalog.json`.

```bash
node tools/bump_version.js
```

Raises the patch version of each component whose shipped files changed since the last commit. The Store offers an update only when a version changes, so run this with every fix. [The skill](.claude/skills/bump-patch-version/SKILL.md) tells Claude to do it without asking.

## Publishing

This repository is private, so the car can't read its releases. They live in the public [bube-releases](https://github.com/Drake1804/bube-releases), in the `catalog` release the Store reads. The **Release** workflow publishes there when you run it by hand. It needs the secret `RELEASES_TOKEN`, a token that can write to bube-releases, and stops at once without it.

After the tests and `make target`, it runs `node tools/publish.js`, which uploads in this order, so that the catalog never names a package that isn't there yet:

1. Each new package version. A version already on the release is left alone. If this build's bytes for it differ, the run stops before uploading anything, because a car or a stick may already hold those bytes. Raise the version instead.
2. The matching source, because the project is GPL: `bube-source-<commit>.tar.gz`, from `git archive`.
3. `mgu-repo-usb.zip`, for [a USB stick](docs/CAR_GUIDE.md#5-install-the-app): the same packages in a folder named `mgu-repo`, with a catalog that names them by relative path.
4. `catalog.json`.

To see what a run would do without uploading anything, use a signed-in `gh` and a clean tree:

```bash
node tools/publish.js --dry-run
```

A package's bytes depend on the zlib of the Node that packs it. Homebrew's Node on a Mac and Ubuntu's own `nodejs` package both use the system zlib and agree byte for byte, so the workflow publishes with `/usr/bin/node`. The official Node builds bundle another zlib and give other bytes, so a run with one stops at every version already published.

Your Google client never goes in that release, because everything there is public. It stays on the relay: see [services/logs-relay](services/logs-relay/README.md#google-sign-in).

## On the car, in this order

**The short way needs no laptop.** Install **YouTube Checks** from the Store and photograph what it shows: [docs/CAR_GUIDE.md](docs/CAR_GUIDE.md#the-short-way-no-laptop).

The long way goes from connecting a laptop to the car through to sound and logs, in the same guide. The full checklist is [docs/CAR_TEST.md](docs/CAR_TEST.md).

1. **Plumbing check, first.** Copy `tools/plumbing/plumbing.js` over SSH, run `node plumbing.js bars`, then `node plumbing.js rate`. If the
   bars do not show, nothing else here can work, and the renderer's log says why.
2. **Install from a USB stick.** Copy `release/out/*` to `mgu-repo/` on a stick. The Store lists it by itself; installing the app
   brings the tool and the renderer with it. Restart when asked.
3. **Or from GitHub**: add `Drake1804/bube-releases` as a source in the Store, on channel Releases.

Remove both from the Store and nothing is left behind (`mgu-deploy status --json`).

## If it does not work on the car

The player and the app keep logs on the unit that outlive a restart. One command gathers those, the journal and the unit's sound setup into a file to send:

```bash
ssh bmw sh /var/opt/drake1804-ytplay/current/collect-logs.sh "what you saw, and about when" > ~/bube-logs.tgz
```

Or, with no laptop: press **Send logs online** in the app's Settings, and note the ID it shows. The logs then arrive [in the log store](services/logs-relay/README.md#reading-the-logs), without the journal.

It only reads, and leaves out your account's tokens. [docs/CAR_GUIDE.md](docs/CAR_GUIDE.md) sets up `bmw`, and says what to do when the tool never installed.

## Where it differs from the plan

The plan was written against an older mgu-store. These changed in the building:

| Plan | Here | Why |
|---|---|---|
| The player runs as `nobody` | its own uid, 3920; the frame file stays root's | the uplink lets traffic out per uid, so allowing `nobody` lets out every process running as it. The renderer also accepts root's files |
| Socket has `play`, `pause`, `resume`, `seek`, `stop`, `status` | adds `search`, `thumb`, `subs`, `seekby`, `quality`, `instance`; `play` takes a link and resolves it itself | the app had no way to reach the resolver |
| ffmpeg: `--enable-demuxer=mov,matroska,webm`, filters `scale,format` | adds the `rawvideo` muxer and encoder, the `pipe` protocol, `fps` and `pad`, `hls` and `mpegts`, `mjpeg` | `--disable-everything` removes what `-f rawvideo -` needs; live streams and thumbnails need the rest |
| The daemon reads DNS from the lease | a private `resolv.conf` bound over `/etc/resolv.conf` in the service's mount namespace | ffmpeg and yt-dlp do the fetching, and they use the system resolver |
| Deno, or `player_client=tv,android` | QuickJS, and yt-dlp's default clients | Deno is about 100 MB. yt-dlp's defaults changed in 2025-2026 |
| The app decodes JPEG thumbnails | the tool turns them into raw RGBA with its ffmpeg and passes them over the socket | no JPEG decoder on the app's Node 8, the app stays off the network, and an app is not known to read `/var/opt/<tool>` |

## Where it stands

- **Tested, on a laptop:** the player daemon with real ffmpeg decoding, pacing, seek, pause, stop and recovery; the resolver's choices with a stand-in
  for yt-dlp, on Python 3.12; the app's screens, presses and lifecycle against a stand-in for the sdk, the RHMI and the renderer; the app's modules loading and drawing on
  Node 8.16.2; the packages' formats.
- **Tested, in the simulator:** the whole app as a driver uses it, with the HMI and the renderer played by a stand-in: every screen, signing in with Google played by a stand-in, each tab, popups, the camera, the internet going away, and kill -9 of each part. Signed out, real YouTube too: search, thumbnails and a video at 720p through the pinned yt-dlp.
- **Tested, in a Linux container:** the head unit's own binaries, started as root: the drop to uid 3920, no capabilities kept, the frame file left as root's, the socket's group,
  the private `resolv.conf` following the lease, and the stripped ffmpeg decoding real H.264, scaling, letterboxing and making a thumbnail.
- **Sound, tested off the car:** real ffmpeg decoding AAC through the stripped build, `ytaudio` against a stand-in for the unit's libasound (pause, seek, levels, sync, busy, crashing and hanging devices), and against a real libasound in Ubuntu 18.04 with ALSA's file plugin in place of BMW's. On a car, only the owner's report on 2026-11-03 that it has started to work: the checks in [docs/CAR_TEST.md](docs/CAR_TEST.md) step 8 have no results recorded yet.
- **Send logs online, tested off the car only:** the toggle in the simulator, the player's `logs` commands, and the real uploader through the relay into a stand-in for Axiom, with the internet and the store going away. Also the real uploader on a laptop, through the deployed relay into Axiom itself, keeping each line's own time. Not on a car.
- **Subtitles and Cyrillic, tested off the car only:** the button and the lines in the simulator, and the real resolver with the pinned yt-dlp against real YouTube: a Cyrillic search, a video in English, one in Russian and one with dubs. Not on a car.
- **Tested, on one car, a 2019 X5, with player 0.1.6:** the app starts, signs in with real Google, and plays video. That is the owner's report, with no logs kept, so how smoothly it played and whether the video cookies were used aren't known.
- **Not tested:** anything else on a car, or anything in the head-unit emulator. Whether the Atom sustains 720p30 in software.
- **Known limits:** the fonts hold Latin with its accents and Cyrillic: other letters, such as Chinese, Arabic or Greek, show as `?`, and emoji are left out. Subtitles are in the video's own language, with no choice of another. The app does not check whether the
  car is moving: nothing stops video while driving, so that stays the driver's job. Home is not YouTube's own recommendations, which its API does not offer. Sign-in
  needs your own Google client, on the relay (`services/logs-relay/README.md`). An app cannot move the HMI's focus, so a page starts on its first item, Search, not on the first video.

The audio research, and what the sound code assumes, are in [docs/AUDIO_CARPLAY.md](docs/AUDIO_CARPLAY.md). This repository holds no BMW SDK and no firmware-derived file: the head unit links the
SDK from a donor when it builds the app. It is GPL-3.0-or-later, as mgu-store is; the app's drawing kit and renderer client come from there
(`apps/drake1804_youtube/drake1804_youtube@0.1.10/LICENSES.txt`).
