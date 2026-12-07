# Author::ImaadUllahKhanYameen
"""Says what is still missing before a Play upload. Reads files only; prints no secrets."""
import re, sys, zipfile
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
problems = []


def check(ok, good, bad):
    print(('OK    ' if ok else 'TODO  ') + (good if ok else bad))
    if not ok:
        problems.append(bad)


def text(path):
    return path.read_text(encoding='utf-8-sig') if path.is_file() else ''


gradle = text(ROOT / 'android/app/build.gradle')
check('applicationId "com.yameen.watchnext"' in gradle, 'package id com.yameen.watchnext', 'package id differs from the documents')
manifest = text(ROOT / 'android/app/src/main/AndroidManifest.xml')
asked = re.findall(r'uses-permission android:name="([^"]+)"', manifest)
check(asked == ['android.permission.INTERNET'], 'only the internet permission', f'unexpected permissions: {asked}')
check('android:allowBackup="false"' in manifest and 'android:usesCleartextTraffic="false"' in manifest, 'backup off and encrypted traffic only', 'security settings missing from the manifest')
check((ROOT / 'android/key.properties').is_file(), 'upload key settings present', 'create the upload key (docs/PUBLISHING.md)')
env = text(ROOT / '.env.local')
check(re.search(r'^VITE_TMDB_KEY=\S+', env, re.M) is not None, 'a TMDB key will be built in',
      'no VITE_TMDB_KEY in .env.local: users and Play reviewers would need their own key')
check((ROOT / 'src/assets/tmdb-logo.svg').is_file(), 'TMDB logo present', 'add the official TMDB logo as src/assets/tmdb-logo.svg')
site = ROOT.parent / 'Danger-Khan.github.io/watchnext'
check((site / 'privacy.html').is_file() and (site / 'terms.html').is_file(), 'web privacy and terms files exist (open the links to confirm they are uploaded)',
      'run node scripts/legal-pages.mjs')

listing = text(ROOT / 'store/listing.md')
for heading, limit in [('App name', 30), ('Short description', 80), ('Full description', 4000), ('Release notes', 500)]:
    found = re.search(rf'## {heading}\n\n```text\n(.*?)\n```', listing, re.S)
    length = len(found.group(1)) if found else 0
    check(0 < length <= limit, f'{heading}: {length}/{limit}', f'{heading} missing or longer than {limit}')

graphics = ROOT / 'store/graphics'
for name, size in [('icon-512.png', (512, 512)), ('feature-1024x500.png', (1024, 500))]:
    f = graphics / name
    check(f.is_file() and Image.open(f).size == size, name, f'{name} missing or wrong size')
for device in ('phone', 'tablet7', 'tablet10', 'chromebook'):
    shots = list((graphics / 'screens' / device).glob('*.png'))
    sizes = {Image.open(f).size for f in shots}
    check(len(shots) >= 4 and all(sorted(s)[1] * 9 == sorted(s)[0] * 16 for s in sizes), f'{len(shots)} {device} screenshots', f'{device} screenshots missing or not 16:9')

bundles = sorted((ROOT / 'apk').glob('*.aab'))
check(bool(bundles), f'bundle {bundles[-1].name}' if bundles else '', 'no bundle yet: run scripts/build-release.ps1')
if bundles:
    names = zipfile.ZipFile(bundles[-1]).namelist()
    check(any(n.startswith('META-INF/') and n.endswith('.RSA') for n in names), 'bundle is signed', 'bundle is not signed')
print(f'\n{len(problems)} thing(s) to do')
sys.exit(0)
