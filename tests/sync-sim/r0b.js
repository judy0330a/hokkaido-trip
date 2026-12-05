// R0-B: does 「關閉同步」 on the CURRENT (unmodified) app freeze the phone safely?
// Runs against index.html as-is. Each test rebuilds the same scenario from scratch.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { phone, enableSync, quit, offline, until, cloud, act } = require('./lib');
const PASS = d => ({ status: 'PASS', detail: d }), FAIL = d => ({ status: 'FAIL', detail: d });

const writesBy = (S, tag, from) => S.log.slice(from).filter(e => e.phone === tag && /PUT|PATCH|DELETE/.test(e.m));
const fmt = w => w.map(e => `${e.m} ${e.p.replace(/^\/trips\/[^/]+\/?/, '')}`).join('、');

/** A and B synced; A then makes edits the current app keeps only on A (S1 in-place edits + optional offline pending). */
async function scenario(br, S, { pendingOffline = false } = {}) {
  const A = await phone(br, S, 'A'); await enableSync(A);
  const B = await phone(br, S, 'B'); await enableSync(B);
  const e1 = await act.addExpense(A, { n: '咖啡', a: 500 });
  await until(() => cloud(S, 'exp/' + e1));
  await until(() => B.p.evaluate(i => M.exp.some(x => x.id === i), e1));
  await act.editExpenseUI(A, e1, { a: 777 });               // S1: stays local only
  const tick = await A.p.evaluate(() => M.pk[0].t);
  await act.tickUI(A, 'pk', tick);                          // S1: stays local only
  let e2 = null;
  if (pendingOffline) {
    await offline(A, true);
    e2 = await act.addExpense(A, { n: '離線拉麵', a: 1200 });  // goes to pending
    await A.p.waitForTimeout(500);
  }
  return { A, B, e1, e2, tick };
}

/** press 關閉同步 through the real UI: sync button → invite dialog → 關閉同步 */
async function pressOff(ph) {
  await ph.p.click('#syncBtn'); await ph.p.waitForTimeout(200);
  await ph.p.click('#dlg [data-iv="off"]'); await ph.p.waitForTimeout(300);
}

const localState = (ph, s) => ph.p.evaluate(([e1, e2, tick]) => {
  const MK = 'hokkaido-winter-journal-v2';
  const L = JSON.parse(localStorage.getItem(MK) || '{}');
  const f = (m) => ({
    a: (m.exp || []).find(x => x.id === e1)?.a,
    e2: e2 ? (m.exp || []).some(x => x.id === e2) : null,
    tick: (m.pk || []).find(x => x.t === tick)?.d,
    syOn: m.sy && m.sy.on,
  });
  return { mem: f(M), ls: f(L), SYon: SY.on, es: !!(SY.es && SY.es.readyState !== 2), pend: Object.keys(SY.pend || {}).length,
    pendLS: Object.keys(JSON.parse(localStorage.getItem('hk-sync-pend') || '{}')).length };
}, [s.e1, s.e2, s.tick]);

const keptOK = (st, s) => st.mem.a === 777 && st.ls.a === 777 && st.mem.tick === true && st.ls.tick === true
  && (s.e2 ? st.mem.e2 && st.ls.e2 : true);
const keptTxt = st => `記憶體 金額=${st.mem.a} 打勾=${st.mem.tick}${st.mem.e2 !== null ? ' 離線帳=' + st.mem.e2 : ''}；儲存區 金額=${st.ls.a} 打勾=${st.ls.tick}${st.ls.e2 !== null ? ' 離線帳=' + st.ls.e2 : ''}`;

/** things that, in the current code, might trigger a write or a reconnect */
async function poke(ph, S) {
  await ph.p.click('nav button:has-text("記帳")'); await ph.p.waitForTimeout(150);
  await ph.p.click('nav button:has-text("清單")'); await ph.p.waitForTimeout(150);
  await ph.p.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('online')); });
  await ph.p.waitForTimeout(300);
  await ph.ctx.setOffline(true); await ph.p.waitForTimeout(200); await ph.ctx.setOffline(false); await ph.p.waitForTimeout(500);
}

