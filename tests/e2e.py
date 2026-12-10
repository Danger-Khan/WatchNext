# Author::ImaadUllahKhanYameen
"""Builds a copy without a key (dist-test/) and walks it in Chromium. TMDB and OMDb are replaced by made-up answers.

Run: npm run build, then python tests/e2e.py
"""
import functools, http.server, json, os, shutil, subprocess, sys, threading, urllib.parse
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'tests' / 'out'; OUT.mkdir(parents=True, exist_ok=True)

class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript'}
    def log_message(self, *a): pass

subprocess.run([shutil.which('npx.cmd') or shutil.which('npx'), 'vite', 'build', '--mode', 'test', '--outDir', 'dist-test', '--emptyOutDir'], cwd=ROOT, check=True, capture_output=True)  # no key inside
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT / 'dist-test')))
threading.Thread(target=srv.serve_forever, daemon=True).start()
asked = []

def fake_tmdb(route):
    u = urllib.parse.urlparse(route.request.url); q = dict(urllib.parse.parse_qsl(u.query)); asked.append((u.path, q))
    parts = u.path.split('/')[2:]
    def movie(i, name, date): return {'id': i, 'title': name, 'name': name, 'release_date': date, 'first_air_date': date, 'vote_average': 7.2, 'genre_ids': [16], 'overview': 'A made-up story.'}
    if parts[0] in ('discover', 'search'):
        body = {'results': [movie(1, 'Sample Film', '2020-05-01'), movie(2, 'Future <b>Film</b>', '2027-06-01'), movie(3, 'Another Story With A Very Long Name Indeed', '2019-01-01')]}
    else:
        i = int(parts[1]); name, date = {1: ('Sample Film', '2020-05-01'), 2: ('Future <b>Film</b>', '2027-06-01'), 3: ('Another Story With A Very Long Name Indeed', '2019-01-01')}[i]
        body = {**movie(i, name, date), 'imdb_id': 'tt0000001', 'runtime': 101, 'genres': [{'id': 16, 'name': 'Animation'}], 'status': 'Released', 'credits': {'cast': [{'name': 'Someone'}]}}
    route.fulfill(json=body, headers={'Access-Control-Allow-Origin': '*'})

def fake_omdb(route):
    route.fulfill(json={'imdbRating': '8.1', 'Ratings': [{'Source': 'Rotten Tomatoes', 'Value': '93%'}]}, headers={'Access-Control-Allow-Origin': '*'})

log, bad = [], []
def check(ok, what): (log if ok else bad).append(('PASS ' if ok else 'FAIL ') + what)

