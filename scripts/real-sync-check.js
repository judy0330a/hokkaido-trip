// Real two-phone sync check against a deployed DEVELOPMENT site and its own Firebase database.
// Two separate browsers (own storage each) join a fresh throw-away room, then:
//  1. the database returns version tags (ETag) to the page, so safe conditional writes work
//  2. A adds an expense -> B sees it
//  3. A and B change different fields of the same expense at the same time -> both kept
//  4. A deletes it -> gone on B; A taps 復原 -> back on B
//  5. B goes offline, edits, comes back -> uploaded, A sees it
// The room is deleted at the end. Refuses to run on anything but a development site.
//   node scripts/real-sync-check.js https://hokkaido-trip-dev.web.app/
'use strict';
const { chromium } = require('playwright');
const url = process.argv[2];
const room = 'ci-sync-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const rows = []; const t = (name, ok, detail) => { rows.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? '｜' + detail : ''}`); };
const until = async (fn, ms = 15000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await fn(); if (v) return v; await new Promise(r => setTimeout(r, 300)); } return v; };
(async () => {
  const br = await chromium.launch();
  const open = async () => { const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', ignoreHTTPSErrors: !!process.env.ALLOW_LOCAL }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); await p.goto(url); await p.waitForFunction(() => typeof M === 'object' && window.__v2 && window.HK_ENV); return { ctx, p, errs }; };
  const join = async ph => {
    await ph.p.evaluate(r => { M.sy = { url: HK_ENV.dbUrl || location.origin, code: r, on: true }; sv(); startSync(); }, room);
    for (let i = 0; i < 60; i++) { if (await ph.p.$('#v2dlg[open] [data-v2a="ok"]')) await ph.p.click('#v2dlg[open] [data-v2a="ok"]'); if (await ph.p.evaluate(() => SY.on && __v2.es && __v2.es.readyState === 1)) return true; await ph.p.waitForTimeout(250); }
    return false;
  };
  let A, B, base;
  try {
    A = await open();
    const env = await A.p.evaluate(() => HK_ENV.name);
    if (env !== 'development' && !(env === 'local' && process.env.ALLOW_LOCAL)) { t('只在開發網站執行', false, '這個網址的環境是 ' + env + '，拒絕執行'); throw new Error('stop'); }
    t('A 開啟同步（新房間）', await join(A), room.replace(/-[^-]*$/, '-…'));
    base = await A.p.evaluate(() => __v2.base);
    const tag = await A.p.evaluate(b => fetch(b + '/v2/meta.json', { headers: { 'X-Firebase-ETag': 'true' }, cache: 'no-store' }).then(r => r.headers.get('etag')), base);
    t('資料庫回傳版本標記（ETag），條件寫入可用', !!tag, tag ? '有' : '頁面讀不到 ETag');
    B = await open();
    t('B 加入同一個房間', await join(B));
    const id = await A.p.evaluate(() => { const x = { id: '' + Date.now(), n: '實測拉麵', a: 1000, c: '¥', r: 0.21, k: '飲食', d: '2026-12-20', p: 0, s: 'both' }; M.exp.unshift(x); sv(); return x.id; });
    t('A 新增記帳 → B 收到', await until(() => B.p.evaluate(i => M.exp.some(x => x.id === i), id)));
    await Promise.all([
      A.p.evaluate(i => { const k = M.exp.findIndex(x => x.id === i); M.exp[k] = { ...M.exp[k], a: 1234 }; sv(); }, id),
      B.p.evaluate(i => { const k = M.exp.findIndex(x => x.id === i); M.exp[k] = { ...M.exp[k], n: '實測拉麵（大碗）' }; sv(); }, id),
    ]);
    const both = await until(async () => { const a = await A.p.evaluate(i => M.exp.find(x => x.id === i), id), b = await B.p.evaluate(i => M.exp.find(x => x.id === i), id); return a && b && a.a === 1234 && b.a === 1234 && a.n === '實測拉麵（大碗）' && b.n === a.n; });
    t('兩支同時改不同欄位 → 兩個修改都保留、兩邊一致', both);
    await A.p.evaluate(i => { M.exp = M.exp.filter(x => x.id !== i); sv(); }, id);
    t('A 刪除 → B 也消失', await until(() => B.p.evaluate(i => !M.exp.some(x => x.id === i), id)));
    await A.p.waitForSelector('#v2toast.on [data-v2t]', { timeout: 3000 }).catch(() => {});
    if (await A.p.$('#v2toast.on [data-v2t]')) await A.p.click('#v2toast [data-v2t]'); else await A.p.evaluate(() => __v2.undoFn());
    t('A 按「復原」→ B 也回來', await until(() => B.p.evaluate(i => M.exp.some(x => x.id === i && x.a === 1234), id)));
    await B.ctx.setOffline(true); await B.p.waitForTimeout(500);
    await B.p.evaluate(i => { const k = M.exp.findIndex(x => x.id === i); M.exp[k] = { ...M.exp[k], a: 1500 }; sv(); }, id);
    await B.p.waitForTimeout(800);
    const queued = await B.p.evaluate(() => __v2.ob.length);
    await B.ctx.setOffline(false); await B.p.evaluate(() => window.dispatchEvent(new Event('online')));
    t('B 離線修改 → 連線後上傳，A 收到', queued > 0 && await until(() => A.p.evaluate(i => (M.exp.find(x => x.id === i) || {}).a === 1500, id), 30000), `離線時待上傳 ${queued} 筆`);
    const errs = [...A.errs, ...B.errs]; t('過程中沒有程式錯誤', !errs.length, errs.slice(0, 3).join(' / '));
  } catch (e) { if (e.message !== 'stop') t('執行', false, String(e.message || e).split('\n')[0]); }
  finally {
    if (A && base) { const r = await A.p.evaluate(b => { try { __v2.es && __v2.es.close(); } catch (_) {} return fetch(b + '.json', { method: 'DELETE' }).then(r => r.status); }, base).catch(() => 0); console.log('清除測試房間：HTTP ' + r); }
    await br.close();
  }
  const bad = rows.filter(r => !r.ok).length;
  for (const r of rows) console.log(`::${r.ok ? 'notice' : 'error'} title=real-sync ${r.ok ? 'PASS' : 'FAIL'}::${r.name}${r.detail ? '｜' + r.detail : ''}`);
  if (process.env.GITHUB_STEP_SUMMARY) require('fs').appendFileSync(process.env.GITHUB_STEP_SUMMARY, '### 真實 Firebase 雙機同步（開發專案）\n\n' + rows.map(r => `- ${r.ok ? '✅' : '❌'} ${r.name}${r.detail ? '｜' + r.detail : ''}`).join('\n') + '\n');
  process.exit(bad || !rows.length ? 1 : 0);
})();
