# Author::ImaadUllahKhanYameen
"""Walks the built app (dist/) in Chromium. TMDB and OMDb are replaced by made-up answers.

Run: npm run build, then python tests/e2e.py
"""
import functools, http.server, json, sys, threading, urllib.parse
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'tests' / 'out'; OUT.mkdir(parents=True, exist_ok=True)

class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript'}
    def log_message(self, *a): pass

srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT / 'dist')))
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
        check(hrefs[0] == 'https://www.imdb.com/title/tt0000001/' and 'rottentomatoes.com/search' in hrefs[1] and hrefs[2].endswith('/movie/1'), 'links to the IMDb, Rotten Tomatoes and TMDB pages')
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
        pg.click('[data-act=settings]'); pg.click('[data-theme-id=lava]')
        check(pg.evaluate('document.documentElement.dataset.theme') == 'lava' and pg.locator('[data-theme-id]').count() == 4, 'four gaming themes, applied at once')
        pg.screenshot(path=str(OUT / '5_themes.png'))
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
