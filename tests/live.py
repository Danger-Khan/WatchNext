# Author::ImaadUllahKhanYameen
"""Checks the real TMDB and OMDb services return the fields the app uses.

Put your keys in WatchNext/.env.local (git ignores it), one per line:
    VITE_TMDB_KEY=...
    OMDB_KEY=...
Then: npm run test:live      The keys are never printed.
"""
import json, sys, urllib.error, urllib.parse, urllib.request
from pathlib import Path

env = {}
file = Path(__file__).resolve().parent.parent / '.env.local'
if file.is_file():
    for line in file.read_text(encoding='utf-8-sig').splitlines():
        if '=' in line and not line.startswith('#'):
            k, v = line.split('=', 1)
            env[k.strip()] = v.strip()
tmdb_key, omdb_key = env.get('VITE_TMDB_KEY'), env.get('OMDB_KEY')
if not tmdb_key:
    sys.exit('Not run: no VITE_TMDB_KEY in .env.local')


def get(url, params, headers=None):
    request = urllib.request.Request(url + '?' + urllib.parse.urlencode(params), headers=headers or {})
    try:
        with urllib.request.urlopen(request, timeout=30) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        raise SystemExit(f'FAIL {url}: HTTP {e.code} (is the key right?)')


def tmdb(path, **params):
    if tmdb_key.startswith('eyJ'):
        return get('https://api.themoviedb.org/3' + path, params, {'Authorization': f'Bearer {tmdb_key}'})
    return get('https://api.themoviedb.org/3' + path, {**params, 'api_key': tmdb_key})


failed = 0
def check(ok, what):
    global failed
    failed += not ok
    print(('PASS ' if ok else 'FAIL ') + what)


movies = tmdb('/discover/movie', sort_by='popularity.desc', include_adult='false')['results']
check(bool(movies) and {'id', 'title', 'release_date', 'poster_path', 'genre_ids'} <= movies[0].keys(), 'movie list has the fields the app reads')
shows = tmdb('/discover/tv', sort_by='popularity.desc', with_genres='10762')['results']
check(bool(shows) and 'name' in shows[0], 'kids shows list')
kids = tmdb('/discover/movie', with_genres='16|10751', certification_country='US', **{'certification.lte': 'PG'})['results']
check(bool(kids), 'kids movie list')
film = tmdb(f"/movie/{movies[0]['id']}", append_to_response='external_ids,credits')
check('credits' in film and 'imdb_id' in film, 'movie details with cast and IMDb number')
found = tmdb('/search/movie', query='toy', include_adult='false')['results']
check(bool(found), 'search')
if omdb_key:
    data = get('https://www.omdbapi.com/', {'apikey': omdb_key, 'i': 'tt0114709'})
    check('imdbRating' in data and any(r['Source'] == 'Rotten Tomatoes' for r in data.get('Ratings', [])), 'OMDb gives IMDb and Rotten Tomatoes scores')
else:
    print('SKIP OMDb: no OMDB_KEY')
sys.exit(1 if failed else 0)
