<!-- Author::ImaadUllahKhanYameen -->
# WatchNext

Track movies, TV and animation: what is coming, what to watch next, what you have watched.

## Sections

- **Movies** and **TV**: coming soon, popular, top rated, search.
- **Animation & Kids**: with a "Kids only" switch, on by default (movies up to US PG that are animation or family; shows listed as Kids). It is a filter, not a parental control. With it off, all animation is shown.
- **My list**: Up next (your own order), Watching now, Coming (countdown to releases and episodes), Watched with your rating and note.

## Keys (entered in the app, never stored in the code)

| Key | Where | Used for |
| --- | --- | --- |
| TMDB (needed to browse) | themoviedb.org → Settings → API | titles, posters, dates |
| OMDb (optional) | omdbapi.com/apikey.aspx | IMDb and Rotten Tomatoes scores |

Without keys you can still add titles by hand. This app needs the internet to browse, an exception to the workspace "offline first" rule; the saved list works offline.

## Privacy and terms

The app asks before it goes online (switch in Settings). The text is in `src/legal.ts`; after changing it run `node scripts/legal-pages.mjs` to update the website copies, then upload them.

## Build

    npm install
    npm test
    npm run android:apk

## Before publishing

- Free TMDB and OMDb use is for non-commercial apps. Ads or charging need their permission or a paid licence; check their current terms.
- TMDB asks apps to show its logo with the credit line: add the official logo.
- Upload the privacy policy and terms, and choose the final package id.
- Do not use IMDb or Rotten Tomatoes names or logos in the app name, icon or store pictures.
- Scores come through OMDb and are often missing for shows and unreleased films.
