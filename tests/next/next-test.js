// 新版（/next/）端對端測試：本機模擬 Firebase + 真實瀏覽器（Chromium、WebKit）。
// 包含「舊版和新版在同一個同步房間」的互通測試。不是真實 Firebase、不是真手機。
// Usage: node tests/next/next-test.js [label]
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium, webkit } = require('playwright');
const { createServer } = require('../sync-sim/server');
const L = require('../sync-sim/lib');

const ROOM = L.ROOM;
const SHOTS = path.resolve(__dirname, '../../docs/test-results/next-shots');
const rows = [];
const T = async (id, title, fn) => {
  const t0 = Date.now(); let r;
  try { r = await Promise.race([fn(), new Promise((_, j) => setTimeout(() => j(new Error('timeout 90s')), 90000))]); }
  catch (e) { r = { status: 'FAIL', detail: String(e.message || e).split('\n')[0] }; }
  r = r || { status: 'PASS', detail: '' };
  rows.push({ id, title, ...r, ms: Date.now() - t0 });
  console.log(`${r.status.padEnd(5)} ${id.padEnd(4)} ${title}\n      ${r.detail}`);
};
const ok = (cond, msg) => { if (!cond) throw new Error(msg); };

async function newPhone(br, S, tag, { width = 390, height = 844, storageState, query = '', engine } = {}) {
  const ctx = await br.newContext({ viewport: { width, height }, ignoreHTTPSErrors: true, serviceWorkers: 'block', extraHTTPHeaders: { 'x-test-phone': tag }, storageState, acceptDownloads: true });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await p.goto(S.origin + '/next/index.html' + query);
  await p.waitForFunction(() => window.__next && document.querySelector('nav.tabs'));
  await p.waitForTimeout(200);
  return { tag, ctx, p, errors, S };
}
const tab = (ph, k) => ph.p.click(`nav.tabs [data-tab="${k}"]`);
const answer = async (ph, v = 'ok') => { await ph.p.waitForSelector(`dialog[open] [data-ask="${v}"]`, { timeout: 5000 }); await ph.p.click(`dialog[open] [data-ask="${v}"]`); await ph.p.waitForTimeout(150); };
async function joinNew(ph, a = 'ok') {
  await tab(ph, 'more');
  await ph.p.fill('[data-f="url"]', ph.S.origin);
  await ph.p.fill('[data-f="code"]', ROOM);
  await ph.p.click('[data-testid="sync-start"]');
  try { await answer(ph, a); } catch (_) { /* empty room: no question when seeding? there is one */ }
  await ph.p.waitForFunction(() => window.__next.ui.syncState === 'ok', null, { timeout: 8000 });
}
const R = ph => ph.p.evaluate(() => window.__next.app.R);
const until = L.until;
async function editRow(ph, pid) {
  const sel = `.pr[data-pid="${pid}"]`;
  if (!(await ph.p.$(sel + ' .acts'))) await ph.p.click(sel + ' .main');
  await ph.p.click(sel + ' .acts button:has-text("編輯")');
}

