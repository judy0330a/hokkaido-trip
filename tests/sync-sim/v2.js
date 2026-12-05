// New-sync (v2) tests beyond S1–S11: queue survives reload, idempotent resend, delete vs edit,
// undo/redo across phones, joining rules, migration from the old cloud format, random operations.
'use strict';
const { phone, enableSync, quit, offline, until, cloud, rec, answer, act, ROOM } = require('./lib');
const PASS = d => ({ status: 'PASS', detail: d }), FAIL = d => ({ status: 'FAIL', detail: d });
const expIds = ph => ph.p.evaluate(() => M.exp.map(x => x.id).sort());
const recsOf = ph => ph.p.evaluate(() => { __v2.detect({ noUndo: true }); return __v2.recs(); });
const sameRecs = (a, b) => { const ka = Object.keys(a).sort(), kb = Object.keys(b).sort(); if (ka.join() !== kb.join()) return 'keys differ: ' + ka.filter(k => !(k in b)).concat(kb.filter(k => !(k in a))).slice(0, 5).join(','); for (const k of ka) if (a[k] !== b[k]) return 'value differs: ' + k; return ''; };

module.exports = [
{
  id: 'V-01', issue: 'S6/佇列', title: '離線新增記帳後直接關掉 App，重開（有網路）→ 自動上傳、不重複',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await enableSync(A);
    await offline(A, true);
    const id = await A.p.evaluate(() => { const x = { id: '' + Date.now(), n: '離線拉麵', a: 980, c: '¥', r: 0.21, k: '飲食', d: '2026-12-20', p: 0, s: 'both' }; M.exp.unshift(x); sv(); return x.id; }); // r set: the app would otherwise stamp it (a second, legitimate write)
    await A.p.waitForTimeout(300);
    const q = await A.p.evaluate(() => JSON.parse(localStorage.getItem('hk2-outbox') || '[]').length);
    const st = await quit(A);
    const A2 = await phone(br, S, 'A', st);
    const ok = await until(() => cloud(S, 'exp/' + id), 6000);
    await A2.p.waitForTimeout(500);
    const puts = S.log.filter(x => x.m === 'PUT' && x.p.endsWith('/exp/' + id)).length;
    const left = await A2.p.evaluate(() => __v2.ob.length);
    return q >= 1 && ok && puts === 1 && left === 0 ? PASS(`關閉前佇列 ${q} 筆，重開後上傳 1 次，佇列清空`) : FAIL(`佇列=${q}，雲端有=${!!ok}，寫入次數=${puts}，剩餘佇列=${left}`);
  },
},
{
  id: 'V-02', issue: 'S6', title: '寫入成功但手機沒收到回應（網路中斷）→ 重送時不重複寫、不升版',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await enableSync(A);
    const id = await act.addExpense(A, { n: '咖啡', a: 500 });
    await until(() => cloud(S, 'exp/' + id));
    let n = 0; S.loseReply = (req, p, v) => p.endsWith('/exp/' + id) && v && JSON.parse(v.d).a === 650 && n++ === 0;
    await A.p.evaluate(i => { const k = M.exp.findIndex(x => x.id === i); M.exp[k] = { ...M.exp[k], a: 650 }; sv(); }, id);
    await A.p.waitForTimeout(200);
    await until(async () => (await A.p.evaluate(() => __v2.ob.length === 0)) && JSON.parse(rec(S, 'exp/' + id).d).a === 650, 10000);
    await A.p.waitForTimeout(300);
    if (process.env.SIM_DEBUG) console.log(JSON.stringify(S.log.filter(x => x.m !== 'GET' && x.p.includes(id))), await A.p.evaluate(i => JSON.stringify([__v2.ob, M.exp.find(x => x.id === i), __v2.mv && __v2.mv['exp/' + i], __v2.view()['exp/' + i]]), id));
    // count writes that landed (a 412 is a write the cloud refused: e.g. the browser re-sending after the cut)
    const r = rec(S, 'exp/' + id), puts = S.log.filter(x => x.m === 'PUT' && !x.status && x.p.endsWith('/exp/' + id)).length - 1, refused = S.log.filter(x => x.status === 412 && x.p.endsWith('/exp/' + id)).length;
    return r && r.v === 2 && JSON.parse(r.d).a === 650 && puts === 1 && n === 1 ? PASS(`回應遺失 1 次，重送時辨認出已寫入：版本 2、只寫入 1 次（被雲端以版本檢查擋下的重送 ${refused} 次）`) : FAIL(`版本=${r && r.v}，a=${r && JSON.parse(r.d).a}，寫入次數=${puts}`);
  },
},
{
  id: 'V-03', issue: 'S2/S7', title: 'A 刪除、B 離線時修改同一筆，B 連線 → 刪除優先、B 的修改進同步紀錄、不復活',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await enableSync(A);
    const id = await act.addExpense(A, { n: '壽司', a: 3000 });
    const B = await phone(br, S, 'B'); await enableSync(B);
    await until(() => B.p.evaluate(i => M.exp.some(x => x.id === i), id));
    await offline(B, true);
    await B.p.evaluate(i => { const k = M.exp.findIndex(x => x.id === i); M.exp[k] = { ...M.exp[k], a: 3500 }; sv(); }, id);
    await act.deleteExpenseUI(A, id);
    await until(() => rec(S, 'exp/' + id)?.del);
    await offline(B, false);
    await until(() => B.p.evaluate(() => __v2.ob.length === 0), 8000);
    await B.p.waitForTimeout(500);
    const r = rec(S, 'exp/' + id), bHas = await B.p.evaluate(i => M.exp.some(x => x.id === i), id), aHas = await A.p.evaluate(i => M.exp.some(x => x.id === i), id);
    const cf = await B.p.evaluate(() => __v2.cf.filter(c => c.why === 'deleted-by-other').length);
    return r.del && !bHas && !aHas && cf === 1 ? PASS('雲端維持刪除；B 畫面也移除；B 的修改留在同步紀錄 1 筆') : FAIL(`雲端刪除=${!!r.del}，B 仍有=${bHas}，A 仍有=${aHas}，衝突紀錄=${cf}`);
  },
},
{
  id: 'V-04', issue: '刪除/復原', title: '刪除後按「復原」→ 資料回來、雲端產生新版本、另一支手機也回來、重新整理後仍在',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await enableSync(A);
    const id = await act.addExpense(A, { n: '螃蟹', a: 8000 });
    const B = await phone(br, S, 'B'); await enableSync(B);
    await until(() => B.p.evaluate(i => M.exp.some(x => x.id === i), id));
    await act.deleteExpenseUI(A, id);
    await until(() => rec(S, 'exp/' + id)?.del);
    const bGone = await until(() => B.p.evaluate(i => !M.exp.some(x => x.id === i), id));
    await A.p.waitForSelector('#v2toast.on [data-v2t]', { timeout: 3000 });
    await A.p.click('#v2toast [data-v2t]');
    const back = await until(() => { const r = rec(S, 'exp/' + id); return r && !r.del && r.rid ? r : null; }, 4000);
    const bBack = await until(() => B.p.evaluate(i => M.exp.some(x => x.id === i && x.a === 8000), id), 4000);
    const st = await quit(A); const A2 = await phone(br, S, 'A', st);
    const aBack = await A2.p.evaluate(i => M.exp.some(x => x.id === i), id);
    const r = rec(S, 'exp/' + id);
    // (a later version may follow: the app itself stamps today's exchange rate on a yen expense)
    return bGone && back && bBack && aBack && back.v === 3 ? PASS('刪除 v2 → 復原 v3（復原事件 ID 已記錄），B 同步回來，A 重開仍在') : FAIL(`B 先消失=${!!bGone}，雲端復原=${!!back}，B 回來=${!!bBack}，A 重開有=${aBack}，版本=${r && r.v}，復原ID=${r && r.rid}`);
  },
},
{
  id: 'V-05', issue: '刪除/復原', title: '一次刪除 3 筆 → 復原 → 重做 → 再復原，兩支手機每一步都一致',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await enableSync(A);
    const ids = []; for (let i = 0; i < 3; i++) ids.push(await act.addExpense(A, { n: '品' + i, a: 100 + i }));
    const B = await phone(br, S, 'B'); await enableSync(B);
    await until(() => B.p.evaluate(a => a.every(i => M.exp.some(x => x.id === i)), ids));
    const has = ph => ph.p.evaluate(a => a.filter(i => M.exp.some(x => x.id === i)).length, ids);
    const steps = [];
    await A.p.evaluate(a => { M.exp = M.exp.filter(x => !a.includes(x.id)); sv(); }, ids);
    steps.push(['刪除', 0, await until(async () => (await has(B)) === 0 && ids.every(i => rec(S, 'exp/' + i)?.del))]);
    await A.p.waitForTimeout(100);
    await A.p.evaluate(() => __v2.undoFn());
    steps.push(['復原', 3, await until(async () => (await has(B)) === 3 && (await has(A)) === 3 && ids.every(i => !rec(S, 'exp/' + i)?.del))]);
    await A.p.waitForTimeout(300);
    await A.p.evaluate(() => __v2.redoFn());
    steps.push(['重做', 0, await until(async () => (await has(B)) === 0 && (await has(A)) === 0)]);
    await A.p.waitForTimeout(300);
    await A.p.evaluate(() => __v2.undoFn());
    steps.push(['再復原', 3, await until(async () => (await has(B)) === 3 && (await has(A)) === 3)]);
    const bad = steps.filter(s => !s[2]);
    return bad.length ? FAIL('失敗步驟：' + bad.map(s => s[0]).join('、')) : PASS('刪除→復原→重做→再復原，兩支手機每一步都一致');
  },
},
{
  id: 'V-06', issue: '復原', title: '另一支手機之後又改了那筆 → 復原不得蓋掉對方的修改',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await enableSync(A);
    const id = await act.addExpense(A, { n: '湯咖哩', a: 1500 });
    const B = await phone(br, S, 'B'); await enableSync(B);
    await until(() => B.p.evaluate(i => M.exp.some(x => x.id === i), id));
    await A.p.evaluate(i => { const k = M.exp.findIndex(x => x.id === i); M.exp[k] = { ...M.exp[k], n: '湯咖哩（大）' }; sv(); }, id);
    await until(() => B.p.evaluate(i => M.exp.find(x => x.id === i).n === '湯咖哩（大）', id));
    await B.p.evaluate(i => { const k = M.exp.findIndex(x => x.id === i); M.exp[k] = { ...M.exp[k], a: 1800 }; sv(); }, id);
    await until(() => A.p.evaluate(i => M.exp.find(x => x.id === i).a === 1800, id));
    await A.p.evaluate(() => __v2.undoFn());
    await A.p.waitForTimeout(600);
    const x = cloud(S, 'exp/' + id);
    return x.a === 1800 && x.n === '湯咖哩（大）' ? PASS('復原被拒絕並提示，B 的金額保留') : FAIL(`雲端 n=${x.n}，a=${x.a}`);
  },
},
{
  id: 'V-07', issue: 'S3', title: '新手機加入：以雲端為準，不上傳本機預設資料；本機差異另存備份',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await enableSync(A);
    await A.p.evaluate(() => { M.pk = M.pk.slice(3); M.exp = []; sv(); });
    await A.p.waitForTimeout(800);
    const a = await recsOf(A);
    const C = await phone(br, S, 'C'); await enableSync(C); await C.p.waitForTimeout(500);
    const c = await recsOf(C), d = sameRecs(a, c);
    const snap = await C.p.evaluate(() => Object.keys(localStorage).some(k => k.startsWith('hk2-prejoin-')));
    const cPuts = S.log.filter(x => x.phone === 'C' && x.m === 'PUT' && x.p.includes('/v2/r/')).length;
    return !d && snap && cPuts === 0 ? PASS('C 和 A 完全一致、C 沒有寫入任何資料、C 的原本資料另存備份') : FAIL(`差異=${d || '無'}，備份=${snap}，C 寫入=${cPuts}`);
  },
},
{
  id: 'V-08', issue: '加入', title: '加入時選「先不要」→ 不開同步、不寫雲端、本機資料不變',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await enableSync(A);
    const B = await phone(br, S, 'B');
    const before = await recsOf(B);
    await B.p.evaluate(([u, c]) => { M.sy = { url: u, code: c, on: true }; sv(); startSync(); }, [S.origin, ROOM]);
    await answer(B, 'no'); await B.p.waitForTimeout(400);
    const on = await B.p.evaluate(() => SY.on || M.sy.on), after = await recsOf(B);
    const w = S.log.filter(x => x.phone === 'B' && x.m !== 'GET').length;
    return !on && !sameRecs(before, after) && w === 0 ? PASS('同步維持關閉、沒有寫入、資料不變') : FAIL(`同步=${on}，寫入=${w}，差異=${sameRecs(before, after)}`);
  },
},
{
  id: 'V-09', issue: '遷移', title: '雲端只有舊版資料 → 第一支新版手機建立新版資料：舊資料原封不動、先備份、內容一致',
  async run(br, S) {
    const legacy = {
      exp: { 111: { id: '111', n: '舊帳', a: 1200, c: '¥', k: '飲食', d: '2026-12-20', p: 0, s: 'both' } },
      pk: { h1: { t: '舊行李', d: true, w: 0 }, h2: { t: '舊行李', d: false, w: 1 } },
      dnx: { 3: true }, names: { 0: '甲', 1: '乙' }, rate: 0.215, memo: '舊備忘',
    };
    S.set('/trips/' + ROOM, legacy);
    const A = await phone(br, S, 'A'); await enableSync(A);
    const L = S.get('/trips/' + ROOM); const v2 = L.v2; delete L.v2;
    const untouched = JSON.stringify(L) === JSON.stringify(legacy);
    const bk = Object.keys((v2 && v2.backups) || {}).length;
    const m = await A.p.evaluate(() => ({ e: M.exp.map(x => x.n), p: M.pk.filter(x => x.t === '舊行李').length, done: !!state.done[3], n: M.names.join(), memo: M.memo, rate: M.rate }));
    const ok = untouched && bk === 1 && m.e.join() === '舊帳' && m.p === 2 && m.done && m.n === '甲,乙' && m.memo === '舊備忘' && m.rate === 0.215 && cloud(S, 'exp/111')?.a === 1200;
    return ok ? PASS('舊資料未變、雲端備份 1 份、記帳/同名行李 2 筆/打勾/名字/匯率/備忘都正確') : FAIL(`舊資料未變=${untouched}，備份=${bk}，手機=${JSON.stringify(m)}`);
  },
},
{
  id: 'V-10', issue: '遷移', title: '兩支手機同時第一次啟用新版 → 只建立一次新版資料（另一支改為加入）',
  async run(br, S) {
    S.set('/trips/' + ROOM, { exp: { 1: { id: '1', n: '舊帳', a: 1, c: '¥', k: '飲食', d: '2026-12-20', p: 0, s: 'both' } } });
    const A = await phone(br, S, 'A'), B = await phone(br, S, 'B');
    await Promise.all([enableSync(A), enableSync(B)]);
    await A.p.waitForTimeout(500);
    const metaW = S.log.filter(x => x.m === 'PUT' && x.p.endsWith('/v2/meta')).length, patches = S.log.filter(x => x.m === 'PATCH' && x.p.endsWith('/v2')).length;
    const d = sameRecs(await recsOf(A), await recsOf(B));
    return patches === 1 && !d ? PASS(`建立 1 次（meta 嘗試 ${metaW} 次），兩支手機內容一致`) : FAIL(`建立 ${patches} 次，差異=${d}`);
  },
},
{
  id: 'V-11', issue: '相容', title: '舊版手機之後仍寫入舊位置 → 新版資料不受影響（舊版改的內容不會同步過來）',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await enableSync(A);
    const before = await recsOf(A);
    S.set('/trips/' + ROOM + '/exp/999', { id: '999', n: '舊版手機寫的', a: 1 });
    S.set('/trips/' + ROOM + '/pk', null);
    await A.p.waitForTimeout(800);
    const d = sameRecs(before, await recsOf(A));
    return !d ? PASS('新版資料完全不受舊位置寫入影響') : FAIL(d);
  },
},
{
  id: 'V-12', issue: '資料ID', title: 'ID 含特殊字元（. / # $ [ ] %）→ 正確上傳與還原，不變成巢狀資料',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await enableSync(A);
    const B = await phone(br, S, 'B'); await enableSync(B);
    const id = 'x.y/z#1$[2]%3';
    await A.p.evaluate(i => { M.exp.unshift({ id: i, n: '特殊ID', a: 1, c: '¥', k: '飲食', d: '2026-12-20', p: 0, s: 'both' }); sv(); }, id);
    const ok = await until(() => B.p.evaluate(i => M.exp.some(x => x.id === i), id), 4000);
    const keys = Object.keys(S.get('/trips/' + ROOM + '/v2/r/exp') || {});
    return ok && keys.includes('x%2Ey%2Fz%231%24%5B2%5D%253') ? PASS('雲端 key 以 %XX 保存；B 收到的 ID 完全相同') : FAIL(`B 收到=${!!ok}；雲端 key=${keys.filter(k => k.startsWith('x')).join(',')}`);
  },
},
{
  id: 'V-13', issue: 'S5/S7', title: '兩支手機同時（都在線上）改同一筆的不同欄位 → 兩個修改都保留',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await enableSync(A);
    const id = await act.addExpense(A, { n: '午餐', a: 1000, k: '飲食' });
    const B = await phone(br, S, 'B'); await enableSync(B);
    await until(() => B.p.evaluate(i => M.exp.some(x => x.id === i), id));
    await Promise.all([
      A.p.evaluate(i => { const k = M.exp.findIndex(x => x.id === i); M.exp[k] = { ...M.exp[k], a: 1234 }; sv(); }, id),
      B.p.evaluate(i => { const k = M.exp.findIndex(x => x.id === i); M.exp[k] = { ...M.exp[k], n: '午餐（定食）' }; sv(); }, id),
    ]);
    const ok = await until(async () => {
      const x = cloud(S, 'exp/' + id), a = await A.p.evaluate(i => M.exp.find(x => x.id === i), id), b = await B.p.evaluate(i => M.exp.find(x => x.id === i), id);
      return x.a === 1234 && x.n === '午餐（定食）' && a.a === 1234 && a.n === x.n && b.a === 1234 && b.n === x.n;
    }, 5000);
    const x = cloud(S, 'exp/' + id);
    return ok ? PASS('雲端與兩支手機都是 a=1234、n=午餐（定食）') : FAIL(`雲端 a=${x.a} n=${x.n}`);
  },
},
{
  id: 'V-14', issue: '衝突', title: '兩支手機同時改同一筆的同一個欄位 → 先到者保留、另一個進同步紀錄、兩邊最後一致',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await enableSync(A);
    const id = await act.addExpense(A, { n: '午餐', a: 1000 });
    const B = await phone(br, S, 'B'); await enableSync(B);
    await until(() => B.p.evaluate(i => M.exp.some(x => x.id === i), id));
    await offline(B, true);
    await A.p.evaluate(i => { const k = M.exp.findIndex(x => x.id === i); M.exp[k] = { ...M.exp[k], a: 1100 }; sv(); }, id);
    await until(() => cloud(S, 'exp/' + id).a === 1100);
    await B.p.evaluate(i => { const k = M.exp.findIndex(x => x.id === i); M.exp[k] = { ...M.exp[k], a: 1200 }; sv(); }, id);
    await offline(B, false);
    await until(() => B.p.evaluate(() => __v2.ob.length === 0), 8000);
    const ok = await until(async () => (await B.p.evaluate(i => M.exp.find(x => x.id === i).a, id)) === 1100, 3000);
    const cf = await B.p.evaluate(() => __v2.cf.filter(c => c.why === 'same-field').length), ccf = Object.keys(S.get('/trips/' + ROOM + '/v2/conflicts') || {}).length;
    return ok && cf === 1 && ccf === 1 ? PASS('雲端與 B 都是 1100；B 的 1200 存在同步紀錄（本機與雲端各 1 筆）') : FAIL(`B 一致=${!!ok}，本機紀錄=${cf}，雲端紀錄=${ccf}`);
  },
},
{
  id: 'V-15', issue: '隨機', title: '兩支手機隨機操作 60 次（新增/修改/刪除/打勾/斷線）→ 最後兩支手機與雲端完全一致',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await enableSync(A);
    const B = await phone(br, S, 'B'); await enableSync(B);
    let seed = 7; const r = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
    const off = { A: false, B: false };
    for (let i = 0; i < 60; i++) {
      const ph = r(2) ? A : B, op = r(6);
      if (op === 0) { off[ph.tag] = !off[ph.tag]; await offline(ph, off[ph.tag]); continue; }
      await ph.p.evaluate(([op, x]) => {
        const pick = a => a[x % Math.max(1, a.length)];
        if (op === 1) M.exp.unshift({ id: 'r' + Date.now() + x, n: '隨機' + x, a: x, c: '¥', k: '飲食', d: '2026-12-20', p: 0, s: 'both' });
        if (op === 2 && M.exp.length) { const e = pick(M.exp), k = M.exp.indexOf(e); M.exp[k] = { ...e, a: x * 10 }; }
        if (op === 3 && M.exp.length) { const e = pick(M.exp); M.exp = M.exp.filter(y => y !== e); }
        if (op === 4 && M.pk.length) { const e = pick(M.pk); e.d = !e.d; }
        if (op === 5 && M.sh) M.sh.push({ t: '隨機品' + x, d: false });
        sv();
      }, [op, r(1000)]);
      await ph.p.waitForTimeout(r(120));
    }
    for (const ph of [A, B]) if (off[ph.tag]) await offline(ph, false);
    await until(async () => (await A.p.evaluate(() => __v2.ob.length)) === 0 && (await B.p.evaluate(() => __v2.ob.length)) === 0, 20000);
    await A.p.waitForTimeout(1500);
    const ra = await recsOf(A), rb = await recsOf(B);
    const rc = {}; const root = S.get('/trips/' + ROOM + '/v2/r') || {};
    const dk = s => s.replace(/%([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
    for (const t in root) for (const k in root[t]) if (!root[t][k].del) rc[dk(t) + '/' + dk(k)] = root[t][k].d;
    const d1 = sameRecs(ra, rb), d2 = sameRecs(ra, rc);
    return !d1 && !d2 ? PASS(`A、B、雲端一致（${Object.keys(ra).length} 筆）`) : FAIL(`A/B：${d1 || '一致'}；A/雲端：${d2 || '一致'}`);
  },
},
{
  id: 'V-16', issue: 'S11/S4', title: '還原備份時按「取消」→ 資料完全不變、不上傳',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await enableSync(A);
    const before = await recsOf(A); const n0 = S.log.filter(x => x.m !== 'GET').length;
    await A.p.evaluate(() => new Promise(res => {
      const o = { M: { ...M, exp: [], pk: [] }, fav: {}, done: {} };
      const inp = document.createElement('input'); inp.type = 'file';
      const dt = new DataTransfer(); dt.items.add(new File([JSON.stringify(o)], 'other.json')); inp.files = dt.files;
      restore(inp); setTimeout(res, 300);
    }));
    await answer(A, 'no'); await A.p.waitForTimeout(500);
    const d = sameRecs(before, await recsOf(A)), w = S.log.filter(x => x.m !== 'GET').length - n0;
    return !d && w === 0 ? PASS('取消後資料不變、沒有寫入') : FAIL(`差異=${d}，寫入=${w}`);
  },
},
{
  id: 'E-01', issue: '環境隔離', title: '非正式網站：填入或用邀請連結帶入其他資料庫（如正式資料庫）→ 拒絕，且完全沒有送出請求',
  async run(br, S) {
    const A = await phone(br, S, 'A');
    const seen = []; A.p.on('request', r => { if (/firebaseio\.com|firebasedatabase\.app/.test(r.url())) seen.push(r.url()); });
    const bar = await A.p.$eval('#hk-env-bar', e => e.textContent).catch(() => '');
    // 1) typed into the sync settings
    await A.p.evaluate(() => { M.sy = { url: 'https://some-real-project-default-rtdb.firebaseio.com', code: 'hokkaido-room-x1', on: true }; sv(); return startSync(); });
    const msg1 = await A.p.evaluate(() => SY.msg), on1 = await A.p.evaluate(() => SY.on);
    // 2) an invite link carrying another database
    const inv = Buffer.from(JSON.stringify({ u: 'https://some-real-project-default-rtdb.firebaseio.com', c: 'hokkaido-room-x1' })).toString('base64');
    await A.p.goto(S.origin + '/index.html#sync=' + encodeURIComponent(inv)).catch(() => {});
    await A.p.waitForTimeout(500);
    if (await A.p.$('#v2dlg[open]')) await answer(A, 'ok');
    await A.p.waitForTimeout(600);
    const msg2 = await A.p.evaluate(() => SY.msg), on2 = await A.p.evaluate(() => SY.on);
    // 3) the low-level guard, if some old code path tried anyway
    const low = await A.p.evaluate(() => fetch('https://some-real-project-default-rtdb.firebaseio.com/trips/x.json').then(() => 'sent', e => 'blocked'));
    const ok = /本機測試/.test(bar) && !on1 && !on2 && /不能連到其他資料庫/.test(msg1) && low === 'blocked' && seen.length === 0;
    return ok ? PASS(`標示「${bar}」；設定與邀請連結都被拒絕（${msg1}）；底層請求被擋；實際送出 0 個`) : FAIL(`標示=${bar}，同步1=${on1}「${msg1}」，同步2=${on2}「${msg2}」，底層=${low}，送出=${seen.length}`);
  },
},
{
  id: 'V-17', issue: 'S10', title: '景點「地點」清單（純文字名稱）：A 新增、B 改名 → 兩支手機一致',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await enableSync(A);
    const B = await phone(br, S, 'B'); await enableSync(B);
    await A.p.evaluate(() => { M.areas = [...(M.areas || []), '美瑛']; sv(); });
    const got = await until(() => B.p.evaluate(() => (M.areas || []).includes('美瑛')), 4000);
    await B.p.evaluate(() => { const i = M.areas.indexOf('美瑛'); M.areas[i] = '美瑛・富良野'; sv(); });
    const ok = await until(async () => { const a = await A.p.evaluate(() => JSON.stringify(M.areas)), b = await B.p.evaluate(() => JSON.stringify(M.areas)); return a === b && a.includes('美瑛・富良野') && !a.includes('"美瑛"') ? a : null; }, 4000);
    const types = await A.p.evaluate(() => (M.areas || []).map(x => typeof x).join());
    return got && ok && !/object/.test(types) ? PASS('兩支手機地點清單一致：' + ok) : FAIL(`B 收到新增=${!!got}，一致=${!!ok}，型別=${types}`);
  },
},
];
