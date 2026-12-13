// Opens the deployed NEW version (/next/) like a phone would (iPhone Safari = WebKit, Android Chrome = Chromium),
// read-only: fresh browser, empty storage, no sync. Checks HTTP 200, the app starts with its four tabs (+ settings),
// no script errors, no request to any Firebase database, and the environment strip. Saves screenshots.
//   node scripts/verify-next.js <url ending in /next/> <development|staging|production> <outdir>
'use strict';
const { webkit, chromium, devices } = require('playwright');
const fs = require('fs'), path = require('path');
const [url, want, out = 'next-check'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
(async () => {
  let bad = 0;
  for (const [name, engine, dev] of [['iPhone Safari', webkit, devices['iPhone 13']], ['Android Chrome', chromium, devices['Pixel 7']]]) {
    const br = await engine.launch();
    const ctx = await br.newContext({ ...dev, serviceWorkers: 'block' });
    const p = await ctx.newPage();
    const errs = [], db = [];
    p.on('pageerror', e => errs.push(e.message));
    p.on('request', r => { if (/firebaseio\.com|firebasedatabase\.app/.test(r.url())) db.push(r.url()); });
    let ok = false, why = '', status = 0, tabs = 0, env = '';
    try {
      const res = await p.goto(url, { waitUntil: 'load', timeout: 45000 });
      status = res ? res.status() : 0;
      await p.waitForFunction(() => window.__next && document.querySelectorAll('nav.tabs button').length === 4, null, { timeout: 20000 });
      await p.waitForTimeout(1000);
      tabs = await p.$$eval('nav.tabs button', a => a.length);
      env = await p.evaluate(() => (window.HK_ENV && HK_ENV.name) || '');
      for (const k of ['plan', 'spots', 'ledger', 'lists', 'more']) {
        await p.click(`[data-tab="${k}"]`); await p.waitForTimeout(300);
        await p.screenshot({ path: path.join(out, `${want}-${name.replace(/\s/g, '-')}-${k}.png`) });
      }
      ok = status === 200 && tabs === 4 && !errs.length && !db.length && env === want;
      if (!ok) why = `status=${status} tabs=${tabs} env=${env} errors=${errs.join(' / ')} dbRequests=${db.length}`;
    } catch (e) { why = String(e.message || e).split('\n')[0]; }
    await br.close();
    if (!ok) bad++;
    console.log(`${ok ? 'PASS' : 'FAIL'} 新版 ${name}（${dev.viewport.width}×${dev.viewport.height}）${url} → HTTP ${status}，${tabs} 個分頁，環境=${env}${why ? '｜' + why : ''}`);
  }
  process.exit(bad ? 1 : 0);
})();
