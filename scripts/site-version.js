// Is the deployed site serving exactly the files of this commit? (catches "deployed but still the old page")
//   node scripts/site-version.js <url>
'use strict';
const fs = require('fs'), crypto = require('crypto');
const url = process.argv[2];
const FILES = ['index.html', 'sync-v2.js', 'env.js', 'sw.js', 'img/spots.json', 'img/spots/19-s.webp'];
const h = b => crypto.createHash('sha256').update(b).digest('hex').slice(0, 16);
(async () => {
  let bad = 0; const rows = [];
  for (const f of FILES) {
    if (!fs.existsSync(f)) continue;
    const local = h(fs.readFileSync(f));
    let st = 0, got = '';
    for (let i = 0; i < 6; i++) { // the CDN can take a few seconds to switch over
      const r = await fetch(new URL(f, url) + '?v=' + Date.now(), { cache: 'no-store' }); st = r.status; got = h(Buffer.from(await r.arrayBuffer()));
      if (st === 200 && got === local) break; await new Promise(z => setTimeout(z, 10000));
    }
    const ok = st === 200 && got === local; if (!ok) bad++;
    const m = `${ok ? 'PASS' : 'FAIL'} ${f}：網站 ${st} ${got}／這個版本 ${local}`; rows.push(m); console.log(m);
    console.log(`::${ok ? 'notice' : 'error'} title=version ${ok ? 'PASS' : 'FAIL'}::${url} ${m}`);
  }
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### 網站是否為最新版本：${url}\n\n` + rows.map(r => '- ' + r).join('\n') + '\n');
  process.exit(bad ? 1 : 0);
})();
