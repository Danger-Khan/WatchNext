# Author::ImaadUllahKhanYameen
"""Play Store screenshots of the real app screens, filled with made-up titles and drawn posters.

Real film posters are left out on purpose: they belong to their owners.
Run: npm run build, then python store/screenshots.py
"""
import functools, http.server, io, json, threading, urllib.parse
from datetime import date, timedelta
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'store' / 'graphics' / 'screens'

TITLES = ['The Paper Lantern', 'North of the River', 'Seven Quiet Days', 'The Clockwork Fox', 'Harbour Lights', 'A Map of Rain']
SHOWS = ['Station Nine', 'The Orchard Street', 'Little Comets', 'Deep Valley']
COLOURS = [(36, 78, 130), (140, 62, 50), (44, 110, 88), (120, 84, 150), (170, 120, 30), (60, 70, 100)]
today = date.today()
DATES = [today + timedelta(days=n) for n in (12, 33, -400, -250, 61, -90)]


def poster(i, name):
    im = Image.new('RGB', (342, 513), COLOURS[i % 6]); d = ImageDraw.Draw(im)
    d.ellipse((60, 70, 282, 292), fill=tuple(min(255, c + 70) for c in COLOURS[i % 6]))
    d.polygon([(0, 380), (130, 260), (250, 390), (342, 300), (342, 513), (0, 513)], fill=(18, 20, 28))
    try:
        face = ImageFont.truetype('segoeuib.ttf', 34)
    except OSError:
        face = ImageFont.load_default(34)
    words, lines = name.split(), ['']
    for w in words:
        if d.textlength((lines[-1] + ' ' + w).strip(), font=face) > 300:
            lines.append(w)
        else:
            lines[-1] = (lines[-1] + ' ' + w).strip()
    for n, line in enumerate(lines):
        d.text((22, 400 + n * 40), line, font=face, fill=(245, 245, 250))
    b = io.BytesIO(); im.save(b, 'JPEG', quality=90); return b.getvalue()


NAMES = TITLES + SHOWS
POSTERS = {f'p{i}.jpg': poster(i, n) for i, n in enumerate(NAMES)}


def item(i):
    n = NAMES[i]
    return {'id': i + 1, 'title': n, 'name': n, 'release_date': str(DATES[i % 6]), 'first_air_date': str(DATES[i % 6]),
            'poster_path': f'/p{i}.jpg', 'vote_average': 6.8 + (i % 5) * 0.4, 'genre_ids': [16],
            'overview': 'A made-up story used only to show how the app looks.'}


def tmdb(route):
    u = urllib.parse.urlparse(route.request.url); parts = u.path.split('/')[2:]
    if parts[0] in ('discover', 'search'):
        ids = range(6, 10) if parts[1] == 'tv' else range(6)
        body = {'results': [item(i) for i in ids]}
    else:
        i = int(parts[1]) - 1
        body = {**item(i), 'imdb_id': 'tt0000001', 'runtime': 104, 'status': 'Released', 'genres': [{'id': 18, 'name': 'Drama'}],
                'credits': {'cast': [{'name': 'Sample Actor'}, {'name': 'Another Performer'}]}}
    route.fulfill(json=body, headers={'Access-Control-Allow-Origin': '*'})


def entry(i, status, kind='movie', **extra):
    x = item(i)
    return {'key': f'{kind}:{i + 1}', 'kind': kind, 'id': i + 1, 'name': x['title'], 'date': x['release_date'], 'poster': x['poster_path'],
            'overview': x['overview'], 'genres': [], 'score': 7.4, 'status': status, 'checked': 4102444800000, **extra}


LIST = {'app': 'watchnext', 'v': 1, 'entries': [
    entry(2, 'want'), entry(3, 'want'),
    entry(6, 'watching', 'tv', nextDate=str(today + timedelta(days=3)), nextLabel='Season 2, episode 4'),
    entry(0, 'want'), entry(5, 'watched', watchedOn=str(today - timedelta(days=6)), myRating=8)]}


class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript'}
    def log_message(self, *a): pass


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT / 'dist')))
threading.Thread(target=srv.serve_forever, daemon=True).start()

# folder: (width, height, pixels per point)
DEVICES = {'phone': (360, 640, 3), 'tablet7': (576, 1024, 1.875), 'tablet10': (1280, 720, 2), 'chromebook': (1536, 864, 1.25)}

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    for device, (w, h, scale) in DEVICES.items():
        folder = OUT / device; folder.mkdir(parents=True, exist_ok=True)
        ctx = browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=scale)
        ctx.add_init_script(f"""localStorage.setItem('wn.online','yes'); localStorage.setItem('wn.tmdb','demo'); localStorage.setItem('wn.omdb','demo');
            localStorage.setItem('wn.list', {json.dumps(json.dumps(LIST))});""")
        pg = ctx.new_page()
        pg.route('https://api.themoviedb.org/**', tmdb)
        # No scores in store pictures: a made-up IMDb or Rotten Tomatoes number could mislead.
        pg.route('https://www.omdbapi.com/**', lambda r: r.fulfill(json={}, headers={'Access-Control-Allow-Origin': '*'}))
        pg.route('https://image.tmdb.org/**', lambda r: r.fulfill(body=POSTERS[r.request.url.rsplit('/', 1)[1]], content_type='image/jpeg'))

        def shot(name):
            pg.evaluate('() => Promise.all([...document.images].map((i) => i.decode().catch(() => 0)))')  # the page forbids eval
            pg.wait_for_timeout(300)
            pg.screenshot(path=str(folder / f'{name}.png'))

        pg.goto(f'http://127.0.0.1:{srv.server_address[1]}/index.html'); pg.wait_for_selector('nav')
        shot('1_my_list')
        pg.click('[data-tab=movie]'); pg.wait_for_selector('.card'); shot('2_coming_soon')
        pg.click('[data-open="movie:3"]'); pg.wait_for_selector('dialog .chips a'); shot('3_title'); pg.click('dialog .close')
        pg.click('[data-tab=tv]'); pg.click('[data-view=popular]'); pg.wait_for_selector('.card'); shot('4_tv')
        pg.click('[data-tab=anim]'); pg.wait_for_selector('.card'); shot('5_animation_kids')
        ctx.close()
    browser.close()

for f in sorted(OUT.rglob('*.png')):
    Image.open(f).convert('RGB').save(f, optimize=True)
print({d: (len(list((OUT / d).glob('*.png'))), Image.open(next((OUT / d).glob('*.png'))).size) for d in DEVICES})
