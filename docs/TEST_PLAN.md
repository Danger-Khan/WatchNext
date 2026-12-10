<!-- Author::ImaadUllahKhanYameen -->
# Test plan

## Automatic

| Command | Covers |
| --- | --- |
| `npm test` | list logic, section queries, scores, links, backup |
| `npm run test:app` | the screens in a browser with made-up service answers |
| `npm run test:live` | the real TMDB and OMDb answers (needs keys in `.env.local`) |
| `python scripts/check_release.py` | files, permissions, sizes and lengths before upload |

## On a phone (tick each)

- [ ] First open shows the online-access question; "Not now" keeps the app offline
- [ ] Movies, TV, Animation and Kids load with real posters
- [ ] Search finds a known film and a known show
- [ ] A title shows cast, date and scores
- [ ] IMDb, Rotten Tomatoes and TMDB buttons open the right page in the browser, and Back returns to the app
- [ ] No outside buttons while "Kids only" is on
- [ ] Add to Up next, reorder, mark watched, rate; close and reopen the app: all kept
- [ ] A show you follow lists its next episode under Coming
- [ ] Airplane mode: My list still opens, browsing explains there is no connection
- [ ] Android Back closes a pop-up, then returns to My list, then leaves the app
- [ ] Copy the backup, clear the app's data, restore it
- [ ] Privacy policy and terms open in Settings and from the web links
- [ ] Icon and opening screen show the WatchNext mark
- [ ] Large text size and a small screen: nothing cut off
- [ ] Palette button → Themes: each of the 13 themes changes the app and the widgets
- [ ] Add both widgets; they match the list, count down, open the app when tapped, and show no ads
- [ ] The banner space shows the "under construction" picture
