// v10 browser test (real Chromium, phone-sized, touch): spot photos, tap-to-edit, dialog, ledger, checklists, layout.
// Run from the repo root with a static server on :8765 (python3 -m http.server 8765):
//   node tests/v10/v10-test.js [outdir]
// Wikimedia Commons is replaced by a local fake (this sandbox cannot reach it): the fake returns one file that
// names the place and Hokkaido, and one that does not – only the first may be taken.
'use strict';
const pw = require('playwright');
const ENGINE = process.env.ENGINE || 'chromium';                 // chromium = Android Chrome, webkit = iPhone Safari
const fs = require('fs'), path = require('path');
const URL0 = process.env.SITE || 'http://localhost:8765/index.html';
const OUT = process.argv[2] || 'v10-shots';
fs.mkdirSync(OUT, { recursive: true });
const R = []; let bad = 0;
const ok = (name, pass, info = '') => { R.push(`${pass ? 'PASS' : 'FAIL'} ${name}${info ? '｜' + info : ''}`); if (!pass) bad++; console.log(R[R.length - 1]); };
const FAKE_IMG = Buffer.from('UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=', 'base64');
function commons(route) {
  const u = new URL(route.request().url());
  const q = u.searchParams.get('gsrsearch') || '';
  const pages = [];
  if (/白色戀人公園/.test(q)) {
    pages.push({ index: 1, title: 'File:Snow scene somewhere.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/aa/Wrong.jpg/480px-Wrong.jpg', url: 'https://upload.wikimedia.org/wikipedia/commons/a/aa/Wrong.jpg', descriptionurl: 'https://commons.wikimedia.org/wiki/File:Wrong.jpg', width: 3000, height: 2000, mime: 'image/jpeg', extmetadata: { LicenseShortName: { value: 'CC BY-SA 4.0' }, Artist: { value: 'Someone' } } }], categories: [{ title: 'Category:Snow in Nagano' }] });
    pages.push({ index: 2, title: 'File:白色戀人公園 Shiroi Koibito Park Sapporo winter.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/bb/Right.jpg/480px-Right.jpg', url: 'https://upload.wikimedia.org/wikipedia/commons/b/bb/Right.jpg', descriptionurl: 'https://commons.wikimedia.org/wiki/File:Right.jpg', width: 2400, height: 1600, mime: 'image/jpeg', extmetadata: { LicenseShortName: { value: 'CC BY 4.0' }, LicenseUrl: { value: 'https://creativecommons.org/licenses/by/4.0' }, Artist: { value: 'Test Author' } } }], categories: [{ title: 'Category:Shiroi Koibito Park' }, { title: 'Category:Sapporo' }] });
  }
  if (/某某咖啡/.test(q)) // only a picture with the right name but in another prefecture → must NOT be taken
    pages.push({ index: 1, title: 'File:某某咖啡 Kyoto.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/cc/K.jpg/480px-K.jpg', url: 'x', descriptionurl: 'x', width: 2000, height: 1500, mime: 'image/jpeg', extmetadata: { LicenseShortName: { value: 'CC BY 4.0' }, Artist: { value: 'A' } } }], categories: [{ title: 'Category:Cafes in Kyoto' }] });
  return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ query: { pages } }) });
}
async function ctxFor(br, w, z = 1, keepState) {
  const c = await br.newContext({ viewport: { width: Math.round(w / z), height: Math.round(844 / z) }, deviceScaleFactor: z, serviceWorkers: 'block', isMobile: ENGINE !== 'firefox', hasTouch: true, storageState: keepState });
  // v12: the spots page opens in 卡片 mode; these checks use 清單 mode (the cards are checked in tests/v12)
  await c.addInitScript(() => { try { if (!localStorage.getItem('hk-spot-view')) localStorage.setItem('hk-spot-view', 'rows'); } catch (_) {} });
  await c.route('https://commons.wikimedia.org/**', commons);
  await c.route('https://upload.wikimedia.org/**', r => r.fulfill({ status: 200, contentType: 'image/webp', body: FAKE_IMG }));
  return c;
}
const LS = p => p.evaluate(() => JSON.parse(localStorage.getItem('hokkaido-winter-journal-v2') || '{}'));
async function open(c) { const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(URL0); await p.waitForFunction(() => typeof M === 'object' && document.querySelectorAll('nav button').length >= 4); await p.waitForTimeout(1800); return p; }
const shot = (p, n) => p.screenshot({ path: path.join(OUT, n + '.png') });
async function overflow(p) {
  // any visible text box whose words leave its own box, or that runs off the screen to the right
  return p.evaluate(() => {
    const out = [], W = document.documentElement.clientWidth;
    const vis = e => { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden') return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    document.querySelectorAll('body *').forEach(e => {
      if (!vis(e) || e.closest('svg,.cute,.hero,#hk-env-bar,select,option,.date-strip,.nav,.pkc,.dchips,.chips,.sticker-rail,[id="filters"],#areaFilters,.ownbar')) return;
      const s = getComputedStyle(e), r = e.getBoundingClientRect();
      const hasText = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
      const clipped = (() => { for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) { const as = getComputedStyle(a); if (/hidden|clip|auto|scroll/.test(as.overflowX) && a.getBoundingClientRect().right <= W + 1) return true; } return false; })();
      if (r.right > W + 1 && s.position !== 'fixed' && !clipped) out.push('超出畫面右邊：' + (e.className || e.tagName) + '「' + e.textContent.trim().slice(0, 20) + '」');
      if (hasText && (e.scrollWidth > e.clientWidth + 2) && /hidden|clip/.test(s.overflowX) && s.textOverflow !== 'ellipsis' && !/-webkit-box/.test(s.display)) out.push('文字被切掉：' + (e.className || e.tagName) + '「' + e.textContent.trim().slice(0, 20) + '」');
      if (hasText && e.parentElement && /button|label/i.test(e.tagName) === false) {
        const pr = e.parentElement.getBoundingClientRect(), ps = getComputedStyle(e.parentElement);
        if (parseFloat(ps.borderLeftWidth) >= 1 && (r.right > pr.right + 1 || r.left < pr.left - 1) && !/visible/.test(ps.overflowX) === false && e.parentElement.scrollWidth > e.parentElement.clientWidth + 2) out.push('文字超出框線：' + (e.className || e.tagName) + '「' + e.textContent.trim().slice(0, 20) + '」');
      }
    });
    return [...new Set(out)].slice(0, 15);
  });
}
(async () => {
  const br = await pw[ENGINE].launch();
  // ---------- A. photos ----------
  let c = await ctxFor(br, 390), p = await open(c);
  await p.waitForTimeout(1500);
  let m = await LS(p);
  const ids = Object.keys(JSON.parse(fs.readFileSync('img/spots.json', 'utf8')));
  await p.click('#tab-spots'); await p.waitForTimeout(800); await p.click('[data-v12v="rows"]'); await p.waitForTimeout(300);
  const shown = await p.$$eval('#spotList [data-sprow]', a => a.filter(c => c.querySelector('.sp7ic img')).map(c => c.dataset.sprow));
  ok('A1 已確認的照片依景點 ID 自動顯示（不用打開編輯、不用逐筆搜尋）', ids.every(i => shown.includes(i)), `${ids.filter(i => shown.includes(i)).length}/${ids.length} 個景點`);
  ok('A1b 自動配對不改動使用者的行程資料（不寫入、不同步上傳）', !Object.values(m.ed || {}).some(x => x && x.img), Object.keys(m.ed || {}).join(','));
  const bk = await p.evaluate(() => { try { const b = JSON.parse(localStorage.getItem('hk-backup-pre-v10')); return { t: b.t, hasM: !!b.M }; } catch (_) { return null; } });
  ok('A0 自動寫入（新增景點找到照片）前先在手機留一份原始資料備份，救援頁可讀', !!(bk && bk.hasM), JSON.stringify(bk));
  await p.click('#spotList [data-sprow="0"] .sp7n'); await p.waitForTimeout(500);
  const cr = await p.$eval('#ph9cr', e => e.innerText);
  ok('A2 顯示照片來源／作者／授權', /CC BY|CC0|公有/.test(cr) && /Wikimedia/.test(cr), cr.replace(/\n/g, ' '));
  await p.evaluate(() => document.getElementById('dlg').close()); await p.waitForTimeout(200);
  const none = ['1', '3', '21', '26', '27', '29'].filter(i => shown.includes(i));
  ok('A3 沒有確認照片的景點維持插圖（不亂配）', none.length === 0, none.join(','));
  const imgs = shown.length, cards = await p.$$eval('#spotList [data-sprow]', a => a.length);
  ok('A4 景點卡片顯示照片', imgs >= 20, `${imgs}/${cards} 張卡片有照片`);
  await shot(p, 'A-spots-card');
  // delete the photo of spot 0
  await p.click('#spotList [data-sprow="0"] .sp7n'); await p.waitForTimeout(500);
  ok('A5 有照片時顯示「刪除照片」', await p.isVisible('#dlg [data-ph9="del"]'));
  await p.click('#dlg [data-ph9="del"]'); await p.waitForTimeout(300);
  ok('A6 按刪除後立即恢復插圖', await p.$eval('#ph9big', e => !!e.querySelector('svg') && !e.querySelector('img')));
  ok('A7 刪除後「刪除照片」按鈕隱藏', !(await p.isVisible('#dlg [data-ph9="del"]')));
  await p.click('#dlg [data-save]'); await p.waitForTimeout(600);
  m = await LS(p);
  ok('A8 刪除照片只移除照片，景點資料還在', m.ed['0'] && !m.ed['0'].img && m.ed['0'].noimg === 1 && (await p.evaluate(() => ALL().some(x => x.id === '0'))));
  await p.reload(); await p.waitForTimeout(3500);
  m = await LS(p);
  await p.click('#tab-spots'); await p.waitForTimeout(800);
  ok('A9 重新整理後不會把刪掉的照片抓回來', !m.ed['0'].img && m.ed['0'].noimg === 1 && (await p.$eval('#spotList [data-sprow="0"] .sp7ic', e => !e.querySelector('img'))));
  // image fails to load → illustration shown, link kept (fresh phone where that photo file cannot be fetched)
  { const c2 = await ctxFor(br, 390); await c2.route('**/img/spots/4-*.webp', r => r.abort()); const p2 = await open(c2); await p2.waitForTimeout(1500);
    await p2.click('#tab-spots'); await p2.waitForTimeout(800); await p2.$eval('#spotList [data-sprow="4"]', e => e.scrollIntoView({ block: 'center' })); await p2.waitForTimeout(1500);
    const f4 = await p2.$eval('#spotList [data-sprow="4"] .sp7ic', e => ({ svg: !!e.querySelector('svg'), img: !!e.querySelector('img') }));
    const m2 = await LS(p2);
    const link = await p2.evaluate(() => { const r = window.__imgOf(ALL().find(x => x.id === '4')); return r && r.t; });
    ok('A10 照片載入失敗：暫時顯示插圖，保留照片關聯供重試', f4.svg && !f4.img && /4-s\.webp/.test(link || ''), JSON.stringify(f4) + ' ' + link);
    await c2.close(); }
  // new spots: auto search (fake Commons)
  await p.click('#tab-plan'); await p.waitForTimeout(300);
  for (const nm of ['白色戀人公園', '某某咖啡']) {
    await p.click('[data-add]'); await p.waitForTimeout(500);
    await p.fill('#f_name', nm);
    await p.click('#dlg [data-save]'); await p.waitForTimeout(2500);
  }
  m = await LS(p);
  const a1 = (m.add || []).find(x => x.name === '白色戀人公園'), a2 = (m.add || []).find(x => x.name === '某某咖啡');
  let diag = '';
  if (!(a1 && a1.img)) diag = JSON.stringify(await p.evaluate(async () => { const o = { online: navigator.onLine, tried: localStorage.getItem('hk-img-try') };
    try { const r = await fetch('https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&gsrsearch=' + encodeURIComponent('白色戀人公園')); o.status = r.status; o.body = (await r.text()).slice(0, 80); } catch (e) { o.fetchErr = String(e); }
    try { o.found = await window.__v10img.findPhoto({ id: 'zz', name: '白色戀人公園', area: '' }); } catch (e) { o.findErr = String(e); } return o; }));
  ok('A11 新增景點自動搜尋：找到名稱＋北海道都符合的照片就自動儲存', !!(a1 && a1.img && /Right/.test(a1.img.t) && a1.img.lic === 'CC BY 4.0' && a1.img.author === 'Test Author'), a1 && a1.img ? a1.img.title : '沒有照片 ' + diag);
  ok('A12 新增景點：名稱相同但不在北海道的照片不採用，維持插圖', !!(a2 && !a2.img));
  await p.click('#tab-spots'); await p.waitForTimeout(500);
  await shot(p, 'A-spots-after-add');
  if (process.env.REAL_COMMONS) { // the real Wikimedia Commons (only reachable from GitHub's servers): a real place must be found, with licence + author
    const c3 = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', hasTouch: true }); const p3 = await open(c3);
    await p3.click('#tab-plan'); await p3.click('[data-add]'); await p3.waitForTimeout(500); await p3.fill('#f_name', '札幌市時計台'); await p3.click('#dlg [data-save]');
    let a3 = null; for (let i = 0; i < 30 && !(a3 && a3.img); i++) { await p3.waitForTimeout(1000); a3 = ((await LS(p3)).add || []).find(x => x.name === '札幌市時計台'); }
    ok('A13 真實 Wikimedia Commons：新增「札幌市時計台」自動找到並儲存正確照片（含作者、授權、來源）', !!(a3 && a3.img && /時計台|clock.?tower/i.test(a3.img.title) && a3.img.lic && a3.img.author && /commons\.wikimedia\.org/.test(a3.img.src)), a3 && a3.img ? `${a3.img.title}｜${a3.img.author}｜${a3.img.lic}` : '沒有照片');
    await p3.click('#tab-spots'); await p3.waitForTimeout(1500); await shot(p3, 'A13-real-commons'); await c3.close();
  }
  // ---------- B. tap to edit (清單 mode) ----------
  ok('B1 景點清單沒有獨立的鉛筆按鈕', (await p.$$eval('#spotList .edbtn', a => a.filter(e => e.offsetParent).length)) === 0);
  ok('B1b 景點只有卡片／清單兩種檢視（沒有方塊模式）', (await p.$$eval('[data-spv],#spView,.spsq', a => a.length)) === 0 && (await p.$$eval('[data-v12v]', a => a.map(b => b.dataset.v12v).join(','))) === 'card,rows');
  await p.click('#spotList [data-sprow="13"] .sp7n'); await p.waitForTimeout(400);
  const open1 = await p.$eval('#dlg', d => d.open && d.dataset.k === 'ed' && document.getElementById('f_name').value);
  ok('B2 清單：點景點直接開編輯', !!open1, String(open1));
  await shot(p, 'B-view-rows');
  await p.evaluate(() => document.getElementById('dlg').close()); await p.waitForTimeout(200);
  await p.click('#spotList [data-sprow="13"] .v12ck'); await p.waitForTimeout(300);
  ok('B3 清單按完成勾選不會開編輯（沒有星星收藏）', !(await p.$eval('#dlg', d => d.open)) && (await p.evaluate(() => !!state.done['13'])) && (await p.$$('#spotList .sp7fav')).length === 0);
  await p.click('#spotList [data-sprow="13"] .v12ck'); await p.waitForTimeout(300);
  const nv = await p.$eval('#spotList [data-sprow="13"] .v11nv', a => a.tagName + ' ' + a.getAttribute('href')).catch(() => '');
  ok('B4 清單保留地圖（導航）按鈕，是連結、不會開編輯', /^A https:\/\/www\.google\.com\/maps\//.test(nv), nv);
  // cancel / unsaved / save
  await p.click('#spotList [data-sprow="13"] .sp7n'); await p.waitForTimeout(400);
  await p.fill('#f_name', '🐧 旭山動物園（改名測試）');
  await p.click('#dlg .ex3 [data-close]'); await p.waitForTimeout(300);
  ok('B5 有未儲存修改時關閉會提醒', await p.isVisible('#dlg .ed7conf'));
  await p.click('#dlg [data-ed7="drop"]'); await p.waitForTimeout(300);
  ok('B6 取消（放棄）不改原始資料', (await p.evaluate(() => ALL().find(x => x.id === '13').name)) === '🐧 旭山動物園一日遊');
  await p.click('#spotList [data-sprow="13"] .sp7n'); await p.waitForTimeout(400);
  const order = await p.evaluate(() => { const d = document.getElementById('dlg'), want = ['f_name', 'f_date', 'f_area', 'f_tseg', 'f_tr7', 'f_note', 'ph9big', 'v10go', 'data-save', 'data-pdel'];
    const pos = want.map(k => { const e = k.startsWith('data-') ? d.querySelector('[' + k + ']') : document.getElementById(k); return e ? [...d.querySelectorAll('*')].indexOf(e) : -1; });
    return { pos, sorted: pos.every((v, i) => v >= 0 && (i === 0 || v > pos[i - 1])) }; });
  ok('B7 編輯欄位順序：名稱→日期時間→地區分類→交通→備註→圖片→地圖→儲存→刪除', order.sorted, JSON.stringify(order.pos));
  const gone = await p.evaluate(() => ({ mapInput: !!(document.getElementById('f_map') && document.getElementById('f_map').offsetParent), mapBtns: document.querySelectorAll('#dlg .mapact,#f_mapfind,#f_mapgo').length, illu: [...document.querySelectorAll('#dlg button')].filter(b => /改用插圖|恢復預設/.test(b.textContent)).length, pv: document.getElementById('ph9big').getBoundingClientRect().height }));
  ok('B8 移除地圖網址欄位、重複地圖按鈕、改用插圖／恢復預設', !gone.mapInput && !gone.mapBtns && !gone.illu, JSON.stringify(gone));
  ok('B9 圖片預覽不佔大半畫面（高度 ≤ 200px）', gone.pv <= 200, Math.round(gone.pv) + 'px');
  await shot(p, 'B-dialog-top');
  await p.fill('#f_name', '🐧 旭山動物園一日遊（含白金青池）');
  await p.click('#dlg [data-save]'); await p.waitForTimeout(500);
  await p.click('#tab-plan'); await p.click('.date-btn[data-day="2026-12-22"]').catch(() => {}); await p.waitForTimeout(500);
  const inPlan = await p.$$eval('.timeline .pname', a => a.map(e => e.textContent));
  ok('B10 修改後每日行程同步更新、沒有重複', inPlan.filter(t => t.includes('旭山動物園一日遊（含白金青池）')).length === 1, inPlan.filter(t => t.includes('旭山')).join(' / '));
  await p.reload(); await p.waitForTimeout(2500);
  ok('B11 重新整理後修改仍在', (await p.evaluate(() => ALL().find(x => x.id === '13').name)) === '🐧 旭山動物園一日遊（含白金青池）');
  // day plan: tap the item opens the editor directly; done button does not
  await p.click('.date-btn[data-day="2026-12-22"]').catch(() => {}); await p.waitForTimeout(400);
  await p.click('.timeline .place[data-pid="13"] .pname'); await p.waitForTimeout(400);
  ok('B12 每日行程：點項目直接開編輯（不用先展開再按編輯）', await p.$eval('#dlg', d => d.open && document.getElementById('f_name').value.includes('旭山')));
  await p.evaluate(() => document.getElementById('dlg').close()); await p.waitForTimeout(200);
  const d0 = await p.evaluate(() => !!state.done['x11']);
  await p.click('.timeline .place[data-pid="x11"] .icon-btn.done'); await p.waitForTimeout(300);
  ok('B13 每日行程：完成按鈕只切換完成，不開編輯', !(await p.$eval('#dlg', d => d.open)) && (await p.evaluate(() => !!state.done['x11'])) !== d0);
  await p.click('.date-btn[data-day="2026-12-19"]').catch(() => {}); await p.waitForTimeout(300);
  await p.click('.stl .sl1 b'); await p.waitForTimeout(400);
  ok('B14 每日行程：點住宿列直接開住宿編輯', await p.$eval('#dlg', d => d.open));
  await p.evaluate(() => document.getElementById('dlg').close());
  await c.close();
  // ---------- C. ledger ----------
  c = await ctxFor(br, 390); p = await open(c);
  await p.click('#tab-ledger'); await p.waitForTimeout(500);
  const before = await p.evaluate(() => { const k = calc(); return { n: M.exp.length, tot: M.exp.reduce((a, x) => a + k.tw(x), 0) }; });
  ok('C1 只有一個「＋ 記一筆」', (await p.$$eval('#ledger .bigadd,#ledger [data-fab]', a => a.filter(e => e.offsetParent).length)) === 1);
  await p.click('#ledger .bigadd'); await p.waitForTimeout(400);
  await p.fill('#q2_n', '拉麵'); await p.click('[data-q2c="¥"]'); await p.fill('#q2_a', '2400'); await p.click('[data-q2p="0"]'); await p.click('[data-q2s="both"]');
  await shot(p, 'C-add-form');
  await p.click('[data-q2sc]'); await p.waitForTimeout(600);
  let L = await p.evaluate(() => { const k = calc(); return { n: M.exp.length, paid: k.paid, bear: k.bear, top: M.exp[0] }; });
  ok('C2 新增一筆（¥2,400 豬豬付、平分）並依原本匯率計算', L.n === before.n + 1 && Math.round(L.paid[0]) === 504 && Math.round(L.bear[0]) === 252 && Math.round(L.bear[1]) === 252, JSON.stringify({ paid: L.paid, bear: L.bear }));
  const sum = await p.$eval('#ledger .sumc', e => e.innerText);
  ok('C3 總覽有總支出、最後結算（誰付給誰、金額）、各自應分攤', /總支出/.test(sum) && /應分攤 NT\$252/.test(sum) && /山羊\s*→ 付給\s*豬豬/.test(sum) && /NT\$252/.test(sum), sum.replace(/\n/g, ' / '));
  ok('C4 明細沒有鉛筆／垃圾桶按鈕', (await p.$$eval('#ledger .x7a', a => a.length)) === 0);
  const row = await p.$eval('#ledger button.xr', e => { let h = e.closest('.xrow7').previousElementSibling; while (h && !h.classList.contains('v12dh')) h = h.previousElementSibling; return (h ? h.innerText + ' / ' : '') + e.innerText.replace(/\n/g, ' / '); });
  ok('C5 每筆顯示項目、金額、日期（當天分組標題）、付款人', /拉麵/.test(row) && /¥2,400/.test(row) && /12\/19/.test(row) && /豬豬 付/.test(row), row);
  await shot(p, 'C-ledger');
  await p.click('#ledger button.xr'); await p.waitForTimeout(400);
  ok('C6 點明細直接開編輯', await p.$eval('#dlg', d => d.open && d.dataset.k === 'xe'));
  await p.fill('#x_a', '3000'); await p.click('#dlg [data-xsave]'); await p.waitForTimeout(500);
  L = await p.evaluate(() => { const k = calc(); return { a: M.exp.find(x => x.n === '拉麵').a, bear: k.bear }; });
  ok('C7 編輯金額後重新計算', L.a === 3000 && Math.round(L.bear[0]) === 315, JSON.stringify(L));
  await p.reload(); await p.waitForTimeout(2000); await p.click('#tab-ledger'); await p.waitForTimeout(400);
  ok('C8 重新整理後記帳保留', await p.evaluate(() => M.exp.some(x => x.n === '拉麵' && x.a === 3000)));
  await p.click('#ledger button.xr'); await p.waitForTimeout(400);
  await p.click('#dlg [data-xdel]'); await p.waitForTimeout(400);
  const stillOpen = await p.evaluate(() => M.exp.some(x => x.n === '拉麵'));
  if (stillOpen) { const conf = await p.$('#dlg [data-xdel], .delconf button, [data-delok], [data-okdel]'); const btns = await p.$$eval('#dlg button', a => a.map(b => b.textContent.trim()).filter(Boolean)); const yes = await p.$('xpath=//dialog[@id="dlg"]//button[contains(.,"刪除") and not(@data-xsave)]'); if (yes) await yes.click(); await p.waitForTimeout(500); R.push('  （刪除需要再確認一次：' + btns.join('、') + '）'); }
  ok('C9 刪除一筆（有確認）', !(await p.evaluate(() => M.exp.some(x => x.n === '拉麵'))));
  await c.close();
  // ---------- D. checklists ----------
  c = await ctxFor(br, 390); p = await open(c);
  await p.click('#tab-memo'); await p.waitForTimeout(500);
  for (const t of ['pk', 'sh']) {
    await p.click(`[data-mt="${t}"]`); await p.waitForTimeout(400);
    if (!(await p.$('#memoBox .row.ckr'))) { const add = await p.$('#memoBox [data-sug]'); if (add) { await add.click(); await p.waitForTimeout(500); } }
    if (!(await p.$('#memoBox .row.ckr'))) { ok(`D0 ${t} 清單有項目可測`, false); continue; }
    const id = await p.$eval('#memoBox .row.ckr .ck', b => b.dataset.lt);
    const cnt0 = await p.$eval('#memoBox .side-card h3 small', e => e.textContent);
    await shot(p, `D-${t}-before`);
    await p.click(`#memoBox [data-lt="${id}"]`); await p.waitForTimeout(500);
    const st = await p.$eval(`#memoBox [data-lt="${id}"]`, b => { const r = b.closest('.row'), cs = getComputedStyle(r); return { ckd: r.classList.contains('ckd'), bg: cs.backgroundColor, tag: !!r.querySelector('.tag7'), strike: getComputedStyle(r.querySelector('.g')).textDecorationLine }; });
    const cnt1 = await p.$eval('#memoBox .side-card h3 small', e => e.textContent);
    ok(`D1 ${t === 'pk' ? '行李' : '購物'}：勾選後整列綠色、✓、已完成標籤、不只刪除線`, st.ckd && /rgb\(207, 229, 195\)/.test(st.bg) && st.tag && !/line-through/.test(st.strike), JSON.stringify(st));
    ok(`D2 ${t === 'pk' ? '行李' : '購物'}：完成數量同步更新`, cnt0 !== cnt1, `${cnt0} → ${cnt1}`);
    await shot(p, `D-${t}-after`);
    await p.reload(); await p.waitForTimeout(2000); await p.click('#tab-memo'); await p.click(`[data-mt="${t}"]`); await p.waitForTimeout(400);
    ok(`D3 ${t === 'pk' ? '行李' : '購物'}：重新整理後完成狀態和顏色保留`, await p.$eval(`#memoBox [data-lt="${id}"]`, b => b.closest('.row').classList.contains('ckd')));
    await p.click(`#memoBox [data-lt="${id}"]`); await p.waitForTimeout(500);
    ok(`D4 ${t === 'pk' ? '行李' : '購物'}：再點一次取消完成，項目沒有被刪`, await p.$eval(`#memoBox [data-lt="${id}"]`, b => !b.closest('.row').classList.contains('ckd')));
  }
  console.log('errors', p.errs);
  ok('D5 沒有程式錯誤', !p.errs.length, p.errs.join(' / '));
  await c.close();
  // ---------- F. notes autosave, Excel export → import (preview), in-app backup download ----------
  c = await ctxFor(br, 390); p = await open(c);
  await p.click('#tab-plan'); await p.waitForTimeout(300);
  const det = await p.$('details:has(#dmemo) > summary'); if (det) { await det.click(); await p.waitForTimeout(300); }
  await p.fill('#dmemo', '測試備忘：記得帶護照'); await p.waitForTimeout(1500);
  await p.reload(); await p.waitForTimeout(2000);
  ok('F1 今日備忘自動儲存，重新整理後還在', await p.evaluate(() => Object.values(M.dn || {}).includes('測試備忘：記得帶護照')));
  await p.click('#tab-ledger'); await p.waitForTimeout(400);
  ok('F1b 記帳頁沒有重複的 Excel 按鈕（統一在設定裡）', (await p.$$eval('#ledger [data-xlsx]', a => a.filter(e => e.offsetParent).length)) === 0);
  await p.evaluate(() => openSettings()); await p.waitForTimeout(500);
  const [dlx] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), p.click('#dlg .xl8 [data-xlsx]')]);
  const xf = path.join(OUT, 'export.xlsx'); await dlx.saveAs(xf);
  const sz = fs.statSync(xf).size, zipOK = fs.readFileSync(xf).slice(0, 2).toString() === 'PK';
  ok('F2 Excel 匯出（下載 .xlsx）', sz > 2000 && zipOK, `${dlx.suggestedFilename()} ${sz} bytes`);
  const n0 = await p.evaluate(() => ({ s: ALL().length, e: M.exp.length }));
  await p.evaluate(() => { const i = document.getElementById('xin'); if (!i) { const b = [...document.querySelectorAll('button')].find(x => /設定|⚙/.test(x.textContent + (x.getAttribute('aria-label') || ''))); if (b) b.click(); } });
  await p.waitForTimeout(500);
  if (await p.$('#xin')) {
    await p.setInputFiles('#xin', xf); await p.waitForTimeout(2500);
    const prev = await p.evaluate(() => { const d = document.getElementById('dlg'); return d.open ? d.dataset.k + '｜' + (d.querySelector('.imp8s') || d).innerText.replace(/\s+/g, ' ').slice(0, 120) : 'closed'; });
    await shot(p, 'F-import-preview');
    const n1 = await p.evaluate(() => ({ s: ALL().length, e: M.exp.length }));
    ok('F3 Excel 匯入：先顯示預覽、不會立即覆蓋資料', /imp/.test(prev) && n1.s === n0.s && n1.e === n0.e, prev);
    await p.evaluate(() => document.getElementById('dlg').close());
  } else ok('F3 Excel 匯入：找到上傳欄位', false);
  const bkb = await p.$('[data-bk]');
  if (!bkb) await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /⚙/.test(x.textContent) || /設定/.test(x.getAttribute('aria-label') || '')); if (b) b.click(); });
  await p.waitForTimeout(400);
  const [dlb] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), p.evaluate(() => document.querySelector('[data-bk]').click())]);
  const bf = path.join(OUT, 'backup.json'); await dlb.saveAs(bf);
  let bj = null; try { bj = JSON.parse(fs.readFileSync(bf, 'utf8')); } catch (_) {}
  ok('F4 App 內「下載備份」可用，內容含行程／記帳／清單', !!bj && JSON.stringify(bj).includes('測試備忘：記得帶護照'), dlb.suggestedFilename());
  await c.close();
  // ---------- E. layout at phone widths (and 125% text = same phone at 125% zoom) ----------
  for (const [w, z] of [[375, 1], [390, 1], [430, 1], [375, 1.25], [390, 1.25]]) {
    c = await ctxFor(br, w, z); p = await open(c);
    const lab = `${w}px${z > 1 ? '＋文字 125%' : ''}`;
    const probs = [];
    for (const tab of ['plan', 'spots', 'ledger', 'memo']) {
      await p.click('#tab-' + tab); await p.waitForTimeout(500);
      const sw = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (sw > 0) probs.push(`${tab} 橫向捲動 ${sw}px`);
      probs.push(...(await overflow(p)).map(x => tab + '：' + x));
      await p.screenshot({ path: path.join(OUT, `E-${w}${z > 1 ? '-125' : ''}-${tab}.png`), fullPage: false });
    }
    await p.click('#tab-spots'); await p.waitForTimeout(300); await p.click('#spotList [data-sprow] .sp7n'); await p.waitForTimeout(500);
    probs.push(...(await overflow(p)).map(x => 'dialog：' + x));
    // phone keyboard: with the name field focused and the visible height cut to ~55%, 儲存 stays reachable (sticky bar)
    await p.setViewportSize({ width: Math.round(w / z), height: Math.round(470 / z) }); await p.focus('#f_name'); await p.waitForTimeout(300);
    const kb = await p.evaluate(() => { const s = document.querySelector('#dlg [data-save]').getBoundingClientRect(); return { top: Math.round(s.top), bottom: Math.round(s.bottom), vh: innerHeight }; });
    if (kb.bottom > kb.vh + 1) probs.push('鍵盤打開時儲存按鈕被遮住 ' + JSON.stringify(kb));
    await p.screenshot({ path: path.join(OUT, `E-${w}${z > 1 ? '-125' : ''}-dialog-keyboard.png`) });
    ok(`E ${lab}：沒有橫向捲動、文字不出框、按鈕不被鍵盤遮住`, !probs.length, probs.slice(0, 8).join('；'));
    await c.close();
  }
  await br.close();
  fs.writeFileSync(path.join(OUT, 'result.txt'), R.join('\n') + '\n');
  console.log(`\n${R.filter(x => x.startsWith('PASS')).length} PASS, ${bad} FAIL`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
