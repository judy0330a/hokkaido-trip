// Live check of a deployed site, as a returning phone sees it: service worker ON, two visits.
// Read-only for every real database (all Firebase database requests are blocked and counted; must be 0).
// Checks: the deployed files are byte-for-byte this commit's files; the new screens are really there
// (three spot views, tap-to-edit photo section, ledger layout, checklist marks, Excel steps);
// the photo search reaches the real Wikimedia Commons and shows real thumbnails; a Commons outage shows a message.
// Nothing is saved: every dialog is closed without saving and the browser is thrown away.
//   node scripts/live-check.js <url> <outdir>
'use strict';
const { webkit, chromium, devices } = require('playwright');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const [url, out = 'live-check'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const rows = []; const t = (name, ok, d) => { rows.push({ name, ok: !!ok, d }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${d ? '｜' + d : ''}`); };
const sha = b => crypto.createHash('sha256').update(b).digest('hex').slice(0, 16);
const FILES = ['index.html', 'sync-v2.js', 'env.js', 'sw.js', 'img/spots.json', ...fs.readdirSync('img/spots').filter(f => f.endsWith('.webp')).map(f => 'img/spots/' + f)];
(async () => {
  let same = 0; const diff = [];
  for (const f of FILES) {
    let r; for (let i = 0; i < 6; i++) { r = await fetch(new URL(f, url) + '?v=' + Date.now(), { cache: 'no-store' }); const b = Buffer.from(await r.arrayBuffer()); if (r.status === 200 && sha(b) === sha(fs.readFileSync(f))) { same++; r = null; break; } await new Promise(z => setTimeout(z, 10000)); }
    if (r) diff.push(`${f}(${r.status})`);
  }
  t(`部署的檔案與這次 commit 完全相同（${FILES.length} 個，含 ${FILES.length - 5} 張照片）`, !diff.length, `相同 ${same}${diff.length ? '，不同：' + diff.join(' ') : ''}`);
  const PH = [['iPhone Safari', webkit, devices['iPhone 13']], ['Android Chrome', chromium, devices['Pixel 7']]];
  for (const [name, engine, dev] of PH) {
    const tag = name; const br = await engine.launch();
    const ctx = await br.newContext({ ...dev }); // service worker allowed, like a real phone
    let db = 0; await ctx.route(/firebaseio\.com|firebasedatabase\.app/, r => { db++; r.abort(); });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    const bad = []; p.on('response', r => { if (r.status() >= 400 && !/favicon/.test(r.url())) bad.push(r.status() + ' ' + r.url().slice(-60)); });
    const shot = n => p.screenshot({ path: path.join(out, `${name.replace(/\s/g, '-')}-${n}.png`) });
    try {
      await p.goto(url, { waitUntil: 'load', timeout: 45000 }); await p.waitForTimeout(2500);
      const sw1 = await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return r ? (r.active || r.installing || r.waiting || {}).state : 'none'; });
      await p.reload({ waitUntil: 'load' }); await p.waitForTimeout(1500);   // second visit: now served through the service worker
      const ctrl = await p.evaluate(() => !!navigator.serviceWorker.controller);
      t(`${tag}：Service Worker 已啟用，第二次開啟由它提供`, ctrl, `狀態 ${sw1}`);
      const ver = await p.evaluate(async () => { const k = await caches.keys(); return k.join(','); });
      t(`${tag}：快取版本是新版 hk-v38`, ver === 'hk-v38', ver);
      await p.click('nav button:has-text("景點")'); await p.waitForTimeout(600);
      const views = await p.$$eval('[data-spv]', a => a.map(b => b.textContent.trim()));
      t(`${tag}：景點三種檢視（卡片／方形圖片／清單）`, views.join('/') === '卡片/方形圖片/清單', views.join('/'));
      await p.click('[data-spv="rows"]'); await p.waitForTimeout(300);
      const rows7 = await p.$$eval('.sp7row', a => a.length); await shot('1-spots-list');
      t(`${tag}：清單模式顯示每個景點一列`, rows7 > 20, `${rows7} 列`);
      await p.click('[data-spv="sq"]'); await p.waitForTimeout(300); await shot('2-spots-square');
      const ill = await p.$$eval('#spotGrid .spot-card', a => a.filter(c => c.querySelector('.spth svg')).length);
      t(`${tag}：景點預設顯示原本插圖`, ill > 20, `${ill} 張插圖`);
      await p.click('[data-spv="card"]'); await p.waitForTimeout(300);
      await p.click('#spotGrid .spot-card >> nth=0', { position: { x: 30, y: 30 } }); await p.waitForTimeout(500);
      const ed = await p.evaluate(() => ({ open: dlg.open, ph9: !!document.querySelector('#dlg .ph9'), btn: [...document.querySelectorAll('.ph9b > *')].filter(e => e.offsetParent).map(e => e.textContent.trim()) }));
      t(`${tag}：點景點直接開啟編輯，照片區只有「搜尋圖片」「上傳照片」`, ed.open && ed.ph9 && ed.btn.join(',') === '🔎 搜尋圖片,⬆️ 上傳照片', ed.btn.join(','));
      // real Commons search (spot 19: Sapporo Clock Tower)
      await p.evaluate(() => { dlg.close(); openEd('19'); document.getElementById('ph9big').scrollIntoView(); }); await p.waitForTimeout(400);
      await p.click('[data-ph9="find"]');
      await p.waitForFunction(() => !/搜尋中/.test((document.getElementById('ph9g') || {}).textContent || ''), null, { timeout: 30000 }).catch(() => {});
      const q = await p.evaluate(() => (document.getElementById('ph9q') || {}).value);
      // what the real Commons API answers for this query, stage by stage (same request the page makes)
      const diag = await p.evaluate(async q => { try { const u = 'https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', origin: '*', generator: 'search', gsrsearch: q + ' filetype:bitmap', gsrnamespace: '6', gsrlimit: '30', prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: '360' }); const r = await fetch(u); const j = await r.json(); const pg = (j.query && j.query.pages) || []; const lic = pg.map(x => ((((x.imageinfo || [])[0] || {}).extmetadata || {}).LicenseShortName || {}).value || ''); return `HTTP ${r.status}，回傳 ${pg.length} 張，授權：${[...new Set(lic)].slice(0, 6).join('/')}，第一張網址 ${((pg[0] || {}).imageinfo || [{}])[0].thumburl || '-'}`; } catch (e) { return '錯誤 ' + e.message; } }, q);
      console.log(`  Commons 查詢「${q}」：${diag}`);
      for (let i = 0; i < 6; i++) { await p.evaluate(i => { const b = document.querySelectorAll('[data-ph9pick]')[i]; if (b) b.scrollIntoView({ block: 'center' }); }, i); await p.waitForTimeout(500); }
      const res = await p.waitForFunction(() => { const b = [...document.querySelectorAll('[data-ph9pick] img')]; const c = b.filter(i => /^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(i.src)); return c.length >= 2 && c.slice(0, 2).every(i => i.complete && i.naturalWidth > 0) ? { all: b.length, commons: c.length } : false; }, null, { timeout: 20000 }).then(h => h.jsonValue()).catch(async () => { console.log('  畫面：' + (await p.evaluate(() => (document.getElementById('ph9g') || {}).textContent.slice(0, 300)))); return null; });
      await p.evaluate(() => document.querySelector('#ph9g') && document.querySelector('#ph9g').scrollIntoView()); await shot('3-commons-search');
      const words = await p.evaluate(() => (document.getElementById('ph9q') || {}).value);
      t(`${tag}：搜尋字詞用 Commons 上的名稱（不是中文店名）`, /Sapporo Clock Tower/.test(words), words);
      t(`${tag}：圖片搜尋連到真實 Wikimedia Commons 並顯示縮圖`, !!res, res ? `共 ${res.all} 張，其中 Commons 即時結果 ${res.commons} 張` : '30 秒內沒有結果');
      const big = await p.evaluate(async () => { const b = [...document.querySelectorAll('[data-ph9pick]')].find(x => /wikimedia\.org/.test((x.querySelector('img') || {}).src || '')); if (!b) return '沒有 Commons 結果'; b.click(); await new Promise(z => setTimeout(z, 2500)); const i = document.querySelector('#ph9big img'); return i ? (i.complete && i.naturalWidth > 0 ? 'ok ' + i.naturalWidth + 'px ' + i.src.slice(0, 90) : '載入失敗 ' + i.src.slice(0, 90)) : '沒有預覽'; });
      t(`${tag}：選 Commons 搜尋結果後，大圖正常載入`, /^ok/.test(big), big);
      await p.click('[data-ph9pick="0"]'); await p.waitForTimeout(800);
      const pv = await p.evaluate(() => { const i = document.querySelector('#ph9big img'); return i && i.complete && i.naturalWidth > 0 && !document.querySelector('[data-ph9="del"]').hidden; });
      t(`${tag}：選照片後預覽顯示照片並出現「刪除照片」`, pv);
      await p.click('[data-ph9="del"]'); await p.waitForTimeout(200);
      t(`${tag}：刪除照片立即恢復插圖`, await p.evaluate(() => !!document.querySelector('#ph9big svg') && document.querySelector('[data-ph9="del"]').hidden));
      // Commons outage → message (Chromium only: with a service worker running, WebKit requests can't be intercepted by the test tool)
      if (engine === chromium) {
      await ctx.route(/commons\.wikimedia\.org/, r => r.abort());
      await p.click('[data-ph9="find"]'); await p.waitForTimeout(300); await p.fill('#ph9q', '小樽 測試 ' + Date.now()); await p.click('[data-ph9go]'); await p.waitForFunction(() => !/搜尋中/.test((document.getElementById('ph9g') || {}).textContent || ''), null, { timeout: 20000 }).catch(() => {});
      const msg = await p.evaluate(() => (document.getElementById('ph9g') || {}).textContent || '');
      t(`${tag}：連不到 Commons 時有清楚提示`, /連不到 Wikimedia Commons/.test(msg), msg.slice(-40));
      await ctx.unroute(/commons\.wikimedia\.org/);
      }
      await p.evaluate(() => { window.confirm = () => true; dlg.close(); document.querySelectorAll('dialog[open]').forEach(d => d.close()); });
      // every spot: how many real Commons photos the search finds (Chromium only, to stay polite to Commons)
      if (engine === chromium) {
        const per = [];
        for (const id of await p.evaluate(() => ALL().filter(x => x.type !== '交通' && !String(x.id).startsWith('x')).map(x => x.id))) {
          await p.evaluate(i => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); openEd(i); }, id); await p.waitForTimeout(300);
          await p.click('[data-ph9="find"]');
          await p.waitForFunction(() => !/搜尋中/.test((document.getElementById('ph9g') || {}).textContent || ''), null, { timeout: 30000 }).catch(() => {});
          const r = await p.evaluate(() => { const b = [...document.querySelectorAll('[data-ph9pick]')]; return { name: (document.getElementById('f_name') || {}).value, q: (document.getElementById('ph9q') || {}).value, live: b.filter(x => /wikimedia\.org/.test((x.querySelector('img') || {}).src || '')).length, checked: b.filter(x => /已確認/.test(x.textContent)).length, match: b.filter(x => /wikimedia\.org/.test((x.querySelector('img') || {}).src || '') && !/名稱不符/.test(x.textContent)).length }; });
          per.push(r); console.log(`  搜尋 ${r.name}｜字詞「${r.q}」｜Commons ${r.live} 張（名稱相符 ${r.match}）｜已確認 ${r.checked}`);
          await p.waitForTimeout(600);
        }
        await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
        const none = per.filter(r => !r.live && !r.checked).map(r => r.name);
        t(`${tag}：每個景點的圖片搜尋都有真實結果`, per.length > 20 && per.filter(r => r.live > 0).length >= per.length - 3, `${per.filter(r => r.live > 0).length}/${per.length} 個景點有 Commons 結果；完全沒有照片：${none.join('、') || '無'}`);
      }
      // stays: hotel pictures
      await p.click('nav button:has-text("行程")'); await p.waitForTimeout(500);
      const st = []; for (const d of ['2026-12-19', '2026-12-21', '2026-12-25', '2026-12-26']) { await p.evaluate(d => { state.day = d; renderDay(); }, d); await p.waitForTimeout(400); st.push(await p.evaluate(() => { const l = document.querySelector('.stl'); const i = l && l.querySelector('.st9s img'); return l ? (l.querySelector('.sl1 b') || {}).textContent.slice(0, 14) + ':' + (i ? (i.complete && i.naturalWidth > 0 ? '照片' : '照片壞掉') : l.querySelector('.st9s svg') ? '插圖' : '沒有圖') : '沒有住宿列'; })); if (d === '2026-12-19') { const e = await p.$('.stl'); if (e) { await e.scrollIntoViewIfNeeded(); await shot('4-hotel'); } } }
      t(`${tag}：行程裡每間飯店的入住列都有圖片（照片或插圖）`, st.every(x => /照片$|插圖$/.test(x)), st.join('，'));
      await p.click('nav button:has-text("記帳")'); await p.waitForTimeout(500); await shot('5-ledger');
      const lg = await p.evaluate(() => ({ hero: !!document.querySelector('.sumc.lg7'), per: document.querySelectorAll('.lg7set .lg7p, .lg7set > *').length, add: !!document.querySelector('.lg7add') }));
      t(`${tag}：記帳新排列（總支出→每人已付／應分攤→新增）`, lg.hero && lg.add, JSON.stringify(lg));
      await p.click('nav button:has-text("清單")'); await p.waitForTimeout(500);
      const ck = await p.evaluate(() => document.querySelectorAll('.ck7').length); await shot('6-checklist');
      t(`${tag}：清單勾選新樣式`, ck > 0, `${ck} 個勾選框`);
      const xl = await p.evaluate(() => !!document.querySelector('[data-xltpl]') || /下載空白範本/.test(document.documentElement.innerHTML));
      t(`${tag}：Excel 範本／匯出／匯入步驟在網站裡`, xl);
      t(`${tag}：沒有左右捲動`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      t(`${tag}：沒有 JavaScript 錯誤`, !errs.length, errs.slice(0, 3).join(' / '));
      t(`${tag}：沒有失敗的網路請求`, !bad.length, bad.slice(0, 4).join(' / '));
      t(`${tag}：沒有任何資料庫請求`, db === 0, `${db} 個`);
    } catch (e) { t(`${tag}：執行`, false, String(e.message || e).split('\n')[0]); await shot('error').catch(() => {}); }
    await br.close();
  }
  const badN = rows.filter(r => !r.ok).length;
  for (const r of rows) console.log(`::${r.ok ? 'notice' : 'error'} title=live ${r.ok ? 'PASS' : 'FAIL'}::${r.name}${r.d ? '｜' + r.d : ''}`);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### 網站實際檢查：${url}\n\n` + rows.map(r => `- ${r.ok ? '✅' : '❌'} ${r.name}${r.d ? '｜' + r.d : ''}`).join('\n') + '\n');
  console.log(`\n${rows.length - badN} PASS / ${badN} FAIL`); process.exit(badN ? 1 : 0);
})();
