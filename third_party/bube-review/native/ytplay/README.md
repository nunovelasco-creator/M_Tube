# drake1804-ytplay

Turns a YouTube link into the I420 frame file mgu-render reads. A Store tool, so it runs outside MainApp's limits.

One process and one poll loop: control clients, the ffmpeg child's frames, resolver children. ffmpeg decodes to a pipe at a constant
frame rate, so a frame's time is its index divided by the rate. Frames wait in a queue of 12 and go into the file when due; one that is late when the
next is due too is dropped. A stream that ends early is retried from the same place every 3 s, resolved afresh after 3 failures (its URL
may have expired), and given up on after about 5 minutes.

## What it starts with

As root it creates `/dev/shm/mgu-video-yt` (kept open, and left as root's: the renderer accepts that), binds the socket for group `tm_oap_app`, and binds a private
`resolv.conf` over `/etc/resolv.conf` in a mount namespace of its own, because the unit's resolver has no internet. Then it drops to uid 3920 for good, and every
child inherits that. Soon after a cold boot the drop waits for the first client, for the sake of [its groups](#sound). Component.json's `uids` is what lets 3920 out through the uplink. The service unit removes the frame file at the end, since uid 3920 cannot.

## The control socket

`/run/drake1804-ytplay/ctl.sock`, mode 0660, group `tm_oap_app`. One command a line, one JSON line back. `{"ok":false,"error":"..."}` on a refusal.

| Command | Answer |
|---|---|
| `play <target> [start]` | at once; `target` is a video id, a youtube link or an https media URL. Follow it with `status` |
| `pause`, `resume` | `resume` after the end plays it again |
| `seek <s>`, `seekby <±s>` | refused for a live stream |
| `stop` | ends the play; the frame file stays for the next |
| `status` | `state` (`idle resolving buffering playing paused stalled ended error`), `id`, `title` (JSON string content), `pos`, `dur`, `buffered`, `wait` (seconds YouTube still holds the stream back, 0 when it doesn't), `frames`, `dropped`, `w`, `h`, `fps`, `live`, `online`, `quality`, `error`; for sound `sound` (the level asked for), `audio` (`off starting playing paused failed`), `audioDevice`, `audioError`, `audioDrift` (seconds ahead of the picture), `audioUnderruns` |
| `sound off\|quiet\|medium\|loud\|<dB>` | at once, on what is playing too. -30, -20 and -10 dB, or a number from -60 to 0. Off when the player starts: the app says what it wants each time it connects |
| `quality 360\|480\|720` | the largest frames from the next `play` or seek on |
| `instance <https url>\|-` | a Piped or Invidious server instead of yt-dlp |
| `search <words>` | when the resolver answers: `results[]` of `id`, `title`, `channel`, `duration`. Later commands on that connection wait, so answers stay in order |
| `thumb <id>` | `w`, `h`, `rgba`, the opaque RGBA pixels in base64: at once when it is in the cache, without starting the resolver, else when ready |
| `subs <id>` | when ready: `lang`, and `cues[]` of `[start ms, end ms, words]`, in order and none overlapping. For a video with none, `lang` is empty and there are no cues |
| `account` | `signedIn`, `configured`, `name` |
| `signin-start`, `signin-poll` | the code and address for the phone; then `status`: `pending`, `done`, `denied` or `expired` |
| `signout` | the tokens are revoked and removed |
| `feed [fresh ]<home\|subs\|liked\|playlists\|playlist:id>` | `rows[]`, as the signed-in person sees them, and `at`, the Unix time they were fetched. Ten minutes in a cache, except with `fresh`, which the app sends when the driver presses the tab on show. A list saved at a time still to come by the unit's clock counts as old |
| `logs` | how sending logs online is going: `logs` (`off` or `on`); when on `id`, `left` (seconds), `running`, `sent` (lines) and `note` |
| `logs on <id> <seconds>`, `logs off` | at once, with the answer of `logs`. `id` is 8 hex digits. A day at most, then it turns itself off. Off when the player starts: the app says what it wants each time it connects |
| `logline <text>` | while on: one line of the app's log, for the sender |

`play` takes only those targets, so nothing on the socket reaches ffmpeg's other protocols, and a resolver may hand out only https.

YouTube holds a stream back after resolving, for about as long as the ad a normal player would show first: it answers 403 until the time yt-dlp reports as `available_at`. So the wait differs by video. The player waits for that time, as `buffering` with the seconds left in `wait`, and only then opens it.

A resolver whose play has ended, by `stop` or by another `play`, is killed: otherwise one that hangs keeps its place among the jobs for up to 150 s, and trying again would wait behind it.

## Sound

**It has only just started to work, on the owner's car.** Why it works is still a guess, set out in [docs/AUDIO_CARPLAY.md](../../docs/AUDIO_CARPLAY.md): that the factory CarPlay service plays through one of the plugin's devices, which an app can open too.

With `sound` on, each video ffmpeg gets a second ffmpeg beside it, decoding the resolver's AAC track to 48 kHz 16-bit stereo on a pipe into `ytaudio`. `ytaudio` loads the unit's own libasound at run time, so this tool needs none to build and ships none, and it is a process of its own because BMW's plugin is code nobody here has run: what fails there costs the sound, and the picture plays on.

- **The device is held only while sound is written.** It opens at the first samples and closes at a pause, a stall or a stop, because Intel's plugin lets one process open a device at a time and the car's own sound must be able to start.
- **Which device.** The one saved with `ytaudio save`. Otherwise the likeliest that opens and is being read, from the plugin's files in `/run/smartx` and `/dev/shm` and from ALSA's configuration: `carplay` in the name first, then `media`, `entertain` and `music`. Nothing else is opened by itself. A name with `phone`, `call`, `pdc`, `gong`, `warn`, `mic` and the like is never touched without `--force`, and nor is one that cannot take 48 kHz stereo (`mono`, `_24_`) or CarPlay's `alternate` channel.
- **Whether anything reads it.** A device of Intel's with nothing connected opens, takes samples until its buffer is full, then waits for ever, with no error. So `ytaudio` writes without blocking, and starts with silence: if more goes in than the buffer holds, something is reading. If nothing takes a sample for 3 s, the page says so, and `auto` goes on to the next device. It cannot tell whether what reads it reaches a speaker.
- **Lock files.** The plugin opens `/run/smartx/<device>_p.lock` for writing, makes it if it is missing, and never removes it. Another program's file keeps the player out, with the misleading error "Operation not permitted". A file made here could keep that program out in the same way, so `ytaudio` makes one it created open to anyone at once and removes it when the device closes. For the first case a child of the player stays root, with nothing open but a socket to `ytaudio`. Given a device's name, it adds read and write for everyone to that device's lock file, if it is a plain file and not a phone or warning device. That lasts until a restart empties `/run`.
- **Ending.** The player closes `ytaudio`'s pipes and it closes the device itself, because BMW's sound daemon is on the other end. A kill comes only after 12 s.
- **Sync.** The video follows the sound's clock, a little at a time. Further than 0.25 s apart it corrects at once: the sound skips ahead if behind, and the picture drops frames if behind.
- **Live streams.** From YouTube's usual clients, picture and sound are two HLS playlists: H.264 in MPEG-TS with no sound in it, whatever the master playlist's `CODECS` says, and raw AAC in files named `.ts`, which yt-dlp lists as audio with no codec. `pick_live_audio` takes that one, the high one if there are two. Other clients offer sound and picture together, and then the sound's ffmpeg reads the picture's playlist. The `aac` demuxer comes with `hls` in the ffmpeg build, and `check_target.sh` checks that it stays. Neither playlist can be asked for a time: each ffmpeg starts three segments from where its playlist ends. The same segment holds the same time in both, within 15 ms on the three streams measured, and two ffmpegs started together took the same segment in 60 starts of 60. So the two always start together, and then keep in step as any video does. Sound that would start alone, because its ffmpeg died or it was turned on during a play, starts the picture again with it. **What this can't see:** a segment published between the two ffmpegs' first requests leaves them one segment apart, 2 or 5 s, for the rest of the play, and `audioDrift` reads as if they were together, since nothing here sees which segment an ffmpeg took. Starting the video again clears it.
- **Its groups.** As root the player keeps the groups `audio` and `ias_audio` if they exist, and whatever group owns `/run/smartx`, `/dev/snd` and the plugin's shared memory. That is all it keeps, and it can't pick up another after the drop. A cold boot can reach the drop before the plugin has made those files, so for two minutes after boot (`--boot-wait 120`) the player holds its drop until the first client connects. It does nothing as root in that time but wait: the child that stays root for the lock files starts after it, because nobody can ask that child anything before a client has come. No client waits for it, and neither does the boot, because the unit counts as started already. A file that comes after that first client still costs its group until the player next starts. The log's `held the drop` and `kept group` lines show what happened.

By hand, as root over SSH, with no player involved:

```bash
/var/opt/drake1804-ytplay/current/ytaudio list
```

```bash
/var/opt/drake1804-ytplay/current/ytaudio scan
```

```bash
/var/opt/drake1804-ytplay/current/ytaudio tone --device smartx:media --seconds 10 --db -30
```

```bash
/var/opt/drake1804-ytplay/current/ytaudio save smartx:media
```

`scan` plays a short tone on each device in turn and says which it is on, to hear which one reaches the speakers. `save auto` goes back to guessing. [docs/CAR_TEST.md](../../docs/CAR_TEST.md) step 8 has the order to do this in.

## Logs

The player writes to `/var/opt/drake1804-ytplay/log/ytplay.log` as well as the journal, because the journal may not outlive a restart of the unit: its version, what it was asked, what was played, each change of state, a line of numbers every 30 s, and ffmpeg's and the resolver's errors. `ytaudio` adds which devices it tried and why each failed, on the disk before it opens one, in case that takes the unit down. At 1 MB the log moves to `.1`, so there are two at most. The app has its own in its data folder, `app.log`.

`collect-logs.sh`, beside the player, gathers those, the journal of this boot and the one before, and how the unit's sound is set up, into one file:

```bash
ssh root@<unit> sh /var/opt/drake1804-ytplay/current/collect-logs.sh "what you saw, and about when" > bube-logs.tgz
```

It only reads. It never opens the state folder, and it cuts signed links, phone addresses and VIN-shaped words out of what it copies. Firmware-derived text is still in there.

### Sending them online

**Send logs online** in the app's Settings sends the logs without a laptop or SSH, for a day at a time. It is off until pressed. While it is on, the player runs `logship.py` as a child, under uid 3920 like everything else here, which the uplink lets out.

- **What goes:** `ytplay.log`, `ytaudio.log`, and `app.log` in this folder, which is the app's log handed over line by line with `logline`, because the app has no way to the internet and the player has none into its folder. What the logs already hold goes too, since that is usually what someone wants looked at. Nothing else in the folder goes, and the state folder and `google-client.json` are never opened.
- **What doesn't:** the journal, so a line from the unit itself, such as why it restarted, stays with `collect-logs.sh`. Reading it takes root, which this has given up.
- **Cleaned before it leaves,** in `clean()`: what `collect-logs.sh` cuts (links down to their host, phone addresses, VIN-shaped words, tokens, what yt-dlp quotes of a cookie file), and also email addresses, IP addresses and search words. A video keeps a short name made with this car's id, so lines about one video can be found together, and it can't be told which video it was.
- **Each line has a level.** An app line keeps its own. A player or sound line has none, so `level_of()` gives it `info`, `warn` or `error` from how it starts and from words such as `failed`. A new line that says something went wrong in other words stays `info` until it is added there.
- **With no internet** nothing is lost. `logship.json` holds where it got to, and moves on only when the server has the lines, so they go when the car is next online, after a restart too. It tries less and less often, every 5 minutes at most.
- **At most** 20 MB a day, compressed, since this may be someone's phone. At that, it stops until the next day and says so.
- **Where it goes:** `https://bube-logs.vercel.app/api/ingest`, in `logship.py`, or `YTPLAY_LOGS_URL`. See [services/logs-relay](../../services/logs-relay/README.md). No key ships with the tool, because anyone can read what is in a package.

How it is going is in `log/logship.status`: the lines sent, then a few words. The app's Settings shows the same, with the ID to look for in the log store.

## The frame file

As in mgu-render's `PROTOCOL.md`: a 64-byte header, then 3 slots. 3 slots of 720p are 4.1 MB. Frames are the source's size fitted into the cap, never larger, even in both directions; a
source of unknown size is letterboxed into the cap. BT.709, limited range.

## The resolver

`src/resolve.py`, on `mgu-python`: yt-dlp from the zip beside it, with QuickJS for YouTube's challenges, or a Piped or Invidious server. It takes the tallest H.264 stream at or under the cap, a 30 fps
one over a 60 fps one of near that height: the Atom decodes in software. Results and thumbnails stay in `/var/opt/drake1804-ytplay/cache`, at most 50 MB. The oldest go first when it is full, and yt-dlp's own files last: without them the next video fetches YouTube's player and solves its challenge again.

### Finding a video

"Finding the video" on the screen is this step. It goes one of two ways:

- **The quick way, first.** yt-dlp's `visionos` client needs no JavaScript, so neither YouTube's player nor QuickJS, and it can go without the watch page if it is given visitor data, which a 2 KB request has. That leaves two small requests. The client takes no cookies, so it runs without them.
- **The long way, for what the quick way can't do.** yt-dlp as it comes, with the cookies if there are any: a live stream, an age limit, a refusal, or a stream taller than the one picked under the cap. That last one is common: a video filmed at 50 or 60 fps has its 720p only at that rate from this client, which `pick_video` passes over, while the long way has a 720p at 30 fps. Whatever the long way says is what the screen says.

The long way used to fetch YouTube's 3 MB player for every video and have QuickJS work through all of it, which on a slow link and the Atom are the largest parts of the wait. yt-dlp can keep that work, but leaves it off because the files are 4.4 MB each and it never removes one. So the resolver turns it on and keeps the newest three, in `cache/ytdlp/challenge-solver`: YouTube hands out a few versions of its player at any time, and each is solved once. A solved player that fails is removed and solved again, because nothing else would ever replace it.

| Real YouTube through a throttling proxy, QuickJS on a laptop | Connections | Down the wire | At 1 Mbit/s, 150 ms | At 400 kbit/s, 300 ms |
|---|---|---|---|---|
| Before, and the long way with a player it has not seen | 5 | 1.37 MB | 35 s | 57-67 s |
| The long way, player already solved | 4 | 412 KB | 12 s | 23 s |
| The quick way | 2 | 41 KB | 3 s | 5 s |

Those are ratios, not what the unit will show: this has not run on a car, whose CPU adds most where QuickJS and Python start. 14 videos of many kinds gave the same stream and sound either way, 9 of them by the quick way. No cookies of a real account were part of this, so a hotspot where YouTube refuses the client is still to be seen. The player's log says which way each video went, and how long it took:

```text
resolve.py: found the quick way in 6.1 s, 2.8 s of it starting Python
resolve.py: <video>: not found the quick way: <why>
resolve.py: found the long way, with cookies, solving a new player in 31.0 s, 2.9 s of it starting Python
```

`docker/check_target.sh` stops the build if a new yt-dlp no longer has the client or the switch, since nothing else would report that: every video would only get slow again.

When a video can't be fetched, the player's log has the reason in yt-dlp's own words, beside the shorter one on the screen.

Its answers hold letters as they are, in UTF-8, whatever the locale: `\uXXXX` would take three times the room in the player's fixed buffers, and a status with an escape cut in half would not parse.

Options and answers are at the top of the file. Run it by hand over SSH to see what YouTube says:

```bash
SSL_CERT_FILE=/var/opt/mgu-python/current/ssl/cacert.pem /var/opt/mgu-python/current/bin/python3 /var/opt/drake1804-ytplay/current/resolve.py --qjs /var/opt/drake1804-ytplay/current/qjs url -- dQw4w9WgXcQ
```

## Subtitles

Resolving a video finds its tracks along with its stream, and the one to show is kept in `cache/subs`, so `subs` needs no second run of yt-dlp. Nothing is fetched until `subs` asks, and what it fetches stays in the cache too.

- **Which track:** what someone wrote in the video's own language, then YouTube's guess from what is spoken, then what someone wrote in another language. A video with dubs has a guess for each audio track, and the original track says which is its own. Never a translation, and none for a live stream.
- **Letters:** a language the app's fonts have no letters for (`NO_LETTERS` in `resolve.py`) is passed over, because a line of question marks is worse than none.
- **Lines:** YouTube's guesses come a word at a time, in lines that overlap. Each line here shows whole, until the next.
- **At most** 480 KB of answer, because the player passes on 512 KB. That is hours of talk: what doesn't fit goes without.
- **From a Piped or Invidious server,** its WebVTT tracks, chosen the same way. This has only been tried against stand-ins.

## Signing in

Google's flow for devices that cannot type: the screen shows a code, and the person approves on their phone. It needs a Google client of your own, which is free. This tool's release is public, so it holds no client: the [relay](../../services/logs-relay/README.md#google-sign-in) does, and adds it to the calls that need it. If the relay is out of order, sign-in says so, and everything else works.

That sign-in can't lift YouTube's bot check on video, because yt-dlp can't use it. So when YouTube refuses a video that way, a signed-in player fetches [browser cookies](../../services/logs-relay/README.md#video-cookies) from the relay, keeps them in the state folder, and tries again. Newer ones on the relay reach the car the same way. Signing out removes them. A sign-in that expires leaves them, so video goes on until they stop working, and fetching newer ones then takes a new sign-in.

yt-dlp never gets a cookie line it can't read: it would print the line in the player's log, value and all, or quote it as it refuses the whole file. So `_readable_cookies()` in `resolve.py` drops such lines from what the relay sends, and again from the file before each use, because an older player's file or a write that was cut short can hold them too. The log says how many it dropped, and never what. `test/test_real_cookies.py` checks this and `clean()`'s words against the pinned yt-dlp, from `make check-target`.

The tokens live in `/var/opt/drake1804-ytplay/state`, mode 0700, and never come over the socket. YouTube's API offers no recommendations for a person, nor Watch Later or history, so `home` is new uploads from their subscriptions and what is popular in their country, one of each in turn, so that it does not start with the cards Subscriptions starts with. Its part from the subscriptions is the Subscriptions list itself, kept, so the two tabs cost those calls once between them.

### Lists that stayed days old

A car showed the same cards for three days, and nothing would refresh them. Two things in the resolver could do that:

- **Nothing got past the cache.** Try again asked for the same `feed home`, and so did every tab opened again, so a kept list was all there was for ten minutes. Now `fresh` fetches it, and the app sends it when a tab on show is pressed again, and for Try again.
- **The cache trusted the clock.** A list was kept while it was less than ten minutes old, and one saved ahead of the unit's clock always was: a clock that goes back, as a head unit's may when it starts, kept it until the clock got there. Now such a list is old, and the log says how far ahead it was.

Subscriptions also read the uploads of only 12 subscriptions, in YouTube's order of relevance, and Home was its first 12 then what is popular: with a few cards on the screen, the two looked the same, and both missed what the other channels had posted. Each `feed` now writes a line to the log, with the list, its rows, the first of them and whether it was kept or fetched, so the next logs from a car can say whether any other tab still gets another's list.

### How long a list takes

`home` takes up to 15 calls to the API: the subscriptions, the uploads of 12 of them (`SUB_CHANNELS`), those videos, and what is popular. They used to open a connection each, and half of the wait on a slow link was handshakes. Now a run of the resolver keeps one connection to the API's host for all its calls, on every list.

Most of the rest was bytes, and some of those were never shown: 50 subscriptions for the 12 it reads, and 24 videos for the 12 `home` shows. Now it asks for those 12 of each. The rows are the same, unless a video YouTube no longer has is among the newest 12: the next one used to take its place, and now the list has one less from the subscriptions.

| `feed home`, a stand-in API through a throttling proxy | Connections | Down the wire | Up the wire | At 1 Mbit/s, 150 ms | At 400 kbit/s, 300 ms |
|---|---|---|---|---|---|
| A connection for each call | 15 | 301 KB | 28 KB | 9.8 s | 20.6 s |
| One connection | 1 | 242 KB | 6 KB | 4.7 s | 10.3 s |
| And only what is shown | 1 | 140 KB | 6 KB | 3.9 s | 8.2 s |

Those are ratios, not what the unit will show. This has not run on a car, and no real list was fetched, because that takes an account and spends its quota. So the answers' sizes are guessed from the API's documented shape. The stand-in answers at once, where Google's own time adds the same to both rows, and the proxy has no loss or TCP slow start. The handshake, about 3 KB down, and the headers are modelled on the real host, which did keep one connection over four calls with a made-up token, each a 401, and after 5 s idle. An access token that has run out, as on the first list of a drive, adds a connection to the relay: 10.2 s before and 4.4 s now, at 1 Mbit/s.

A host may close a connection it has already answered on, so a failure on a used connection gets one try on a new one. A timeout doesn't, because the link is the reason, and the player kills the job at 40 s.

The rest of the wait is a round trip for each call and the bytes of the answers. Half the channels would save 1.1 s and 2.3 s, at the cost of half their uploads, and showing rows earlier would need a change to how the player answers. With the list this far inside the 40 s, neither was done.

Then the subscriptions grew from 12 to 50 (`SUB_CHANNELS`, the most one call lists), because 12 missed what the rest had posted. That is 53 calls for `home`, and 52 for Subscriptions. One after another they would cost a round trip each, so the channels' uploads go 6 at a time (`SUB_AT_ONCE`), each of those threads on a connection of its own that it keeps for its next calls. A token that runs out while they are under way is renewed once between them. If one of them is refused, nothing more starts, and the list is refused with that reason.

| A list, through a model of the link: one downlink for all connections, a round trip per call, and 2 and 3 KB down per new connection | Calls | Connections | Down the wire | At 1 Mbit/s, 150 ms | At 400 kbit/s, 300 ms |
|---|---|---|---|---|---|
| `home` before, 12 channels | 15 | 1 | 108 KB | 3.7 s | 7.6 s |
| `fresh home`, 50 channels, 6 at a time | 53 | 6 | 258 KB | 4.1 s | 8.7 s |
| `subs` after it | 0 | 0 | 0 | 0.1 s | |
| `fresh subs` | 52 | 6 | 221 KB | 3.6 s | 7.6 s |

The same guessed sizes as above, so again ratios and not the car. The quota is 10,000 units a day for the app's Google client, and each call costs 1: a fresh `home` is 53.

## Compiled code

Every search, video and uncached thumbnail is a new Python, and on the unit its imports are the most of what that costs: mgu-python's standard library is a zip of sources and so is yt-dlp, and Python keeps no compiled code for what it imports from a zip. So the build compiles them, with the Python mgu-python ships (`docker/fetch_python.sh`, `docker/compile_zips.py`), and nothing on the unit has to be written:

- `yt-dlp.zip` holds the compiled code of what a YouTube request loads, beside the sources. Another Python passes over it and compiles the sources, as it did before.
- `python-3.12.15.zip` holds the standard library's, for that exact Python. `resolve.py` puts it first on its path if its version is the one in the name.

| On a Python laid out as mgu-python's, on a laptop | Before | After |
|---|---|---|
| CPU to find a thumbnail in the cache, with Python | 0.31 s | 0.05 s, and the player no longer starts Python for it |
| CPU for a search | 1.24 s | 0.29 s |
| CPU for a video's stream, yt-dlp's cache already full | 2.45 s | 1.48 s |

Those are ratios, not what the unit will show, and its QuickJS will not take what Node takes here. The two zips add 3.4 MB to the tool.

A new mgu-python only makes it slower. The player's log says `no compiled code for Python <version>`, and the fix is the new values in `docker/fetch_python.sh`, the new name in `component.json` and `tools/test_release.js`, and a release.

## Updating yt-dlp

When YouTube changes something: a new `VERSION` and `SHA256` in `docker/fetch_ytdlp.sh`, a new version in `component.json`, and a release. The Store updates the tool like any other. What is loaded is worked out at each build: if the log says nothing but starts got slower, look at what `compile_zips.py` left out.

## Building

`make host` and `make test` here. `make check-target` builds `build/target/{ytplay,ytaudio,ffmpeg,qjs,yt-dlp.zip,python-3.12.15.zip}` in Docker and checks they load on the unit: x86-64, loader `/lib/ld-linux-x86-64.so.2`, glibc
up to 2.27, no other shared library. `make test-target` also runs `ytaudio` against a real libasound, which needs the network once.
