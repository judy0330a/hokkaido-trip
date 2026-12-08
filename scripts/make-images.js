// Phase B of the spot photos: turn the photos a person picked (img/picks.json) into small + large WebP files
// and one credits file (img/spots.json) bound to the spot ID. Runs in GitHub Actions (needs Commons + sharp).
//   node scripts/make-images.js
'use strict';
const fs = require('fs'), sharp = require('sharp');
const UA = 'hokkaido-trip-image-check/1.0 (GitHub Actions; personal travel notebook)';
const C = JSON.parse(fs.readFileSync('img/_review/candidates.json', 'utf8')), P = JSON.parse(fs.readFileSync('img/picks.json', 'utf8'));
fs.mkdirSync('img/spots', { recursive: true });
(async () => {
  const out = {};
  for (const [id, k] of Object.entries(P.picks)) {
    const c = C[id] && C[id].cands[k]; if (!c) { console.log(id, '沒有這個候選'); continue; }
    const j = await fetch('https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ action: 'query', titles: c.title, prop: 'imageinfo', iiprop: 'url', iiurlwidth: '1280', format: 'json', formatversion: '2' }), { headers: { 'User-Agent': UA } }).then(r => r.json());
    const u = j.query.pages[0].imageinfo[0].thumburl;
    const buf = Buffer.from(await (await fetch(u, { headers: { 'User-Agent': UA } })).arrayBuffer());
    await sharp(buf).rotate().resize({ width: 360, height: 360, fit: 'cover', position: 'attention' }).webp({ quality: 72 }).toFile(`img/spots/${id}-s.webp`);
    await sharp(buf).rotate().resize({ width: 1080, withoutEnlargement: true }).webp({ quality: 70 }).toFile(`img/spots/${id}-l.webp`);
    out[id] = { t: `img/spots/${id}-s.webp`, l: `img/spots/${id}-l.webp`, src: c.page, title: c.title.replace(/^File:/, ''), author: c.author || c.credit || '（見來源頁）', lic: c.lic, licUrl: c.licUrl, kind: 'photo', ai: false, from: 'Wikimedia Commons', checked: P.checked || '' };
    console.log(id, '完成', fs.statSync(`img/spots/${id}-s.webp`).size, fs.statSync(`img/spots/${id}-l.webp`).size);
    await new Promise(z => setTimeout(z, 400));
  }
  fs.writeFileSync('img/spots.json', JSON.stringify(out, null, 1));
})();