with sync_playwright() as pw:
    b = pw.chromium.launch()
    pg = b.new_page(viewport={'width': 360, 'height': 760}, device_scale_factor=2)
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    pg.route('https://api.themoviedb.org/**', fake_tmdb)
    pg.route('https://www.omdbapi.com/**', fake_omdb)
    cors = {'Access-Control-Allow-Origin': '*'}
    pg.route('https://api.tvmaze.com/**', lambda r: r.fulfill(json=[{'airdate': '2099-01-01', 'season': 1, 'number': 1, 'show': {'id': 9, 'name': 'Free Show', 'weight': 99, 'premiered': '2020-01-01'}}], headers=cors))
    pg.route('https://query.wikidata.org/**', lambda r: r.fulfill(json={'results': {'bindings': []}}, headers=cors))
    # films from Wikidata with a picture from Wikipedia: one good, one that fails to load, one without
    film = lambda q, n: {'f': {'value': f'http://www.wikidata.org/entity/{q}'}, 'fLabel': {'value': n}, 'date': {'value': '2099-02-01T00:00:00Z'}}
    wiki = 'https://upload.wikimedia.org/wikipedia/en/1/11/'
    def free_films(page):
        page.route('https://query.wikidata.org/**', lambda r: r.fulfill(json={'results': {'bindings': [film('Q1', 'Good Film'), film('Q2', 'Broken Film'), film('Q3', 'Plain Film')]}}, headers=cors))
        page.route('https://www.wikidata.org/**', lambda r: r.fulfill(json={'entities': {q: {'sitelinks': {'enwiki': {'title': q}}} for q in ('Q1', 'Q2')}}, headers=cors))
        page.route('https://en.wikipedia.org/**', lambda r: r.fulfill(json={'query': {'pages': [{'title': q, 'thumbnail': {'source': f'{wiki}{q}.png?utm_source=x', 'width': 220, 'height': 330}} for q in ('Q1', 'Q2')]}}, headers=cors))
        page.route('https://upload.wikimedia.org/**', lambda r: r.fulfill(path=str(ROOT / 'src/assets/under-construction.png')) if 'Q1' in r.request.url else r.fulfill(status=404, body=''))
    p2 = b.new_page(viewport={'width': 360, 'height': 760}); free_films(p2); p2.goto(f'http://127.0.0.1:{srv.server_address[1]}/index.html'); p2.click('#yes'); p2.click('[data-tab=movie]')
    p2.wait_for_selector('.card:has-text("Good Film")', timeout=20000); p2.wait_for_timeout(800)
    if os.environ.get('VITE_WIKI_PICTURES') == 'off':  # the store build
        check(p2.locator('.card img').count() == 0 and p2.locator('.card .poster.none .ico').count() == 3, 'store build: no Wikipedia pictures, drawn covers instead')
    else:
        check(p2.evaluate("document.querySelector('.card img.poster')?.naturalWidth > 1"), 'a film without a TMDB key shows its picture')
        check(p2.locator('.card img').count() == 1 and p2.locator('.card .poster.none .ico').count() == 2, 'missing and broken pictures become a drawn cover')
    p2.screenshot(path=str(OUT / '6_free_films.png'))
    p2.click('[data-view=popular]'); p2.wait_for_selector('.card'); p2.evaluate("localStorage.clear(); localStorage.setItem('wn.online', 'yes')"); p2.click('[data-view=coming]'); p2.fill('#q', 'Incep'); p2.wait_for_selector('.card', timeout=20000); p2.wait_for_timeout(300)
    check(p2.input_value('#q') == 'Incep' and p2.evaluate("document.activeElement.id") == 'q', 'a list that arrives does not wipe the search being typed'); p2.fill('#q', '')
    check(p2.locator('#service option').all_inner_texts() == ['Any service', 'Netflix', 'Prime Video', 'Apple TV'], 'movies: only services with a good free list')
    queries = []; p2.on('request', lambda r: 'sparql' in r.url and queries.append(urllib.parse.unquote(r.url)))
    p2.select_option('#service', 'netflix'); p2.wait_for_selector('.card', timeout=20000); check(any('Q907311' in q for q in queries) and 'Made or released by Netflix' in p2.inner_text('main'), 'movies can be listed by service')
    anime = {'id': 5, 'isAdult': False, 'title': {'english': 'Sample Anime'}, 'format': 'TV', 'genres': [], 'externalLinks': [{'site': 'Crunchyroll', 'url': 'http://www.crunchyroll.com/x', 'type': 'STREAMING'}, {'site': 'Bad', 'url': 'https://evil.example/', 'type': 'STREAMING'}]}
    sent = []
    def ani(r): sent.append(r.request.post_data or ''); r.fulfill(json={'data': {'Page': {'media': [anime]}, 'Media': anime}}, headers={**cors, 'Access-Control-Allow-Headers': '*'})
    p2.route('https://graphql.anilist.co/**', ani); p2.click('[data-tab=anim]'); p2.wait_for_selector('.card'); p2.select_option('#service', 'crunchyroll'); p2.wait_for_selector('.card')
    check(any('Crunchyroll' in x for x in sent), 'animation can be listed by service')
    p2.click('.card'); p2.wait_for_selector('dialog :text("Where to watch")'); check(p2.locator('dialog a.chip').count() == 0 and 'Crunchyroll' in p2.inner_text('dialog'), 'kids only: the service is named, not linked'); p2.click('dialog .close')
    p2.click('#kids'); p2.wait_for_selector('#find'); p2.click('.card'); p2.wait_for_selector('dialog a.chip:has-text("Crunchyroll")')
    check(p2.get_attribute('dialog a.chip:has-text("Crunchyroll")', 'href') == 'https://www.crunchyroll.com/x' and 'evil' not in p2.inner_html('dialog'), 'where to watch links only to known services')
    check(p2.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'), 'service screens fit'); p2.screenshot(path=str(OUT / '7_where.png')); p2.close()
    fits = lambda: pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1')
    try:
        pg.goto(f'http://127.0.0.1:{srv.server_address[1]}/index.html'); pg.wait_for_selector('#yes')
        check('TMDB' in pg.inner_text('dialog'), 'first open asks before going online')
        pg.screenshot(path=str(OUT / '0_consent.png'))
        pg.click('#no'); pg.click('[data-tab=movie]'); pg.wait_for_selector('.note:has-text("Online access is off")')
        check(not asked, 'nothing is sent after Not now')
        check(pg.locator('.adbar img').count() == 1 and pg.evaluate("document.querySelector('.adbar img').naturalWidth") == 960, 'banner space shows the under-construction picture')
        check(pg.evaluate("fetch('https://example.com').then(() => 'sent', () => 'blocked')") == 'blocked', 'servers outside the list are blocked')
        errors.clear()  # the refused request above is expected
        pg.click('[data-tab=list]'); pg.evaluate("localStorage.removeItem('wn.online')"); pg.reload(); pg.click('#yes')
        pg.click('[data-tab=tv]'); pg.wait_for_selector('.card')
        check('Data from TVmaze' in pg.inner_text('main'), 'works without any key, from the free sources')
        pg.click('[data-tab=movie]')
        pg.click('[data-act=settings]'); pg.fill('input[name=tmdb]', 'testkey'); pg.fill('input[name=omdb]', 'testkey'); pg.click('dialog form button')
        pg.wait_for_selector('.card'); check(pg.locator('.card').count() == 3, 'movies listed')
        check('<b>Film</b>' in pg.inner_text('.grid'), 'titles are shown as text, never as markup')
        check(fits(), 'movie grid fits the screen'); pg.screenshot(path=str(OUT / '1_movies.png'))
        pg.click('[data-open="movie:1"]'); pg.wait_for_selector('.scores b:has-text("93%")')
        check('8.1' in pg.inner_text('.scores'), 'IMDb and Rotten Tomatoes scores shown')
        hrefs = [a.get_attribute('href') for a in pg.locator('dialog a.chip').all()]
        hrefs = [h for h in hrefs if 'justwatch' not in h]; check(hrefs[0] == 'https://www.imdb.com/title/tt0000001/' and 'rottentomatoes.com/search' in hrefs[1] and hrefs[2].endswith('/movie/1'), 'links to the IMDb, Rotten Tomatoes and TMDB pages')
        pg.click('[data-status=want]'); pg.screenshot(path=str(OUT / '2_detail.png'))
        pg.click('dialog .close')
        for i in (3, 2):
            pg.click(f'[data-open="movie:{i}"]'); pg.wait_for_selector('.scores b:has-text("93%")'); pg.click('[data-status=want]'); pg.click('dialog .close')
        pg.click('[data-tab=list]')
        names = lambda: pg.locator('main ul').first.locator('b').all_inner_texts()
        check(names() == ['Sample Film', 'Another Story With A Very Long Name Indeed'], 'released titles are in Up next')
        check('in ' in pg.inner_text('main') and 'Future' in pg.inner_text('main'), 'unreleased title counts down under Coming')
        pg.click('[data-move=top]'); check(names()[0].startswith('Another'), 'order can be changed')
        check(fits(), 'my list fits the screen'); pg.screenshot(path=str(OUT / '3_mylist.png'))
        pg.click('[data-open="movie:1"] >> nth=0'); pg.click('[data-status=watched]'); pg.select_option('#rate', '9'); pg.click('dialog .close')
        pg.reload(); pg.wait_for_selector('nav')
        check('my rating 9/10' in pg.inner_text('main'), 'watched title and rating survive a restart')
        pg.click('[data-tab=anim]'); pg.wait_for_selector('.card')
        check(pg.locator('#find').count() == 0, 'no free search while Kids only is on')
        check(any(q.get('certification.lte') == 'PG' for _, q in asked), 'kids list asks for PG or lower')
        pg.screenshot(path=str(OUT / '4_kids.png'))
        pg.click('.card >> nth=0'); pg.wait_for_selector('.scores b:has-text("93%")')
        check(pg.locator('dialog a.chip').count() == 0, 'no outside links while Kids only is on'); pg.click('dialog .close')
        pg.click('#kids'); pg.wait_for_selector('#find'); check(True, 'search appears when Kids only is off')
        pg.click('[data-tab=tv]'); pg.wait_for_selector('.card'); check(any(p == '/3/discover/tv' for p, _ in asked), 'TV section asks for shows')
        pg.click('[data-tab=list]'); pg.click('[data-act=own]'); pg.fill('input[name=name]', 'Typed Title'); pg.click('dialog form button')
        pg.wait_for_selector('main:has-text("Typed Title")', timeout=5000)  # the screen redraws as the pop-up closes
        check(True, 'a title can be added by hand')
        pg.click('[data-act=themes]'); pg.click('[data-theme-id=lava]')
        check(pg.evaluate('document.documentElement.dataset.theme') == 'lava' and pg.locator('[data-theme-id]').count() == 13, '13 gaming themes, applied at once')
        pg.screenshot(path=str(OUT / '5_themes.png'))
        bare = pg.evaluate("[...document.querySelectorAll('button, dialog h2, dialog > h3, main h2, summary')].filter(x => !x.querySelector('.ico')).map(x => x.textContent.trim().slice(0, 30))")
        check(not bare, f'every button and heading has an icon {bare[:5]}')
        shown = []
        for i in range(13):
            button = pg.locator('[data-theme-id]').nth(i); button.click(); shown.append(pg.evaluate("getComputedStyle(document.body, '::before').backgroundImage"))
        check(len(set(shown)) == 13 and 'none' not in shown, 'each theme has its own background'); pg.click('[data-theme-id=lava]'); pg.click('dialog .close'); pg.click('[data-act=settings]')
        bare = pg.evaluate("[...document.querySelectorAll('button, dialog h2, dialog > h3, summary')].filter(x => !x.querySelector('.ico')).map(x => x.textContent.trim())"); check(not bare, f'settings have icons {bare[:5]}')
        pg.click('summary:has-text("Terms of use")')
        check('No warranty' in pg.inner_text('dialog'), 'privacy and terms can be read in Settings')
        before = len(asked); pg.click('#online'); pg.click('dialog .close'); pg.click('[data-tab=tv]')
        pg.wait_for_selector('.note:has-text("Online access is off")')
        check(len(asked) == before, 'turning online access off stops requests')
        pg.click('[data-tab=list]'); pg.click('[data-act=settings]'); pg.click('#copy')
        check('testkey' not in pg.input_value('#backup') and 'Typed Title' in pg.input_value('#backup'), 'backup holds the list, not the keys')
    except Exception as e:
        bad.append('FAIL exception: ' + str(e)[:400]); pg.screenshot(path=str(OUT / 'fail.png'))
    check(not errors, 'no errors in the page ' + '; '.join(errors[:3]))
    b.close()

print('\n'.join(log + bad)); print(f'\n{len(log)} passed, {len(bad)} failed')
sys.exit(1 if bad else 0)
