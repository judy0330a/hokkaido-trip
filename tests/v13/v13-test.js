// v13 end-to-end test (real Chromium / WebKit, phone-sized, touch). Independent test data only (fresh browser, sync off).
//   python3 -m http.server 8765 &   then   node tests/v13/v13-test.js [outdir]
// T 勾選完成（不再整頁重畫、雙向一致、連續快速勾選）; P 記帳圓餅圖; G 標籤改名／刪除（在「＋ 新增標籤」裡）; L 版面。
'use strict';
const pw = require('playwright');
const fs = require('fs'), path = require('path');
const ENGINE = process.env.ENGINE || 'chromium';
const URL0 = process.env.SITE || 'http://localhost:8765/index.html';
const OUT = path.resolve(process.argv[2] || 'v13-shots');
fs.mkdirSync(OUT, { recursive: true });
let bad = 0;
const ok = (name, pass, info = '') => { if (!pass) bad++; console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${info ? '｜' + info : ''}`); };
async function ctxFor(br, w, z = 1) {
  const c = await br.newContext({ viewport: { width: Math.round(w / z), height: Math.round(844 / z) }, deviceScaleFactor: z, serviceWorkers: 'block', isMobile: ENGINE === 'chromium', hasTouch: true });
  await c.route(/^https:\/\/(www\.)?google\.com\/maps/, r => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>maps</title>' }));
  await c.route('https://commons.wikimedia.org/**', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"query":{"pages":[]}}' }));
  return c;
}
const ready = p => p.waitForFunction(() => typeof M === 'object' && document.querySelectorAll('nav button').length >= 4);
async function open(c) { const p = await c.newPage(); p.errs = []; p.navs = 0; p.on('pageerror', e => p.errs.push(e.message)); p.on('framenavigated', f => { if (f === p.mainFrame()) p.navs++; }); p.on('dialog', d => d.accept()); await p.goto(URL0); await ready(p); await p.waitForTimeout(1500); return p; }
const shot = (p, n, full) => p.screenshot({ path: path.join(OUT, n + '.png'), fullPage: !!full });
const spots = async (p, m) => { await p.click('#tab-spots'); await p.waitForTimeout(400); if (m) { await p.click(`[data-v12v="${m}"]`); await p.waitForTimeout(300); } };
const day = async (p, d) => { await p.click('#tab-plan'); await p.click(`.date-btn[data-day="${d}"]`); await p.waitForTimeout(400); };
const tl = (p, id) => p.evaluate(id => { const e = document.querySelector(`.timeline .place[data-pid="${id}"]`); return e ? { done: e.classList.contains('isdone'), pressed: (e.querySelector('[data-done]') || {}).getAttribute?.('aria-pressed') } : null; }, id);
const card = (p, id) => p.evaluate(id => { const e = document.querySelector(`#spotGrid .v12card[data-sid="${id}"],#spotList .sp7row[data-sprow="${id}"]`); if (!e) return null; const b = e.querySelector('[data-done]'); return { done: e.classList.contains('isdone'), ck: b && b.getAttribute('aria-pressed'), label: (e.querySelector('.v12ckt') || {}).textContent || '', aria: b && b.getAttribute('aria-label') }; }, id);

(async () => {
  const br = await pw[ENGINE].launch();
  const c = await ctxFor(br, 390), p = await open(c);

  // ================= T. 勾選完成 =================
  await spots(p, 'card');
  const S = await p.evaluate(() => { const e = [...document.querySelectorAll('#spotGrid .v12card')].find(x => x.querySelector('[data-done]') && !x.classList.contains('isdone')); return { id: e.dataset.sid, date: ALL().find(q => q.id === e.dataset.sid).date }; });
  // count how much of the page is rebuilt by one tick
  const cost = await p.evaluate(async id => {
    let add = 0, img = 0, grid = 0; const g = document.getElementById('spotGrid'), first = g.firstElementChild;
    const mo = new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) { if (n.nodeType !== 1) continue; add += 1 + n.getElementsByTagName('*').length; img += n.getElementsByTagName('img').length + (n.tagName === 'IMG' ? 1 : 0); if (g.contains(m.target)) grid++; } });
    mo.observe(document.body, { childList: true, subtree: true });
    document.querySelector(`#spotGrid .v12card[data-sid="${id}"] [data-done]`).click();
    await new Promise(r => setTimeout(r, 200)); const now = add, nowImg = img; await new Promise(r => setTimeout(r, 900)); mo.disconnect();
    return { now, nowImg, grid, later: add, same: g.firstElementChild === first };
  }, S.id);
  ok('T1 景點頁勾選：不再整頁重畫（卡片、圖片都不重建），只更新那一張卡片', cost.now === 0 && cost.nowImg === 0 && cost.grid === 0 && cost.same, JSON.stringify(cost));
  ok('T2 看不到的行程頁晚一點才在背景更新一次（不含景點圖片，原本每勾一次重建約 2,800 個元素、77 張圖）', cost.later < 700, JSON.stringify(cost));
  const c1 = await card(p, S.id);
  ok('T3 卡片立刻變成「已完成」（綠色、勾選框、文字、讀屏標籤）', c1.done && c1.ck === 'true' && c1.label === '已完成' && /^取消完成：/.test(c1.aria), JSON.stringify(c1));
  ok('T4 勾選沒有開啟編輯', !(await p.$eval('#dlg', d => d.open)));
  ok('T5 完成存進同一份紀錄並已儲存', await p.evaluate(id => !!state.done[id] && JSON.stringify(localStorage).includes(id), S.id));
  await day(p, S.date);
  const t1 = await tl(p, S.id);
  ok('T6 切到行程：同一筆已同步完成', !!t1 && t1.done && t1.pressed === 'true', JSON.stringify(t1));
  await p.click(`.timeline .place[data-pid="${S.id}"] [data-done]`); await p.waitForTimeout(300);
  ok('T7 行程取消完成', !(await tl(p, S.id)).done);
  await spots(p);
  ok('T8 回到景點：卡片同步取消', !(await card(p, S.id)).done, JSON.stringify(await card(p, S.id)));
  // switch to plan right after a tick (before the background update): must already be right
  await p.click(`#spotGrid .v12card[data-sid="${S.id}"] [data-done]`); await p.click('#tab-plan'); await p.waitForTimeout(150);
  await p.click(`.date-btn[data-day="${S.date}"]`); await p.waitForTimeout(200);
  ok('T9 勾完馬上切到行程，也已經是完成', (await tl(p, S.id)).done);
  await spots(p, 'rows');
  await p.click(`#spotList .sp7row[data-sprow="${S.id}"] [data-done]`); await p.waitForTimeout(200);
  const r1 = await card(p, S.id);
  ok('T10 清單模式勾選：同樣只更新那一列', !r1.done && r1.ck === 'false' && !(await p.$eval('#dlg', d => d.open)), JSON.stringify(r1));
  // rapid taps, both modes, with real touch
  const before = p.errs.length, navs = p.navs;
  for (let i = 0; i < 21; i++) { await p.tap(`#spotList .sp7row[data-sprow="${S.id}"] [data-done]`); }
  await spots(p, 'card');
  for (let i = 0; i < 20; i++) { await p.tap(`#spotGrid .v12card[data-sid="${S.id}"] [data-done]`); }
  await p.waitForTimeout(1000);
  const fin = await p.evaluate(id => !!state.done[id], S.id);
  ok('T11 連續快速點 41 次：沒有錯誤、頁面沒有重新載入、狀態正確（奇數次 = 完成）', p.errs.length === before && p.navs === navs && fin && (await card(p, S.id)).done, JSON.stringify({ errs: p.errs.slice(before), navs: p.navs - navs, fin }));
  await day(p, S.date);
  ok('T12 行程也一致', (await tl(p, S.id)).done);
  await p.reload(); await ready(p); await p.waitForTimeout(1200);
  await spots(p);
  ok('T13 重新整理後保留', (await card(p, S.id)).done);
  // real finger taps at the button's position (no automatic scrolling by the test tool), then see if the page moved
  const fingerTap = async sel => {
    const r = await p.evaluate(sel => { const e = document.querySelector(sel); const b = e.getBoundingClientRect(); window.scrollTo({ top: scrollY + b.top - innerHeight / 2, behavior: 'instant' }); const c = e.getBoundingClientRect(); return { x: c.left + c.width / 2, y: c.top + c.height / 2, y0: scrollY }; }, sel);
    await p.waitForTimeout(400); const y0 = await p.evaluate(() => scrollY);
    await p.touchscreen.tap(r.x, r.y); await p.waitForTimeout(300); const y1 = await p.evaluate(() => scrollY);
    await p.waitForTimeout(900); const y2 = await p.evaluate(() => scrollY);
    return { y0, y1, y2 };
  };
  await day(p, S.date);
  const w14 = await fingerTap(`.timeline .place[data-pid="${S.id}"] [data-done]`);
  ok('T14 行程頁用手指點勾選，畫面位置不跳動', Math.abs(w14.y1 - w14.y0) < 4 && Math.abs(w14.y2 - w14.y0) < 4 && !(await tl(p, S.id)).done, JSON.stringify(w14));
  await spots(p, 'card');
  const mid = await p.evaluate(() => { const a = [...document.querySelectorAll('#spotGrid [data-done]')]; return a[Math.floor(a.length / 2)].dataset.done; });
  const w15 = await fingerTap(`#spotGrid [data-done="${mid}"]`);
  ok('T15 景點頁捲到中間、用手指點勾選，畫面位置不跳動（含背景更新之後）', Math.abs(w15.y1 - w15.y0) < 4 && Math.abs(w15.y2 - w15.y0) < 4 && (await card(p, mid)).done, JSON.stringify(w15));
  await spots(p, 'rows');
  const w16 = await fingerTap(`#spotList [data-done="${mid}"]`);
  ok('T16 清單模式用手指點勾選，畫面位置不跳動', Math.abs(w16.y1 - w16.y0) < 4 && Math.abs(w16.y2 - w16.y0) < 4 && !(await card(p, mid)).done, JSON.stringify(w16));

  // ================= P. 圓餅圖 =================
  await p.click('#tab-ledger'); await p.waitForTimeout(500);
  const P = await p.evaluate(() => { const d = document.querySelector('#ledger details.statc'); return d ? { open: d.open, svg: !!d.querySelector('svg.piesvg'), legend: d.querySelectorAll('.plgi').length, lcat: document.querySelectorAll('#ledger .lcat,#ledger [data-lcadd]').length, chips: document.querySelectorAll('#ledger .dchips').length } : null; });
  ok('P1 記帳：「分類統計」圓餅圖回來了（預設打開，在明細下方）；底部「記帳標籤」不顯示、日期籤保留（v14）', !!P && P.open && P.svg && P.legend >= 1 && !P.lcat && P.chips === 1, JSON.stringify(P));
  await p.click('#ledger .bigadd'); await p.waitForTimeout(400);
  await p.fill('#q2_n', '測試甜點'); await p.click('[data-q2k="飲食"]'); await p.fill('#q2_a', '1000'); await p.click('[data-q2c="NT$"]'); await p.click('[data-q2p="0"]'); await p.click('[data-q2s="both"]');
  await p.click('[data-q2sc]'); await p.waitForTimeout(600);
  const P2 = await p.evaluate(() => [...document.querySelectorAll('#ledger .statc .plgi')].map(e => e.innerText.replace(/\s+/g, ' ').trim()));
  ok('P2 新增一筆飲食 NT$1,000 → 圓餅圖出現「飲食 NT$1,000」', P2.some(t => /飲食/.test(t) && /NT\$1,000/.test(t)), JSON.stringify(P2));
  await p.click('#ledger .statc [data-lfk="飲食"]'); await p.waitForTimeout(400);
  const P3 = await p.evaluate(() => ({ rows: [...document.querySelectorAll('#ledger .xrow7')].map(r => r.innerText).filter(Boolean).length, k: LF.k }));
  ok('P3 點圓餅圖的分類 → 明細只顯示該分類', P3.k === '飲食' && P3.rows === 1, JSON.stringify(P3));
  await p.click('#ledger .statc [data-lfk="全部"]').catch(() => {}); await p.waitForTimeout(300);
  await shot(p, 'P-pie', true);

  // ================= G. 標籤改名／刪除 =================
  const tot0 = await p.evaluate(() => document.querySelector('#ledger .v12tot').textContent + '|' + (document.querySelector('#ledger .v12amt') || {}).textContent);
  await p.click('#ledger .bigadd'); await p.waitForTimeout(400);
  ok('G1 「＋ 記一筆」打開時，不會先出現標籤管理（不多佔空間）', (await p.$$('#dlg .v13cats')).length === 0);
  await p.click('[data-q2new]'); await p.waitForTimeout(300);
  const g2 = await p.evaluate(() => ({ rows: document.querySelectorAll('#dlg .v13cats .cat-row').length, add: !!document.querySelector('#dlg .newtag [data-ntn]'), cats: M.cats.length }));
  ok('G2 按「＋ 新增標籤」：新增欄位下方列出已有標籤，可改名、刪除', g2.add && g2.rows === g2.cats, JSON.stringify(g2));
  await shot(p, 'G-tags');
  await p.fill('[data-v13n="0"]', '美食'); await p.press('[data-v13n="0"]', 'Enter'); await p.waitForTimeout(300);
  const g3 = await p.evaluate(() => ({ cats: M.cats.map(c => c.n), moved: M.exp.filter(x => x.n === '測試甜點').map(x => x.k), chip: !!document.querySelector('#q2_kk [data-q2k="美食"]'), old: !!document.querySelector('#q2_kk [data-q2k="飲食"]'), saved: (() => { for (const k of Object.keys(localStorage)) { try { const o = JSON.parse(localStorage.getItem(k)); if (o && Array.isArray(o.cats)) return o.cats.map(c => c.n); } catch (_) {} } return []; })() }));
  ok('G3 改名「飲食」→「美食」：已記的帳一起更新、表單分類按鈕同步、已儲存', g3.cats[0] === '美食' && g3.moved[0] === '美食' && g3.chip && !g3.old && g3.saved[0] === '美食', JSON.stringify(g3));
  await p.fill('[data-v13n="1"]', '美食'); await p.press('[data-v13n="1"]', 'Enter'); await p.waitForTimeout(300);
  ok('G4 改成已存在的名稱會被擋下', await p.evaluate(() => M.cats[1].n === '購物' && document.querySelector('[data-v13n="1"]').value === '購物'));
  await p.fill('[data-v13e="2"]', '🎫'); await p.press('[data-v13e="2"]', 'Enter'); await p.waitForTimeout(300);
  ok('G5 改圖示', await p.evaluate(() => M.cats[2].e === '🎫' && /🎫/.test(document.querySelector('#q2_kk [data-q2k="門票"]').textContent)));
  await p.click('[data-q2k="美食"]');
  await p.click('[data-v13d="0"]'); await p.waitForTimeout(200);
  const g6 = await p.evaluate(() => ({ n: M.cats.length, txt: document.querySelector('[data-v13d="0"]').textContent }));
  ok('G6 刪除要確認：按第一次只變成「確定刪除」，還沒刪', g6.n === 6 && g6.txt === '確定刪除', JSON.stringify(g6));
  await p.click('[data-v13d="0"]'); await p.waitForTimeout(300);
  const g7 = await p.evaluate(() => ({ cats: M.cats.map(c => c.n), moved: M.exp.filter(x => x.n === '測試甜點').map(x => x.k), chip: !!document.querySelector('#q2_kk [data-q2k="美食"]'), sel: Q2.k, hid: document.getElementById('q2_k').value }));
  ok('G7 再按一次才刪除：用到它的帳移到「其他」（沒有消失），表單選取改成「其他」', !g7.cats.includes('美食') && g7.moved[0] === '其他' && !g7.chip && g7.sel === '其他' && g7.hid === '其他', JSON.stringify(g7));
  await p.click('#dlg [data-ntno]'); await p.waitForTimeout(200);
  ok('G8 取消新增標籤：標籤管理一起收起', (await p.$$('#dlg .v13cats')).length === 0);
  await p.click('#dlg [data-close]').catch(() => p.evaluate(() => document.getElementById('dlg').close())); await p.waitForTimeout(300);
  const tot1 = await p.evaluate(() => document.querySelector('#ledger .v12tot').textContent + '|' + (document.querySelector('#ledger .v12amt') || {}).textContent);
  ok('G9 改名、刪除標籤不影響金額與結算', tot0 === tot1, tot0 + ' → ' + tot1);
  // edit an existing expense: the select's 「＋ 新增標籤…」 shows the same list
  await p.evaluate(() => { const b = [...document.querySelectorAll('#ledger [data-xe]')].find(e => /測試甜點/.test(e.textContent)); b.click(); }); await p.waitForTimeout(400);
  await p.selectOption('#x_k', '__new__'); await p.waitForTimeout(300);
  ok('G10 修改帳目時，分類的「＋ 新增標籤…」也有同一份標籤管理', (await p.$$eval('#dlg .v13cats .cat-row', e => e.length)) === (await p.evaluate(() => M.cats.length)));
  await p.fill('[data-v13n="3"]', '旅館'); await p.press('[data-v13n="3"]', 'Enter'); await p.waitForTimeout(300);
  ok('G11 修改帳目表單裡改名：下拉選單同步', await p.evaluate(() => !![...document.getElementById('x_k').options].find(o => o.value === '旅館') && M.exp.some(x => x.k === '旅館') && !M.exp.some(x => x.k === '住宿')));
  await p.evaluate(() => document.getElementById('dlg').close());
  await p.reload(); await ready(p); await p.waitForTimeout(1200);
  ok('G12 重新整理後標籤變更保留', await p.evaluate(() => M.cats.map(c => c.n).join(',') === '購物,門票,交通,旅館,其他' && M.cats[1].e === '🎫'), await p.evaluate(() => M.cats.map(c => c.n).join(',')));
  ok('G13 全程沒有 JavaScript 錯誤', p.errs.length === 0, p.errs.join(' | '));
  await c.close();

  // ================= L. 版面 =================
  for (const [w, z] of [[375, 1], [390, 1], [430, 1], [375, 1.25], [390, 1.25], [430, 1.25]]) {
    const c2 = await ctxFor(br, w, z), q = await open(c2);
    await q.evaluate(() => { const t = Date.now(); M.exp.push({ id: String(t), n: '拉麵', a: 2000, c: '¥', k: '飲食', d: '2026-12-20', p: 0, r: 0.21 }); sv(); });
    await q.click('#tab-ledger'); await q.waitForTimeout(500);
    const a = await q.evaluate(() => ({ h: document.documentElement.scrollWidth > innerWidth + 1, pie: !!document.querySelector('#ledger .statc svg') }));
    await q.click('#ledger .bigadd'); await q.waitForTimeout(300); await q.click('[data-q2new]'); await q.waitForTimeout(300);
    const b = await q.evaluate(() => { const d = document.getElementById('dlg'), r = d.getBoundingClientRect(); const over = [...d.querySelectorAll('.v13cats .cat-row > *')].filter(e => { const x = e.getBoundingClientRect(); return x.right > r.right + 1 || x.left < r.left - 1; }).length; const small = [...d.querySelectorAll('.v13cats input,.v13cats button')].filter(e => e.getBoundingClientRect().height < 43).length; return { over, small, dh: d.scrollWidth > d.clientWidth + 1 }; });
    ok(`L ${w}px ${z * 100}%：記帳與標籤管理沒有橫向捲動、沒有超出框線、按鈕 ≥ 44px`, !a.h && a.pie && !b.over && !b.small && !b.dh && q.errs.length === 0, JSON.stringify({ a, b, e: q.errs }));
    if (w === 390 && z === 1.25) await shot(q, 'L-tags-390-125');
    await c2.close();
  }
  await br.close();
  console.log(bad ? `\n${bad} FAILED` : '\nALL PASS'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
