// v17 end-to-end test (real Chromium / WebKit, touch). Independent test data only (fresh browser, sync off).
//   python3 -m http.server 8765 &   then   node tests/v17/v17-test.js [outdir]
// E 編輯視窗：🗑 和「儲存／取消」同一列，按下仍要再確認、可復原；M 今日備註改顯示在角色卡片；G 記帳明細用原本白色卡片、細線分隔；L 版面 375/390/430。
'use strict';
const pw = require('playwright');
const fs = require('fs'), path = require('path');
const ENGINE = process.env.ENGINE || 'chromium';
const URL0 = process.env.SITE || 'http://localhost:8765/index.html';
const OUT = path.resolve(process.argv[2] || 'v17-shots');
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
// relative luminance contrast of two "rgb(...)" strings
const CON = `(()=>{const cv=document.createElement('canvas');cv.width=cv.height=1;const cx=cv.getContext('2d',{willReadFrequently:true});const N=c=>{cx.clearRect(0,0,1,1);cx.fillStyle='#000';cx.fillStyle=c;cx.fillRect(0,0,1,1);const d=cx.getImageData(0,0,1,1).data;return 'rgb('+d[0]+','+d[1]+','+d[2]+')'};const N0=c=>/^rgba?\\(/.test(c)?c:N(c);const L=c=>{const m=N(c).match(/[\\d.]+/g).map(Number);const f=v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)};return .2126*f(m[0])+.7152*f(m[1])+.0722*f(m[2])};const P=c=>{const m=(N0(c).match(/[\\d.]+/g)||[0,0,0,0]).map(Number);return [m[0],m[1],m[2],m.length>3?m[3]:1]};const eff=el=>{const ls=[];for(let e=el;e;e=e.parentElement){const q=P(getComputedStyle(e).backgroundColor);if(q[3]>0)ls.push(q);if(q[3]>=1)break}let r=[255,255,255];for(let i=ls.length-1;i>=0;i--){const a=ls[i][3];r=r.map((v,k)=>ls[i][k]*a+v*(1-a))}return 'rgb('+r.map(Math.round).join(',')+')'};const f=(a,b)=>{const x=L(a),y=L(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};f.eff=eff;return f})()`;
// the save row of the editor, as a person sees it
const row = p => p.evaluate(() => {
  const d = document.getElementById('dlg'), ex = d.querySelector('.ex3'); if (!ex) return null;
  const last = ex.lastElementChild; last.scrollIntoView({ block: 'center', behavior: 'instant' });
  const look = e => { if (!e) return null; const r = e.getBoundingClientRect(), s = getComputedStyle(e), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { t: (e.getAttribute('aria-label') || e.textContent).trim(), top: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), inView: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, col: s.color, hit: !!top && (top === e || e.contains(top)) }; };
  const del = ex.querySelector('[data-pdel]');
  return { btns: ex.children.length, save: look(ex.querySelector('[data-save]')), cancel: look(ex.querySelector('[data-close]')), del: look(del), stray: d.querySelectorAll('[data-pdel]').length, rest: !!d.querySelector('.v10del [data-pdel]'), over: d.scrollWidth > d.clientWidth + 1 };
});
// wait until the element stops moving (a photo loading above it pushes it down), then tap its centre
// txt=true: tapping plain text. Playwright WebKit sends no click for a finger tap on plain text (same on every version, see v14 K4), so WebKit uses a mouse click there.
const tapEl = async (p, sel, txt = false) => { let r = null; for (let i = 0; i < 15; i++) { const n = await p.evaluate(s => { const e = document.querySelector(s); e.scrollIntoView({ block: 'center', behavior: 'instant' }); const q = e.getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2 }; }, sel); if (r && Math.abs(r.x - n.x) < 1 && Math.abs(r.y - n.y) < 1) break; r = n; await p.waitForTimeout(150); } if (txt && ENGINE === 'webkit') await p.mouse.click(r.x, r.y); else await p.touchscreen.tap(r.x, r.y); await p.waitForTimeout(450); };
const SPOT = '2'; // 12/19 Yabuhan Soba (test browser's own copy of the default data)
(async () => {
  const br = await pw[ENGINE].launch();
  const c = await ctxFor(br, 390), p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(URL0); await ready(p); await p.waitForTimeout(1500);
  await p.evaluate(() => { state.day = '2026-12-19'; renderDay(); });  await p.waitForTimeout(400);

  // ================= E. 編輯視窗的刪除 =================
  await tapEl(p, `.timeline .place[data-pid="${SPOT}"] .pname`, true);
  const r1 = await row(p);
  ok('E1 編輯視窗：「儲存｜取消｜🗑」在同一列，三顆都在畫面內、點得到、高度 ≥44，刪除不再自己佔一行', !!r1 && !!r1.del && /刪除/.test(r1.del.t) && r1.del.w >= 44 && Math.abs(r1.del.top - r1.save.top) < 6 && Math.abs(r1.cancel.top - r1.save.top) < 6 && [r1.save, r1.cancel, r1.del].every(x => x.inView && x.hit && x.h >= 44) && r1.stray === 1 && !r1.rest && !r1.over, JSON.stringify(r1));
  await p.screenshot({ path: path.join(OUT, 'E-row.png') });
  const ic = await p.evaluate(() => { const b = document.querySelector('#dlg .ex3 [data-pdel]'); return { svg: !!b.querySelector('svg.trs'), txt: b.textContent.trim(), cls: b.className }; });
  ok('E2 刪除鈕是圓角垃圾桶圖示（和「修改這一筆」視窗的刪除鈕同一款），沒有多出文字或其他按鈕', ic.svg && ic.txt === '' && /trash-i/.test(ic.cls) && r1.btns === 3, JSON.stringify(ic));
  await tapEl(p, '#dlg .ex3 [data-pdel]');
  const cf = await p.evaluate(id => { const d = document.getElementById('dlg'); return { k: d.dataset.k, open: d.open, ok: !!d.querySelector('[data-pdelok]'), still: ALL().some(x => x.id === id) }; }, SPOT);
  ok('E3 按「刪除」：先跳出確認視窗（確定刪除／取消），還沒刪', cf.open && cf.k === 'del' && cf.ok && cf.still, JSON.stringify(cf));
  await tapEl(p, '#dlg [data-close]');
  ok('E4 確認視窗按「取消」：沒有刪除', await p.evaluate(id => ALL().some(x => x.id === id) && !document.getElementById('dlg').open, SPOT));
  await tapEl(p, `.timeline .place[data-pid="${SPOT}"] .pname`, true); await row(p); await tapEl(p, '#dlg .ex3 [data-pdel]'); await tapEl(p, '#dlg [data-pdelok]'); await p.waitForTimeout(400);
  const t1 = await toast(p);
  ok('E5 按「確定刪除」：行程刪掉，下方出現「復原」', await p.evaluate(id => !ALL().some(x => x.id === id), SPOT) && t1.shown && /復原/.test(t1.txt), JSON.stringify(t1));
  await p.click('#v2toast [data-v2t]'); await p.waitForTimeout(600);
  ok('E6 按「復原」：行程回來', await p.evaluate(id => ALL().some(x => x.id === id), SPOT));
  await p.evaluate(() => openEd()); await p.waitForTimeout(500);
  const r2 = await row(p);
  ok('E7 新增行程的視窗沒有刪除鈕，只有儲存／取消', !!r2 && !r2.del && r2.stray === 0 && r2.save.inView && r2.cancel.inView, JSON.stringify(r2));
  await p.evaluate(() => document.getElementById('dlg').close());

  // ================= M. 今日備註 → 角色卡片 =================
  const memo = '測試備忘：集合 8:30';
  await p.evaluate(() => { const d = document.querySelector('.dmemo-box'); if (d && d.tagName === 'DETAILS') d.open = true; });
  await p.fill('#dmemo', memo); await p.waitForTimeout(800);
  const m1 = await p.evaluate(() => { const cp = document.querySelector('#homeCard .time-scene-copy'); return { bar: document.querySelectorAll('#homeCard .hmemo').length, t: cp && cp.innerText.replace(/\s+/g, ' ') }; });
  ok('M1 備註顯示在角色卡片文字區（📝 今日備註＋內容），上方不再另一條備註列', m1.bar === 0 && /今日備註/.test(m1.t || '') && (m1.t || '').includes(memo), JSON.stringify(m1));
  await p.locator('#homeCard').screenshot({ path: path.join(OUT, 'M-card.png') });
  await p.evaluate(() => { document.getElementById('sceneBox').dataset.k = ''; renderScene(); }); await p.waitForTimeout(300);
  ok('M2 角色卡片換圖（每分鐘更新）後，備註還在', await p.evaluate(m => (document.querySelector('#homeCard .time-scene-copy') || {}).innerText.includes(m), memo));
  await p.reload(); await ready(p); await p.waitForTimeout(1200); await p.evaluate(() => { state.day = '2026-12-19'; renderDay(); homeRender(); }); await p.waitForTimeout(500);
  ok('M3 重新整理後，備註仍在角色卡片裡', await p.evaluate(m => (document.querySelector('#homeCard .time-scene-copy') || {}).innerText.includes(m), memo));
  await p.evaluate(() => { const d = document.querySelector('.dmemo-box'); if (d && d.tagName === 'DETAILS') d.open = true; });
  await p.fill('#dmemo', ''); await p.waitForTimeout(800);
  const m4 = await p.evaluate(() => { const cp = document.querySelector('#homeCard .time-scene-copy'); return cp && { t: cp.innerText, b: !!cp.querySelector('b'), memo: /今日備註/.test(cp.innerText) }; });
  ok('M4 清空備註：角色卡片恢復原本的文字', !!m4 && m4.b && !m4.memo && m4.t.trim().length > 0, JSON.stringify(m4));

  // ================= G. 記帳明細每天不同底色 =================
  await p.click('#tab-ledger'); await p.waitForTimeout(700);
  const g = await p.evaluate(CON => { const con = eval(CON);
    const hs = [...document.querySelectorAll('#ledger .v12dh')];
    return hs.map(h => { const bg = getComputedStyle(h).backgroundColor; const rows = []; let n = h.nextElementSibling; while (n && n.classList.contains('xrow7')) { rows.push(n); n = n.nextElementSibling; }
      const rb = rows.map(r => getComputedStyle(r).backgroundColor);
      const txt = rows.map(r => { const b = r.querySelector('.xm b'), s = r.querySelector('.xm small'), bgc = con.eff(r); return Math.min(con(getComputedStyle(b).color, bgc), con(getComputedStyle(s).color, bgc)); });
      return { d: h.innerText.split('\n')[0], bg, same: rb.every(x => x === bg), minCon: Math.min(...txt, 99).toFixed(2) }; }); }, CON);
  ok('G1 每一天是一張白色卡片，日期標題和那天的明細同一個底色', g.length >= 3 && g.every(x => x.same && x.bg === 'rgb(255, 253, 247)'), JSON.stringify(g));
  ok('G2 沒有每天不同的底色：所有明細都是原本的白色（#fffdf7），和上方總支出卡片同色', await p.evaluate(() => { const s = getComputedStyle(document.querySelector('#ledger .sumc')).backgroundColor; return [...document.querySelectorAll('#ledger .xrow7')].every(r => getComputedStyle(r).backgroundColor === s); }), g.map(x => x.bg).join(' / '));
  ok('G3 文字和底色對比 ≥ 4.5（標題、付款人那行小字都算）', g.every(x => +x.minCon >= 4.5), g.map(x => x.minCon).join(','));
  await p.locator('#ledger .xlist').screenshot({ path: path.join(OUT, 'G-ledger.png') });
  await p.tap('#ledger .xrow7 .xr'); await p.waitForTimeout(500);
  ok('G4 點明細仍然直接打開「修改這一筆」', await p.evaluate(() => document.getElementById('dlg').open && !!document.getElementById('x_n')));
  await p.evaluate(() => document.getElementById('dlg').close());
  await p.click('#ledger .dchips [data-lfd]:not([data-lfd="all"])'); await p.waitForTimeout(500);
  ok('G5 選某一天時，那天也有底色', await p.evaluate(() => { const h = document.querySelector('#ledger .v12dh'); return !!h && getComputedStyle(h).backgroundColor !== 'rgba(0, 0, 0, 0)'; }));
  ok('G6 全程沒有 JavaScript 錯誤', p.errs.length === 0, p.errs.join(' | '));
  await c.close();

  // ================= L. 版面（含深色、寬螢幕） =================
  for (const [w, z, cs] of [[375, 1, 'light'], [390, 1, 'light'], [430, 1, 'light'], [430, 1.25, 'light'], [390, 1, 'dark'], [1120, 1, 'light']]) {
    const c2 = await ctxFor(br, w, z, cs), q = await c2.newPage(); q.errs = []; q.on('pageerror', e => q.errs.push(e.message));
    await q.goto(URL0); await ready(q); await q.waitForTimeout(1000);
    await q.evaluate(() => { state.day = '2026-12-19'; renderDay(); }); await q.waitForTimeout(300);
    await tapEl(q, `.timeline .place[data-pid="${SPOT}"] .pname`, true); const s = await row(q);
    await q.screenshot({ path: path.join(OUT, `L-ed-${w}-${z}-${cs}.png`) });
    await q.evaluate(() => document.getElementById('dlg').close());
    await q.click('#tab-ledger'); await q.waitForTimeout(600);
    const lg = await q.evaluate(CON => { const con = eval(CON); return [...document.querySelectorAll('#ledger .xrow7')].map(r => { const bg = con.eff(r); return Math.min(con(getComputedStyle(r.querySelector('.xm b')).color, bg), con(getComputedStyle(r.querySelector('.xm small')).color, bg)); }); }, CON);
    await q.locator('#ledger .xlist').screenshot({ path: path.join(OUT, `L-led-${w}-${z}-${cs}.png`) });
    const geo = await q.evaluate(() => [...document.querySelectorAll('#ledger .xrow7')].map(r => { const R = r.getBoundingClientRect(), m = r.querySelector('.xm').getBoundingClientRect(), a = r.querySelector('.xa').getBoundingClientRect(); return { h: Math.round(R.height), gap: Math.round(a.left - m.right), inside: a.right <= R.right + 0.5 && m.left >= R.left - 0.5 }; }));
    ok(`L ${w}px ${z * 100}% ${cs}：記帳每筆高度合理（≤ 96px），金額和文字不重疊、不超出卡片`, geo.length > 0 && geo.every(x => x.h <= 96 && x.gap >= 4 && x.inside), JSON.stringify(geo));
    ok(`L ${w}px ${z * 100}% ${cs}：刪除鈕和儲存／取消同一列都在畫面內；記帳明細字看得清楚；沒有橫向捲動`, !!s && !!s.del && Math.abs(s.del.top - s.save.top) < 6 && [s.save, s.cancel, s.del].every(x => x.inView && x.hit) && !s.over && lg.length > 0 && lg.every(x => x >= 4.5) && await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1) && q.errs.length === 0, JSON.stringify({ s, lg: lg.map(x => x.toFixed(1)) }));
    await c2.close();
  }
  await br.close();
  console.log(bad ? `\n${bad} FAILED` : '\nALL PASS'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
