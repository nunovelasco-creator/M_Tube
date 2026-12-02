# BMW vehicle observation — 0.1.8-dev

References (interface and field identification only, no GPL code copied):
- RideTube 0.7.0: https://github.com/JustAnotherPU/ridetube/blob/3aa3667ee1e3d3543cb69e4885b1dc6fd28632b2/kit/runtime/parked.js
- Media Client: https://github.com/leschi/mgu-media-client/blob/78b3a951da22ba338959b92ccbc83ede7cc6289c/apps/media/parkgate.js
- App Kit signals API: https://github.com/cauliflowermossgrape/idrive7-apps/blob/3ec77496db8683bb3d24ad3ac6facb05022625c4/kit/runtime/signals.js

New read-only observer uses native SOME/IP proxies, no write methods. Speed is Vehicle2.statusCarSpeed2.speedVehicleCentreOfGravity, scale 1/64 km/h; 65535 is invalid. The two gearbox fields are VehicleInformation.statusGearboxDrive.statusActualStageDrive and DataPowerTrain2.statusGearSelectionDrive. Only both explicit P values with exactly zero speed and fresh reads satisfy the candidate parked predicate. Missing, stale, contradictory or invalid data denies it. The ambiguous N/P enum is not accepted. The powerStateDetailed field of Lifecycle (Front) is observed without assuming its undocumented enum. No audio or video is authorized by this predicate alone.

Reads are requested with a 700 ms timeout and 500 ms interval after completion, with a conservative 1500 ms age measured from request initiation (not a verified sensor timestamp). Movement notifications and availability changes invalidate outstanding reads, never grant permission. The expiry timer runs only while the UI is active; stopping or hiding the UI, panic and shutdown clear observations and release owned proxies. Actual gear getters and signal freshness semantics depend on the BMW SDK and firmware. UI header shows observed speed and P.

Validation: 10 JavaScript checks using the committed module and mocked SOME/IP passed, including delayed zero-speed reply after motion, invalid values, expired data and cleanup. Automated Node tests added; new CI result not yet verified. Previous 0.1.7 source preview build succeeded (run 46874595681); previous software test run still unconfirmed.

The pinned App Kit still lacks a verified independent mediaAuthorization provider. Power and audio focus mapping, independent fail-safe presentation, actual signal semantics and native vehicle testing remain release gates. No runtime config can grant authorization. No inputgate or BMW system changes, no PiP, no video-in-motion override. No installable release.
