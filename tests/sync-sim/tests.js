// Each test asserts the CORRECT behaviour. On the unfixed app the bug tests are expected to FAIL.
// Result: {status:'PASS'|'FAIL'|'BLOCKED', detail}
'use strict';
const { phone, enableSync, quit, offline, until, cloud, act, answer } = require('./lib');
const PASS = d => ({ status: 'PASS', detail: d }), FAIL = d => ({ status: 'FAIL', detail: d }), BLOCKED = d => ({ status: 'BLOCKED', detail: d });

module.exports = [
{
  id: 'SMOKE', issue: '—', title: '單機（未開同步）：各分頁可開啟、無 JS 錯誤',
  async run(br, S) {
    const A = await phone(br, S, 'A');
    for (const t of ['景點', '記帳', '清單', '行程']) { await A.p.click(`nav button:has-text("${t}")`); await A.p.waitForTimeout(200); }
    const ok = !A.errors.length && await A.p.$$eval('.place', a => a.length) > 0;
    return ok ? PASS('4 個分頁正常') : FAIL('錯誤：' + A.errors.join(' / '));
  },
},
{
  id: 'S1-a', issue: 'S1', title: '雙機：A 在清單打勾 → 雲端與 B 都看到',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await enableSync(A);
    const B = await phone(br, S, 'B'); await enableSync(B);
    const t = await A.p.evaluate(() => M.pk[0].t);
    await act.tickUI(A, 'pk', t);
    const local = await A.p.evaluate(t => M.pk.find(x => x.t === t).d, t);
    const c = await until(() => Object.values(cloud(S, 'pk') || {}).find(x => x.t === t)?.d === true, 3000);
    const b = await until(() => B.p.evaluate(t => M.pk.find(x => x.t === t).d, t), 2000);
    return c && b ? PASS('雲端與 B 都已勾選') : FAIL(`A 本機=${local}，雲端=${!!c}，B=${!!b}`);
  },
},
{
  id: 'S1-b', issue: 'S1', title: '單機開同步：用編輯視窗改記帳金額 → 上傳，重新開啟後仍在',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await enableSync(A);
    const id = await act.addExpense(A, { n: '咖啡', a: 500 });
    await until(() => cloud(S, 'exp/' + id));
    await act.editExpenseUI(A, id, { a: 777 });
    const c = await until(() => cloud(S, 'exp/' + id + '/a') === 777, 3000);
    const st = await quit(A); const A2 = await phone(br, S, 'A', st);
    const after = await A2.p.evaluate(i => M.exp.find(x => x.id === i).a, id);
    return c && after === 777 ? PASS('雲端 777，重開後 777') : FAIL(`雲端=${cloud(S, 'exp/' + id + '/a')}，重開後本機=${after}`);
  },
},
{
  id: 'S2-a', issue: 'S2', title: '雙機：A 刪除記帳，B 之後重新開啟 → 不得復活',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await enableSync(A);
    const id = await act.addExpense(A, { n: '拉麵', a: 1200 });
    const B = await phone(br, S, 'B'); await enableSync(B);
    const had = await B.p.evaluate(i => M.exp.some(x => x.id === i), id);
    const st = await quit(B);
    await act.deleteExpenseUI(A, id);
    const gone = await until(() => !cloud(S, 'exp/' + id));
    const B2 = await phone(br, S, 'B', st); await B2.p.waitForTimeout(800);
    const back = !!cloud(S, 'exp/' + id), aBack = await until(() => A.p.evaluate(i => M.exp.some(x => x.id === i), id), 1500);
    return had && gone && !back && !aBack ? PASS('刪除維持') : FAIL(`B 原本有=${had}，A 刪後雲端已刪=${!!gone}，B 重開後雲端又出現=${back}，A 又看到=${!!aBack}`);
  },
},
{
  id: 'S2-b', issue: 'S2', title: '雙機：A 取消行程打勾，B 之後重新開啟 → 不得恢復打勾',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await enableSync(A);
    await A.p.evaluate(() => { state.done['0'] = true; save(); sv(); });
    await until(() => cloud(S, 'dnx/0'));
    const B = await phone(br, S, 'B'); await enableSync(B); const st = await quit(B);
    await A.p.evaluate(() => { delete state.done['0']; save(); sv(); });
    await until(() => !cloud(S, 'dnx/0'));
    const B2 = await phone(br, S, 'B', st); await B2.p.waitForTimeout(800);
    return !cloud(S, 'dnx/0') ? PASS('維持未勾') : FAIL('B 重開後雲端 dnx/0 又變成 true');
  },
},
{
  id: 'S3', issue: 'S3', title: '新手機加入：已刪除的預設行李與住宿暫列帳不得復活',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await enableSync(A);
    await act.gotoList(A, 'pk', 'b');
    await A.p.evaluate(() => { M.pk = M.pk.filter(x => x.t !== '護照'); M.exp = M.exp.filter(x => x.id !== '17000000000001'); sv(); });
    const pk = () => Object.values(cloud(S, 'pk') || {}).map(x => x.t);
    await until(() => !pk().includes('護照') && !cloud(S, 'exp/17000000000001'));
    const C = await phone(br, S, 'C'); await enableSync(C); await C.p.waitForTimeout(600);
    const r1 = pk().includes('護照'), r2 = !!cloud(S, 'exp/17000000000001');
    return !r1 && !r2 ? PASS('未復活') : FAIL(`護照復活=${r1}，住宿帳 #1 復活=${r2}`);
  },
},
{
  id: 'S4', issue: 'S4', title: '一次刪除多筆（如還原備份）→ 雲端照實刪除、不被擋回',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await enableSync(A);
    await A.p.evaluate(() => { for (let i = 0; i < 6; i++) M.sh.push({ t: '品' + i, d: false }); sv(); });
    await until(() => Object.keys(cloud(S, 'sh') || {}).length === 6);
    await A.p.evaluate(() => { M.sh = M.sh.slice(0, 2); sv(); });
    await A.p.waitForTimeout(800);
    const n = Object.keys(cloud(S, 'sh') || {}).length, l = await A.p.evaluate(() => M.sh.length), msg = await A.p.evaluate(() => SY.msg);
    return n === 2 && l === 2 ? PASS('雲端 2、本機 2') : FAIL(`雲端=${n}，本機=${l}，訊息「${msg}」`);
  },
},
{
  id: 'S5', issue: 'S5', title: '離線：A 離線改金額、B 同時改分類，A 連線 → 兩個修改都保留',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await enableSync(A);
    const id = await act.addExpense(A, { n: '午餐', a: 1000, k: '飲食' });
    const B = await phone(br, S, 'B'); await enableSync(B);
    await until(() => B.p.evaluate(i => M.exp.some(x => x.id === i), id));
    await offline(A, true);
    // replace the object (not in-place) so S1 does not interfere
    await A.p.evaluate(i => { const k = M.exp.findIndex(x => x.id === i); M.exp[k] = { ...M.exp[k], a: 1500 }; sv(); }, id);
    await B.p.evaluate(i => { const k = M.exp.findIndex(x => x.id === i); M.exp[k] = { ...M.exp[k], k: '購物' }; sv(); }, id);
    await until(() => cloud(S, 'exp/' + id + '/k') === '購物');
    await offline(A, false);
    await until(() => cloud(S, 'exp/' + id + '/a') === 1500, 6000);
    await A.p.waitForTimeout(800);
    const x = cloud(S, 'exp/' + id) || {};
    return x.a === 1500 && x.k === '購物' ? PASS('a=1500、k=購物') : FAIL(`雲端 a=${x.a}，k=${x.k}`);
  },
},
{
  id: 'S7', issue: 'S7', title: '雙機：B 開著編輯視窗時 A 改分類，B 改金額存檔 → 兩個修改都保留',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await enableSync(A);
    const id = await act.addExpense(A, { n: '咖啡', a: 500, k: '飲食' });
    const B = await phone(br, S, 'B'); await enableSync(B);
    await until(() => B.p.evaluate(i => M.exp.some(x => x.id === i), id));
    await B.p.evaluate(i => openExp(i), id);
    await A.p.evaluate(i => { const k = M.exp.findIndex(x => x.id === i); M.exp[k] = { ...M.exp[k], k: '購物' }; sv(); }, id);
    await until(() => B.p.evaluate(i => M.exp.find(x => x.id === i).k === '購物', id));
    await B.p.fill('#x_a', '650'); await B.p.click('#dlg [data-xsave]');
    await B.p.waitForTimeout(1000);
    const x = cloud(S, 'exp/' + id) || {};
    if (x.a !== 650) return BLOCKED(`B 的金額修改沒有上傳（雲端 a=${x.a}），受 S1 影響無法判讀`);
    return x.k === '購物' ? PASS('a=650、k=購物') : FAIL(`B 存檔把分類蓋回 ${x.k}`);
  },
},
{
  id: 'S8', issue: 'S8', title: '雙機同時調整不同天的行程順序 → 兩邊的調整都保留',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await enableSync(A);
    const B = await phone(br, S, 'B'); await enableSync(B);
    const d1 = '2026-12-20', d2 = '2026-12-22';
    const ids = async (ph, d) => ph.p.evaluate(d => daySpots(d).map(p => p.id), d);
    const a0 = await ids(A, d1), b0 = await ids(B, d2);
    const a1 = [...a0].reverse(), b1 = [...b0].reverse();
    await Promise.all([A.p.evaluate(([d, x]) => applyOrder(d, x), [d1, a1]), B.p.evaluate(([d, x]) => applyOrder(d, x), [d2, b1])]);
    await A.p.waitForTimeout(1500);
    const ra = await ids(A, d1), rb = await ids(A, d2), ra2 = await ids(B, d1), rb2 = await ids(B, d2);
    const ok = JSON.stringify(ra) === JSON.stringify(a1) && JSON.stringify(rb) === JSON.stringify(b1) && JSON.stringify(ra2) === JSON.stringify(a1) && JSON.stringify(rb2) === JSON.stringify(b1);
    return ok ? PASS('兩天的新順序都在兩支手機上') : FAIL(`A 手機：12/20 ${JSON.stringify(ra) === JSON.stringify(a1) ? '✓' : '✗'}、12/22 ${JSON.stringify(rb) === JSON.stringify(b1) ? '✓' : '✗'}；B 手機：12/20 ${JSON.stringify(ra2) === JSON.stringify(a1) ? '✓' : '✗'}、12/22 ${JSON.stringify(rb2) === JSON.stringify(b1) ? '✓' : '✗'}`);
  },
},
{
  id: 'S9', issue: 'S9', title: '同名清單項目（兩個「白色戀人」）→ 同步後仍是兩個',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await enableSync(A);
    await A.p.evaluate(() => { M.sh.push({ t: '白色戀人', d: false, w: 0 }, { t: '白色戀人', d: false, w: 1 }); sv(); });
    await A.p.waitForTimeout(800);
    const B = await phone(br, S, 'B'); await enableSync(B);
    const c = Object.values(cloud(S, 'sh') || {}).filter(x => x.t === '白色戀人').length;
    const b = await B.p.evaluate(() => M.sh.filter(x => x.t === '白色戀人').length);
    return c === 2 && b === 2 ? PASS('兩個都在') : FAIL(`雲端=${c}，B=${b}`);
  },
},
{
  id: 'S10', issue: 'S10', title: '雙機同時：A 刪除第 2 個分類、B 改第 4 個分類名稱 → 結果正確',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await enableSync(A);
    const B = await phone(br, S, 'B'); await enableSync(B);
    const before = await A.p.evaluate(() => M.cats.map(c => c.n));
    const del = before[1], ren = before[3];
    await Promise.all([A.p.evaluate(() => catDelete(1)), B.p.evaluate(() => catRename(3, '紀念品'))]);
    await A.p.waitForTimeout(1500);
    const ra = await A.p.evaluate(() => M.cats.map(c => c.n)), rb = await B.p.evaluate(() => M.cats.map(c => c.n));
    const want = before.filter(n => n !== del).map(n => n === ren ? '紀念品' : n);
    const ok = JSON.stringify(ra) === JSON.stringify(want) && JSON.stringify(rb) === JSON.stringify(want);
    return ok ? PASS(want.join('、')) : FAIL(`預期 ${want.join('、')}；A=${ra.join('、')}；B=${rb.join('、')}`);
  },
},
{
  id: 'S11', issue: 'S11', title: '還原另一支手機的備份檔 → 不得改變本機的同步房號',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await enableSync(A);
    const room0 = await A.p.evaluate(() => M.sy.code);
    await A.p.evaluate(() => new Promise(res => {
      const o = { v: 1, M: { ...JSON.parse(JSON.stringify(M)), sy: { url: 'https://other.example', code: 'another-room-xyz', on: false } }, fav: {}, done: {}, stays: [] };
      const inp = document.createElement('input'); inp.type = 'file';
      const dt = new DataTransfer(); dt.items.add(new File([JSON.stringify(o)], 'b.json', { type: 'application/json' })); inp.files = dt.files;
      restore(inp); setTimeout(res, 400);
    }));
    if (await A.p.$('#v2dlg[open]')) await answer(A, 'ok'); // the new version asks first (shows how many rows change)
    await A.p.waitForTimeout(400);
    const room1 = await A.p.evaluate(() => M.sy && M.sy.code);
    return room1 === room0 ? PASS('房號不變') : FAIL(`房號從 ${room0} 變成 ${room1}`);
  },
},
];