/** B keeps changing the cloud after A closed sync */
async function bChanges(s, S) {
  await act.editExpenseUI(s.B, s.e1, { a: 999 });
  await s.B.p.evaluate(() => { M.exp.unshift({ id: 'fromB' + Date.now(), n: 'B 新增', a: 300, c: '¥', k: '飲食', d: '2026-12-20', p: 1, s: 'both' }); sv(); });
  // B also writes directly into the cloud path (in case its in-place edit did not upload: S1)
  await s.B.p.evaluate(([i]) => fetch(SY.base + '/exp/' + i + '/a.json', { method: 'PUT', body: '999' }), [s.e1]);
  await s.B.p.waitForTimeout(600);
}

function unzipText(buf) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xl-'));
  const f = path.join(dir, 'a.xlsx'); fs.writeFileSync(f, buf);
  const py = 'import zipfile,sys\nz=zipfile.ZipFile(sys.argv[1])\nprint("\\n".join(z.read(n).decode("utf-8","replace") for n in z.namelist() if n.endswith(".xml")))';
  return execFileSync('python3', ['-I', '-c', py, f]).toString();
}

module.exports = [
{
  id: 'R0A-1', issue: 'R0-A', title: '同步仍開啟時（不關閉、不重新整理）下載備份與匯出 Excel → 檔案含本機未上傳的修改，且不產生雲端寫入、不改變本機資料',
  async run(br, S) {
    const s = await scenario(br, S);
    const mark = S.log.length;
    await s.A.p.click('#setBtn'); await s.A.p.waitForTimeout(300);
    const [d1] = await Promise.all([s.A.p.waitForEvent('download'), s.A.p.click('#dlg [data-bk]')]);
    const bk = JSON.parse(fs.readFileSync(await d1.path(), 'utf8'));
    const bOK = bk.M.exp.find(x => x.id === s.e1)?.a === 777 && bk.M.pk.find(x => x.t === s.tick)?.d === true;
    await s.A.p.waitForTimeout(300);
    if (!(await s.A.p.$('#dlg [data-xlsx]'))) { await s.A.p.evaluate(() => dlg.close()); await s.A.p.click('nav button:has-text("記帳")'); await s.A.p.waitForTimeout(300); }
    const [d2] = await Promise.all([s.A.p.waitForEvent('download'), s.A.p.click((await s.A.p.$('#dlg [data-xlsx]')) ? '#dlg [data-xlsx]' : '[data-xlsx]')]);
    const xml = unzipText(fs.readFileSync(await d2.path()));
    const xOK = /777/.test(xml);
    await s.A.p.waitForTimeout(1500);
    const w = writesBy(S, 'A', mark);
    const st = await localState(s.A, s);
    const txt = `備份含未上傳修改=${bOK}；Excel 含改後金額=${xOK}，含清單=${xml.includes(s.tick)}；雲端寫入 ${w.length}${w.length ? '：' + fmt(w) : ''}；之後 ${keptTxt(st)}；仍在同步=${st.SYon}`;
    return bOK && xOK && !w.length && keptOK(st, s) ? PASS(txt) : FAIL(txt);
  },
},
{
  id: 'R0B-1a', issue: 'R0-B①', title: '線上按「關閉同步」→ 之後點畫面、切換分頁、回前景、斷線再連線、等 22 秒重試、B 改雲端 → A 沒有任何雲端寫入，本機不被覆蓋',
  async run(br, S) {
    const s = await scenario(br, S);
    const m0 = S.log.length;
    await pressOff(s.A);
    const wOff = writesBy(S, 'A', m0);
    const mark = S.log.length;
    await poke(s.A, S);
    await act.addExpense(s.A, { n: '關閉後新增', a: 50 });
    await s.A.p.click('nav button:has-text("記帳")'); await s.A.p.waitForTimeout(300);
    await bChanges(s, S);
    await s.A.p.waitForTimeout(22000);                       // part F retry runs every 20 s
    const w = writesBy(S, 'A', mark);
    const st = await localState(s.A, s);
    const ok = !w.length && keptOK(st, s) && !st.SYon && !st.es;
    return ok ? PASS(`按下關閉同步那一下寫入 ${wOff.length} 次${wOff.length ? '（' + fmt(wOff) + '）' : ''}；之後 A 零寫入；SY.on=${st.SYon}，連線串流=${st.es}；${keptTxt(st)}（B 已把雲端金額改成 999，A 未被覆蓋）`)
      : FAIL(`A 寫入 ${w.length} 次${w.length ? '：' + fmt(w) : ''}；SY.on=${st.SYon}，串流=${st.es}；${keptTxt(st)}`);
  },
},
{
  id: 'R0B-1c', issue: 'R0-B①', title: '待上傳佇列卡住（雲端拒絕寫入）時按「關閉同步」→ 立刻重新整理一次 → 之後恢復連線、回前景、等 22 秒，A 不得寫入雲端',
  async run(br, S) {
    const s = await scenario(br, S);
    // make A's writes fail while staying online, so an item stays in the pending queue
    await s.A.ctx.route('**/*.json', r => (r.request().method() === 'GET' ? r.continue() : r.fulfill({ status: 500, body: 'null' })));
    const e3 = await act.addExpense(s.A, { n: '卡住的帳', a: 321 });
    await s.A.p.waitForTimeout(800);
    const pend0 = await s.A.p.evaluate(() => Object.keys(SY.pend).length);
    await pressOff(s.A);
    await s.A.ctx.unroute('**/*.json');
    await s.A.p.reload(); await s.A.p.waitForFunction(() => typeof M === 'object' && typeof startSync === 'function'); await s.A.p.waitForTimeout(500);
    const mark = S.log.length;
    const reqs = []; s.A.p.on('request', q => { if (q.method() !== 'GET') reqs.push(q.method() + ' ' + new URL(q.url()).pathname); });
    await poke(s.A, S);
    await s.A.p.waitForTimeout(22000);
    const w = writesBy(S, 'A', mark).filter(e => e.p.startsWith('/trips/'));
    const st = await localState(s.A, s);
    const e3kept = await s.A.p.evaluate(i => M.exp.some(x => x.id === i), e3);
    const txt = `關閉前卡住 ${pend0} 筆；重新整理後寫入雲端房號路徑 ${w.length} 次；送出的非讀取請求：${reqs.length ? reqs.join('、') : '無'}；卡住的帳仍在本機=${e3kept}；${keptTxt(st)}`;
    return !w.length && e3kept && keptOK(st, s) ? PASS(txt) : FAIL(txt + (w.length ? '：' + fmt(w) : ''));
  },
},
{
  id: 'R0B-1b', issue: 'R0-B①', title: '離線時有待上傳資料，按「關閉同步」後恢復連線 → A 不得把待上傳資料寫到雲端',
  async run(br, S) {
    const s = await scenario(br, S, { pendingOffline: true });
    const before = await localState(s.A, s);
    await pressOff(s.A);
    const mark = S.log.length;
    await offline(s.A, false);                               // fires the 'online' event
    await s.A.p.waitForTimeout(1500);
    await poke(s.A, S);
    const w = writesBy(S, 'A', mark);
    const st = await localState(s.A, s);
    return !w.length && keptOK(st, s) ? PASS(`A 零寫入；待上傳 ${before.pend} 筆仍保留在本機（${st.pendLS} 筆）；${keptTxt(st)}`)
      : FAIL(`關閉前待上傳 ${before.pend} 筆；關閉後恢復連線，A 仍寫入雲端 ${w.length} 次：${fmt(w)}；${keptTxt(st)}`);
  },
},
{
  id: 'R0B-2', issue: 'R0-B②', title: '按「關閉同步」後，本機未同步的修改（改金額、打勾、離線新增）完整保留在記憶體與手機儲存區',
  async run(br, S) {
    const s = await scenario(br, S, { pendingOffline: true });
    await pressOff(s.A);
    await s.A.p.waitForTimeout(500);
    const st = await localState(s.A, s);
    const c = cloud(S, 'exp/' + s.e1 + '/a');
    return keptOK(st, s) && st.ls.syOn === false ? PASS(`${keptTxt(st)}；儲存區同步設定 on=${st.ls.syOn}；雲端金額仍是 ${c}（證明這些修改原本就只在 A）`)
      : FAIL(`${keptTxt(st)}；儲存區同步設定 on=${st.ls.syOn}`);
  },
},
{
  id: 'R0B-3', issue: 'R0-B③', title: '按「關閉同步」後重新整理頁面 → 資料仍在，且不連線、不寫入',
  async run(br, S) {
    const s = await scenario(br, S, { pendingOffline: true });
    await pressOff(s.A);
    await offline(s.A, false);
    const mark = S.log.length;
    await s.A.p.reload(); await s.A.p.waitForFunction(() => typeof M === 'object' && typeof startSync === 'function');
    await s.A.p.waitForTimeout(800);
    await poke(s.A, S);
    await bChanges(s, S);
    const st = await localState(s.A, s);
    const w = writesBy(S, 'A', mark);
    const streams = [...S.streams].filter(x => x.tag === 'A').length;
    const reqs = S.log.slice(mark).filter(e => e.phone === 'A').length;
    const ok = keptOK(st, s) && !st.SYon && !streams && !w.length;
    return ok ? PASS(`重新整理後：${keptTxt(st)}；SY.on=${st.SYon}，雲端串流 ${streams} 條，A 雲端寫入 0 次（請求紀錄 ${reqs} 筆）`)
      : FAIL(`重新整理後：${keptTxt(st)}；SY.on=${st.SYon}，串流 ${streams}，寫入 ${w.length}${w.length ? '：' + fmt(w) : ''}`);
  },
},
{
  id: 'R0B-4', issue: 'R0-B④', title: '按「關閉同步」後關掉再重新開啟（含開設定視窗、回前景、恢復連線、等 22 秒）→ 不會自己重新開啟同步',
  async run(br, S) {
    const s = await scenario(br, S, { pendingOffline: true });
    await pressOff(s.A);
    await offline(s.A, false);
    const stg = await quit(s.A);
    const mark = S.log.length;
    const A2 = await phone(br, S, 'A', stg);
    const s2 = { ...s, A: A2 };
    await A2.p.click('#setBtn'); await A2.p.waitForTimeout(300);
    await A2.p.click('#dlg [data-inv2]'); await A2.p.waitForTimeout(300);
    const dlgTxt = await A2.p.$eval('#dlg', d => d.innerText.slice(0, 40));
    await A2.p.click('#dlg [data-close]').catch(() => {});
    await poke(A2, S);
    await A2.p.waitForTimeout(22000);
    const st = await localState(A2, s2);
    const btn = await A2.p.$eval('#syncBtn', b => b.textContent);
    const streams = [...S.streams].filter(x => x.tag === 'A').length;
    const w = writesBy(S, 'A', mark);
    const ok = !st.SYon && !streams && !w.length && keptOK(st, s2);
    return ok ? PASS(`重開後 SY.on=${st.SYon}，按鈕「${btn}」，串流 ${streams}，寫入 0；設定視窗顯示「${dlgTxt.replace(/\n/g, ' ')}」；${keptTxt(st)}`)
      : FAIL(`重開後 SY.on=${st.SYon}，按鈕「${btn}」，串流 ${streams}，寫入 ${w.length}${w.length ? '：' + fmt(w) : ''}；${keptTxt(st)}`);
  },
},
{
  id: 'R0B-5', issue: 'R0-B⑤', title: '關閉同步並重開後：下載備份、匯出全部 Excel 內容正確；手機儲存區可被同網域工具完整讀取；且不產生雲端寫入',
  async run(br, S) {
    const s = await scenario(br, S, { pendingOffline: true });
    await pressOff(s.A);
    await offline(s.A, false);
    const stg = await quit(s.A);
    const mark = S.log.length;
    const A2 = await phone(br, S, 'A', stg);
    // backup through the settings dialog button
    await A2.p.click('#setBtn'); await A2.p.waitForTimeout(300);
    const [d1] = await Promise.all([A2.p.waitForEvent('download'), A2.p.click('#dlg [data-bk]')]);
    const bk = JSON.parse(fs.readFileSync(await d1.path(), 'utf8'));
    const bOK = bk.M.exp.find(x => x.id === s.e1)?.a === 777 && bk.M.exp.some(x => x.id === s.e2) && bk.M.pk.find(x => x.t === s.tick)?.d === true;
    // Excel through the same dialog
    await A2.p.waitForTimeout(300);
    let xSrc = '設定視窗「匯出全部 Excel」';
    if (!(await A2.p.$('#dlg [data-xlsx]'))) { // older version: only the ledger's Excel button
      xSrc = '記帳分頁「匯出 Excel」（此版本沒有「匯出全部 Excel」）';
      await A2.p.evaluate(() => dlg.close()); await A2.p.click('nav button:has-text("記帳")'); await A2.p.waitForTimeout(300);
    }
    const [d2] = await Promise.all([A2.p.waitForEvent('download'), A2.p.click((await A2.p.$('#dlg [data-xlsx]')) ? '#dlg [data-xlsx]' : '[data-xlsx]')]);
    const xml = unzipText(fs.readFileSync(await d2.path()));
    const xOK = /777/.test(xml) && xml.includes('離線拉麵');
    const xTick = xml.includes(s.tick);
    // a separate same-origin page (stand-in for rescue.html) reads storage without running the app
    const p2 = await A2.ctx.newPage();
    await p2.goto(S.origin + '/tests/sync-sim/blank.html').catch(() => {});
    const raw = await p2.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
    const keys = Object.keys(raw);
    let parsed = 0; for (const k of keys) { try { JSON.parse(raw[k]); parsed++; } catch (_) {} }
    const Mls = JSON.parse(raw['hokkaido-winter-journal-v2'] || '{}');
    // the not-yet-uploaded queue must also be readable: old version hk-sync-pend, new version hk2-outbox
    const rOK = Mls.exp?.find(x => x.id === s.e1)?.a === 777 && (!!raw['hk-sync-pend'] || JSON.parse(raw['hk2-outbox'] || '[]').length > 0);
    const w = writesBy(S, 'A', mark);
    const ok = bOK && xOK && rOK && !w.length;
    const txt = `備份檔 ${d1.suggestedFilename()}：內容正確=${bOK}；Excel（${xSrc}）${d2.suggestedFilename()}：記帳內容正確=${xOK}，含清單=${xTick}；同網域獨立頁讀到 ${keys.length} 個儲存項目（可解析 ${parsed}）：${keys.join('、')}，內容正確=${rOK}；雲端寫入 ${w.length}`;
    return ok ? PASS(txt) : FAIL(txt + (w.length ? '：' + fmt(w) : ''));
  },
},
{
  id: 'R0B-6', issue: 'R0-B風險', title: '關閉同步後，若再開啟舊的邀請連結 → 會重新開啟同步（記錄風險，不是修正目標）',
  async run(br, S) {
    const s = await scenario(br, S);
    const link = await s.A.p.evaluate(() => location.href.split('#')[0] + '#sync=' + encodeURIComponent(btoa(JSON.stringify({ u: SYC().url, c: SYC().code }))));
    await pressOff(s.A);
    const mark = S.log.length;
    await s.A.p.goto('about:blank'); await s.A.p.goto(link);
    await s.A.p.waitForFunction(() => typeof M === 'object'); await s.A.p.waitForTimeout(2000);
    const on = await s.A.p.evaluate(() => SY.on);
    const w = writesBy(S, 'A', mark);
    const st = await localState(s.A, s);
    return !on ? PASS('開邀請連結後仍未同步') : FAIL(`開邀請連結後同步被重新開啟（SY.on=${on}），A 寫入 ${w.length} 次${w.length ? '：' + fmt(w) : ''}；開啟後本機 ${keptTxt(st)}`);
  },
},
];
