<!-- Author::ImaadUllahKhanYameen -->
# WatchNext — context for AI assistants

Movie, TV and animation / kids tracker (coming, watched, watch next). Package `com.yameen.watchnext`, version 1.1.1 (code 3). Capacitor 8 + Vite + TypeScript. Own git repo, remote `https://github.com/Danger-Khan/WatchNext` (public).

## Golden rules

- Package id is permanent after the first upload: confirm with the owner first.
- Needs the internet (the owner's exception to workspace rule 4). Data from TVmaze, AniList and Wikidata without keys; TMDB and OMDb keys optional, in `.env.local`, never committed.
- Film pictures without a TMDB key come from Wikipedia. Those posters are copyrighted (fair use there), so they are **for private testing only**: `scripts/build-release.ps1` sets `VITE_WIKI_PICTURES=off`, and the store build needs a TMDB key for film posters.
- The TMDB key is in `.env.local` and goes into the app build, never into git. Tests build their own copy without a key (`.env.test`, `dist-test/`).
- Streaming services (`src/services.ts`): never read or scrape Netflix, Crunchyroll, Prime Video and so on; they have no open data. Lists and "Where to watch" come from TMDB (JustWatch data, must be credited), or TVmaze, AniList and Wikidata. Links only to the sites listed in that file.
- TMDB and OMDb free use is non-commercial: no ads without their permission and new privacy answers.
- The top ad bar stays empty ("under construction"), with no ad SDK. **No ads on widgets.**
- 13 gaming themes (`src/themes.ts`, pictures in `src/assets/backgrounds`), opened with the palette button. A unit test checks their contrast. Icons with labels everywhere: Lucide, `src/icons.ts`.
- Keep the security limits described in `docs/SECURITY.md`.

## Build and test

```powershell
. D:\Yameen\Apps\tools\scripts\env.ps1
npm test              # unit and widget tests
npm run test:app      # build and browser checks
npm run test:live     # real data sources
npm run android:apk
```

## Web version (iPhone and computers)

`npm run test:web` builds `dist-web/` (installable, opens offline) and checks it. Copy it to `Danger-Khan.github.io/watchnext/app/`; the owner uploads the website. Its files are public, so it holds **no TMDB key** (`.env.web`); each device gets one in Settings or from a setup link (`…/app/#tmdb=KEY`, share only with people you trust). Without a key, film posters come from Wikipedia while the page is unlisted and for testing: set `VITE_WIKI_PICTURES=off` before announcing it. No widgets there.

## Docs

`store/listing.md`, `docs/{APP_CONTENT,PUBLISHING,TEST_PLAN,SECURITY}.md`, release script `scripts/build-release.ps1`.

## Open items

- TMDB logo: save the "Alt short (blue)" SVG from themoviedb.org/about/logos-attribution as `src/assets/tmdb-logo.svg` (their site refuses automatic downloads).
- Upload key, signed bundle.
- Owner uploads the website pages (`Danger-Khan.github.io/watchnext/`).
