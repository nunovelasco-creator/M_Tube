# Google account menu (V1.1 development branch)

Uses Google's official OAuth 2.0 device authorization with the YouTube read-only scope. No Bube relay or cookies; credentials and tokens never go to the playback resolver or logs. Tokens are held only in memory and cleared when the app shuts down. Sign out requests revocation; if revocation fails the app reports this and the user may remove access in Google Account settings.

Before a live login is possible, create an OAuth client of type TVs and Limited Input devices in a dedicated Google Cloud project, enable YouTube Data API v3 and configure consent/test users. Provide client_id and client_secret in the application's private google-oauth.json (0600) via an authorized provisioning process. Do not commit credentials to the public repository. No production client or public provisioning workflow exists yet. The menu accurately shows unconfigured until then. Account access does not authorize direct video extraction or solve playback refusals.

Google docs: https://developers.google.com/identity/protocols/oauth2/limited-input-device
