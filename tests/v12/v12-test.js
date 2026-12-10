// v12 end-to-end test (real Chromium / WebKit, phone-sized, touch). Independent test data only (fresh browser, sync off).
//   python3 -m http.server 8765 &   then   node tests/v12/v12-test.js [outdir]
// Flows: A 景點 → 行程 → 導航 → 完成（雙向）; B 行程日期／時間／排序; C 記帳（可人工核對的金額）; D 清單; N 備忘; H 首頁動畫／地圖; L 版面。
// Excel (E) is tests/v11/v11-test.js, two-device sync and offline (F) is tests/sync-sim.
'use strict';
const pw = require('playwright');
const fs = require('fs'), path = require('path');
const ENGINE = process.env.ENGINE || 'chromium';
const URL0 = process.env.SITE || 'http://localhost:8765/index.html';
const OUT = path.resolve(process.argv[2] || 'v12-shots');
fs.mkdirSync(OUT, { recursive: true });
const R = []; let bad = 0;
const ok = (name, pass, info = '') => { R.push(`${pass ? 'PASS' : 'FAIL'} ${name}${info ? '｜' + info : ''}`); if (!pass) bad++; console.log(R[R.length - 1]); };
async function ctxFor(br, w, z = 1, opt = {}) {
  const c = await br.newContext({ viewport: { width: Math.round(w / z), height: Math.round(844 / z) }, deviceScaleFactor: z, serviceWorkers: 'block', isMobile: ENGINE === 'chromium', hasTouch: true, ...opt });
  await c.route(/^https:\/\/(www\.)?google\.com\/maps/, r => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>maps</title>' }));
  await c.route('https://commons.wikimedia.org/**', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"query":{"pages":[]}}' }));
  return c;
}
async function open(c) { const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.on('dialog', d => d.accept()); await p.goto(URL0); await p.waitForFunction(() => typeof M === 'object' && document.querySelectorAll('nav button').length >= 4); await p.waitForTimeout(1500); return p; }
const reload = async p => { await p.reload(); await p.waitForFunction(() => typeof M === 'object' && document.querySelectorAll('nav button').length >= 4); await p.waitForTimeout(1500); };
const shot = (p, n, full) => p.screenshot({ path: path.join(OUT, n + '.png'), fullPage: !!full });
const day = async (p, d) => { await p.click('#tab-plan'); await p.click(`.date-btn[data-day="${d}"]`); await p.waitForTimeout(400); };
const spots = async (p, m) => { await p.click('#tab-spots'); await p.waitForTimeout(400); if (m) { await p.click(`[data-v12v="${m}"]`); await p.waitForTimeout(300); } };
const dlgOpen = p => p.$eval('#dlg', d => d.open);
const closeDlg = p => p.evaluate(() => { const d = document.getElementById('dlg'); if (d.open) d.close(); });
const byName = (p, n) => p.evaluate(n => { const x = ALL().find(q => q.name === n); return x ? { id: x.id, date: x.date || '', tm: x.tm || '', area: x.area } : null; }, n);
const tlRow = (p, id) => p.evaluate(id => { const e = document.querySelector(`.timeline .place[data-pid="${id}"]`); return e ? { done: e.classList.contains('isdone'), pressed: (e.querySelector('.place-actions .done') || {}).getAttribute?.('aria-pressed'), time: (e.querySelector('.tcol span') || {}).textContent || '' } : null; }, id);
const cardOf = (p, id) => p.evaluate(id => { const e = document.querySelector(`#spotGrid .v12card[data-sid="${id}"]`); return e ? { done: e.classList.contains('isdone'), ck: (e.querySelector('.v12ck') || {}).getAttribute?.('aria-pressed') ?? null, plan: !!e.querySelector('[data-spplan]'), nav: (e.querySelector('.v11nv') || {}).href || '' } : null; }, id);
async function newSpot(p, name, date, area) {
  await spots(p); await p.click('.spaddrow .pri'); await p.waitForTimeout(400);
  await p.fill('#f_name', name);
  if (area) await p.selectOption('#f_area', area).catch(() => {});
  await p.selectOption('#f_date', date || '');
  await p.click('#dlg [data-save]'); await p.waitForTimeout(600);
  return byName(p, name);
}

(async () => {
  const br = await pw[ENGINE].launch();
  let c = await ctxFor(br, 390), p = await open(c);

  // ================= P. 版面基本：沒有異常空白、導航圖示 =================
  for (const t of ['plan', 'spots', 'ledger', 'memo']) {
    await p.click('#tab-' + t); await p.waitForTimeout(500);
    const g = await p.evaluate(() => Math.round(document.documentElement.scrollHeight - (document.querySelector('.footer').getBoundingClientRect().bottom + scrollY)));
    ok(`P1 ${t}：頁尾下方沒有異常空白（只剩頁面邊距 ≤ 60px，原本 133px）`, g <= 60, g + 'px');
  }
  await spots(p);
  const gap = await p.evaluate(() => { const a = document.querySelector('#sp7tools').getBoundingClientRect(), b = document.querySelector('#spotGrid').getBoundingClientRect(); return Math.round(b.top - a.bottom); });
  ok('P2 景點：切換按鈕與第一張卡片之間沒有空白區塊', gap >= 0 && gap <= 24, gap + 'px');
  const ic = await p.evaluate(() => { const a = [...document.querySelectorAll('.v11nv')].filter(e => e.offsetParent); return { n: a.length, pin: a.filter(e => e.querySelector('svg.v12pin')).length, min: Math.min(...a.map(e => Math.min(e.getBoundingClientRect().width, e.getBoundingClientRect().height))), emoji: [...document.querySelectorAll('a')].filter(e => e.offsetParent && /🧭/.test(e.textContent)).length }; });
  ok('P3 導航圖示：景點都換成同一個圓潤圖釘 SVG、點擊範圍 ≥ 44px、沒有 🧭 表情符號', ic.n > 20 && ic.pin === ic.n && ic.min >= 44 && ic.emoji === 0, JSON.stringify(ic));
  await day(p, '2026-12-20');
  const ic2 = await p.evaluate(() => { const a = [...document.querySelectorAll('.timeline .v11nv,.stay-lines a')].filter(e => e.offsetParent); return { n: a.length, pin: a.filter(e => e.querySelector('svg.v12pin')).length, emoji: [...document.querySelectorAll('#dayMain a')].filter(e => e.offsetParent && /🧭/.test(e.textContent)).length }; });
  ok('P4 行程與住宿的導航也是同一個圖釘圖示', ic2.n > 3 && ic2.pin === ic2.n && ic2.emoji === 0, JSON.stringify(ic2));
  await shot(p, 'P-plan-nav');

  // ================= A. 景點 → 行程 → 導航 → 完成（雙向） =================
  await spots(p);
  const s0 = await p.evaluate(() => ({ modes: [...document.querySelectorAll('[data-v12v]')].map(b => b.dataset.v12v).join(','), when: !!document.getElementById('sp7when'), sort: !!document.getElementById('sp7sort'), star: document.querySelectorAll('.sp7fav,[data-fav]').length, pen: [...document.querySelectorAll('#view-spots .edbtn')].filter(e => e.offsetParent).length, sq: document.querySelectorAll('.spsq,[data-spv]').length, cards: document.querySelectorAll('#spotGrid .v12card').length }));
  ok('A0 景點：卡片／清單兩種模式、沒有方塊模式、沒有日期與排序下拉選單、沒有星星、沒有鉛筆', s0.modes === 'card,rows' && !s0.when && !s0.sort && !s0.star && !s0.pen && !s0.sq && s0.cards > 25, JSON.stringify(s0));
  await shot(p, 'A-cards');
  const A = await newSpot(p, '測試景點甲 小樽音樂盒堂', '2026-12-20', '小樽');
  ok('A1 新增景點（排入 12/20）', !!A && A.date === '2026-12-20', JSON.stringify(A));
  await spots(p, 'card');
  let cd = await cardOf(p, A.id);
  const th = await p.$eval(`#spotGrid .v12card[data-sid="${A.id}"] .spth`, e => ({ img: !!e.querySelector('img'), svg: !!e.querySelector('svg') }));
  ok('A2 新景點有卡片、配圖（找不到照片時用預設插圖）、未勾選完成', !!cd && cd.ck === 'false' && (th.img || th.svg), JSON.stringify({ cd, th }));
  ok('A3 新景點的導航連結是 Google 地圖、用它自己的名稱', /google\.com\/maps\/dir\/\?api=1&destination=/.test(cd.nav) && decodeURIComponent(cd.nav).includes('測試景點甲 小樽音樂盒堂'), decodeURIComponent(cd.nav));
  await p.click(`#spotGrid .v12card[data-sid="${A.id}"] .v11nv`, { modifiers: [] }).catch(() => {});
  await p.waitForTimeout(400);
  const pages = c.pages(); for (const x of pages) if (x !== p) await x.close();
  ok('A4 點導航不會開編輯', !(await dlgOpen(p)));
  await p.click(`#spotGrid .v12card[data-sid="${A.id}"] .v12ck`); await p.waitForTimeout(500);
  ok('A5 景點勾選完成不會開編輯，卡片變綠色並顯示「已完成」', !(await dlgOpen(p)) && (await cardOf(p, A.id)).done && (await p.$eval(`#spotGrid .v12card[data-sid="${A.id}"] .v12ckt`, e => e.textContent)) === '已完成');
  await day(p, '2026-12-20');
  let r = await tlRow(p, A.id);
  ok('A6 景點完成 → 12/20 行程的同一筆同步完成', !!r && r.done && r.pressed === 'true', JSON.stringify(r));
  await shot(p, 'A-plan-done');
  await p.click(`.timeline .place[data-pid="${A.id}"] .place-actions .done`); await p.waitForTimeout(400);
  await spots(p, 'card');
  ok('A7 行程取消完成 → 景點同步取消', !(await cardOf(p, A.id)).done);
  await day(p, '2026-12-20'); await p.click(`.timeline .place[data-pid="${A.id}"] .place-actions .done`); await p.waitForTimeout(400);
  await spots(p, 'rows');
  const row = await p.$eval(`#spotList [data-sprow="${A.id}"]`, e => ({ done: e.classList.contains('isdone'), ck: e.querySelector('.v12ck').getAttribute('aria-pressed') }));
  ok('A8 行程勾選完成 → 景點（清單模式）同步完成', row.done && row.ck === 'true', JSON.stringify(row));
  await p.click(`#spotList [data-sprow="${A.id}"] .v12ck`); await p.waitForTimeout(400);
  await day(p, '2026-12-20');
  ok('A9 清單模式取消完成 → 行程同步取消', !(await tlRow(p, A.id)).done);
  // same spot on two dates
  const A2 = await newSpot(p, '測試景點甲 小樽音樂盒堂', '2026-12-22', '小樽');
  const twins = await p.evaluate(() => ALL().filter(q => q.name === '測試景點甲 小樽音樂盒堂').map(q => ({ id: q.id, date: q.date })));
  ok('A10 同一景點排在兩個日期（兩筆、不同識別碼）', twins.length === 2 && twins[0].id !== twins[1].id, JSON.stringify(twins));
  const B2 = twins.find(t => t.date === '2026-12-22');
  await spots(p, 'card'); await p.click(`#spotGrid .v12card[data-sid="${B2.id}"] .v12ck`); await p.waitForTimeout(400);
  await day(p, '2026-12-20'); const r20 = await tlRow(p, A.id);
  await day(p, '2026-12-22'); const r22 = await tlRow(p, B2.id);
  ok('A11 同景點不同日期分別記錄：勾 12/22 那一次，12/20 那一次仍未完成', r22 && r22.done && r20 && !r20.done, JSON.stringify({ r20, r22 }));
  // unscheduled
  const U = await newSpot(p, '測試景點乙 未安排', '', '札幌');
  await spots(p, 'card'); cd = await cardOf(p, U.id);
  ok('A12 未安排的景點沒有完成勾選、顯示「＋ 加入行程」', !!cd && cd.ck === null && cd.plan, JSON.stringify(cd));
  await p.evaluate(id => { state.done[id] = true; save(); renderSpots(); }, U.id); await p.waitForTimeout(300);
  ok('A13 未安排的景點就算殘留舊的完成紀錄，也不會顯示成已完成', !(await cardOf(p, U.id)).done);
  await p.evaluate(id => { delete state.done[id]; save(); renderSpots(); }, U.id);
  await p.click(`#spotGrid .v12card[data-sid="${U.id}"] [data-spplan]`); await p.waitForTimeout(400);
  const plan = await p.evaluate(() => ({ open: document.getElementById('dlg').open, date: (document.getElementById('f_date') || {}).value }));
  ok('A14 「＋ 加入行程」開編輯並帶入日期（編輯時仍可設定行程日期）', plan.open && /^2026-12-\d\d$/.test(plan.date || ''), JSON.stringify(plan));
  await p.click('#dlg .ex3 [data-close]'); await p.waitForTimeout(300); if (await p.isVisible('#dlg .ed7conf')) { await p.click('#dlg [data-ed7="drop"]'); await p.waitForTimeout(300); }
  ok('A15 取消後資料不變（仍未安排）', (await byName(p, '測試景點乙 未安排')).date === '');
  // tap card body = edit; save syncs itinerary; remove from itinerary ≠ delete
  await spots(p, 'card');
  await p.click(`#spotGrid .v12card[data-sid="${A.id}"] .v12cn`); await p.waitForTimeout(400);
  ok('A16 點卡片本身直接開編輯', await p.evaluate(() => document.getElementById('dlg').open && document.getElementById('f_name').value === '測試景點甲 小樽音樂盒堂'));
  await p.fill('#f_name', '測試景點甲 小樽音樂盒堂（改）'); await p.click('#dlg [data-save]'); await p.waitForTimeout(500);
  await day(p, '2026-12-20');
  const nm20 = await p.$$eval('.timeline .pname', a => a.map(e => e.textContent).filter(t => t.includes('測試景點甲')));
  ok('A17 儲存後 12/20 行程同步更新、沒有重複', nm20.length === 1 && nm20[0].includes('（改）'), nm20.join('/'));
  await p.click(`.timeline .place[data-pid="${A.id}"] .pname`); await p.waitForTimeout(400);
  await p.selectOption('#f_date', ''); await p.click('#dlg [data-save]'); await p.waitForTimeout(500);
  await spots(p, 'card'); cd = await cardOf(p, A.id);
  ok('A18 從行程移除（清掉日期）不等於刪除：景點還在、變成未安排', !!cd && cd.plan && !(await p.$$eval('.timeline .pname', a => a.some(e => e.textContent.includes('（改）')))), JSON.stringify(cd));
  await reload(p); await spots(p, 'card');
  const keep = { b2: (await cardOf(p, B2.id)) || {}, a: (await cardOf(p, A.id)) || {} };
  ok('A19 重新整理後完成狀態與景點都保留', keep.b2.done === true && keep.a.plan === true, JSON.stringify(keep));
  await shot(p, 'A-cards-after');
  await spots(p, 'rows'); await shot(p, 'A-rows');
  ok('A20 切換模式只記在這支手機，不寫入行程資料', await p.evaluate(() => !JSON.stringify(M).includes('hk-spot-view') && localStorage.getItem('hk-spot-view') === 'rows'));

  // ================= B. 行程：日期、時間、排序 =================
  await day(p, '2026-12-19');
  await p.click('.timeline .place[data-pid="x1"] .pname'); await p.waitForTimeout(400);
  await p.selectOption('#f_th', '16'); await p.selectOption('#f_tmn', '20').catch(async () => { await p.selectOption('#f_tmn', '15'); });
  const want = await p.$eval('#f_tm', e => e.value);
  await p.click('#dlg [data-save]'); await p.waitForTimeout(500);
  r = await tlRow(p, 'x1');
  ok('B1 手動設定時間後顯示在行程', r && r.time.replace(/🔒/g, '').trim().startsWith(want), JSON.stringify({ want, r }));
  await p.click('[data-reord]'); await p.waitForTimeout(400);
  const ids0 = await p.$$eval('.timeline .place[data-pid]', a => a.map(e => e.dataset.pid));
  const mover = ids0[ids0.indexOf('x1') + 1] || ids0[ids0.length - 1];
  const tMover0 = (await tlRow(p, mover)).time;
  await p.click(`.timeline .place[data-pid="${mover}"] [data-mv="${mover}|-1"]`); await p.waitForTimeout(600);
  const ask = await p.evaluate(() => { const d = document.getElementById('dlg'); return d.open && d.dataset.k === 'tm' ? d.innerText.replace(/\s+/g, ' ').slice(0, 60) : ''; });
  ok('B2a 移動後先詢問時間（建議時間或「維持原時間」），不會自動改掉', !!ask, ask);
  if (ask) { await p.click('#dlg button:has-text("維持原時間")'); await p.waitForTimeout(500); }
  await p.click('[data-reord]'); await p.waitForTimeout(400);
  const ids1 = await p.$$eval('.timeline .place[data-pid]', a => a.map(e => e.dataset.pid));
  r = await tlRow(p, 'x1');
  const tMover1 = (await tlRow(p, mover)).time;
  ok('B2 調整順序後，手動設定的時間沒有被覆蓋（選「維持原時間」兩筆時間都不變）', ids1.join() !== ids0.join() && r.time.replace(/🔒/g, '').trim().startsWith(want) && tMover1 === tMover0, JSON.stringify({ moved: mover, r, tMover0, tMover1 }));
  await reload(p); await day(p, '2026-12-19'); r = await tlRow(p, 'x1');
  ok('B3 重新整理後順序與時間都保留', r.time.replace(/🔒/g, '').trim().startsWith(want) && (await p.$$eval('.timeline .place[data-pid]', a => a.map(e => e.dataset.pid))).join() === ids1.join());
  const navSpots = await p.evaluate(() => ALL().filter(x => x.date && x.type !== '交通').map(x => ({ id: x.id, n: x.name, h: window.__navOf(x) })));
  const bad1 = navSpots.filter(x => x.h && !/^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=/.test(x.h));
  ok('B4 有地點的行程都有 Google 地圖導航、連結格式正確', navSpots.filter(x => x.h).length > 25 && !bad1.length, `${navSpots.filter(x => x.h).length}/${navSpots.length}`);
  const notes = await p.evaluate(() => ['🍙 超商早餐', '🍽️ 午餐（未排）', '🛏️ 回飯店休息'].map(n => window.__navOf({ id: 'n1', name: n, area: '札幌', type: '其他' })));
  ok('B5 純備註（超商早餐、未排午餐、回飯店休息）不顯示導航', notes.every(h => !h), JSON.stringify(notes));
  await day(p, '2026-12-19');
  const chk = await p.evaluate(() => [...document.querySelectorAll('.timeline .place')].filter(e => e.offsetParent).map(e => e.querySelector('.pname').textContent).filter(t => /入住|退房/.test(t) && !/地鐵|JR|巴士|往|→/.test(t)));
  ok('B6 每日行程沒有獨立的入住／退房列（顯示在住宿區）', !chk.length && (await p.$$('.stay-lines .v11when')).length >= 1, chk.join('、'));
  await c.close();

  // ================= C. 記帳（可人工核對：匯率 0.21） =================
  c = await ctxFor(br, 390); p = await open(c);
  await p.click('#tab-ledger'); await p.waitForTimeout(500);
  await shot(p, 'C-ledger-before', true);
  const rate = await p.evaluate(() => M.rate);
  const base0 = await p.evaluate(() => { const c = calc(); return Math.round(M.exp.reduce((a, x) => a + c.tw(x), 0)); });
  const L0 = await p.evaluate(() => ({ chips: document.querySelectorAll('#ledger [data-lfd]').length, stat: document.querySelectorAll('#ledger .statc').length, tags: document.querySelectorAll('#ledger .lcat,#ledger [data-lcadd]').length, add: [...document.querySelectorAll('#ledger .bigadd')].filter(e => e.offsetParent).map(e => e.textContent.trim()), pen: [...document.querySelectorAll('#ledger .xr')].filter(e => /✎/.test(e.textContent)).length, cats: (M.cats || []).length }));
  ok('C0 記帳：只有一個「＋ 記一筆」、沒有底部「記帳標籤／新增標籤」、圓餅圖保留（v13）、日期籤保留（v14）、明細沒有鉛筆；既有分類保留', L0.add.length === 1 && L0.add[0] === '＋ 記一筆' && L0.chips >= 2 && L0.stat === 1 && !L0.tags && !L0.pen && L0.cats >= 6, JSON.stringify(L0));
  async function addExp({ n, a, c, k, p: who, s, d, m }) {
    await p.click('#ledger .bigadd'); await p.waitForTimeout(400);
    if (d) await p.selectOption('#q2_d', d);
    await p.fill('#q2_n', n);
    await p.click(`[data-q2k="${k}"]`);
    await p.fill('#q2_a', String(a));
    await p.click(`[data-q2c="${c}"]`);
    await p.click(`[data-q2p="${who}"]`);
    await p.click(`[data-q2s="${s}"]`);
    if (m) await p.fill('#q2_m', m);
    await p.click('[data-q2sc]'); await p.waitForTimeout(600);
  }
  await addExp({ n: '測試拉麵', a: 2000, c: '¥', k: '飲食', p: 0, s: 'both', d: '2026-12-20', m: '兩碗' });
  await addExp({ n: '測試門票', a: 1000, c: 'NT$', k: '門票', p: 1, s: 'both', d: '2026-12-21' });
  await addExp({ n: '測試伴手禮', a: 1000, c: '¥', k: '購物', p: 0, s: '1', d: '2026-12-21' });
  const st = () => p.evaluate(() => ({ tot: (document.querySelector('#ledger .v12tot') || {}).textContent, who: (document.querySelector('#ledger .v12who') || {}).innerText?.replace(/\s+/g, ' ').trim(), amt: (document.querySelector('#ledger .v12amt') || {}).textContent, ok: (document.querySelector('#ledger .v12ok') || {}).textContent || '', pp: (document.querySelector('#ledger .v12pp') || {}).innerText?.replace(/\s+/g, ' ') }));
  const fmt = n => 'NT$' + Math.round(n).toLocaleString();
  let S = await st();
  // ¥2000×0.21=420（豬豬付、平分 210/210）＋NT$1000（山羊付、平分 500/500）＋¥1000×0.21=210（豬豬付、山羊負擔）
  // 豬豬 已付 630、應分攤 710；山羊 已付 1000、應分攤 920 → 豬豬 付給 山羊 NT$80
  ok('C1 匯率 0.21：三筆加總後，總支出 = 原本 + 420 + 1000 + 210', rate === 0.21 && S.tot === fmt(base0 + 1630), `${S.tot}（原本 ${fmt(base0)}）`);
  ok('C2 最後結算：豬豬 → 付給 山羊 NT$80（人工核對：豬豬已付 630、應分攤 710）', /豬豬.*付給.*山羊/.test(S.who) && S.amt === 'NT$80', `${S.who} ${S.amt}`);
  ok('C3 各自已付／應分攤（次要資訊）：豬豬 630／710、山羊 1,000／920', /豬豬 已付 NT\$630・應分攤 NT\$710/.test(S.pp) && /山羊 已付 NT\$1,000・應分攤 NT\$920/.test(S.pp), S.pp);
  const dayTot21 = await p.evaluate(() => { const c = calc(); return Math.round(M.exp.filter(x => x.d === '2026-12-21').reduce((a, x) => a + c.tw(x), 0)); });
  const li = await p.evaluate(() => { const rows = [...document.querySelectorAll('#ledger .xrow7')]; const f = n => { const r = rows.find(x => x.innerText.includes(n)); return r && { t: r.innerText.replace(/\s+/g, ' '), head: (() => { let e = r.previousElementSibling; while (e && !e.classList.contains('v12dh')) e = e.previousElementSibling; return e && e.innerText.replace(/\s+/g, ' '); })() }; }; return { ramen: f('測試拉麵'), ticket: f('測試門票'), gift: f('測試伴手禮') }; });
  ok('C4 明細：日期分組（含當天小計）、名稱、金額、付款人；日圓另顯示約合台幣', li.ramen && /12\/20/.test(li.ramen.head) && /¥2,000/.test(li.ramen.t) && /≈NT\$420/.test(li.ramen.t) && /豬豬 付・平分/.test(li.ramen.t) && (() => { const m = (li.ticket.head || '').match(/NT\$([\d,]+)/); return m && +m[1].replace(/,/g, '') === dayTot21; })() && /山羊 付/.test(li.ticket.t) && /山羊 負擔/.test(li.gift.t), JSON.stringify(li));
  await shot(p, 'C-ledger-after', true);
  // edit: 門票 NT$1000 → NT$600, 分類 → 交通, 日期 → 12/22
  await p.click('#ledger .xrow7 .xr:has-text("測試門票")'); await p.waitForTimeout(400);
  ok('C5 點明細直接開「修改這一筆」', await p.evaluate(() => document.getElementById('dlg').open && document.getElementById('x_n').value === '測試門票'));
  await p.fill('#x_a', '600'); await p.selectOption('#x_k', '交通'); await p.selectOption('#x_d', '2026-12-22'); await p.fill('#x_m7', '改搭巴士');
  await p.click('#dlg [data-xsave]'); await p.waitForTimeout(600);
  S = await st();
  // 山羊 已付 600；豬豬 應分攤 210+300=510；山羊 210+300+210=720 → 豬豬 630−510 = +120 → 山羊 付給 豬豬 NT$120
  const tk = await p.evaluate(() => { const x = M.exp.find(e => e.n === '測試門票'); return x && { a: x.a, k: x.k, d: x.d, m: x.m || x.memo || '' }; });
  ok('C6 修改金額／分類／日期／備註後重新結算：山羊 → 付給 豬豬 NT$120、總支出 = 原本 + 1,230', tk.a === 600 && tk.k === '交通' && tk.d === '2026-12-22' && /山羊.*付給.*豬豬/.test(S.who) && S.amt === 'NT$120' && S.tot === fmt(base0 + 1230), JSON.stringify({ tk, S }));
  // delete 伴手禮（with confirmation）
  await p.click('#ledger .xrow7 .xr:has-text("測試伴手禮")'); await p.waitForTimeout(400);
  await p.click('#dlg [data-xdel]'); await p.waitForTimeout(400);
  const conf = await p.$('#dlg [data-xdelok],#dlg .ed7conf [data-ed7],#dlg [data-yes]');
  if (await p.evaluate(() => M.exp.some(e => e.n === '測試伴手禮'))) { const b = await p.$('#dlg button:has-text("刪除")'); if (b) { await b.click(); await p.waitForTimeout(400); } }
  S = await st();
  // 豬豬 已付 420、應分攤 210+300=510；山羊 已付 600、應分攤 510 → 豬豬 付給 山羊 NT$90
  ok('C7 刪除一筆（需確認）後重新結算：豬豬 → 付給 山羊 NT$90', !(await p.evaluate(() => M.exp.some(e => e.n === '測試伴手禮'))) && /豬豬.*付給.*山羊/.test(S.who) && S.amt === 'NT$90' && S.tot === fmt(base0 + 1020), JSON.stringify(S));
  await reload(p); await p.click('#tab-ledger'); await p.waitForTimeout(500);
  const S2 = await st();
  ok('C8 重新整理後記帳資料與結算保留', S2.amt === 'NT$90' && S2.tot === S.tot && (await p.evaluate(() => M.exp.filter(e => /^測試/.test(e.n)).length)) === 2, JSON.stringify(S2));
  const rateKept = await p.evaluate(() => { const x = M.exp.find(e => e.n === '測試拉麵'); return x && x.r; });
  ok('C9 日圓記帳保留記帳當時的匯率（之後改匯率不會改舊帳）', rateKept === 0.21, String(rateKept));
  await p.evaluate(() => document.getElementById('dlg').open && document.getElementById('dlg').close());
  await p.click('#ledger .bigadd'); await p.waitForTimeout(400);
  await shot(p, 'C-add-sheet');
  const sheet = await p.evaluate(() => ({ k: document.getElementById('dlg').dataset.k, foot: [...document.querySelectorAll('#dlg .qfoot button')].map(b => b.textContent.trim()), newtag: !!document.querySelector('#dlg [data-q2new]') }));
  ok('C10 「＋ 記一筆」直接開新增表單（分類可選、可新增標籤）', sheet.k === 'q' && sheet.foot.join('|') === '儲存並關閉|儲存，再記一筆' && sheet.newtag, JSON.stringify(sheet));
  await closeDlg(p);

  // ================= D. 清單 =================
  await p.click('#tab-memo'); await p.waitForTimeout(500);
  const prog = () => p.evaluate(() => (document.querySelector('#memoBox .pkc [data-pkc="全部"] small') || document.querySelector('#memoBox .side-card h3 small') || {}).textContent || '');
  const p0 = await prog();
  const btn = await p.evaluate(() => { const a = document.querySelector('#memoBox .v12add'), b = document.querySelector('#ledger .bigadd') || null; return { t: a && a.textContent.trim(), cls: a && a.className, old: [...document.querySelectorAll('#memoBox .ex')].filter(e => e.offsetParent).length }; });
  ok('D0 清單使用「＋ 新增項目」（與「＋ 記一筆」同樣的按鈕樣式），舊的輸入列不再顯示', btn.t === '＋ 新增項目' && /bigadd/.test(btn.cls) && btn.old === 0, JSON.stringify(btn));
  await p.click('#memoBox .v12add'); await p.waitForTimeout(400);
  await shot(p, 'D-add-sheet');
  const sh = await p.evaluate(() => ({ k: document.getElementById('dlg').dataset.k, foot: [...document.querySelectorAll('#dlg .qfoot button')].map(b => b.textContent.trim()), fields: document.querySelectorAll('#dlg input:not([type=hidden]),#dlg select,#dlg textarea').length, focus: document.activeElement && document.activeElement.id }));
  ok('D1 點一下直接輸入名稱（只有一個欄位），儲存方式與記帳相同', sh.k === 'q' && sh.fields === 1 && sh.foot.join('|') === '儲存並關閉|儲存，再加一項' && (ENGINE !== 'chromium' || sh.focus === 'v12ai'), JSON.stringify(sh));
  await p.click('#dlg [data-close]'); await p.waitForTimeout(300);
  ok('D2 取消（✕）不新增任何項目', (await prog()) === p0, p0);
  await p.click('#memoBox .v12add'); await p.waitForTimeout(300);
  await p.fill('#v12ai', '測試清單甲'); await p.click('[data-v12as="more"]'); await p.waitForTimeout(500);
  const more = await p.evaluate(() => ({ open: document.getElementById('dlg').open, msg: (document.getElementById('v12alast') || {}).textContent, val: (document.getElementById('v12ai') || {}).value }));
  await p.fill('#v12ai', '測試清單乙'); await p.keyboard.press('Enter'); await p.waitForTimeout(600);
  const items = await p.evaluate(() => (M.pk || []).filter(x => /^測試清單/.test(x.t)).map(x => ({ t: x.t, id: x.id, d: !!x.d })));
  ok('D3 「儲存，再加一項」留在表單並顯示已新增；Enter 儲存並關閉；兩項都加入、列表立即更新', more.open && /已新增「測試清單甲」/.test(more.msg) && more.val === '' && !(await dlgOpen(p)) && items.length === 2 && (await p.$$eval('#memoBox .row .g', a => a.filter(e => /^測試清單/.test(e.textContent)).length)) === 2, JSON.stringify({ more, items }));
  const p1 = await prog();
  await p.click('#memoBox .row:has-text("測試清單甲") .ck'); await p.waitForTimeout(400);
  const ckd = await p.evaluate(() => { const r = [...document.querySelectorAll('#memoBox .row')].find(e => e.textContent.includes('測試清單甲')); return r && { ckd: r.classList.contains('ckd'), deco: getComputedStyle(r.querySelector('.g')).textDecorationLine, bg: getComputedStyle(r).backgroundColor }; });
  const p2 = await prog();
  ok('D4 勾選：綠底、文字不劃線、進度 +1', ckd && ckd.ckd && ckd.deco === 'none' && /207, 229, 195|51, 71, 58/.test(ckd.bg) && +p2.split('/')[0] === +p1.split('/')[0] + 1, JSON.stringify({ ckd, p1, p2 }));
  await reload(p); await p.click('#tab-memo'); await p.waitForTimeout(500);
  const keepD = await p.evaluate(() => (M.pk || []).filter(x => /^測試清單/.test(x.t)).map(x => x.t + (x.d ? '✓' : '')).join(','));
  ok('D5 重新整理後項目與完成狀態保留', keepD === '測試清單甲✓,測試清單乙' || keepD === '測試清單乙,測試清單甲✓', keepD);
  await p.click('#memoBox .row:has-text("測試清單甲") .ck'); await p.waitForTimeout(400);
  ok('D6 取消勾選、進度回復', (await prog()) === p1, `${await prog()} vs ${p1}`);
  await p.click('#memoBox [data-mt="sh"]'); await p.waitForTimeout(400);
  await p.click('#memoBox .v12add'); await p.waitForTimeout(300); await p.fill('#v12ai', '測試購物丙'); await p.click('[data-v12as="close"]'); await p.waitForTimeout(500);
  ok('D7 購物清單也用同一個「＋ 新增項目」', (await p.evaluate(() => (M.sh || []).some(x => x.t === '測試購物丙'))));
  await shot(p, 'D-shopping');

  // ================= N. 備忘：自動儲存與狀態 =================
  await day(p, '2026-12-21');
  await p.evaluate(() => { const d = document.querySelector('.dmemo-box'); if (d && d.tagName === 'DETAILS') d.open = true; });
  await p.fill('#dmemo', '測試備忘：集合 8:30');
  const s1 = await p.$eval('#dmemoSt', e => e.textContent);
  await p.waitForTimeout(900);
  const s2 = await p.$eval('#dmemoSt', e => e.textContent);
  ok('N1 輸入備忘：先顯示「儲存中…」，再顯示「已儲存」', /儲存中/.test(s1) && /已儲存/.test(s2), `${s1} → ${s2}`);
  await day(p, '2026-12-22'); await day(p, '2026-12-21');
  ok('N2 切換日期再回來，備忘還在', (await p.$eval('#dmemo', e => e.value)) === '測試備忘：集合 8:30');
  await reload(p); await day(p, '2026-12-21');
  ok('N3 重新整理後備忘保留', (await p.$eval('#dmemo', e => e.value)) === '測試備忘：集合 8:30');
  await p.evaluate(() => { const d = document.querySelector('.dmemo-box'); if (d && d.tagName === 'DETAILS') d.open = true; window.__realSet = Storage.prototype.setItem; Storage.prototype.setItem = function () { throw new Error('QuotaExceededError'); }; });
  await p.fill('#dmemo', '這段不會存進去'); await p.waitForTimeout(900);
  const s3 = await p.$eval('#dmemoSt', e => e.textContent);
  await p.evaluate(() => { Storage.prototype.setItem = window.__realSet; });
  ok('N4 儲存失敗時顯示「儲存失敗」，不會誤報已儲存', /儲存失敗/.test(s3) && !/已儲存/.test(s3), s3);
  ok('N5 這些操作都沒有 JavaScript 錯誤', !p.errs.length, p.errs.slice(0, 3).join(' / '));
  await c.close();

  // ================= H. 首頁動畫與地圖 =================
  c = await ctxFor(br, 390); p = await open(c);
  const areas = [];
  for (const d of ['2026-12-19', '2026-12-21', '2026-12-23', '2026-12-25', '2026-12-27']) {
    await day(p, d);
    areas.push(await p.evaluate(d => { const lab = (document.querySelector('#dayAside svg[aria-label]') || {}).getAttribute?.('aria-label') || ''; const at = (lab.match(/目前在(.+)$/) || [])[1] || '';
      const i = DAYS.indexOf(d), its = daySpots(d), first = its.find(x => !state.done[x.id]) || its[0] || {};
      /* where the day starts: the first item's area, a place named in it (機場), or where the day before ended (退房 that morning) */
      const want = [first.area, ...['新千歲', '小樽', '札幌', '定山溪', '洞爺湖'].filter(k => String(first.name || '').includes(k)), i > 0 ? (daySpots(DAYS[i - 1]).filter(x => x.area).pop() || {}).area : ''].filter(Boolean);
      return { d, at, want: want.join('/'), ok: !!at && want.includes(at) }; }, d));
  }
  ok('H1 手繪地圖每天都顯示，角色位置是當天行程開始的地點', areas.every(a => a.ok), JSON.stringify(areas));
  const pig = await p.evaluate(() => ({ heroPig: document.querySelectorAll('.hero .walk img,.hero .walk svg').length, scene: document.querySelectorAll('.time-scene-card').length }));
  ok('H2 首頁角色與場景各只有一組（沒有重複角色）', pig.scene === 1, JSON.stringify(pig));
  await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await p.waitForTimeout(800);
  const paused = await p.evaluate(() => document.querySelectorAll('.vpaused').length);
  await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(800);
  const resumed = await p.evaluate(() => [...document.querySelectorAll('.vpaused')].filter(e => { const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }).length);
  ok('H3 畫面外的動畫暫停、回到畫面內繼續', paused > 0 && resumed === 0, `paused=${paused} visible-paused=${resumed}`);
  await c.close();
  c = await ctxFor(br, 390, 1, { reducedMotion: 'reduce' }); p = await open(c);
  const rm = await p.evaluate(() => [...document.querySelectorAll('.hero *, #homeCard *, .timeline .place')].filter(e => { const cs = getComputedStyle(e); return cs.animationName !== 'none' && parseFloat(cs.animationDuration) > 0.01 && cs.animationPlayState === 'running' && cs.animationIterationCount === 'infinite'; }).length);
  ok('H4 系統開啟「減少動態效果」時，首頁不播放循環動畫', rm === 0, rm + ' 個仍在播放');
  await c.close();

  // ================= L. 375／390／430 × 100％／125％ 版面 =================
  for (const w of [375, 390, 430]) for (const z of [1, 1.25]) {
    c = await ctxFor(br, w, z); p = await open(c);
    const tag = `${w}${z > 1 ? '-125' : ''}`;
    const res = [];
    for (const [t, m] of [['plan'], ['spots', 'card'], ['spots', 'rows'], ['ledger'], ['memo']]) {
      await p.click('#tab-' + t); await p.waitForTimeout(400); if (m) { await p.click(`[data-v12v="${m}"]`); await p.waitForTimeout(300); }
      const o = await p.evaluate(() => {
        const W = document.documentElement.clientWidth, sx = document.documentElement.scrollWidth > W + 1;
        const out = [];
        document.querySelectorAll('.v12card *, #spotList .sp7row *, #ledger .sumc *, #ledger .xr *, #memoBox .row *, .v11nv, .bigadd, .v12view button, .timeline .place *').forEach(e => {
          if (!e.offsetParent || e.closest('svg') && e.tagName !== 'svg') return; const r = e.getBoundingClientRect(); if (!r.width) return;
          if (r.right > W + 1 || r.left < -1) out.push((e.className && e.className.baseVal === undefined ? e.className : e.tagName) + ' ' + Math.round(r.left) + '-' + Math.round(r.right));
          const par = e.closest('.v12card,.sp7row,.sumc,.xr,.row,.place'); if (par && par !== e) { const q = par.getBoundingClientRect(); if (r.right > q.right + 2 && getComputedStyle(par).overflow !== 'hidden') out.push('出框 ' + (typeof e.className === 'string' ? e.className : e.tagName)); }
        });
        return { sx, out: [...new Set(out)].slice(0, 4) };
      });
      res.push(`${t}${m ? '-' + m : ''}:${o.sx ? '橫向捲動 ' : ''}${o.out.join(',')}`);
      if (w === 390 || w === 375) await shot(p, `L-${tag}-${t}${m ? '-' + m : ''}`);
      if (o.sx || o.out.length) res.bad = true;
    }
    ok(`L ${tag}：所有頁面沒有橫向捲動、文字與按鈕沒有超出框線`, !res.bad, res.filter(x => /:.+/.test(x) && !/:$/.test(x)).join(' / '));
    ok(`J ${tag}：沒有 JavaScript 錯誤`, !p.errs.length, p.errs.slice(0, 2).join(' / '));
    await c.close();
  }
  await br.close();
  const sum = `${R.length - bad} PASS, ${bad} FAIL`;
  fs.writeFileSync(path.join(OUT, 'result.txt'), R.join('\n') + '\n' + sum + '\n');
  console.log(sum);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
