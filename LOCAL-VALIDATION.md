# Local validation package — M_Tube V1

The original Bube native decoder, HTTPS fixture and M_Tube ring/status adapters passed the isolated bench (run 47586457899). This does **not** make the Bube engine the active app runtime. Its native audio route, normal authorized source acquisition, target ABI and production lifecycle remain unqualified.

The MGU Store accepts SDK-free OAP packages and supplies its own firmware SDK. See [publishing guide](https://github.com/robertnisipeanu/mgu-store/blob/main/docs/PUBLISHING.md) and [installer reference](https://github.com/robertnisipeanu/mgu-store/blob/main/deploy/README.md).

The workflow `local-install-candidate.yml` builds an SDK-free package and stages the existing tool with a schema-2 local catalogue and SHA-256 checksums. No BMW SDK or privileged Bube service is included. This is an engineering validation package, not the completed Bube port or an official Store listing. External dependencies must be available from their compatible sources. Do not force installation or disable vehicle protections.

The Store publication gate remains closed. For a final release the native player must actually be selected by the installed app, preserve the native audio clock, renderer authorization and lifecycle, pass source and hardware tests, and preserve the HUD-only timer and DKOMBI progress.
