# M_Tube G — V1.6.G (package 1.6.1)

Independent app ID `m_tube_g`; standard `m_tube` does not instantiate the OAuth client or expose the account menu. Both are built from the same sources and use the shared Player 1.2. They must use the normal exclusive BMW multimedia route; simultaneous playback is not supported. Each installation uses its own app storage.

## Configure an OAuth client
1. Open https://console.cloud.google.com/ and select a dedicated project.
2. Enable YouTube Data API v3. Configure Google Auth Platform branding, audience and data access.
3. Create an OAuth client of type **TVs and Limited Input devices**. Add your own account as a test user while testing; complete any required Google verification before public rollout.
4. Provision the OAuth client configuration via a trusted private installation method, as `google-oauth.json` in the G edition's private data directory (mode 0600). Schema: `{"client_id":"YOUR_CLIENT_ID.apps.googleusercontent.com","client_secret":"YOUR_CLIENT_SECRET"}`. Do not commit credentials or tokens.
5. On a parked vehicle, open Settings > Google Account > Sign in. Scan the locally generated QR (the unmodified Google verification URL) or type the URL, then enter the displayed user code and approve the requested read-only YouTube access. The app polls the official token endpoint and verifies channel access via YouTube Data API.
6. Sign out revokes the token. Shutdown clears the in-memory session. Persistent refresh tokens are deliberately deferred until secure device storage is qualified.

The QR contains no device code, refresh token, access token or password. If the returned URL cannot fit the supported QR format the text URL and user code remain usable. No authentication data is sent to the streaming resolver; OAuth does not override provider access restrictions. The G edition has no affiliation with Google and uses an independent edition badge rather than altering the Google logo.

Live authentication needs real OAuth credentials and a Google test account; automated tests use mock responses. Candidate artifacts are not public Store releases.

Official documentation: https://developers.google.com/identity/protocols/oauth2/limited-input-device
