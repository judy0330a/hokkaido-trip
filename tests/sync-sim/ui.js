// UI checks for the spots page and icons (phone-sized browser; not a real phone).
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { phone, enableSync, quit, until, cloud } = require('./lib');
const PASS = d => ({ status: 'PASS', detail: d }), FAIL = d => ({ status: 'FAIL', detail: d });
// a tiny real PNG (red 2x2) written to an ASCII path for the file picker
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDK+mmyAAAAABJRU5ErkJggg==', 'base64');
const toSpots = async ph => { await ph.p.click('nav button:has-text("景點")'); await ph.p.waitForTimeout(300); await ph.p.click('[data-v12v="rows"]'); await ph.p.waitForTimeout(200); };
module.exports = [
{
  id: 'U-01', issue: '景點畫面', title: 'v12：景點有卡片／清單兩種檢視（沒有方塊）；清單每列 ≥44px、點一下開編輯；切換與開關頁面不寫入行程資料',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await toSpots(A);
    const mBefore = await A.p.evaluate(() => localStorage.getItem('hokkaido-winter-journal-v2'));
    const d0 = await A.p.evaluate(() => ({ sw: document.querySelectorAll('[data-spv],#spView,.spsq').length, modes: [...document.querySelectorAll('[data-v12v]')].map(b => b.dataset.v12v).join(','), grid: !!document.getElementById('spotGrid').offsetParent,
      rows: [...document.querySelectorAll('#spotList [data-sprow]')].filter(r => r.offsetParent && r.getBoundingClientRect().height >= 44).length,
      thumbs: document.querySelectorAll('#spotList [data-sprow] .sp7ic').length,
      want: ALL().filter(p => !String(p.id).startsWith('x') && p.type !== '交通').length }));
    await A.p.click('#spotList [data-sprow] .sp7n'); await A.p.waitForTimeout(300);
    const opened = await A.p.evaluate(() => { const d = document.getElementById('dlg'); return d.open && d.dataset.k === 'ed'; });
    await A.p.evaluate(() => document.getElementById('dlg').close());
    const st = await quit(A); const A2 = await phone(br, S, 'A', st); await toSpots(A2);
    const mAfter = await A2.p.evaluate(() => localStorage.getItem('hokkaido-winter-journal-v2'));
    const ok = d0.sw === 0 && d0.modes === 'card,rows' && !d0.grid && d0.rows === d0.want && d0.thumbs === d0.want && opened && mBefore === mAfter;
    return ok ? PASS(`卡片／清單兩種檢視、沒有方塊；${d0.rows} 列景點（每列 ≥44px、都有小圖），點一下開編輯；行程資料未改變`) : FAIL(JSON.stringify({ ...d0, opened, same: mBefore === mAfter }));
  },
},
{
  id: 'U-02', issue: '照片', title: '編輯景點選照片：按「取消」不改資料；按「儲存」後顯示照片、重開仍在、同步到另一支手機',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await enableSync(A);
    const B = await phone(br, S, 'B'); await enableSync(B);
    await toSpots(A);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pic-')), f = path.join(dir, 'pic.png'); fs.writeFileSync(f, PNG);
    const id = await A.p.evaluate(() => document.querySelector('#spotList [data-sprow]').dataset.sprow);
    const pic = () => A.p.evaluate(i => !!(ALL().find(x => x.id === i) || {}).pic, id);
    // cancel
    // the picture block: 「上傳照片」 (#phIn9) → preview in #ph9big; closing with a change asks first → 「放棄修改」
    await A.p.click(`#spotList [data-sprow="${id}"] .sp7n`); await A.p.waitForSelector('#phIn9', { state: 'attached' }); // v11: tap the row itself
    await A.p.setInputFiles('#phIn9', f); await A.p.waitForSelector('#ph9big img[src^="data:image"]');
    await A.p.click('#dlg .dlx5, #dlg [data-close]'); await A.p.waitForTimeout(300);
    if (await A.p.$('[data-ed7="drop"]')) await A.p.click('[data-ed7="drop"]');
    await A.p.waitForTimeout(300);
    const afterCancel = await pic();
    // save
    await A.p.click(`#spotList [data-sprow="${id}"] .sp7n`); await A.p.waitForSelector('#phIn9', { state: 'attached' }); // v11: tap the row itself
    await A.p.setInputFiles('#phIn9', f); await A.p.waitForSelector('#ph9big img[src^="data:image"]');
    await A.p.click('#dlg [data-save]'); await A.p.waitForTimeout(500);
    const saved = await pic(), shown = await A.p.evaluate(i => { const im = document.querySelector(`#spotList [data-sprow="${i}"] .sp7ic img`); return !!im && im.src.startsWith('data:image'); }, id);
    const onB = await until(() => B.p.evaluate(i => !!(ALL().find(x => x.id === i) || {}).pic, id), 4000);
    const st = await quit(A); const A2 = await phone(br, S, 'A', st);
    const kept = await A2.p.evaluate(i => !!(ALL().find(x => x.id === i) || {}).pic, id);
    const ok = !afterCancel && saved && shown && onB && kept;
    return ok ? PASS('取消後沒有照片；儲存後卡片顯示照片、B 收到、A 重開仍在') : FAIL(JSON.stringify({ afterCancel, saved, shown, onB, kept }));
  },
},
{
  id: 'U-03', issue: '刪除/復原', title: '刪除後的「復原」提示倒數 3 秒後自動消失；3 秒內按「復原」資料回來',
  async run(br, S) {
    const A = await phone(br, S, 'A');
    const n0 = await A.p.evaluate(() => M.exp.length);
    await A.p.evaluate(() => { M.exp = M.exp.slice(1); sv(); });
    await A.p.waitForSelector('#v2toast.on [data-v2t]', { timeout: 2000 });
    const txt = await A.p.$eval('#v2toast', e => e.textContent);
    await A.p.waitForTimeout(3400);
    const gone = await A.p.evaluate(() => !document.getElementById('v2toast').classList.contains('on'));
    await A.p.evaluate(() => { M.exp = M.exp.slice(1); sv(); });
    await A.p.waitForSelector('#v2toast.on [data-v2t]', { timeout: 2000 });
    await A.p.waitForTimeout(1500); await A.p.click('#v2toast [data-v2t]'); await A.p.waitForTimeout(400);
    const n1 = await A.p.evaluate(() => M.exp.length);
    return /（3）/.test(txt) && gone && n1 === n0 - 1 ? PASS(`顯示「${txt}」，3 秒後消失；第二次在 1.5 秒時按復原，資料回來`) : FAIL(JSON.stringify({ txt, gone, n0, n1 }));
  },
},
{
  id: 'U-04', issue: '圖示', title: '所有分頁與編輯視窗不再出現 ✎／✏️ 鉛筆字元；編輯按鈕都有圖示＋「編輯」文字',
  async run(br, S) {
    const A = await phone(br, S, 'A'); const bad = [];
    for (const t of ['行程', '景點', '記帳', '清單']) {
      await A.p.click(`nav button:has-text("${t}")`); await A.p.waitForTimeout(300);
      await A.p.evaluate(() => document.querySelectorAll('details').forEach(d => d.open = true)); await A.p.waitForTimeout(300);
      const r = await A.p.evaluate(() => [...document.querySelectorAll('button,a,label,.edt')].filter(b => b.offsetParent && /✎|✏/.test(b.textContent)).map(b => b.outerHTML.slice(0, 80)));
      r.forEach(x => bad.push(t + '：' + x));
    }
    await toSpots(A); await A.p.click('#spotList [data-sprow] .sp7n'); await A.p.waitForTimeout(300); // v11: tap the row itself
    const d = await A.p.evaluate(() => [...document.querySelectorAll('#dlg button,#dlg .edt')].filter(b => /✎|✏/.test(b.textContent)).length);
    const ed = await A.p.evaluate(() => [...document.querySelectorAll('.edbtn')].filter(b => b.offsetParent).every(b => b.querySelector('svg.ic6') && /編輯/.test(b.textContent)));
    return !bad.length && !d && ed ? PASS('四個分頁與編輯視窗都沒有鉛筆字元；編輯按鈕都是 SVG 圖示＋文字') : FAIL((bad.slice(0, 4).join(' / ') || '') + ` 視窗內=${d} 圖示+文字=${ed}`);
  },
},
];
