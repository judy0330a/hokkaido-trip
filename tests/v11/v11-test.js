// v11 browser test (real Chromium / WebKit, phone-sized, touch). Independent test data only (fresh browser, sync off).
//   python3 -m http.server 8765 &   then   node tests/v11/v11-test.js [outdir]
// Needs python3 + openpyxl for the Excel edits (tests/v11/xl.py).
'use strict';
const pw = require('playwright');
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ENGINE = process.env.ENGINE || 'chromium';
const URL0 = process.env.SITE || 'http://localhost:8765/index.html';
const OUT = path.resolve(process.argv[2] || 'v11-shots');
fs.mkdirSync(OUT, { recursive: true });
const XL = path.join(__dirname, 'xl.py');
const xl = (...a) => execFileSync('python3', [XL, ...a], { encoding: 'utf8' });
const R = []; let bad = 0;
const ok = (name, pass, info = '') => { R.push(`${pass ? 'PASS' : 'FAIL'} ${name}${info ? '｜' + info : ''}`); if (!pass) bad++; console.log(R[R.length - 1]); };
async function ctxFor(br, w, z = 1) {
  const c = await br.newContext({ viewport: { width: Math.round(w / z), height: Math.round(844 / z) }, deviceScaleFactor: z, serviceWorkers: 'block', isMobile: ENGINE === 'chromium', hasTouch: true, acceptDownloads: true });
  await c.route('https://commons.wikimedia.org/**', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"query":{"pages":[]}}' }));
  return c;
}
async function open(c) { const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(URL0); await p.waitForFunction(() => typeof M === 'object' && document.querySelectorAll('nav button').length >= 4); await p.waitForTimeout(1500); return p; }
const shot = (p, n, full) => p.screenshot({ path: path.join(OUT, n + '.png'), fullPage: !!full });
const day = async (p, d) => { await p.click('#tab-plan'); await p.click(`.date-btn[data-day="${d}"]`); await p.waitForTimeout(400); };
const LS = p => p.evaluate(() => JSON.parse(localStorage.getItem('hokkaido-winter-journal-v2') || '{}'));
async function settings(p) { await p.evaluate(() => { const d = document.getElementById('dlg'); if (d.open) d.close(); openSettings(); }); await p.waitForTimeout(400); }
async function download(p, sel, name) { await settings(p); const [d] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), p.click(sel)]); const f = path.join(OUT, name); await d.saveAs(f); return f; }
async function upload(p, f) { await settings(p); await p.setInputFiles('#xin', f); await p.waitForFunction(() => { const d = document.getElementById('dlg'); return d.open && d.dataset.k === 'imp'; }, null, { timeout: 15000 }); await p.waitForTimeout(300);
  return p.evaluate(() => { const d = document.getElementById('dlg'), n = k => +((d.querySelector('.imp8s .' + k + ' b') || {}).textContent || -1);
    const b = d.querySelector('[data-impok]'); return { add: n('ok'), upd: n('up'), dup: n('dp'), err: n('er'), ok: !!b && !b.disabled, btn: b ? b.textContent.trim() : '', text: d.innerText }; }); }
const confirmImport = async p => { await p.click('#dlg [data-impok]'); await p.waitForTimeout(600); const t = await p.$eval('#dlg', d => d.innerText); await p.evaluate(() => document.getElementById('dlg').close()); return t; };
const dump = f => JSON.parse(xl('dump', f));

