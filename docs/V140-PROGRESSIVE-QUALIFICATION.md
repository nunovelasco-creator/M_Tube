# M_Tube V1.4.0 — progressive qualification candidate

The published V1.3.2 uses a full validated AAC file through OAP and the existing Player 0.1.9. Its release and assets remain unchanged. The V1.4.0 branch is a qualification candidate, not an installed progressive release.

Observed on the owner's ID7: audio 32–33 KiB/s; video relay sample 296 KiB/s; first video bytes 392 ms; video prebuffer ready. Earlier audio write wait and backpressure rounded to 0%; buffer peak 16 KiB. This rules against a saturated app disk queue during the observed sample, not against all network-side effects.

## Verification
- Build both continuous target executables for the actual x86-64/glibc <= 2.27 loader. Keep separate CI artifact with corresponding source, not a Store update.
- Use independent 96 kb/s AAC and 600 kb/s H.264 fixtures at measured delivery rates, verify PCM and video start before both inputs complete and measure time to first playback against 5 s target. This is a simulated output, not proof of vehicle compatibility.
- The existing OAP path remains unchanged and is the fallback.
- The existing BMW runtime supplies no independently qualified dedicated M_Tube PCM output port. Read-only audio catalogue can identify a candidate, but presence alone cannot prove speaker routing or safe volume/priority arbitration. Do not select or claim ownership of projection, alert or other foreign audio routes, change locks or system audio permissions, or enable the new engine based on an unverified endpoint.
- Vehicle validation: stationary test, existing Diagnostics Audio inventory; verify dedicated music route availability and an authorized platform-owned PCM lease before enabling a progressive package. Retain the proven OAP fallback. No target artifact is to be installed as an automatically activated replacement.
