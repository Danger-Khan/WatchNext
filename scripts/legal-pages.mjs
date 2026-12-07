// Author::ImaadUllahKhanYameen
// Writes the web copies of the privacy policy and terms. Run: node scripts/legal-pages.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { PRIVACY, TERMS } from '../src/legal.ts';

const out = new URL('../../Danger-Khan.github.io/watchnext/', import.meta.url);
const style = 'body{font:16px/1.65 system-ui,sans-serif;max-width:760px;margin:0 auto;padding:24px 20px 60px;color:#1d2430}'
  + 'h1{line-height:1.2}@media(prefers-color-scheme:dark){body{background:#0b1220;color:#e8eef8}a{color:#8fb0ff}}';
mkdirSync(out, { recursive: true });
for (const [file, title, body] of [['privacy.html', 'WatchNext privacy policy', PRIVACY], ['terms.html', 'WatchNext terms of use', TERMS]]) {
  writeFileSync(new URL(file, out), `<!DOCTYPE html>\n<!-- Author::ImaadUllahKhanYameen -->\n<html lang="en"><head><meta charset="utf-8">`
    + `<meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><style>${style}</style></head><body>\n<h1>${title}</h1>${body}\n</body></html>\n`);
  console.log('wrote', file);
}
