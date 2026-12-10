// v14 end-to-end test (real Chromium / WebKit, phone-sized, touch). Independent test data only (fresh browser, sync off).
//   python3 -m http.server 8765 &   then   node tests/v14/v14-test.js [outdir]
// K 行程勾選（勾 → 取消 → 再勾，手指點）; D 記帳日期籤恢復. Sync cases (two phones) are tests/sync-sim/v14.js.
'use strict';
const pw = require('playwright');
const fs = require('fs'), path = require('path');
const ENGINE = process.env.ENGINE || 'chromium';
const URL0 = process.env.SITE || 'http://localhost:8765/index.html';
const OUT = path.resolve(process.argv[2] || 'v14-shots');
fs.mkdirSync(OUT, { recursive: true });
let bad = 0;
const ok = (name, pass, info = '') => { if (!pass) bad++; console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${info ? '｜' + info : ''}`); };
const ready = p => p.waitForFunction(() => typeof M === 'object' && document.querySelectorAll('nav button').length >= 4);
(async () => {
  const br = await pw[ENGINE].launch();
  const c = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', isMobile: ENGINE === 'chromium', hasTouch: true });
  await c.route('https://commons.wikimedia.org/**', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"query":{"pages":[]}}' }));
  const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto(URL0); await ready(p); await p.waitForTimeout(1500);

  // ================= K. 行程勾選 =================
  await p.click('#tab-plan'); await p.click('.date-btn[data-day="2026-12-20"]'); await p.waitForTimeout(400);
  const ids = await p.evaluate(() => [...document.querySelectorAll('#dayMain .timeline .place [data-done]')].filter(x => x.offsetParent).slice(0, 3).map(e => e.dataset.done));
  const finger = async id => {
    const r = await p.evaluate(id => { const e = document.querySelector(`#dayMain .timeline .place[data-pid="${id}"] [data-done]`); window.scrollTo({ top: scrollY + e.getBoundingClientRect().top - 300, behavior: 'instant' }); const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; }, id);
    await p.waitForTimeout(200); await p.touchscreen.tap(r.x, r.y); await p.waitForTimeout(350);
    return p.evaluate(id => { const e = document.querySelector(`#dayMain .timeline .place[data-pid="${id}"]`); return { st: !!state.done[id], row: e.classList.contains('isdone'), dlg: document.getElementById('dlg').open }; }, id);
  };
  const seq = [];
  for (const id of ids) for (const want of [true, false, true]) { const s = await finger(id); seq.push(s.st === want && s.row === want && !s.dlg); if (s.dlg) await p.evaluate(() => document.getElementById('dlg').close()); }
  ok('K1 行程：三筆各「勾 → 取消 → 再勾」（手指點），每次都立刻正確、不會打開編輯', seq.every(Boolean), JSON.stringify(seq));
  await p.reload(); await ready(p); await p.waitForTimeout(1200);
  await p.click('#tab-plan'); await p.click('.date-btn[data-day="2026-12-20"]'); await p.waitForTimeout(400);
  ok('K2 重新整理後三筆都是完成', await p.evaluate(ids => ids.every(i => !!state.done[i] && document.querySelector(`#dayMain .timeline .place[data-pid="${i}"]`).classList.contains('isdone')), ids));
  const s2 = await finger(ids[0]);
  ok('K3 重新整理後還能取消', !s2.st && !s2.row && !s2.dlg, JSON.stringify(s2));
  const pl = await p.evaluate(id => { const e = document.querySelector(`#dayMain .timeline .place[data-pid="${id}"] .pname`); window.scrollTo({ top: scrollY + e.getBoundingClientRect().top - 300, behavior: 'instant' }); const b = e.getBoundingClientRect(); const x = b.left + Math.min(10, b.width / 2), y = b.top + b.height / 2, t = document.elementFromPoint(x, y); return { x, y, at: t && t.tagName + '.' + t.className }; }, ids[1]);
  await p.waitForTimeout(200);
  // Playwright's WebKit on Linux sends no click for a finger tap on plain text (checked on the released v13 and on v14 alike:
  // touchstart/touchend only), so the row tap is checked with a pointer click there
  if (ENGINE === 'webkit') await p.mouse.click(pl.x, pl.y); else await p.touchscreen.tap(pl.x, pl.y);
  await p.waitForTimeout(400);
  const k4 = await p.evaluate(id => ({ dlg: document.getElementById('dlg').open, k: document.getElementById('dlg').dataset.k, st: !!state.done[id] }), ids[1]);
  ok('K4 點行程名稱仍然是打開編輯（沒有被改成勾選）', k4.dlg && k4.st, JSON.stringify({ ...k4, pl }));
  await p.evaluate(() => document.getElementById('dlg').close());

  // ================= D. 記帳日期籤 =================
  await p.evaluate(() => { const t = Date.now(); M.exp.push({ id: String(t), n: '測試拉麵', a: 2000, c: '¥', k: '飲食', d: '2026-12-20', p: 0, s: 'both' }, { id: String(t + 1), n: '測試門票', a: 1000, c: 'NT$', k: '門票', d: '2026-12-21', p: 1, s: 'both' }); sv(); });
  await p.click('#tab-ledger'); await p.waitForTimeout(500);
  const g = () => p.evaluate(() => ({ chips: [...document.querySelectorAll('#ledger .dchips [data-lfd]')].map(b => b.dataset.lfd + (b.classList.contains('on') ? '*' : '')), k: [...document.querySelectorAll('#ledger .v12k')].map(e => e.textContent), tot: document.querySelector('#ledger .v12tot').textContent, jp: (document.querySelector('#ledger .v12jp') || {}).textContent || '', set: (document.querySelector('#ledger .v12amt') || {}).textContent || (document.querySelector('#ledger .v12ok') || {}).textContent, rows: [...document.querySelectorAll('#ledger .xrow7')].map(r => r.textContent.replace(/\s+/g, ' ').trim()), dh: [...document.querySelectorAll('#ledger .v12dh')].length, pie: (document.querySelector('#ledger .statc .pscope') || {}).textContent }));
  const a = await g();
  ok('D1 記帳：日期籤回來了（全部＋每個有花費的日期），預設「全部」', a.chips[0] === 'all*' && a.chips.includes('2026-12-20') && a.chips.includes('2026-12-21'), JSON.stringify(a.chips));
  await p.click('#ledger [data-lfd="2026-12-20"]'); await p.waitForTimeout(400);
  const b = await g();
  ok('D2 點 12/20：明細只剩 12/20、總支出寫「總支出（12/20）」= NT$420、日圓只算 12/20', b.rows.length === 1 && /測試拉麵/.test(b.rows[0]) && b.dh === 1 && b.k[0] === '總支出（12/20）' && b.tot === 'NT$420' && /¥2,000/.test(b.jp), JSON.stringify(b));
  ok('D3 最後結算仍是全部日期（標示「全部日期」、金額不變），圓餅圖範圍跟著日期', b.k[1] === '最後結算（全部日期）' && b.set === a.set && /12\/20/.test(b.pie), JSON.stringify({ a: a.set, b: b.set, pie: b.pie }));
  await p.screenshot({ path: path.join(OUT, 'D-date.png'), fullPage: true });
  await p.click('#ledger [data-lfd="all"]'); await p.waitForTimeout(400);
  const d = await g();
  ok('D4 點「全部」恢復全部明細與原總支出', d.tot === a.tot && d.rows.length === a.rows.length && d.k[0] === '總支出', JSON.stringify({ a: a.tot, d: d.tot }));
  ok('D5 全程沒有 JavaScript 錯誤', errs.length === 0, errs.join(' | '));
  for (const [w, z] of [[375, 1], [430, 1.25]]) {
    const c2 = await br.newContext({ viewport: { width: Math.round(w / z), height: Math.round(844 / z) }, deviceScaleFactor: z, serviceWorkers: 'block' }); const q = await c2.newPage();
    await q.goto(URL0); await ready(q); await q.waitForTimeout(800); await q.evaluate(() => { M.exp.push({ id: String(Date.now()), n: 'x', a: 1, c: 'NT$', k: '飲食', d: '2026-12-20', p: 0 }); sv(); }); await q.click('#tab-ledger'); await q.waitForTimeout(400);
    ok(`L ${w}px ${z * 100}%：記帳沒有橫向捲動、日期籤 ≥ 40px 高`, await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('#ledger .dchips button')].every(b => b.getBoundingClientRect().height >= 40)));
    await c2.close();
  }
  await br.close();
  console.log(bad ? `\n${bad} FAILED` : '\nALL PASS'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
