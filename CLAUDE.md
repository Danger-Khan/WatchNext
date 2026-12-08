<!-- Author::ImaadUllahKhanYameen -->
# WatchNext — context for AI assistants

Movie, TV and animation / kids tracker (coming, watched, watch next). Package `com.yameen.watchnext`, version 1.0.0. Capacitor 8 + Vite + TypeScript. Own git repo, no remote.

## Golden rules

- Package id is permanent after the first upload: confirm with the owner first.
- Needs the internet (the owner's exception to workspace rule 4). Data from TVmaze, AniList and Wikidata without keys; TMDB and OMDb keys optional, in `.env.local`, never committed.
- TMDB and OMDb free use is non-commercial: no ads without their permission and new privacy answers.
- The top ad bar stays empty ("under construction"), with no ad SDK. **No ads on widgets.**
- Gaming themes. Icons with labels everywhere.
- Keep the security limits described in `docs/SECURITY.md`.

## Build and test

```powershell
. D:\Yameen\Apps\tools\scripts\env.ps1
npm test              # unit and widget tests
npm run test:app      # build and browser checks
npm run test:live     # real data sources
npm run android:apk
```

## Docs

`store/listing.md`, `docs/{APP_CONTENT,PUBLISHING,TEST_PLAN,SECURITY}.md`, release script `scripts/build-release.ps1`.

## Open items

- TMDB key and TMDB logo.
- Upload key, signed bundle.
- Owner uploads the website pages (`Danger-Khan.github.io/watchnext/`).
