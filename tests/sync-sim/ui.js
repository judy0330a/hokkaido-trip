// UI checks for the spots page and icons (phone-sized browser; not a real phone).
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { phone, enableSync, quit, until, cloud } = require('./lib');
const PASS = d => ({ status: 'PASS', detail: d }), FAIL = d => ({ status: 'FAIL', detail: d });
// a tiny real PNG (red 2x2) written to an ASCII path for the file picker
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDK+mmyAAAAABJRU5ErkJggg==', 'base64');
const toSpots = async ph => { await ph.p.click('nav button:has-text("景點")'); await ph.p.waitForTimeout(300); };
module.exports = [
{
  id: 'U-01', issue: '景點畫面', title: '「橫條詳細｜方形圖片」切換：一鍵切換、重開後記得、不寫入行程資料（不同步）、捲動位置保留',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await toSpots(A);
    const d0 = await A.p.evaluate(() => ({ list: document.getElementById('spotGrid').classList.contains('splist'), n: document.querySelectorAll('#spotGrid .spot-card .spth').length, cards: document.querySelectorAll('#spotGrid .spot-card').length }));
    await A.p.evaluate(() => window.scrollTo(0, 900)); await A.p.waitForTimeout(200);
    const first = async () => A.p.evaluate(() => { for (const c of document.querySelectorAll('#spotGrid .spot-card')) { const r = c.getBoundingClientRect(); if (r.bottom > 70) return [c.dataset.sid, Math.round(r.top)]; } });
    const [sid, top] = await first();
    const mBefore = await A.p.evaluate(() => localStorage.getItem('hokkaido-winter-journal-v2'));
    await A.p.click('[data-spv="sq"]'); await A.p.waitForTimeout(300);
    const sq = await A.p.evaluate(() => document.getElementById('spotGrid').classList.contains('spsq'));
    const cols = await A.p.evaluate(() => getComputedStyle(document.getElementById('spotGrid')).gridTemplateColumns.split(' ').length);
    const top2 = await A.p.evaluate(s => Math.round(document.querySelector(`#spotGrid [data-sid="${CSS.escape(s)}"]`).getBoundingClientRect().top), sid);
    // v10: no separate 編輯 button any more – every card is itself the (≥44px) tap target that opens the editor
    const edVisible = await A.p.evaluate(() => [...document.querySelectorAll('#spotGrid .spot-card[data-sid][role="button"]')].filter(c => c.offsetParent && c.getBoundingClientRect().height >= 44).length);
    const mAfter = await A.p.evaluate(() => localStorage.getItem('hokkaido-winter-journal-v2'));
    const st = await quit(A); const A2 = await phone(br, S, 'A', st); await toSpots(A2);
    const kept = await A2.p.evaluate(() => document.getElementById('spotGrid').classList.contains('spsq'));
    const ok = d0.list && d0.n === d0.cards && d0.cards > 0 && sq && cols === 2 && Math.abs(top2 - top) <= 2 && edVisible === d0.cards && mBefore === mAfter && kept;
    return ok ? PASS(`預設橫條、${d0.cards} 張卡都有圖；切換後 2 欄方形，同一張卡留在原高度（${top}→${top2}px）；每張卡本身就是 ≥44px、點一下開編輯的按鈕；行程資料未改變；重開後仍是方形`) : FAIL(JSON.stringify({ d0, sq, cols, top, top2, edVisible, same: mBefore === mAfter, kept }));
  },
},
{
  id: 'U-02', issue: '照片', title: '編輯景點選照片：按「取消」不改資料；按「儲存」後顯示照片、重開仍在、同步到另一支手機',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await enableSync(A);
    const B = await phone(br, S, 'B'); await enableSync(B);
    await toSpots(A);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pic-')), f = path.join(dir, 'pic.png'); fs.writeFileSync(f, PNG);
    const id = await A.p.evaluate(() => document.querySelector('#spotGrid .spot-card').dataset.sid);
    const pic = () => A.p.evaluate(i => !!(ALL().find(x => x.id === i) || {}).pic, id);
    // cancel
    // the picture block: 「上傳照片」 (#phIn9) → preview in #ph9big; closing with a change asks first → 「放棄修改」
    await A.p.click(`#spotGrid .spot-card[data-sid="${id}"] h3`); await A.p.waitForSelector('#phIn9', { state: 'attached' }); // v10: tap the card itself
    await A.p.setInputFiles('#phIn9', f); await A.p.waitForSelector('#ph9big img[src^="data:image"]');
    await A.p.click('#dlg .dlx5, #dlg [data-close]'); await A.p.waitForTimeout(300);
    if (await A.p.$('[data-ed7="drop"]')) await A.p.click('[data-ed7="drop"]');
    await A.p.waitForTimeout(300);
    const afterCancel = await pic();
    // save
    await A.p.click(`#spotGrid .spot-card[data-sid="${id}"] h3`); await A.p.waitForSelector('#phIn9', { state: 'attached' }); // v10: tap the card itself
    await A.p.setInputFiles('#phIn9', f); await A.p.waitForSelector('#ph9big img[src^="data:image"]');
    await A.p.click('#dlg [data-save]'); await A.p.waitForTimeout(500);
    const saved = await pic(), shown = await A.p.evaluate(i => { const im = document.querySelector(`#spotGrid [data-sid="${i}"] .spth img`); return !!im && im.src.startsWith('data:image'); }, id);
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
    await A.p.click('nav button:has-text("景點")'); await A.p.click('#spotGrid .spot-card[data-sid] h3'); await A.p.waitForTimeout(300); // v10: tap the card itself
    const d = await A.p.evaluate(() => [...document.querySelectorAll('#dlg button,#dlg .edt')].filter(b => /✎|✏/.test(b.textContent)).length);
    const ed = await A.p.evaluate(() => [...document.querySelectorAll('.edbtn')].filter(b => b.offsetParent).every(b => b.querySelector('svg.ic6') && /編輯/.test(b.textContent)));
    return !bad.length && !d && ed ? PASS('四個分頁與編輯視窗都沒有鉛筆字元；編輯按鈕都是 SVG 圖示＋文字') : FAIL((bad.slice(0, 4).join(' / ') || '') + ` 視窗內=${d} 圖示+文字=${ed}`);
  },
},
];
