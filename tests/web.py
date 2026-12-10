# Author::ImaadUllahKhanYameen
"""Checks the web version (dist-web/) from a sub-folder, as GitHub Pages serves it, in Chromium and in WebKit (iPhone).

Run: npm run test:web
"""
import functools, http.server, re, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'tests' / 'out'; OUT.mkdir(parents=True, exist_ok=True)


class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.webmanifest': 'application/manifest+json'}
    def log_message(self, *a): pass


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{srv.server_address[1]}/dist-web/'
log, bad = [], []
def check(ok, what): (log if ok else bad).append(('PASS ' if ok else 'FAIL ') + what)

everything = ''.join(p.read_text(encoding='utf-8', errors='ignore') for p in (ROOT / 'dist-web').rglob('*') if p.suffix in ('.js', '.html', '.webmanifest'))
env = ROOT / '.env.local'
keys = [v for v in re.findall(r'^VITE_\w*KEY=(\S+)', env.read_text(encoding='utf-8') if env.is_file() else '', re.M)]
check(not any(k in everything for k in keys), 'no key inside the public files')

with sync_playwright() as pw:
    for name, engine, options in (('Chromium', pw.chromium, {'viewport': {'width': 390, 'height': 844}}), ('iPhone', pw.webkit, pw.devices['iPhone 14'])):
        b = engine.launch(); ctx = b.new_context(**options); pg = ctx.new_page(); errors = []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        try:
            pg.goto(BASE); pg.click('#no'); pg.wait_for_selector('text=Add to Home Screen'); pg.screenshot(path=str(OUT / f'web_{name}.png'))
            check(pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'), f'{name}: first screen fits')
            if name == 'iPhone':
                asked = []; pg.on('dialog', lambda d: (asked.append(d.message), d.accept()))
                pg.goto(BASE + '#tmdb=not-a-key'); pg.wait_for_timeout(300); check(not asked and not pg.evaluate("localStorage.getItem('wn.tmdb')"), 'a wrong setup link does nothing')
                pg.goto(BASE + '#tmdb=' + 'a' * 32); pg.wait_for_timeout(500); check(len(asked) == 1 and pg.evaluate("localStorage.getItem('wn.tmdb')") == 'a' * 32 and '#' not in pg.url, 'a setup link asks, saves the key and leaves the address')
            pg.click('[data-act=webnote]'); check(pg.locator('text=Add to Home Screen').count() == 0, f'{name}: the notice can be hidden')
            pg.click('[data-act=own]'); pg.fill('input[name=name]', 'Typed Title'); pg.click('dialog form button'); pg.wait_for_selector('main:has-text("Typed Title")')
            pg.click('[data-act=themes]'); pg.click('[data-theme-id=space]'); pg.click('dialog .close')
            if name == 'Chromium':  # WebKit in Playwright cannot go offline with a service worker
                pg.evaluate('navigator.serviceWorker.ready'); pg.wait_for_timeout(1200)
                m = pg.evaluate("fetch('manifest.webmanifest').then(r => r.json())"); check(m['display'] == 'standalone' and all(pg.evaluate('u => fetch(u).then(r => r.ok)', i['src']) for i in m['icons']), 'can be installed, icons exist')
                ctx.set_offline(True); pg.reload(); pg.wait_for_selector('main:has-text("Typed Title")', timeout=15000); check(True, 'opens without internet, with the saved list'); ctx.set_offline(False)
            else:
                pg.reload(); pg.wait_for_selector('main:has-text("Typed Title")'); check(pg.evaluate('document.documentElement.dataset.theme') == 'space', 'iPhone: list and theme are kept')
        except Exception as e:
            bad.append(f'FAIL {name}: ' + str(e)[:300])
        check(not errors, f'{name}: no errors ' + '; '.join(errors[:2])); b.close()
print('\n'.join(log + bad)); print(f'\n{len(log)} passed, {len(bad)} failed')
sys.exit(1 if bad else 0)