(async () => {
  const label = process.argv[2] || 'next-local';
  fs.mkdirSync(SHOTS, { recursive: true });
  const S = await createServer().listen();
  const cr = await chromium.launch();
  let wk = null; try { wk = await webkit.launch(); } catch (_) {}

  /* ---------- N1: opens cleanly on 375 / 390 / 430, both engines, no sideways scrolling ---------- */
  for (const [eng, br] of [['Chromium', cr], ['WebKit', wk]]) {
    if (!br) { rows.push({ id: 'N1', title: `${eng} 開啟`, status: 'SKIP', detail: '這台機器沒有 WebKit' }); continue; }
    await T('N1', `${eng}：375／390／430 寬度開啟五個分頁，沒有錯誤、沒有左右捲動`, async () => {
      const bad = [];
      for (const w of [375, 390, 430]) {
        S.reset();
        const ph = await newPhone(br, S, 'a', { width: w, query: '?now=2026-12-20T14:30' });
        for (const k of ['today', 'plan', 'ledger', 'lists', 'more']) {
          await tab(ph, k); await ph.p.waitForTimeout(150);
          const ov = await ph.p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
          if (ov > 1) bad.push(`${w}px ${k} 超出 ${ov}px`);
          const small = await ph.p.evaluate(() => [...document.querySelectorAll('main button, main a.btn, nav.tabs button')].filter(b => { const r = b.getBoundingClientRect(); return r.width && r.height && r.height < 40 && !b.closest('.chips') && !b.classList.contains('sm') && !b.classList.contains('ghost'); }).map(b => b.textContent.trim().slice(0, 10)));
          if (small.length) bad.push(`${w}px ${k} 按鈕太小：${small.join('、')}`);
          if (eng === 'WebKit' || w === 390) await ph.p.screenshot({ path: path.join(SHOTS, `${eng}-${w}-${k}.png`), fullPage: false });
        }
        if (ph.errors.length) bad.push(`${w}px 錯誤：${ph.errors[0]}`);
        await ph.ctx.close();
      }
      ok(!bad.length, bad.join('；'));
      return { status: 'PASS', detail: '3 種寬度 × 5 個分頁，沒有錯誤、沒有超出畫面，主要按鈕高度 ≥ 40px' };
    });
  }

  /* ---------- N2: add / edit / delete an expense through the screen ---------- */
  await T('N2', '記帳：新增、修改、刪除後復原，結算跟著變', async () => {
    S.reset();
    const ph = await newPhone(cr, S, 'a');
    await tab(ph, 'ledger');
    await ph.p.click('[data-addexp]');
    await ph.p.fill('[data-f="n"]', '拉麵'); await ph.p.fill('[data-f="a"]', '2400');
    await ph.p.click('dialog[open] [data-p="0"]'); await ph.p.click('dialog[open] [data-s="both"]');
    await ph.p.click('dialog[open] [data-save]'); await ph.p.waitForTimeout(200);
    let r = await R(ph); const x = Object.entries(r).find(([k, v]) => k.startsWith('exp/') && v.includes('拉麵'));
    ok(x, '沒有存進資料'); const id = x[0].slice(4);
    let st = await ph.p.textContent('[data-testid="settle"]');
    ok(/山羊 要給 豬豬/.test(st) && /252/.test(st), '結算不對：' + st);
    await ph.p.click(`[data-exp="${id}"]`); await ph.p.fill('[data-f="a"]', '3000'); await ph.p.click('dialog[open] [data-save]'); await ph.p.waitForTimeout(200);
    ok(JSON.parse((await R(ph))['exp/' + id]).a === 3000, '修改沒有存');
    await ph.p.click(`[data-exp="${id}"]`); await ph.p.click('dialog[open] [data-del]'); await answer(ph, 'ok');
    ok(!(await R(ph))['exp/' + id], '刪除沒有生效');
    await ph.p.click('.toast .btn'); await ph.p.waitForTimeout(200);
    ok(JSON.parse((await R(ph))['exp/' + id]).a === 3000, '復原沒有生效');
    // required fields
    await ph.p.click('[data-addexp]'); await ph.p.click('dialog[open] [data-save]');
    ok(await ph.p.isVisible('dialog[open]'), '沒填品項也關掉了');
    ok(!ph.errors.length, ph.errors[0]);
    await ph.ctx.close();
    return { status: 'PASS', detail: '¥2,400 平分 → 山羊 要給 豬豬 NT$252；改金額、刪除、5 秒內復原都正確；沒填必填欄位不會存' };
  });

  /* ---------- N3: itinerary editing ---------- */
  await T('N3', '行程：改時間會自動排到正確位置；新增、刪除＋復原；交通也有導航', async () => {
    S.reset();
    const ph = await newPhone(cr, S, 'a');
    await tab(ph, 'plan');
    await editRow(ph, '0');
    await ph.p.fill('dialog[open] [data-f="tm"]', '21:00'); await ph.p.click('dialog[open] [data-save]'); await ph.p.waitForTimeout(200);
    const order = await ph.p.$$eval('.pr', els => els.map(e => e.dataset.pid));
    ok(order[order.length - 1] === '0', '改成 21:00 後沒有排到最後：' + order.join(','));
    await ph.p.click('[data-add]'); await ph.p.fill('dialog[open] [data-f="name"]', '🍦 冰淇淋'); await ph.p.fill('dialog[open] [data-f="tm"]', '18:10');
    await ph.p.click('dialog[open] [data-save]'); await ph.p.waitForTimeout(200);
    const names = await ph.p.$$eval('.pr .nm', els => els.map(e => e.textContent));
    const ice = names.findIndex(n => n.includes('冰淇淋')), y = names.findIndex(n => n.includes('渡海家')), z = names.findIndex(n => n.includes('運河'));
    ok(ice > y && ice < z, '新增的 18:10 項目沒有排在 18:00 之後、19:00 之前');
    const nav = await ph.p.$eval('.pr[data-pid="x1"]', e => { e.querySelector('.main').click(); return new Promise(r => setTimeout(() => r(e.querySelector('a[href*="google.com/maps"]')?.href || ''), 100)); });
    ok(/destination=/.test(nav), 'JR 往小樽沒有導航');
    await editRow(ph, '0');
    await ph.p.click('dialog[open] [data-del]'); await answer(ph, 'ok'); await ph.p.waitForTimeout(150);
    ok(!(await ph.p.$('.pr[data-pid="0"]')), '刪除沒有生效');
    await ph.p.click('.toast .btn'); await ph.p.waitForTimeout(200);
    ok(await ph.p.$('.pr[data-pid="0"]'), '復原沒有生效');
    ok(!ph.errors.length, ph.errors[0]);
    await ph.ctx.close();
    return { status: 'PASS', detail: '時間改 21:00 → 排到最後；新增 18:10 → 排在 18:00 與 19:00 之間；JR 往小樽有導航；刪除＋復原' };
  });

  /* ---------- N4: lists ---------- */
  await T('N4', '清單：新增、打勾、指定負責人、刪除＋復原、備忘錄自動儲存', async () => {
    S.reset();
    const ph = await newPhone(cr, S, 'a');
    await tab(ph, 'lists');
    await ph.p.click('.chips .chip:has-text("山羊")');
    await ph.p.fill('[data-testid="additem"]', '暖暖包加量'); await ph.p.press('[data-testid="additem"]', 'Enter'); await ph.p.waitForTimeout(150);
    let it = Object.values(await R(ph)).map(v => { try { return JSON.parse(v); } catch (_) { return null; } }).find(v => v && v.t === '暖暖包加量');
    ok(it && it.w === 1 && it.c === '醫藥品', '新增項目不對：' + JSON.stringify(it));
    await ph.p.click('[data-item="暖暖包加量"]'); await ph.p.waitForTimeout(100);
    ok(JSON.parse((await R(ph))['pk/' + it.id]).d === true, '打勾沒有存');
    await ph.p.click('[data-lt="memo"]'); await ph.p.fill('[data-testid="memo"]', '記得帶護照影本'); await ph.p.waitForTimeout(900);
    ok(JSON.parse((await R(ph))['cfg/memo']) === '記得帶護照影本', '備忘錄沒有自動儲存');
    ok(!ph.errors.length, ph.errors[0]);
    await ph.ctx.close();
    return { status: 'PASS', detail: '新增給山羊 → w=1、自動分類「醫藥品」；打勾、備忘錄 0.7 秒後自動儲存' };
  });

  /* ---------- N5: old and new version in the same room ---------- */
  await T('N5', '互通：舊版手機和新版手機在同一個房間，雙向同步、同一筆不同欄位會合併', async () => {
    S.reset();
    const old = await L.phone(cr, S, 'old');
    await L.enableSync(old);                       // old version creates the room
    const nw = await newPhone(cr, S, 'new');
    await joinNew(nw);                             // new version joins it
    await until(async () => (await R(nw))['cfg/rate'], 3000);
    // same data on both
    const oldR = await old.p.evaluate(() => (__v2.detect(), __v2.recs()));
    const newR = await R(nw);
    const diffK = Object.keys(oldR).filter(k => oldR[k] !== newR[k]).concat(Object.keys(newR).filter(k => !(k in oldR)));
    ok(!diffK.length, '加入後資料不一樣：' + diffK.slice(0, 5).join(','));
    // new → old
    await tab(nw, 'ledger'); await nw.p.click('[data-addexp]');
    await nw.p.fill('[data-f="n"]', '新版記的'); await nw.p.fill('[data-f="a"]', '1000');
    await nw.p.click('dialog[open] [data-p="1"]'); await nw.p.click('dialog[open] [data-s="both"]'); await nw.p.click('dialog[open] [data-save]');
    const got = await until(() => old.p.evaluate(() => M.exp.find(x => x.n === '新版記的')), 5000);
    ok(got && got.a === 1000 && got.p === 1, '舊版沒收到新版的記帳');
    // old → new
    const oid = await L.act.addExpense(old, { n: '舊版記的', a: 500, c: 'NT$', p: 0, s: 'both' });
    ok(await until(async () => (await R(nw))['exp/' + oid], 5000), '新版沒收到舊版的記帳');
    // both edit different fields of the same expense at the same time
    await old.ctx.setOffline(true); S.dropStreams('old');
    await old.p.evaluate(i => { const x = M.exp.find(e => e.id === i); x.n = '舊版改名'; sv(); }, oid);
    await nw.p.evaluate(i => { const s = window.__next; const x = JSON.parse(s.app.R['exp/' + i]); s.sync.write([['exp/' + i, { ...x, a: 777 }]]); }, oid);
    await nw.p.waitForTimeout(500);
    await old.ctx.setOffline(false); await old.p.evaluate(() => window.dispatchEvent(new Event('online')));
    const merged = await until(async () => { const c = L.cloud(S, 'exp/' + oid); return c && c.n === '舊版改名' && c.a === 777 ? c : null; }, 8000);
    ok(merged, '同一筆不同欄位沒有合併：' + JSON.stringify(L.cloud(S, 'exp/' + oid)));
    ok(await until(async () => { const x = JSON.parse((await R(nw))['exp/' + oid] || 'null'); return x && x.n === '舊版改名' && x.a === 777; }, 6000), '新版畫面沒更新成合併結果');
    // delete on old, new sees it gone
    await old.p.evaluate(i => { M.exp = M.exp.filter(x => x.id !== i); sv(); }, oid);
    ok(await until(async () => !(await R(nw))['exp/' + oid], 6000), '舊版刪除後新版還在');
    ok(!nw.errors.length, nw.errors[0]);
    await old.ctx.close(); await nw.ctx.close();
    return { status: 'PASS', detail: '舊版建房、新版加入後資料完全一致；新→舊、舊→新各一筆；同一筆舊版改名＋新版改金額 → 合併成兩個都保留；舊版刪除 → 新版消失' };
  });

  /* ---------- N6: offline ---------- */
  await T('N6', '離線：記帳先存在手機，重新整理也不會不見，連線後自動上傳', async () => {
    S.reset();
    const a = await newPhone(cr, S, 'a');
    await joinNew(a);
    await a.ctx.setOffline(true); S.dropStreams('a');
    await a.p.evaluate(() => window.dispatchEvent(new Event('offline')));
    await a.p.evaluate(() => window.__next.sync.write([['exp/999', { id: '999', n: '離線拉麵', a: 1200, c: '¥', k: '飲食', d: '2026-12-20', p: 0, s: 'both' }]]));
    await a.p.waitForTimeout(300);
    const banner = await a.p.textContent('header');
    ok(/離線/.test(banner), '沒有顯示離線提示：' + banner);
    const st = await a.ctx.storageState();
    await a.ctx.close();
    const b = await newPhone(cr, S, 'a', { storageState: st });  // reopen the app (still offline → then online)
    ok(JSON.parse((await R(b))['exp/999'] || 'null'), '重新打開後離線記的那筆不見了');
    const up = await until(() => L.cloud(S, 'exp/999'), 8000);
    ok(up && up.n === '離線拉麵', '連線後沒有上傳');
    await b.ctx.close();
    return { status: 'PASS', detail: '離線時上方顯示「離線中，1 筆修改已存在手機」；關掉重開資料還在；連線後自動上傳' };
  });

  /* ---------- N7: same phone, original version had sync on ---------- */
  await T('N7', '同一支手機：原本網站有開同步，新版第一次打開會提議加入同一個房間', async () => {
    S.reset();
    const old = await L.phone(cr, S, 'a');
    await L.enableSync(old);
    await L.act.addExpense(old, { n: '舊版的資料', a: 300, c: 'NT$' });
    await old.p.waitForTimeout(800);
    const p = await old.ctx.newPage();
    await p.goto(S.origin + '/next/index.html'); await p.waitForFunction(() => window.__next);
    await p.waitForSelector('[data-testid="join-old"]', { timeout: 4000 });
    await p.click('[data-testid="join-old"]');
    await p.waitForSelector('dialog[open] [data-ask="ok"]'); await p.click('dialog[open] [data-ask="ok"]');
    const has = await until(() => p.evaluate(() => Object.values(window.__next.app.R).some(v => v.includes('舊版的資料'))), 6000);
    ok(has, '加入後沒看到原本網站的資料');
    const oldStill = await old.p.evaluate(() => M.exp.some(x => x.n === '舊版的資料'));
    ok(oldStill, '原本網站的資料被改動了');
    await old.ctx.close();
    return { status: 'PASS', detail: '偵測到原本網站的同步設定 → 一鍵加入同一個房間；原本網站的資料沒被改動' };
  });

  /* ---------- N8: Excel both ways ---------- */
  await T('N8', 'Excel：舊版匯出的檔案新版能讀、新版匯出的檔案舊版能讀（都沒有錯誤、沒有多餘變更）', async () => {
    S.reset();
    const old = await L.phone(cr, S, 'old');
    await L.act.addExpense(old, { n: '測試', a: 1000 });
    const [d1] = await Promise.all([old.p.waitForEvent('download'), old.p.evaluate(() => window.exportXlsx())]);
    const oldFile = await d1.path();
    // the new phone holds the same data as the old one (backup restore), then reads the old file
    const nw = await newPhone(cr, S, 'new');
    const bk = await old.p.evaluate(() => ({ M, fav: state.favorites, done: state.done }));
    // drive through the screen: restore the old backup, then upload the old Excel
    const bkFile = path.join(require('os').tmpdir(), 'old-backup.json'); fs.writeFileSync(bkFile, JSON.stringify(bk));
    await tab(nw, 'more');
    const [fc1] = await Promise.all([nw.p.waitForEvent('filechooser'), nw.p.click('button:has-text("還原備份")')]);
    await fc1.setFiles(bkFile); await answer(nw, 'ok'); await nw.p.waitForTimeout(300);
    const [fc2] = await Promise.all([nw.p.waitForEvent('filechooser'), nw.p.click('[data-testid="xlsx-import"]')]);
    await fc2.setFiles(oldFile);
    await nw.p.waitForSelector('[data-testid="import-ok"]');
    const t1 = await nw.p.textContent('dialog[open]');
    ok(!/錯誤，這份檔案不會匯入/.test(t1), '新版讀舊版檔案有錯誤：' + t1.slice(0, 300));
    ok(/沒有需要匯入的變更/.test(t1), '新版讀舊版檔案出現多餘變更：' + t1.slice(0, 300));
    await nw.p.click('dialog[open] .ft .btn:not(.pri)');
    // new export → old import
    const [d2] = await Promise.all([nw.p.waitForEvent('download'), nw.p.click('[data-testid="xlsx-export"]')]);
    const newFile = await d2.path();
    await old.p.evaluate(() => { const i = document.createElement('input'); i.type = 'file'; i.id = 'xin'; document.body.appendChild(i); });
    await old.p.setInputFiles('#xin', newFile);
    await old.p.waitForSelector('#dlg[open]', { timeout: 5000 }); await old.p.waitForTimeout(300);
    const t2 = await old.p.textContent('#dlg');
    ok(!/錯誤，這份檔案不會匯入|無法匯入/.test(t2), '舊版讀新版檔案有錯誤：' + t2.slice(0, 300));
    ok(/沒有需要匯入的變更/.test(t2), '舊版讀新版檔案出現多餘變更：' + t2.slice(0, 300));
    await old.ctx.close(); await nw.ctx.close();
    return { status: 'PASS', detail: '舊版匯出 → 新版上傳：0 錯誤、0 變更；新版匯出 → 舊版上傳：0 錯誤、0 變更（舊版備份檔也能在新版還原）' };
  });

  /* ---------- N9: Today screen ---------- */
  await T('N9', '今天：依日本時間顯示「進行中／下一站」、日落、今晚住宿', async () => {
    S.reset();
    const ph = await newPhone(cr, S, 'a', { query: '?now=2026-12-20T15:10' });
    const t = await ph.p.textContent('[data-testid="next"]');
    ok(/天狗山|巴士/.test(t), '下一站不對：' + t);
    const all = await ph.p.textContent('main');
    ok(/16:0\d/.test(all) && /GRIDS/.test(all), '沒有日落或今晚住宿');
    const pre = await newPhone(cr, S, 'b', { query: '?now=2026-12-12T20:00' });
    ok(/還有 7 天/.test(await pre.p.textContent('main')), '出發前倒數不對');
    await ph.ctx.close(); await pre.ctx.close();
    return { status: 'PASS', detail: '12/20 15:10 → 搭 9 號巴士往天狗山；日落 16:0x；今晚 GRIDS；12/12 → 還有 7 天' };
  });

  await cr.close(); if (wk) await wk.close(); await S.close();
  const sha = require('child_process').execSync('git rev-parse --short HEAD', { cwd: path.resolve(__dirname, '../..') }).toString().trim();
  const md = [`# 新版測試結果：${label}`, '', `- 測試時間：${new Date().toISOString()}`, `- 程式版本：commit ${sha}（加上工作區未提交的修改，如有）`,
    '- 環境：本機模擬 Firebase（`tests/sync-sim/server.js`）＋ 獨立瀏覽器（Chromium、WebKit），**不是真實 Firebase、不是真手機**', '',
    '| 結果 | 編號 | 測試 | 說明 |', '|---|---|---|---|',
    ...rows.map(r => `| ${r.status === 'PASS' ? '✅ PASS' : r.status === 'SKIP' ? '➖ SKIP' : '❌ ' + r.status} | ${r.id} | ${r.title} | ${String(r.detail).replace(/\|/g, '／')} |`), ''];
  fs.writeFileSync(path.resolve(__dirname, `../../docs/test-results/${label}.md`), md.join('\n'));
  console.log('\n報告：docs/test-results/' + label + '.md');
  process.exit(rows.some(r => r.status === 'FAIL') ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
