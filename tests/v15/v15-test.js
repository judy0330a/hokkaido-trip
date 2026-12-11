// v15 end-to-end test (real Chromium / WebKit, phone-sized, touch). Independent test data only (fresh browser, sync off).
//   python3 -m http.server 8765 &   then   node tests/v15/v15-test.js [outdir]
// U 取消勾選不再跳「復原」; D 行程刪除確認與復原; T 提示會完全收起; L 版面。
'use strict';
const pw = require('playwright');
const fs = require('fs'), path = require('path');
const ENGINE = process.env.ENGINE || 'chromium';
const URL0 = process.env.SITE || 'http://localhost:8765/index.html';
const OUT = path.resolve(process.argv[2] || 'v15-shots');
fs.mkdirSync(OUT, { recursive: true });
let bad = 0;
const ok = (name, pass, info = '') => { if (!pass) bad++; console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${info ? '｜' + info : ''}`); };
const ready = p => p.waitForFunction(() => typeof M === 'object' && document.querySelectorAll('nav button').length >= 4 && window.__v2);
async function ctxFor(br, w, z = 1) {
  const c = await br.newContext({ viewport: { width: Math.round(w / z), height: Math.round(844 / z) }, deviceScaleFactor: z, serviceWorkers: 'block', isMobile: ENGINE === 'chromium', hasTouch: true });
  await c.route('https://commons.wikimedia.org/**', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"query":{"pages":[]}}' }));
  await c.route(/^https:\/\/(www\.)?google\.com\/maps/, r => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>maps</title>' }));
  return c;
}
const toast = p => p.evaluate(() => { const t = document.getElementById('v2toast'); if (!t) return { on: false, shown: false, txt: '' }; const r = t.getBoundingClientRect(), b = t.querySelector('button'), br = b && b.getBoundingClientRect(); return { on: t.classList.contains('on'), shown: getComputedStyle(t).visibility !== 'hidden' && r.top < innerHeight, txt: t.textContent, top: Math.round(r.top), vh: innerHeight, btnIn: !!br && br.left >= 0 && br.right <= innerWidth && br.bottom <= innerHeight }; });
const day = async (p, d) => { await p.click('#tab-plan'); await p.click(`.date-btn[data-day="${d}"]`); await p.waitForTimeout(400); };
const tapDone = async (p, sel) => { const r = await p.evaluate(sel => { const e = document.querySelector(sel); window.scrollTo({ top: scrollY + e.getBoundingClientRect().top - 300, behavior: 'instant' }); const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; }, sel); await p.waitForTimeout(150); await p.touchscreen.tap(r.x, r.y); };
async function openDelete(p, id) {
  await p.evaluate(id => { const e = document.querySelector(`#dayMain .timeline .place[data-pid="${id}"] .pname`); window.scrollTo({ top: scrollY + e.getBoundingClientRect().top - 300, behavior: 'instant' }); }, id);
  await p.waitForTimeout(150); await p.click(`#dayMain .timeline .place[data-pid="${id}"] .pname`); await p.waitForTimeout(400);
  await p.click('#dlg [data-pdel]'); await p.waitForTimeout(400);
}
(async () => {
  const br = await pw[ENGINE].launch();
  const c = await ctxFor(br, 390);
  async function open() { const q = await c.newPage(); q.errs = []; q.on('pageerror', e => q.errs.push(e.message)); q.on('dialog', d => d.accept()); await q.goto(URL0); await ready(q); await q.waitForTimeout(1500); return q; }
  const p = await open();

  // ================= U. 取消勾選不跳「復原」 =================
  await day(p, '2026-12-20');
  const ids = await p.evaluate(() => [...document.querySelectorAll('#dayMain .timeline .place [data-done]')].filter(x => x.offsetParent).slice(0, 3).map(e => e.dataset.done));
  const sel = id => `#dayMain .timeline .place[data-pid="${id}"] [data-done]`;
  await tapDone(p, sel(ids[0])); await p.waitForTimeout(600);
  const u0 = await toast(p);
  await tapDone(p, sel(ids[0])); await p.waitForTimeout(600);
  const u1 = await toast(p);
  ok('U1 行程：勾選、取消勾選都不會跳出「已刪除・復原」', !u0.shown && !u1.shown && !(await p.evaluate(id => !!state.done[id], ids[0])), JSON.stringify({ u0, u1 }));
  await p.click('#tab-spots'); await p.waitForTimeout(400);
  const sid = await p.evaluate(() => document.querySelector('#spotGrid .v12card [data-done]').dataset.done);
  await p.click(`#spotGrid [data-done="${sid}"]`); await p.waitForTimeout(500); await p.click(`#spotGrid [data-done="${sid}"]`); await p.waitForTimeout(600);
  const u2 = await toast(p);
  ok('U2 景點：取消勾選也不會跳出「復原」', !u2.shown, JSON.stringify(u2));
  ok('U3 取消勾選仍記在「上一步」紀錄裡（沒有改動復原功能本身）', await p.evaluate(sid => { const it = __v2.undo[__v2.undo.length - 1]; return !!it && ('dnx/' + sid) in it.a && it.a['dnx/' + sid] == null; }, sid));

  // ================= D. 行程刪除 =================
  await day(p, '2026-12-20');
  const id = ids[1], name = await p.evaluate(id => ALL().find(x => x.id === id).name, id);
  await openDelete(p, id);
  const d1 = await p.evaluate(() => { const d = document.getElementById('dlg'), b = [...d.querySelectorAll('.v15delx button')]; return { k: d.dataset.k, labels: b.map(x => x.textContent.trim()), red: b[0] && getComputedStyle(b[0]).backgroundColor, h: b.map(x => Math.round(x.getBoundingClientRect().height)), hint: (d.querySelector('.v15hint') || {}).textContent || '', inView: b.every(x => { const r = x.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }) }; });
  ok('D1 刪除確認：第一顆是紅色「確定刪除」、下面是「取消」，都在畫面內、夠大，並說明刪除後可以復原', d1.k === 'del' && d1.labels.join('|') === '確定刪除|取消' && /^rgb\((1[4-9]\d|2\d\d),/.test(d1.red) && d1.h.every(h => h >= 48) && d1.inView && /復原/.test(d1.hint), JSON.stringify(d1));
  await p.screenshot({ path: path.join(OUT, 'D-confirm.png') });
  await p.click('#dlg .v15delx [data-close]'); await p.waitForTimeout(400);
  ok('D2 按「取消」：沒有刪除、沒有提示', await p.evaluate(id => ALL().some(x => x.id === id) && !document.getElementById('dlg').open, id) && !(await toast(p)).shown);
  await openDelete(p, id);
  await p.click('#dlg [data-pdelok]'); await p.waitForTimeout(500);
  const d3 = await toast(p);
  ok('D3 按「確定刪除」：行程刪掉，下方出現「已刪除「名稱」・復原」，復原按鈕完整在畫面內', !(await p.evaluate(id => ALL().some(x => x.id === id) || !!document.querySelector(`#dayMain .timeline .place[data-pid="${id}"]`), id)) && d3.shown && /^已刪除「/.test(d3.txt) && /復原/.test(d3.txt) && d3.btnIn, JSON.stringify(d3));
  await p.screenshot({ path: path.join(OUT, 'D-toast.png') });
  await p.click('#v2toast [data-v2t]'); await p.waitForTimeout(600);
  ok('D4 按「復原」：行程回來（每日行程和景點都有）', await p.evaluate(id => ALL().some(x => x.id === id) && !!document.querySelector(`#dayMain .timeline .place[data-pid="${id}"]`), id), name);
  await p.reload(); await ready(p); await p.waitForTimeout(1200); await day(p, '2026-12-20');
  ok('D5 重新整理後復原的行程仍在', await p.evaluate(id => !!document.querySelector(`#dayMain .timeline .place[data-pid="${id}"]`), id));

  // ================= T. 提示會收起 =================
  await openDelete(p, id); await p.click('#dlg [data-pdelok]'); await p.waitForTimeout(500);
  ok('T1 刪除提示出現', (await toast(p)).shown);
  await p.waitForTimeout(5800);
  const t2 = await toast(p);
  ok('T2 5 秒後提示完全收起（看不見、也點不到，不會留一截在畫面底部）', !t2.on && !t2.shown && await p.evaluate(() => { const t = document.getElementById('v2toast'); return getComputedStyle(t).visibility === 'hidden' && getComputedStyle(t).pointerEvents === 'none'; }), JSON.stringify(t2));
  // other trash deletions keep their 復原
  await p.evaluate(() => { M.exp.unshift({ id: String(Date.now()), n: '測試刪除帳', a: 100, c: 'NT$', k: '飲食', d: '2026-12-20', p: 0, s: 'both' }); sv(); });
  await p.click('#tab-ledger'); await p.waitForTimeout(500);
  const xid = await p.evaluate(() => M.exp.find(x => x.n === '測試刪除帳').id);
  await p.evaluate(xid => [...document.querySelectorAll('#ledger [data-xe]')].find(b => b.dataset.xe === xid).click(), xid); await p.waitForTimeout(400);
  const delSel = await p.evaluate(() => { const b = document.querySelector('#dlg [data-xdel],#dlg [data-x7del]'); return b ? (b.dataset.xdel !== undefined ? '[data-xdel]' : '[data-x7del]') : null; });
  if (delSel) { await p.click('#dlg ' + delSel); await p.waitForTimeout(200); if (await p.$('#dlg ' + delSel)) { await p.click('#dlg ' + delSel); } await p.waitForTimeout(600); }
  const t3 = await toast(p);
  ok('T3 記帳用垃圾桶刪除仍有「復原」', !!delSel && !(await p.evaluate(xid => M.exp.some(x => x.id === xid), xid)) && t3.shown && /復原/.test(t3.txt), JSON.stringify({ delSel, t3 }));
  ok('T4 全程沒有 JavaScript 錯誤', p.errs.length === 0, p.errs.join(' | '));
  await c.close();

  // ================= L. 版面 =================
  for (const [w, z] of [[375, 1], [430, 1], [375, 1.25], [430, 1.25]]) {
    const c2 = await ctxFor(br, w, z), q = await c2.newPage(); q.errs = []; q.on('pageerror', e => q.errs.push(e.message));
    await q.goto(URL0); await ready(q); await q.waitForTimeout(1200); await day(q, '2026-12-20');
    const lid = await q.evaluate(() => { const a = [...document.querySelectorAll('#dayMain .timeline .place[data-pid]')]; const e = a.find(x => /新千歲|Yabuhan|小樽/.test(x.textContent)) || a[0]; return e.dataset.pid; });
    await openDelete(q, lid);
    const a = await q.evaluate(() => { const b = [...document.querySelectorAll('#dlg .v15delx button')]; return b.length === 2 && b.every(x => { const r = x.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && r.height >= 48; }) && document.documentElement.scrollWidth <= innerWidth + 1; });
    await q.click('#dlg [data-pdelok]'); await q.waitForTimeout(600);
    const t = await toast(q);
    ok(`L ${w}px ${z * 100}%：刪除確認兩顆按鈕完整、刪除提示的「復原」在畫面內`, a && t.shown && t.btnIn && q.errs.length === 0, JSON.stringify({ a, t, e: q.errs }));
    if (w === 375 && z === 1.25) await q.screenshot({ path: path.join(OUT, 'L-toast-375-125.png') });
    await c2.close();
  }
  await br.close();
  console.log(bad ? `\n${bad} FAILED` : '\nALL PASS'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
