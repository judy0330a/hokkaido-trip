// Release check: is production the same version as staging, and does it work on phones?
// Read-only for every real database: fresh browsers with empty storage, sync never turned on,
// and any request to a Firebase database is blocked and counted (must be 0).
// What the check types (a test expense, a tick, a note) lives only in that throw-away browser.
//   node scripts/release-check.js <production url> <staging url> <outdir>
'use strict';
const { webkit, chromium, devices } = require('playwright');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const [prod, stag, out = 'release-check'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const rows = []; const t = (name, ok, d) => { rows.push({ name, ok: !!ok, d }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${d ? '｜' + d : ''}`); };
const FILES = ['index.html', 'sync-v2.js', 'env.js', 'sw.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'rescue/rescue.html', 'img/spr/hurry.webp', 'img/spr/map.webp'];
const sha = b => crypto.createHash('sha256').update(b).digest('hex').slice(0, 16);
(async () => {
  // 1. same files on both sites
  for (const f of FILES) {
    try {
      const [a, b] = await Promise.all([prod, stag].map(u => fetch(new URL(f, u), { cache: 'no-store' }).then(async r => ({ s: r.status, b: Buffer.from(await r.arrayBuffer()) }))));
      t(`檔案一致：${f}`, a.s === 200 && b.s === 200 && sha(a.b) === sha(b.b), `正式 ${a.s} ${sha(a.b)}（${a.b.length} B）／測試 ${b.s} ${sha(b.b)}（${b.b.length} B）`);
    } catch (e) { t(`檔案一致：${f}`, false, String(e.message || e)); }
  }
  // 2. production on phones
  const PH = [['iPhone Safari', webkit, devices['iPhone 13']], ['Android Chrome', chromium, devices['Pixel 7']],
    ['手機 375', chromium, { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
    ['手機 430', chromium, { viewport: { width: 430, height: 932 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]];
  for (const [name, engine, dev] of PH) {
    const tag = `正式｜${name}`;
    let br; try { br = await engine.launch(); } catch (e) { if (!process.env.ALLOW_NO_WEBKIT) throw e; br = await chromium.launch(); }
    const ctx = await br.newContext({ ...dev, serviceWorkers: 'block' });
    let db = 0; await ctx.route(/firebaseio\.com|firebasedatabase\.app/, r => { db++; r.abort(); });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    const shot = n => p.screenshot({ path: path.join(out, `${name.replace(/\s/g, '-')}-${n}.png`) });
    try {
      const res = await p.goto(prod, { waitUntil: 'load', timeout: 45000 });
      await p.waitForFunction(() => typeof M === 'object' && document.querySelectorAll('nav button').length >= 4, null, { timeout: 20000 });
      await p.waitForTimeout(1200);
      t(`${tag}：開啟 HTTP 200、4 個分頁`, res.status() === 200 && (await p.$$eval('nav button', a => a.length)) >= 4);
      const look = await p.evaluate(() => {
        const ff = getComputedStyle(document.body).fontFamily, bg = getComputedStyle(document.body).backgroundColor;
        const imgs = [...document.querySelectorAll('img')].filter(i => i.getBoundingClientRect().top < 400);
        return { ff, bg, imgs: imgs.length, broken: imgs.filter(i => i.complete && !i.naturalWidth).map(i => i.src.slice(-40)), w: document.documentElement.scrollWidth, iw: innerWidth };
      });
      t(`${tag}：圓體字型與底色設定`, /Maru|Yuanti|rounded/i.test(look.ff) && look.bg === 'rgb(244, 236, 220)', look.ff.slice(0, 50) + ' ' + look.bg);
      t(`${tag}：首頁豬豬與山羊圖片載入`, look.imgs > 0 && !look.broken.length, `${look.imgs} 張，壞掉 ${look.broken.length}`);
      t(`${tag}：沒有左右捲動`, look.w <= look.iw + 1, `${look.w}/${look.iw}`);
      await shot('1-home');
      const map = await p.evaluate(() => !!document.querySelector('#dayAside svg, .side-card svg path'));
      t(`${tag}：手繪地圖顯示`, map);
      // spots: list + edit
      await p.click('nav button:has-text("景點")'); await p.waitForTimeout(400);
      const nCards = await p.$$eval('#spotGrid .spot-card', a => a.length);
      await shot('2-spots');
      const ed = await p.$('#spotGrid .spot-card [data-ed], #spotGrid .spot-card[data-sid]');
      let edited = false;
      if (ed) {
        await ed.click(); await p.waitForTimeout(300);
        if (await p.evaluate(() => dlg.open && !!document.getElementById('f_note'))) {
          await shot('3-spot-edit');
          const id = await p.evaluate(() => cur);
          await p.fill('#f_note', '發布檢查備註'); await p.click('#dlg .ex3 .pri'); await p.waitForTimeout(300);
          edited = await p.evaluate(i => !dlg.open && ALL().find(x => x.id === i).note === '發布檢查備註', id);
        }
      }
      t(`${tag}：景點清單與編輯儲存`, nCards > 5 && edited, `${nCards} 張卡片`);
      // ledger: add, edit, calculation
      await p.click('nav button:has-text("記帳")'); await p.waitForTimeout(400);
      await p.click('.bigadd'); await p.waitForTimeout(300);
      await p.fill('#q2_a', '1000'); await p.fill('#q2_n', '發布檢查拉麵');
      await p.click('#dlg [data-q2sc], #dlg [data-q2save]'); await p.waitForTimeout(400);
      const add = await p.evaluate(() => { const x = M.exp.find(e => e.n === '發布檢查拉麵'); return x && { id: x.id, a: x.a, c: x.c }; });
      let editOK = false, calcOK = false;
      if (add) {
        await p.evaluate(() => { if (dlg.open) dlg.close(); });
        await p.evaluate(id => openExp(id), add.id); await p.waitForTimeout(300);
        await p.fill('#x_a', '2000'); await p.click('#dlg [data-xsave]'); await p.waitForTimeout(300);
        editOK = await p.evaluate(id => (M.exp.find(e => e.id === id) || {}).a === 2000, add.id);
        calcOK = await p.evaluate(id => { const c = calc(), x = M.exp.find(e => e.id === id), tw = c.tw(x); return Math.abs(tw - (x.c === '¥' ? 2000 * (x.r || M.rate) : 2000)) < 0.01 && c.paid.every(Number.isFinite); }, add.id);
      }
      await shot('4-ledger');
      t(`${tag}：記帳新增`, !!add, add ? `${add.c}${add.a}` : '沒有新增成功');
      t(`${tag}：記帳編輯與換算`, editOK && calcOK);
      // checklist: tick + note
      await p.click('nav button:has-text("清單")'); await p.waitForTimeout(400);
      const ck = await p.$('#memoBox [data-lt]');
      let tick = false;
      if (ck) { const k = await ck.getAttribute('data-lt'); await ck.click(); await p.waitForTimeout(300); tick = await p.evaluate(k => { const [l, i] = k.split('|'); const x = (M[l] || []).find((e, j) => String(e.id) === i || String(j) === i); return !!(x && x.d); }, k); }
      await shot('5-checklist');
      t(`${tag}：清單勾選`, tick);
      await p.click('nav button:has-text("行程")'); await p.waitForTimeout(400);
      const note = await p.evaluate(() => { const ta = document.querySelector('.dmemo-box textarea, #dmemo'); if (!ta) return 'none'; ta.value = '發布檢查備忘'; ta.dispatchEvent(new Event('input', { bubbles: true })); ta.dispatchEvent(new Event('change', { bubbles: true })); return 'ok'; });
      await p.waitForTimeout(600);
      await p.reload(); await p.waitForFunction(() => typeof M === 'object'); await p.waitForTimeout(800);
      const kept = await p.evaluate(() => ({ exp: M.exp.some(e => e.n === '發布檢查拉麵' && e.a === 2000), dn: Object.values(M.dn || {}).includes('發布檢查備忘'), sp: ALL().some(x => x.note === '發布檢查備註') }));
      t(`${tag}：重新整理後記帳／景點／每日備忘都保留`, kept.exp && kept.sp && kept.dn, JSON.stringify(kept) + ' note=' + note);
      t(`${tag}：沒有 JavaScript 錯誤`, !errs.length, errs.slice(0, 3).join(' / '));
      t(`${tag}：沒有任何資料庫請求`, db === 0, `${db} 個`);
    } catch (e) { t(`${tag}：執行`, false, String(e.message || e).split('\n')[0]); }
    await br.close();
  }
  const bad = rows.filter(r => !r.ok).length;
  for (const r of rows) console.log(`::${r.ok ? 'notice' : 'error'} title=release ${r.ok ? 'PASS' : 'FAIL'}::${r.name}${r.d ? '｜' + r.d : ''}`);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, '### 正式發布檢查\n\n' + rows.map(r => `- ${r.ok ? '✅' : '❌'} ${r.name}${r.d ? '｜' + r.d : ''}`).join('\n') + '\n');
  console.log(`\n${rows.length - bad} PASS / ${bad} FAIL`);
  process.exit(bad ? 1 : 0);
})();
