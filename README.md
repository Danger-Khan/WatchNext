<!-- Author::ImaadUllahKhanYameen -->
# WatchNext

[![Tests](https://github.com/Danger-Khan/WatchNext/actions/workflows/test.yml/badge.svg)](https://github.com/Danger-Khan/WatchNext/actions/workflows/test.yml)

![WatchNext: track movies, TV and animation. Three phones show My list, Coming soon and Animation & Kids in different themes](docs/images/banner.webp)

A movie, TV and animation tracker for Android and the web. It shows what is coming, keeps your "watch next" list in order and remembers what you have watched. There is no account, no ads and no tracking.

**Status:** version 1.1.1, in testing. Not on Google Play yet.

## Features

- **Browse** movies, TV and animation: coming soon, popular, top rated, search, and lists by streaming service.
- **My list:** Up next in your own order, Watching now, Coming with a countdown, and Watched with your rating and note.
- **Kids only** switch in the animation section, on by default. It is a filter, not a parental control.
- **Where to watch** links for known streaming services.
- **13 themes**, plus Android home-screen widgets for Up next and Coming soon.
- **Private:** the app asks before it goes online, and your list stays on your device. The saved list works offline.

| My list | Coming soon | A title | Animation & Kids |
| --- | --- | --- | --- |
| <img src="docs/images/my-list.webp" alt="My list in the Neon Grid theme" width="200"> | <img src="docs/images/coming-soon.webp" alt="Coming soon in the Forest Quest theme" width="200"> | <img src="docs/images/title.webp" alt="A title page in the Galaxy theme" width="200"> | <img src="docs/images/kids.webp" alt="Animation and Kids in the Lava Arcade theme" width="200"> |

The titles and posters in these pictures are made up.

## Where the data comes from

WatchNext works without any key. Adding your own free keys in Settings gives more:

| Source | Key | Used for |
| --- | --- | --- |
| TVmaze, AniList, Wikidata | none | shows, animation and films |
| [TMDB](https://www.themoviedb.org/) | optional | fuller lists, film posters, where to watch (JustWatch data) |
| [OMDb](https://www.omdbapi.com/) | optional | IMDb and Rotten Tomatoes scores |

Without a TMDB key, test builds show film pictures from Wikipedia. Those posters are copyrighted, so release builds turn them off. Keys are never stored in this repository.

## Run it

You need Node.js 22.18 or newer.

```bash
npm ci
npm run dev
```

Build the Android debug APK on Windows, with the Android SDK installed:

```powershell
npm run android:apk
```

On macOS or Linux:

```bash
npm run build && npx cap sync android && cd android && sh gradlew assembleDebug
```

## Test it

The browser checks also need Python: `pip install playwright pillow`, then `python -m playwright install chromium webkit`.

| Command | Checks |
| --- | --- |
| `npm test` | list logic, data sources, themes and widgets |
| `npm run test:app` | the app screens, with made-up service answers |
| `npm run test:web` | the web version in Chromium and WebKit |
| `npm run test:live` | the real TMDB and OMDb services (needs your keys in `.env.local`) |

## Project layout

| Path | Contents |
| --- | --- |
| `src/` | the app (TypeScript) |
| `android/` | Android project and the home-screen widgets (Capacitor 8) |
| `tests/` | unit, browser and live tests |
| `scripts/` | release build, release check, web build and legal pages |
| `store/` | Play Store listing and graphics |
| `docs/` | [security](docs/SECURITY.md), [publishing](docs/PUBLISHING.md), [app content answers](docs/APP_CONTENT.md) and [test plan](docs/TEST_PLAN.md) |

## Privacy and terms

[Privacy policy](https://danger-khan.github.io/watchnext/privacy.html) · [Terms of use](https://danger-khan.github.io/watchnext/terms.html)

The text lives in `src/legal.ts`. After changing it, run `node scripts/legal-pages.mjs` to update the website copies, then upload them.

## Credits

This product uses the TMDB API but is not endorsed or certified by TMDB. Streaming availability comes from JustWatch through TMDB. Scores come from OMDb (CC BY-NC 4.0). Icons are from [Lucide](https://lucide.dev/). WatchNext is not affiliated with IMDb, Rotten Tomatoes or any streaming service.

Free TMDB and OMDb use is for non-commercial apps only.

Made by Engr. Imaad Ullah Khan Yameen, Peshawar, Pakistan.
