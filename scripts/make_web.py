# Author::ImaadUllahKhanYameen
"""Finishes the web version in dist-web/: home-screen icons, manifest, offline service worker, iPhone tags.

    npm run build:web   (runs vite for mode "web", then this script)
"""
import hashlib, json, re
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'dist-web'
BLUE = '#0b0720'

icon = Image.open(ROOT / 'store/graphics/icon-512.png').convert('RGBA')
for size, name in ((192, 'icon-192.png'), (512, 'icon-512.png'), (180, 'apple-touch-icon.png')):
    flat = Image.new('RGB', icon.size, BLUE)   # iPhone does not like see-through icons
    flat.paste(icon, mask=icon.split()[3])
    flat.resize((size, size), Image.LANCZOS).save(OUT / name, optimize=True)
canvas = Image.new('RGB', (512, 512), BLUE)    # maskable: the picture inside the safe middle
small = icon.resize((360, 360), Image.LANCZOS)
canvas.paste(small, (76, 76), small)
canvas.save(OUT / 'icon-maskable.png', optimize=True)

(OUT / 'manifest.webmanifest').write_text(json.dumps({
    'name': 'WatchNext', 'short_name': 'WatchNext', 'description': 'Track movies, TV and animation: coming, watch next, watched.',
    'start_url': './', 'scope': './', 'display': 'standalone', 'orientation': 'portrait',
    'background_color': BLUE, 'theme_color': BLUE,
    'icons': [
        {'src': 'icon-192.png', 'sizes': '192x192', 'type': 'image/png'},
        {'src': 'icon-512.png', 'sizes': '512x512', 'type': 'image/png'},
        {'src': 'icon-maskable.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'maskable'},
    ],
}, indent=1), encoding='utf-8')

page = (OUT / 'index.html').read_text(encoding='utf-8')
assert "worker-src 'none'" in page
page = page.replace("worker-src 'none'", "manifest-src 'self'; worker-src 'self'")
page = page.replace('</head>', f'''  <meta name="robots" content="noindex, nofollow">
  <meta name="theme-color" content="{BLUE}">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-title" content="WatchNext">
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
  <link rel="manifest" href="manifest.webmanifest">
  <link rel="apple-touch-icon" href="apple-touch-icon.png">
  <link rel="icon" href="icon-192.png">
</head>''')
(OUT / 'index.html').write_text(page, encoding='utf-8')

# Offline: every file is kept on first visit; a new build has a new name, so phones fetch the new files.
files = sorted(p.relative_to(OUT).as_posix() for p in OUT.rglob('*') if p.is_file() and p.name != 'sw.js')
version = hashlib.sha256(b''.join((OUT / f).read_bytes() for f in files)).hexdigest()[:10]
(OUT / 'sw.js').write_text(f'''// Author::ImaadUllahKhanYameen
// WatchNext offline cache. Only this site's own files are kept; server calls always go to the network.
const CACHE = 'watchnext-{version}';
const FILES = {json.dumps(['./'] + files)};
self.addEventListener('install', (e) => {{ e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); }});
self.addEventListener('activate', (e) => {{
  e.waitUntil(caches.keys().then((names) => Promise.all(names.filter((n) => n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim()));
}});
self.addEventListener('fetch', (e) => {{
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, {{ ignoreSearch: true }}).then((hit) => hit || fetch(e.request)));
}});
''', encoding='utf-8')
print(f'web version ready in {OUT} ({len(files)} files, cache {version})')
