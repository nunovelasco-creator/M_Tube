# M_Tube V2.0 Alpha 3 / V2.0G Alpha 3

Experimental test packages built and verified by GitHub Actions run 49179376027, commit b86374714bcd38b30983fcd5b57f5ebc431e1844.

- Separate app IDs: m_tube_v2 and m_tube_v2_g; existing Standard, Google, PCM and installed players remain unchanged.
- M_Tube Playback Engine 2.0 branding; TubeHaus V13 provider preserved.
- Independent DKOMBI/HUD visibility and master switch, off by default. DKOMBI text size, truncation, progress geometry and independent metadata switches.
- Private next-track AAC cache (8 MiB / 60 seconds); bounded transient network retries, no alternative provider after refusal.
- Existing native playback paths and player dependencies retained; Player 1.2.0 and SABR Player 1.0.0 required.
- Offline candidate regressions and package identity checks passed. Actual BMW hardware, global video segment cache and the full V2 adaptive policy are not qualified.

## Test procedure (BMW stationary only)
1. Keep V1.7.3 installed and exit it before opening a V2 edition.
2. Install only via a supported MGU installation process that recognizes independent IDs and the prerelease version. The live Store catalog is unchanged; the experimental catalog is supplied separately and its compatibility is not yet confirmed.
3. Start with DKOMBI/HUD disabled. Test local audio, then an authorized streaming source, video while stationary, next/previous, seek and network recovery.
4. Enable DKOMBI and HUD individually, test text sizing, long title, bar dimensions and global off. Confirm original BMW indications are unaffected and all app overlays retire on exit.
5. Test Shutdown and return to the stable app if the alpha fails. Collect technical logs and note the edition, source mode and reproduction steps; do not share credentials.

No live Store catalog changes are made by this release.
