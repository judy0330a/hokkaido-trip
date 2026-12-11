// v16 end-to-end test (real Chromium / WebKit, touch). Independent test data only (fresh browser, sync off).
//   python3 -m http.server 8765 &   then   node tests/v16/v16-test.js [outdir]
// C 清單刪除：按垃圾桶後看得到紅色「確定刪除」和「取消」; R 復原後不再跳「已復原・重做」; L 版面。
'use strict';
const pw = require('playwright');
const fs = require('fs'), path = require('path');
const ENGINE = process.env.ENGINE || 'chromium';
const URL0 = process.env.SITE || 'http://localhost:8765/index.html';
const OUT = path.resolve(process.argv[2] || 'v16-shots');
fs.mkdirSync(OUT, { recursive: true });
let bad = 0;
const ok = (name, pass, info = '') => { if (!pass) bad++; console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${info ? '｜' + info : ''}`); };
const ready = p => p.waitForFunction(() => typeof M === 'object' && document.querySelectorAll('nav button').length >= 4 && window.__v2);
async function ctxFor(br, w, z = 1, cs = 'light') {
  const c = await br.newContext({ viewport: { width: Math.round(w / z), height: Math.round(844 / z) }, deviceScaleFactor: z, colorScheme: cs, serviceWorkers: 'block', isMobile: ENGINE === 'chromium', hasTouch: true });
  await c.route('https://commons.wikimedia.org/**', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"query":{"pages":[]}}' }));
  return c;
}
const toast = p => p.evaluate(() => { const t = document.getElementById('v2toast'); if (!t) return { shown: false, txt: '' }; const r = t.getBoundingClientRect(); return { shown: getComputedStyle(t).visibility !== 'hidden' && r.top < innerHeight, txt: t.textContent }; });
// the armed pair as a person sees it: both buttons inside the screen, readable colours, nothing covering them
const pair = p => p.evaluate(() => {
  const b = document.querySelector('#memoBox .row button.trash.armed'), c = b && b.parentElement.querySelector('.dcancel');
  const look = e => { if (!e) return null; const r = e.getBoundingClientRect(), s = getComputedStyle(e), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { t: e.textContent.trim(), w: Math.round(r.width), h: Math.round(r.height), inView: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, bg: s.backgroundColor, col: s.color, hit: !!top && (top === e || e.contains(top)) }; };
  return { del: look(b), cancel: look(c), sameRow: !!(b && c) && Math.abs(b.getBoundingClientRect().top - c.getBoundingClientRect().top) < 8 };
});
const visibleRed = x => !!x && /^rgb\((1[6-9]\d|2\d\d), (\d{1,2}|1[0-2]\d), (\d{1,2}|1[0-2]\d)\)$/.test(x.bg) && /^rgb\(2[3-5]\d, 2[3-5]\d, 2[2-5]\d\)$/.test(x.col);
async function armFirst(p) {
  const r = await p.evaluate(() => { const b = document.querySelector('#memoBox .row [data-ld]'); b.scrollIntoView({ block: 'center', behavior: 'instant' }); const q = b.getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2, name: b.closest('.row').querySelector('.g').textContent.trim() }; });
  await p.waitForTimeout(150); await p.touchscreen.tap(r.x, r.y); await p.waitForTimeout(400); return r.name;
}
(async () => {
  const br = await pw[ENGINE].launch();
  const c = await ctxFor(br, 390), p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(URL0); await ready(p); await p.waitForTimeout(1500);
  await p.click('#tab-memo'); await p.waitForTimeout(500);

  // ================= C. 清單刪除 =================
  const n0 = await p.evaluate(() => M.pk.length);
  const name = await armFirst(p);
  const a = await pair(p);
  ok('C1 按垃圾桶：同一列出現紅底白字「確定刪除」和「取消」，兩顆都完整在畫面內、點得到、夠大', !!a.del && a.del.t === '確定刪除' && visibleRed(a.del) && a.del.inView && a.del.hit && a.del.w >= 88 && a.del.h >= 44 && !!a.cancel && a.cancel.t === '取消' && a.cancel.inView && a.cancel.hit && a.cancel.h >= 44 && a.sameRow, JSON.stringify(a));
  await p.screenshot({ path: path.join(OUT, 'C-armed.png') });
  ok('C2 還沒刪除', await p.evaluate(() => M.pk.length) === n0);
  await p.tap('#memoBox .row .dcancel'); await p.waitForTimeout(400);
  ok('C3 按「取消」：恢復垃圾桶，沒有刪除', await p.evaluate(n0 => M.pk.length === n0 && !document.querySelector('#memoBox .row .trash.armed') && !document.querySelector('#memoBox .dcancel'), n0));
  await armFirst(p);
  await p.tap('#memoBox .row button.trash.armed'); await p.waitForTimeout(600);
  const t1 = await toast(p);
  ok('C4 按「確定刪除」：刪掉這一項，下方出現「復原」', await p.evaluate(([n0, nm]) => M.pk.length === n0 - 1 && !M.pk.some(x => x.t === nm), [n0, name]) && t1.shown && /復原/.test(t1.txt), JSON.stringify({ name, t1 }));

  // ================= R. 復原後不跳「已復原・重做」 =================
  await p.click('#v2toast [data-v2t]'); await p.waitForTimeout(500);
  const t2 = await toast(p);
  ok('R1 按「復原」：這一項回來，而且不再跳出「已復原・重做」', await p.evaluate(([n0, nm]) => M.pk.length === n0 && M.pk.some(x => x.t === nm), [n0, name]) && !t2.shown, JSON.stringify(t2));
  await p.waitForTimeout(1500);
  ok('R2 之後也沒有提示', !(await toast(p)).shown);
  await p.reload(); await ready(p); await p.waitForTimeout(1200); await p.click('#tab-memo'); await p.waitForTimeout(400);
  ok('R3 重新整理後，復原的項目仍在', await p.evaluate(nm => M.pk.some(x => x.t === nm), name));

  // shopping list uses the same buttons
  await p.click('#memoBox [data-mt="sh"]').catch(() => {}); await p.waitForTimeout(400);
  if (await p.$('#memoBox .row [data-ld]')) {
    await armFirst(p); const s = await pair(p);
    ok('C5 購物清單的刪除也一樣看得到「確定刪除」「取消」', !!s.del && visibleRed(s.del) && s.del.inView && !!s.cancel && s.cancel.inView, JSON.stringify(s));
    await p.tap('#memoBox .row .dcancel'); await p.waitForTimeout(300);
  } else {
    await p.evaluate(() => { M.sh.push({ t: '測試購物', d: false }); sv(); rMemo(); }); await p.waitForTimeout(300);
    await armFirst(p); const s = await pair(p);
    ok('C5 購物清單的刪除也一樣看得到「確定刪除」「取消」', !!s.del && visibleRed(s.del) && s.del.inView && !!s.cancel && s.cancel.inView, JSON.stringify(s));
  }
  ok('C6 全程沒有 JavaScript 錯誤', p.errs.length === 0, p.errs.join(' | '));
  await c.close();

  // ================= L. 版面（含深色、寬螢幕） =================
  for (const [w, z, cs] of [[375, 1, 'light'], [430, 1.25, 'light'], [390, 1, 'dark'], [1120, 1, 'light']]) {
    const c2 = await ctxFor(br, w, z, cs), q = await c2.newPage(); q.errs = []; q.on('pageerror', e => q.errs.push(e.message));
    await q.goto(URL0); await ready(q); await q.waitForTimeout(1000); await q.click('#tab-memo'); await q.waitForTimeout(400);
    await armFirst(q); const s = await pair(q);
    const okRed = !!s.del && /^rgb\((1[6-9]\d|2\d\d),/.test(s.del.bg) && s.del.bg !== 'rgba(0, 0, 0, 0)';
    ok(`L ${w}px ${z * 100}% ${cs}：「確定刪除」紅底看得見、「取消」在同一列，都在畫面內、沒有橫向捲動`, okRed && s.del.inView && s.del.hit && !!s.cancel && s.cancel.inView && s.cancel.hit && s.sameRow && await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1) && q.errs.length === 0, JSON.stringify(s));
    await q.screenshot({ path: path.join(OUT, `L-${w}-${z}-${cs}.png`) });
    await c2.close();
  }
  await br.close();
  console.log(bad ? `\n${bad} FAILED` : '\nALL PASS'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
