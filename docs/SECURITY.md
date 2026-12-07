<!-- Author::ImaadUllahKhanYameen -->
# Security

## What protects the app

| Risk | Protection |
| --- | --- |
| Ads, pop-ups or scripts from other sites | The app never loads another website inside itself. A content security policy allows only the app's own script and no frames |
| Contacting unknown servers | Connections and pictures are limited to a fixed list in `index.html` |
| Eavesdropping or fake certificates added by a user or network | HTTPS only, system certificates only (`network_security_config.xml`) |
| Harmful text from a data source | Everything is shown as text; picture addresses are checked against three known servers |
| Outside links | Ask first, HTTPS only, open in the phone's browser |
| Data copied off the phone | No cloud backup or device transfer; no file provider; only the internet permission |
| Inspection of the running app | Web debugging off |
| Tracking | No ad, analytics or crash software; no cookies or referrer sent |

## Limits

- No app can be protected from every threat. A rooted, infected or unlocked phone can read its data.
- Keys typed into the app, or built into it, are not encrypted against someone with that access.
- Sites opened in the browser have their own ads and risks.
- Keep Android and Android System WebView updated, and run `npm audit` before each release.
- The debug APK is for testing. Publish only the signed release bundle.

## Before adding advertising

An ad network brings its own code, tracking and pop-ups, which weakens several rows above. It also needs: the data providers' permission (TMDB and OMDb free use is non-commercial), a new privacy policy, consent screens, and new Play data safety answers.
