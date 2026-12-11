# V1.6.13 candidate: OAP resume and recovery

Normal and Google use the same source. PCM, access permissions and the existing audio route are unchanged.

- When streaming progressively, the OAP player can resume on a validated local audio prefix once the requested timestamp and eight seconds beyond it are present. The same transfer continues; the native clock has to report the resumed position. Unsupported containers and seeks outside the validated prefix retain the complete-file path. No unvalidated or still-growing file is passed to the native player.
- The media session retries a transient transfer failure once at the last known timestamp. It does not retry authorization errors, re-open after Shutdown, or take an audio route owned by another source.
- Local checks: `node tests/oap-aac-head.js` (FFmpeg and simulated player) and `node tests/oap-stream-retry.js` (simulated interruption and Shutdown). The existing paired-editions workflow packages both editions from the shared source.
- On a parked BMW, verify a resumed clip, audio continuity at the transition, and Android Auto behavior after Shutdown. Bench results do not verify sound or Android Auto resumption in the vehicle.
