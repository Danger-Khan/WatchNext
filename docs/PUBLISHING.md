<!-- Author::ImaadUllahKhanYameen -->
# Publishing WatchNext

Run `python scripts/check_release.py` at any time to see what is left.

## 1. Keys and logo

1. Create a TMDB account, then Settings → API. Choose a personal, non-commercial use and describe the app honestly.
2. Make the file `WatchNext/.env.local` with your keys (git ignores it; never paste keys into chat or code):

       VITE_TMDB_KEY=your_tmdb_key
       OMDB_KEY=your_omdb_key

   `VITE_TMDB_KEY` is built into the app so users need none. Anyone can extract a key from an app, so use one made for this app only. `OMDB_KEY` is used only by the live test; its free daily limit is too small to share with all users.
3. Download an approved logo from https://www.themoviedb.org/about/logos-attribution and save it, unchanged, as `src/assets/tmdb-logo.svg`.
4. Run `npm run test:live`.

## 2. Website

Upload the `watchnext` folder, `index.html` and `README.md` from `Danger-Khan.github.io`, then open both links to check them.

## 3. Upload key (once)

In a PowerShell window, type the password yourself:

    D:\Yameen\Apps\tools\scripts\make_upload_key.ps1 -KeyFile D:\Yameen\Keys\watchnext-upload.jks -PropertiesFile D:\Yameen\Apps\WatchNext\android\key.properties

Back up the key file and password.

## 4. Build

    powershell -ExecutionPolicy Bypass -File scripts\build-release.ps1

For later releases raise `versionCode` and `versionName` in `android/app/build.gradle` and `version` in `package.json`.

## 5. Play Console

1. Create app: name WatchNext, package `com.yameen.watchnext`.
2. Upload the `.aab` to **Internal testing** and install it from the opt-in link.
3. Work through `TEST_PLAN.md` on a phone.
4. Fill in the store listing (`store/listing.md`) and App content (`APP_CONTENT.md`).
5. New personal accounts must run a **closed test** with at least 12 testers for 14 days before production (internal testing does not count). Check the current rule in Play Console.

## Money

TMDB's free use and OMDb's data are for non-commercial use. No ads, purchases or paid listing without written permission or a licence.
