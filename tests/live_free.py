# Author::ImaadUllahKhanYameen
"""Runs the built app in a browser against the REAL key-free services (needs internet).

Run: npm run build, then python tests/live_free.py     Pictures land in tests/out/live_*.png
"""
import functools, http.server, shutil, subprocess, sys, threading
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
failed = 0

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    pg = browser.new_page(viewport={'width': 360, 'height': 760}, device_scale_factor=2)
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    pg.goto(f'http://127.0.0.1:{srv.server_address[1]}/index.html'); pg.click('#yes')

    def step(name, action):
        global failed
        try:
            action()
            pg.wait_for_selector('.card, dialog .scores', timeout=90000)
            pg.wait_for_timeout(1500)
            shown = pg.locator('.card b').all_inner_texts()[:3]
            print(f'PASS {name}: {pg.locator(".card").count()} shown {shown}')
        except Exception as e:
            failed += 1
            note = pg.locator('.note').all_inner_texts()
            print(f'FAIL {name}: {note or str(e)[:200]}')
        pg.screenshot(path=str(OUT / f'live_{name}.png'))

    step('movies_coming', lambda: pg.click('[data-tab=movie]'))
    step('movies_recent', lambda: pg.click('[data-view=popular]'))
    step('movie_search', lambda: (pg.fill('#q', 'Inception'), pg.click('#find button'), pg.wait_for_selector('.card:has-text("Inception")', timeout=90000)))
    step('tv_coming', lambda: (pg.click('[data-tab=tv]'), pg.click('[data-view=coming]')))
    step('tv_popular', lambda: pg.click('[data-view=popular]'))

    def open_first():
        pg.click('.card >> nth=0')
        pg.wait_for_function  # details load below
        pg.wait_for_selector('dialog .hint >> text=Cast:', timeout=60000)
    step('tv_details', open_first)
    if pg.locator('dialog .close').count():
        pg.click('dialog .close')
    step('kids_movies', lambda: (pg.click('[data-tab=anim]'), pg.click('[data-view=popular]')))
    step('anime_coming', lambda: (pg.click('#kids'), pg.click('[data-kind=tv]'), pg.click('[data-view=coming]')))
    if errors:
        print('Page errors:', errors[:5]); failed += 1
    browser.close()
sys.exit(1 if failed else 0)
