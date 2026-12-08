// Phase B of the spot photos: turn the photos a person picked (img/picks.json) into small + large WebP files
// and one credits file (img/spots.json) bound to the spot ID. Runs in GitHub Actions (needs Commons + sharp).
//   node scripts/make-images.js
'use strict';
const fs = require('fs'), sharp = require('sharp');
const UA = 'hokkaido-trip-image-check/1.0 (GitHub Actions; personal travel notebook)';
const C = JSON.parse(fs.readFileSync('img/_review/candidates.json', 'utf8')), P = JSON.parse(fs.readFileSync('img/picks.json', 'utf8'));
fs.mkdirSync('img/spots', { recursive: true });
const get = async (u, kind) => { for (let i = 0; i < 8; i++) { const r = await fetch(u, { headers: { 'User-Agent': UA } }); if (r.ok) return kind === 'json' ? r.json() : Buffer.from(await r.arrayBuffer()); console.log('  回應 ' + r.status + '，等一下再試'); await new Promise(z => setTimeout(z, 8000 * (i + 1))); } throw new Error('下載失敗 ' + u); };
const OLD = fs.existsSync('img/spots.json') ? JSON.parse(fs.readFileSync('img/spots.json', 'utf8')) : {};
// a photo already made from the same source file is kept as it is (re-encoding gives different bytes every time)
const keep = (id, c, out) => { const o = OLD[id]; if (o && o.src === c.page && fs.existsSync(`img/spots/${id}-s.webp`) && fs.existsSync(`img/spots/${id}-l.webp`)) { out[id] = o; console.log(id, '已存在，保留'); return true; } return false; };
(async () => {
  const out = {};
  for (const [id, k] of Object.entries(P.picks)) {
    const c = C[id] && C[id].cands[k]; if (!c) { console.log(id, '沒有這個候選'); continue; }
    if (keep(id, c, out)) continue;
    const j = await get('https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ action: 'query', titles: c.title, prop: 'imageinfo', iiprop: 'url', iiurlwidth: '1280', format: 'json', formatversion: '2' }), 'json');
    const u = j.query.pages[0].imageinfo[0].thumburl;
    const buf = await get(u);
    await sharp(buf).rotate().resize({ width: 320, height: 320, fit: 'cover', position: 'attention' }).webp({ quality: 66, effort: 6 }).toFile(`img/spots/${id}-s.webp`);
    await sharp(buf).rotate().resize({ width: 900, withoutEnlargement: true }).webp({ quality: 58, effort: 6 }).toFile(`img/spots/${id}-l.webp`);
    out[id] = { t: `img/spots/${id}-s.webp`, l: `img/spots/${id}-l.webp`, src: c.page, title: c.title.replace(/^File:/, ''), author: c.author || c.credit || '（見來源頁）', lic: c.lic, licUrl: c.licUrl, kind: 'photo', ai: false, from: 'Wikimedia Commons', checked: P.checked || '' };
    console.log(id, '完成', fs.statSync(`img/spots/${id}-s.webp`).size, fs.statSync(`img/spots/${id}-l.webp`).size);
    await new Promise(z => setTimeout(z, 3000));
  }
  // second, wider search (img/_review2): same processing, its own candidates file
  const C2 = fs.existsSync('img/_review2/candidates.json') ? JSON.parse(fs.readFileSync('img/_review2/candidates.json', 'utf8')) : {};
  for (const [id, k] of Object.entries(P.picks2 || {})) {
    const c = C2[id] && C2[id].cands[k]; if (!c) { console.log(id, '沒有這個候選（第二次搜尋）'); continue; }
    if (keep(id, c, out)) continue;
    const j = await get('https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ action: 'query', titles: c.title, prop: 'imageinfo', iiprop: 'url', iiurlwidth: '1280', format: 'json', formatversion: '2' }), 'json');
    const buf = await get(j.query.pages[0].imageinfo[0].thumburl);
    await sharp(buf).rotate().resize({ width: 320, height: 320, fit: 'cover', position: 'attention' }).webp({ quality: 66, effort: 6 }).toFile(`img/spots/${id}-s.webp`);
    await sharp(buf).rotate().resize({ width: 900, withoutEnlargement: true }).webp({ quality: 58, effort: 6 }).toFile(`img/spots/${id}-l.webp`);
    out[id] = { t: `img/spots/${id}-s.webp`, l: `img/spots/${id}-l.webp`, src: c.page, title: c.title.replace(/^File:/, ''), author: c.author || c.credit || '（見來源頁）', lic: c.lic, licUrl: c.licUrl, kind: 'photo', ai: false, from: 'Wikimedia Commons', checked: P.checked2 || '' };
    console.log(id, '完成（第二次搜尋）');
    await new Promise(z => setTimeout(z, 3000));
  }
  fs.writeFileSync('img/spots.json', JSON.stringify(out, null, 1));
})();
