// Opens a deployed site the way a phone would (iPhone Safari = WebKit, Android Chrome = Chromium),
// read-only: a fresh browser with empty storage, no buttons pressed, no sync turned on.
// Checks: HTTPS 200, the app starts, the four tabs exist, no script errors, the right environment strip,
// and that the page sends no request to any Firebase database. Saves a screenshot per phone.
//   node scripts/verify-site.js <url> <production|development|staging> <outdir>
'use strict';
const { webkit, chromium, devices } = require('playwright');
const fs = require('fs'), path = require('path');
const [url, want, out = 'site-check'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const PHONES = [['iPhone Safari', webkit, devices['iPhone 13']], ['Android Chrome', chromium, devices['Pixel 7']]];
(async () => {
  const lines = []; let bad = 0;
  for (const [name, engine, dev] of PHONES) {
    let br, label = name;
    try { br = await engine.launch(); }
    catch (e) { if (!process.env.ALLOW_NO_WEBKIT) throw e; br = await chromium.launch(); label = name + '（本機無 WebKit，以 Chromium 模擬尺寸，不算 Safari 測試）'; }
    const ctx = await br.newContext({ ...dev, serviceWorkers: 'block', ignoreHTTPSErrors: !!process.env.ALLOW_NO_WEBKIT });
    const p = await ctx.newPage();
    const errs = [], db = [];
    p.on('pageerror', e => errs.push(e.message));
    p.on('request', r => { if (/firebaseio\.com|firebasedatabase\.app/.test(r.url())) db.push(r.url()); });
    let status = 0, title = '', tabs = 0, env = '', bar = '', ok = false, why = '';
    try {
      const res = await p.goto(url, { waitUntil: 'load', timeout: 45000 });
      status = res ? res.status() : 0;
      await p.waitForFunction(() => typeof M === 'object' && document.querySelectorAll('nav button').length >= 4, null, { timeout: 20000 });
      await p.waitForTimeout(1500);
      title = await p.title();
      tabs = await p.$$eval('nav button', a => a.length);
      env = await p.evaluate(() => (window.HK_ENV && HK_ENV.name) || 'production（此版本沒有環境設定檔）');
      bar = await p.$eval('#hk-env-bar', e => e.textContent).catch(() => '');
      await p.screenshot({ path: path.join(out, `${want}-${name.replace(/\s/g, '-')}.png`) });
      const envOK = want === 'production' ? env.startsWith('production') && !bar : env === want && bar.includes(want === 'staging' ? '測試版' : '開發版');
      ok = status === 200 && /北海道/.test(title) && tabs >= 4 && !errs.length && !db.length && envOK;
      if (!ok) why = `status=${status} title=${title} tabs=${tabs} env=${env} bar=${bar} errors=${errs.join(' / ')} dbRequests=${db.length}`;
    } catch (e) { why = String(e.message || e).split('\n')[0]; }
    await br.close();
    if (!ok) bad++;
    const msg = `${ok ? 'PASS' : 'FAIL'} ${label}（${dev.viewport.width}×${dev.viewport.height}）${url} → HTTP ${status}，「${title}」，${tabs} 個分頁，環境=${env}${bar ? '，標示「' + bar + '」' : ''}，資料庫請求 ${db.length} 個${why ? '｜' + why : ''}`;
    lines.push(msg); console.log(msg);
    // annotations are readable from the run's check results (used to report back without downloading logs)
    console.log(`::${ok ? 'notice' : 'error'} title=${want} ${name} ${ok ? 'PASS' : 'FAIL'}::${msg.replace(/\n/g, ' ')}`);
  }
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### ${want}：${url}\n\n` + lines.map(l => '- ' + l).join('\n') + '\n\n');
  process.exit(bad ? 1 : 0);
})();