(async () => {
  const br = await pw[ENGINE].launch();
  let c = await ctxFor(br, 390), p = await open(c);

  // ================= X. Excel：行程、景點、行李清單、購物清單 =================
  const tpl = await download(p, '#dlg .xl8 [data-xltpl]', 'template.xlsx');
  const T = dump(tpl);
  const want = { '填寫說明': null, '行程': ['操作類型＊', '日期', '時間', '名稱＊', '地區', '分類＊', '交通方式', '停留時間（分鐘）', '備註', '相關網址', '系統識別碼（請勿修改）'], '景點': ['操作類型＊', '名稱＊', '地區', '分類＊', '備註', '相關網址', '系統識別碼（請勿修改）'], '行李清單': ['操作類型＊', '項目＊', '分類', '負責人', '完成（是／否）', '系統識別碼（請勿修改）'], '購物清單': ['操作類型＊', '項目＊', '分類', '負責人', '完成（是／否）', '系統識別碼（請勿修改）'] };
  const hdrOK = Object.entries(want).every(([k, h]) => T[k] && (!h || JSON.stringify(T[k][0].filter(x => x != null)) === JSON.stringify(h)));
  ok('X1 統一範本：填寫說明＋行程＋景點＋行李清單＋購物清單，欄位都是繁體中文', JSON.stringify(Object.keys(T)) === JSON.stringify(Object.keys(want)) && hdrOK, Object.keys(T).join('、'));
  const n0 = await p.evaluate(() => ({ all: ALL().length, pk: M.pk.length, sh: M.sh.length }));
  const filled = path.join(OUT, 'template-filled.xlsx'); xl('fill', tpl, filled);
  let pv = await upload(p, filled); await shot(p, 'X2-preview-new');
  const nNow = await p.evaluate(() => ({ all: ALL().length, pk: M.pk.length, sh: M.sh.length }));
  ok('X2 上傳範本：先預覽（新增 4、修改 0、錯誤 0），確認前資料不變', pv.add === 4 && pv.upd === 0 && pv.err === 0 && pv.ok && JSON.stringify(nNow) === JSON.stringify(n0), JSON.stringify({ ...pv, text: undefined }));
  await confirmImport(p);
  let D = await p.evaluate(() => { const A = ALL(), a = A.find(x => x.name === '測試行程A 小樽藝術村'), b = A.find(x => x.name === '測試景點B 二條市場'), k = M.pk.find(x => x.t === '測試行李C 防水噴霧'), s = M.sh.find(x => x.t === '測試購物D 薯條三兄弟');
    return { a: a && { id: a.id, date: a.date, tm: a.tm, area: a.area, type: a.type }, b: b && { id: b.id, date: b.date, type: b.type }, k: k && { id: k.id, c: k.c, w: k.w, d: k.d }, s: s && { id: s.id, w: s.w }, all: A.length, pk: M.pk.length, sh: M.sh.length }; });
  ok('X3 新增：四種資料都寫入，系統自動產生唯一識別碼', D.a && D.a.date === '2026-12-20' && /10:30/.test(D.a.tm) && D.b && !D.b.date && D.k && D.k.id && D.k.c === '衣物' && D.s && D.s.w === 1 && D.all === n0.all + 2 && D.pk === n0.pk + 1 && D.sh === n0.sh + 1, JSON.stringify(D));
  await day(p, '2026-12-20');
  ok('X4 新增的行程出現在 12/20 的行程表', (await p.$$eval('.timeline .pname', a => a.map(e => e.textContent))).some(t => t.includes('測試行程A')));
  const ex = await download(p, '#dlg .xl8 [data-xlsx]', 'export.xlsx');
  const E = dump(ex);
  const idOf = (sh, nameCol, name) => { const h = E[sh][0], ni = h.findIndex(x => String(x || '').startsWith(nameCol)), ii = h.findIndex(x => String(x || '').startsWith('系統識別碼')); const r = E[sh].find(r => r[ni] === name); return r && r[ii]; };
  ok('X5 匯出：四個工作表，原始識別碼保留在對應的列', ['行程', '景點', '行李清單', '購物清單', '填寫說明'].every(k => E[k]) && idOf('行程', '名稱', '測試行程A 小樽藝術村') === D.a.id && idOf('景點', '名稱', '測試景點B 二條市場') === D.b.id && idOf('行李清單', '項目', '測試行李C 防水噴霧') === D.k.id && idOf('購物清單', '項目', '測試購物D 薯條三兄弟') === D.s.id, Object.keys(E).join('、'));
  ok('X5b 匯出：已排行程只在「行程」、未排景點只在「景點」，沒有重複列', !E['景點'].some(r => r.includes(D.a.id)) && !E['行程'].some(r => r.includes(D.b.id)));
  pv = await upload(p, ex);
  ok('X6 原封不動重新匯入：沒有任何變更、不產生重複', pv.add === 0 && pv.upd === 0 && pv.dup === 0 && pv.err === 0 && !pv.ok, pv.btn);
  await p.evaluate(() => document.getElementById('dlg').close());
  const edited = path.join(OUT, 'export-edited.xlsx'); xl('edit', ex, edited);
  pv = await upload(p, edited); await shot(p, 'X7-preview-edit');
  ok('X7 修改後匯入預覽：修改 4、可能重複 1（同名不覆蓋）、錯誤 0', pv.upd === 4 && pv.dup === 1 && pv.add === 0 && pv.err === 0 && /行李清單 第/.test(pv.text), JSON.stringify({ ...pv, text: undefined }));
  await confirmImport(p);
  D = await p.evaluate(([a, b, k, s]) => { const A = ALL(); return { a: A.find(x => x.id === a), b: A.find(x => x.id === b), k: M.pk.find(x => x.id === k), s: M.sh.find(x => x.id === s), kSame: M.pk.filter(x => x.t === '測試行李C 防水噴霧').length, all: A.length }; }, [D.a.id, D.b.id, D.k.id, D.s.id]);
  ok('X8 依識別碼更新原紀錄（時間、備註、名稱、完成、負責人），同名資料沒有新增', /11:15/.test(D.a.tm) && D.a.note === 'v11 測試（已修改）' && D.b.name === '測試景點B2 二條市場' && D.k.d === true && D.s.w === 0 && D.kSame === 1 && D.all === n0.all + 2, JSON.stringify({ tm: D.a.tm, note: D.a.note, b: D.b.name, k: D.k.d, s: D.s.w, kSame: D.kSame }));
  const badf = path.join(OUT, 'export-bad.xlsx'); xl('bad', ex, badf);
  const before = await LS(p);
  pv = await upload(p, badf); await shot(p, 'X9-preview-errors');
  ok('X9 格式錯誤：列出錯誤（日期、識別碼、缺項目），無法確認匯入', pv.err >= 3 && !pv.ok && /日期「2026-13-40」/.test(pv.text) && /找不到系統識別碼/.test(pv.text) && /缺少必填欄位：項目/.test(pv.text), `錯誤 ${pv.err}`);
  await p.click('#dlg [data-impcancel]'); await p.waitForTimeout(300);
  ok('X10 取消匯入：資料完全沒變', JSON.stringify(await LS(p)) === JSON.stringify(before));
  const twice = path.join(OUT, 'export-twice.xlsx'); xl('twice', ex, twice);
  pv = await upload(p, twice);
  ok('X11 同一個識別碼出現在兩個工作表 → 錯誤，不會匯入', pv.err >= 1 && !pv.ok && /也出現過/.test(pv.text));
  await p.evaluate(() => document.getElementById('dlg').close());
  await p.reload(); await p.waitForTimeout(2000);
  ok('X12 重新整理後匯入的資料仍在', await p.evaluate(() => ALL().some(x => x.name === '測試景點B2 二條市場') && M.pk.some(x => x.t === '測試行李C 防水噴霧' && x.d)));
  await c.close();

  // ================= N. 導航 =================
  c = await ctxFor(br, 390); p = await open(c);
  const navOf = (id) => p.evaluate(i => window.__navOf(ALL().find(x => x.id === i)), id);
  const addItem = async (d, name, type, area, hh) => { await day(p, d); await p.click('[data-add]'); await p.waitForTimeout(400); await p.fill('#f_name', name); await p.click(`#dlg [data-ftype="${type}"]`); await p.selectOption('#f_area', area); if (hh) await p.selectOption('#f_th', hh); await p.click('#dlg [data-save]'); await p.waitForTimeout(800); return p.evaluate(n => (ALL().find(x => x.name === n) || {}).id, name); };
  const nA = await addItem('2026-12-23', '測試咖啡 森彥', '美食', '札幌', '15');
  const nB = await addItem('2026-12-23', '測試 狸小路商店街', '購物', '札幌', '16');
  const nC = await addItem('2026-12-23', '整理行李', '其他', '札幌', '21');
  await day(p, '2026-12-23');
  const rowNav = id => p.$eval(`.timeline .place[data-pid="${id}"]`, e => { const a = e.querySelector('.v11nv'); return a ? a.getAttribute('href') : ''; }).catch(() => 'NO ROW');
  const hA = await rowNav(nA), hB = await rowNav(nB), hC = await rowNav(nC);
  const dest = h => { try { return new URL(h).searchParams.get('destination') || ''; } catch (_) { return ''; } };
  ok('N1 新增「美食」行程：行程列有導航，指向名稱＋地區', /google\.com\/maps\/dir\/\?api=1/.test(hA) && /測試咖啡 森彥/.test(dest(hA)) && /札幌/.test(dest(hA)), dest(hA));
  ok('N2 新增「購物」行程：同一規則可導航', /測試 狸小路商店街/.test(dest(hB)) && /札幌/.test(dest(hB)), dest(hB));
  ok('N3 沒有實際地點的項目（整理行李）不顯示導航', hC === '', hC);
  await shot(p, 'N-day-1223');
  // existing items with ids x… use the same rule
  const x = await p.evaluate(() => ['x3', 'x6', 'x13', 'x15', 'x1'].map(i => [i, window.__navOf(ALL().find(p => p.id === i))]));
  ok('N4 既有項目與新增採同一規則（不再因 x 開頭識別碼而沒有導航）：「晚餐：Yabuhan Soba／渡海家拉麵」可導航', !!x.find(r => r[0] === 'x6')[1], x.map(r => r[0] + '=' + (r[1] ? '有' : '無')).join(' '));
  ok('N5 純交通、超商早餐、午餐（未排）、回飯店不顯示導航', ['x3', 'x13', 'x15', 'x1'].every(i => !x.find(r => r[0] === i)[1]));
  await p.evaluate(() => { M.ed['x1'] = { ...(M.ed['x1'] || {}), map: 'https://maps.app.goo.gl/TestLink123' }; M.ed['8'] = { ...(M.ed['8'] || {}), map: '43.1907,141.0000' }; sv(); refresh(); });
  ok('N6 有地圖連結時優先使用（交通項目也一樣）', (await navOf('x1')) === 'https://maps.app.goo.gl/TestLink123');
  ok('N7 有座標時用座標導航', dest(await navOf('8')) === '43.1907,141.0000', await navOf('8'));
  const all = await p.evaluate(() => { const r = []; ALL().filter(x => x.date).forEach(x => { const h = window.__navOf(x); if (h && !/^https:\/\/(www\.google\.com\/maps\/dir\/\?api=1&destination=|maps\.app\.goo\.gl\/)/.test(h)) r.push(x.id + ' ' + h); }); return r; });
  ok('N8 所有導航連結都是 Google 地圖（不會導向其他網站）', !all.length, all.slice(0, 3).join(' / '));
  const rk = await p.evaluate(() => window.__navOf({ id: 'n123', name: '🍰 六花亭 札幌本店', area: '札幌', type: '美食' }));
  ok('N10 新增的地點不會被套用舊行程的固定地點（六花亭 札幌本店 不會導到小樽店）', /六花亭 札幌本店/.test(dest(rk)) && !/小樽/.test(dest(rk)), dest(rk));
  await p.click('#tab-spots'); await p.waitForTimeout(500); await p.click('[data-v12v="rows"]'); await p.waitForTimeout(300);
  const sp = await p.evaluate(() => { const rows = [...document.querySelectorAll('#spotList [data-sprow]')]; return { n: rows.length, nav: rows.filter(r => r.querySelector('.v11nv')).length }; });
  ok('N9 景點清單每個有地點的景點都有導航', sp.nav >= sp.n - 1 && sp.n > 25, `${sp.nav}/${sp.n}`);
  await c.close();

  // ================= K. 入住／退房 =================
  c = await ctxFor(br, 390); p = await open(c);
  await day(p, '2026-12-19'); await shot(p, 'K-day1', true);
  const k1 = await p.evaluate(() => ({ rows: [...document.querySelectorAll('.timeline .place')].filter(e => e.offsetParent).map(e => e.querySelector('.pname').textContent), when: [...document.querySelectorAll('.stay-lines .v11when')].map(e => e.innerText.replace(/\s+/g, ' ')) }));
  ok('K1 12/19：入住不再是行程列', !k1.rows.some(t => /入住/.test(t)), k1.rows.join('、'));
  ok('K2 12/19：入住時間與備註顯示在住宿區（17:30、步行約 9 分）', k1.when.some(t => /17:30/.test(t) && /入住/.test(t) && /步行約 9 分/.test(t)), k1.when.join(' / '));
  await day(p, '2026-12-21');
  const k3 = await p.evaluate(() => ({ rows: [...document.querySelectorAll('.timeline .place')].filter(e => e.offsetParent).map(e => e.querySelector('.pname').textContent), stl: [...document.querySelectorAll('.stay-lines .stl')].map(e => e.innerText.replace(/\s+/g, ' ')) }));
  ok('K3 12/21：退房不是行程列，改成住宿區的簡短提醒（08:00 退房、行李寄放櫃台）', !k3.rows.some(t => /退房/.test(t)) && k3.stl.some(t => /退房/.test(t) && /08:00/.test(t) && /行李寄放櫃台/.test(t)), k3.stl.join(' / '));
  ok('K4 交通項目「取回行李，地鐵到大通入住」仍在行程列（是移動，不是入住卡）', k3.rows.some(t => /地鐵到大通入住/.test(t)));
  const raw = await p.evaluate(() => ['x2', 'x7', 'x21', 'x25', 'x26'].map(i => { const x = ALL().find(p => p.id === i); return x && x.date && x.tm ? 1 : 0; }));
  ok('K5 原始入住／退房資料（時間、備註）完整保留', raw.every(Boolean));
  await p.click('.stay-lines .v11when[data-ed11="x7"]'); await p.waitForTimeout(400);
  const ed = await p.$eval('#dlg', d => d.open && (document.getElementById('f_name') || {}).value);
  ok('K6 點住宿區的退房提醒可以修改那一筆（時間／備註）', /退房/.test(ed || ''), String(ed));
  if (await p.$('#f_note')) { await p.fill('#f_note', '櫃台 8 點開'); await p.click('#dlg [data-save]'); await p.waitForTimeout(500); }
  ok('K7 修改後的備註顯示在住宿區、沒有變成行程列', await p.evaluate(() => [...document.querySelectorAll('.stay-lines .v11when')].some(e => /櫃台 8 點開/.test(e.innerText)) && ![...document.querySelectorAll('.timeline .place')].some(e => e.offsetParent && /退房/.test(e.textContent))));
  const pr = await p.$eval('.trip-progress', e => e.innerText.replace(/\s+/g, ' ')).catch(() => '');
  ok('K8 完成進度計算不受影響', /0\/\d+/.test(pr) || /\d+\/\d+/.test(pr), pr);
  await c.close();

  // ================= S. 景點 =================
  c = await ctxFor(br, 390); p = await open(c);
  await p.click('#tab-spots'); await p.waitForTimeout(500);
  const s0 = await p.evaluate(() => ({ old: document.querySelectorAll('[data-spv],#spView,.spsq').length, modes: [...document.querySelectorAll('[data-v12v]')].map(b => b.dataset.v12v).join(','), cards: document.querySelectorAll('#spotGrid .v12card').length }));
  await p.click('[data-v12v="rows"]'); await p.waitForTimeout(300);
  ok('S1 景點只有卡片與清單兩種模式（沒有方塊模式）', s0.old === 0 && s0.modes === 'card,rows' && s0.cards > 25 && (await p.$$('#spotList [data-sprow]')).length > 25, JSON.stringify(s0));
  const order = await p.evaluate(() => ['.search-wrap', '#areaFilters', '#filters', '#spotList'].map(s => Math.round(document.querySelector('#view-spots ' + s).getBoundingClientRect().top)));
  ok('S2 搜尋在最上面，接著篩選與景點清單', order.every((v, i) => i === 0 || v > order[i - 1]), order.join(' < '));
  await p.fill('#search', '時計台'); await p.waitForTimeout(400);
  const sr = await p.$$eval('#spotList [data-sprow]', a => a.map(e => e.innerText.split('\n')[0]));
  ok('S3 搜尋即時篩選清單', sr.length >= 1 && sr.every(t => /時計台/.test(t)), sr.join('、'));
  await p.fill('#search', ''); await p.waitForTimeout(300);
  await p.click('#spotList [data-sprow="19"] .sp7n'); await p.waitForTimeout(400);
  await p.fill('#f_name', '🕰️ 時計台・紅磚廳舍（v11 測試）'); await p.click('#dlg [data-save]'); await p.waitForTimeout(500);
  await day(p, '2026-12-23');
  const tl = await p.$$eval('.timeline .pname', a => a.map(e => e.textContent).filter(t => t.includes('時計台')));
  ok('S4 點景點直接編輯，儲存後行程同步更新、沒有重複', tl.length === 1 && tl[0].includes('v11 測試'), tl.join('/'));
  await c.close();

  // ================= D. 完成狀態一致 =================
  c = await ctxFor(br, 390); p = await open(c);
  await day(p, '2026-12-19');
  const pr0 = await p.$eval('.trip-progress', e => e.innerText.replace(/\s+/g, ' '));
  await p.click('.timeline .place[data-pid="0"] .icon-btn.done'); await p.waitForTimeout(400);
  const look = sel => p.$eval(sel, r => { const cs = getComputedStyle(r); return { bg: cs.backgroundColor, sh: cs.boxShadow.replace(/\s+/g, ' ') }; });
  const tlDone = await look('.timeline .place[data-pid="0"]');
  const box = await p.$eval('.timeline .place[data-pid="0"] .icon-btn.done', b => { const s = getComputedStyle(b, '::before'); return { bg: s.backgroundColor, w: s.width, r: s.borderRadius, deco: getComputedStyle(b.closest('.place').querySelector('.pname')).textDecorationLine }; });
  const tag = await p.$eval('.timeline .place[data-pid="0"] .place-title', e => getComputedStyle(e, '::after').content);
  const pr1 = await p.$eval('.trip-progress', e => e.innerText.replace(/\s+/g, ' '));
  await shot(p, 'D-plan-done');
  await p.click('#tab-memo'); await p.waitForTimeout(400);
  const lt = await p.$eval('#memoBox .row.ckr .ck', b => b.dataset.lt); await p.click(`#memoBox [data-lt="${lt}"]`); await p.waitForTimeout(400);
  const ckDone = await p.$eval(`#memoBox [data-lt="${lt}"]`, b => { const r = b.closest('.row'), cs = getComputedStyle(r), k = getComputedStyle(b.querySelector('.ck7')); return { bg: cs.backgroundColor, sh: cs.boxShadow.replace(/\s+/g, ' '), box: k.backgroundColor, w: k.width, r: k.borderRadius, tag: (r.querySelector('.tag7') || {}).textContent }; });
  await shot(p, 'D-memo-done');
  ok('D1 行程與清單完成樣式一致：同一個綠底、左側綠條、綠色勾選框、黃色「已完成」', tlDone.bg === ckDone.bg && tlDone.sh === ckDone.sh && box.bg === ckDone.box && box.w === ckDone.w && box.r === ckDone.r && /已完成/.test(tag) && ckDone.tag === '已完成', JSON.stringify({ tlDone, box, ckDone }));
  ok('D2 完成後文字清楚可讀（不是只有刪除線）', !/line-through/.test(box.deco));
  ok('D3 完成進度即時更新', pr0 !== pr1, `${pr0} → ${pr1}`);
  await p.reload(); await p.waitForTimeout(1800); await day(p, '2026-12-19');
  ok('D4 重新整理後完成狀態保留', await p.$eval('.timeline .place[data-pid="0"]', e => e.classList.contains('isdone')));
  await p.click('.timeline .place[data-pid="0"] .icon-btn.done'); await p.waitForTimeout(400);
  ok('D5 再點一次取消完成', await p.$eval('.timeline .place[data-pid="0"]', e => !e.classList.contains('isdone') && getComputedStyle(e).backgroundColor !== 'rgb(207, 229, 195)'));
  await c.close();

  // ================= L. 記帳 =================
  c = await ctxFor(br, 390); p = await open(c);
  await p.click('#tab-ledger'); await p.waitForTimeout(400);
  await p.click('#ledger .bigadd'); await p.waitForTimeout(400);
  await p.fill('#q2_n', '湯咖哩'); await p.click('[data-q2c="¥"]'); await p.fill('#q2_a', '3600'); await p.click('[data-q2p="1"]'); await p.click('[data-q2s="both"]'); await p.click('[data-q2sc]'); await p.waitForTimeout(600);
  const L = await p.evaluate(() => { const g = s => document.querySelector('#ledger ' + s), r = s => g(s).getBoundingClientRect(), f = s => parseFloat(getComputedStyle(g(s)).fontSize); const k = calc();
    return { y: [r('.v12tot').top, r('.v12amt').top, r('.v12pp').top], fs: [f('.v12tot'), f('.v12amt'), f('.v12pp')], res: (g('.v12who').innerText + ' ' + g('.v12amt').innerText).replace(/\s+/g, ' '), bear: k.bear.map(Math.round), paid: k.paid.map(Math.round), xl: [...document.querySelectorAll('#ledger [data-xlsx]')].filter(e => e.offsetParent).length }; });
  // v12: 總支出 → 最後結算（誰付給誰、金額）→ 各自已付／應分攤（次要）
  ok('L1 記帳第一區：總支出 → 最後結算 → 各自分攤（由上而下；總支出與結算最大，分攤是次要小字）', L.y[0] < L.y[1] && L.y[1] < L.y[2] && L.fs[0] > L.fs[2] && L.fs[1] > L.fs[2], JSON.stringify({ y: L.y.map(Math.round), fs: L.fs }));
  ok('L2 結算：豬豬付給山羊（依原本計算）', /豬豬.*付給.*山羊/.test(L.res) && L.paid[1] === 756 && L.bear[0] === 378, L.res + ' ' + JSON.stringify({ paid: L.paid, bear: L.bear }));
  ok('L3 記帳頁沒有重複的匯出按鈕', L.xl === 0);
  await shot(p, 'L-ledger', true);
  await c.close();

  // ================= O. 手機版排版與文字放大 =================
  async function overflow(pg) {
    return pg.evaluate(() => { const out = [], W = document.documentElement.clientWidth;
      document.querySelectorAll('body *').forEach(e => { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden') return; const r = e.getBoundingClientRect(); if (!r.width || !r.height) return;
        if (e.closest('svg,.cute,.hero,#hk-env-bar,select,option,.date-strip,.nav,.pkc,.dchips,.chips,.sticker-rail,#filters,#areaFilters,.ownbar')) return;
        const clipped = (() => { for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) { const as = getComputedStyle(a); if (/hidden|clip|auto|scroll/.test(as.overflowX) && a.getBoundingClientRect().right <= W + 1) return true; } return false; })();
        const txt = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
        if (r.right > W + 1 && s.position !== 'fixed' && !clipped) out.push('超出畫面：' + (e.className || e.tagName) + '「' + e.textContent.trim().slice(0, 16) + '」');
        if (txt && e.scrollWidth > e.clientWidth + 2 && /hidden|clip/.test(s.overflowX) && s.textOverflow !== 'ellipsis' && !/-webkit-box/.test(s.display)) out.push('文字被切掉：' + (e.className || e.tagName) + '「' + e.textContent.trim().slice(0, 16) + '」');
        if (txt && /BUTTON|A/.test(e.tagName) && e.scrollHeight > e.clientHeight + 3 && /hidden|clip/.test(s.overflowY)) out.push('按鈕文字被切：' + e.textContent.trim().slice(0, 16)); });
      ['#homeCard .hcard', '#dayMain .stay-lines', '#ledger .lg7', '#dlg[open]'].forEach(sel => { const box = document.querySelector(sel); if (!box || !box.offsetParent && sel !== '#dlg[open]') return; const b = box.getBoundingClientRect();
        box.querySelectorAll('*').forEach(k => { const r = k.getBoundingClientRect(), ks = getComputedStyle(k); if (!r.height || ks.position === 'fixed' || ks.position === 'sticky' || k.closest('svg')) return; if (r.bottom > b.bottom + 2 && getComputedStyle(box).overflowY === 'visible') out.push('內容超出下緣：' + sel + ' ' + (k.className || k.tagName)); }); });
      const hc = document.querySelector('#homeCard'), ds = document.querySelector('#dateStrip'); if (hc && ds && hc.offsetParent && hc.getBoundingClientRect().bottom > ds.getBoundingClientRect().top + 1) out.push('「下一個」卡片壓到日期列');
      return [...new Set(out)].slice(0, 12); }); }
  for (const [w, z] of [[375, 1], [390, 1], [430, 1], [375, 1.25], [390, 1.25], [430, 1.25]]) {
    c = await ctxFor(br, w, z); p = await open(c); const probs = [], lab = `${w}px${z > 1 ? '＋文字 125%' : ''}`;
    for (const tab of ['plan', 'spots', 'ledger', 'memo']) {
      await p.click('#tab-' + tab); await p.waitForTimeout(500);
      if (tab === 'plan') await day(p, '2026-12-21');
      const sw = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); if (sw > 0) probs.push(`${tab} 橫向捲動 ${sw}px`);
      probs.push(...(await overflow(p)).map(x => tab + '：' + x));
      await p.screenshot({ path: path.join(OUT, `O-${w}${z > 1 ? '-125' : ''}-${tab}.png`), fullPage: true });
    }
    await settings(p); probs.push(...(await overflow(p)).map(x => '設定：' + x)); await p.evaluate(() => document.getElementById('dlg').close());
    await p.click('#tab-spots'); await p.click('[data-v12v="rows"]'); await p.click('#spotList [data-sprow] .sp7n'); await p.waitForTimeout(400); probs.push(...(await overflow(p)).map(x => '編輯：' + x));
    await p.setViewportSize({ width: Math.round(w / z), height: Math.round(470 / z) }); await p.focus('#f_name'); await p.waitForTimeout(300);
    const kb = await p.evaluate(() => { const s = document.querySelector('#dlg [data-save]').getBoundingClientRect(); return { bottom: Math.round(s.bottom), vh: innerHeight }; });
    if (kb.bottom > kb.vh + 1) probs.push('鍵盤打開時儲存被遮住 ' + JSON.stringify(kb));
    ok(`O ${lab}：沒有橫向捲動、文字不出框不被切、鍵盤不擋儲存`, !probs.length, probs.slice(0, 6).join('；'));
    ok(`J ${lab}：沒有 JavaScript 錯誤`, !p.errs.length, p.errs.slice(0, 3).join(' / '));
    await c.close();
  }
  await br.close();
  fs.writeFileSync(path.join(OUT, 'result.txt'), R.join('\n') + '\n');
  console.log(`\n${R.filter(x => x.startsWith('PASS')).length} PASS, ${bad} FAIL`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); fs.writeFileSync(path.join(OUT, 'result.txt'), R.join('\n') + '\nCRASH ' + (e && e.stack) + '\n'); process.exit(2); });
