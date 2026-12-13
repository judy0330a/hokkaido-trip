// v18 check: fresh phone + phone that already had v17 data (migration)
//   python3 -m http.server 8765 (this version) and the previous version on 8766, then: node tests/v18/v18-test.js
const pw = require('playwright');
const ENGINE = process.env.ENGINE || 'chromium';
let bad = 0; const ok = (n, c, i = '') => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + n + (i ? '｜' + i : '')); };
const ready = p => p.waitForFunction(() => typeof M === 'object' && window.__v2 && document.querySelectorAll('nav button').length >= 4);
const dayList = p => p.evaluate(() => Object.fromEntries(['2026-12-21', '2026-12-24', '2026-12-25'].map(d => [d, daySpots(d).map(x => (String(x.tm || '').slice(0, 5)) + ' ' + x.name)])));
const sorted = a => a.every((x, i) => i === 0 || a[i - 1].slice(0, 5) <= x.slice(0, 5));
(async () => {
  const br = await pw[ENGINE].launch();
  const mk = async () => { const c = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await c.route('https://commons.wikimedia.org/**', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"query":{"pages":[]}}' })); return c; };
  // 1. fresh phone
  let c = await mk(), p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/index.html'); await ready(p); await p.waitForTimeout(1200);
  let L = await dayList(p); console.log(JSON.stringify(L, null, 1));
  ok('fresh 12/21 has JINS at 14:00', L['2026-12-21'].some(x => x.startsWith('14:00') && x.includes('JINS')));
  ok('fresh 12/21 sorted', sorted(L['2026-12-21']));
  ok('fresh 12/24 no 定山溪/租車', !L['2026-12-24'].some(x => /定山|豐平|取車|還車/.test(x)));
  ok('fresh 12/24 sorted', sorted(L['2026-12-24']));
  ok('fresh 12/25 sorted + 補買', sorted(L['2026-12-25']) && L['2026-12-25'].some(x => x.includes('補買')));
  await p.evaluate(() => { state.day = '2026-12-24'; renderDay(); }); await p.waitForTimeout(500); ok('fresh label', await p.evaluate(() => document.body.innerText.includes('平安夜・玩樂')));
  ok('fresh no page errors', !errs.length, errs.join(' / '));
  await c.close();
  // 2. phone with v17 data: open the old site, edit one thing on 12/24 by hand, copy its storage, open the new site with it
  c = await mk(); p = await c.newPage();
  await p.goto('http://localhost:8766/index.html'); await ready(p); await p.waitForTimeout(1200);
  await p.evaluate(() => { M.ed['25'] = { ...(M.ed['25'] || {}), tm: '19:30' }; sv(); }); // user moved 藻岩山 themselves
  const old = await dayList(p);
  const store = await p.evaluate(() => JSON.stringify(Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)]))));
  await c.close();
  c = await mk(); await c.addInitScript(s => { if (!sessionStorage.getItem('x')) { const o = JSON.parse(s); for (const k in o) localStorage.setItem(k, o[k]); sessionStorage.setItem('x', 1); } }, store);
  p = await c.newPage(); errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/index.html'); await ready(p); await p.waitForTimeout(1500);
  L = await dayList(p); console.log('old', JSON.stringify(old, null, 1)); console.log('migrated', JSON.stringify(L, null, 1));
  ok('migr 12/21 JINS 14:00 before 大丸', L['2026-12-21'].findIndex(x => x.includes('JINS')) >= 0 && L['2026-12-21'].findIndex(x => x.includes('JINS')) < L['2026-12-21'].findIndex(x => x.includes('大丸')));
  ok('migr 12/21 sorted', sorted(L['2026-12-21']));
  ok('migr 12/24 sorted', sorted(L['2026-12-24']), L['2026-12-24'].join(' | '));
  ok('migr keeps hand edit 19:30', L['2026-12-24'].some(x => x.startsWith('19:30') && x.includes('走回市中心')));
  ok('migr 12/25 sorted', sorted(L['2026-12-25']));
  ok('migr backup kept', await p.evaluate(() => !!localStorage.getItem('hk-backup-pre-v18')));
  ok('migr no page errors', !errs.length, errs.join(' / '));
  // 3. reload: runs only once (a later hand edit is not undone)
  await p.evaluate(() => { M.ed['23'] = { ...(M.ed['23'] || {}), tm: '12:00' }; sv(); });
  await p.reload(); await ready(p); await p.waitForTimeout(1200);
  ok('once only', await p.evaluate(() => String(ALL().find(x => x.id === '23').tm).startsWith('12:00')));
  await p.screenshot({ path: 'v18-' + ENGINE + '.png' });
  await br.close(); console.log(bad ? 'FAILED ' + bad : 'ALL PASS'); process.exit(bad ? 1 : 0);
})();
