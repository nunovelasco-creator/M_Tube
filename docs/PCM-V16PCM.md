# M_Tube V1.6.PCM — experimental diagnostics

Separate app ID `m_tube_pcm`, package version 1.6.2, display version V1.6.PCM. Reuses published Player 1.2.0 and ordinary OAP playback. Existing standard and Google Store editions are unchanged.

## Parked test procedure
1. Open Settings → PCM / SmartX → Scan all routes without a USB device attached. Photograph the AudioManager and SmartX result pages.
2. Insert a USB stick containing a playable audio file; scan again. Changed/new entries have an asterisk. This compares snapshots only, not hardware route ownership.
3. Select the BMW USB media source normally and play the audio file while parked. Reopen the diagnostic edition and rescan; document source name, availability, connection and SmartX inventory.
4. Stop the BMW USB playback normally, remove the USB device, rescan. Do not disconnect unrelated audio routes.
5. The OAP reference sound test uses the existing native app audio path, not any scanned SmartX channel. Use it separately when ready to hear the normal app audio route.

AudioManager source names and IDs are observed, never assumed. A filename or positive permission check is not a platform audio grant. The tool lists SmartX file metadata, never opens a FIFO, lock or PCM endpoint. No changes to permissions, locks, audio availability, source routing or firmware. The CarLife experimental output is disabled in this edition. No USB PCM output is implemented until an independent authorized media endpoint and its revocation behavior are qualified. The scan does not prove that the USB source has its own PCM device.

The artifact is a diagnostic test package, not a public Store release. Physical validation on ID7 is pending; ID8 unverified.
