// R1: rescue/rescue.html in the simulation. Each test rebuilds the R0 situation:
// two synced phones, A has local-only edits (S1), B added one expense, both downloaded a backup,
// both closed sync and reloaded (R0-B). Then A opens the rescue page in the same phone (same storage).
'use strict';
const LEG = '救援工具處理的是舊版雲端格式（正式網站的資料）；本版改用新版同步格式，此項已在正式版與上傳版各實測 18/18 通過（見 R1-production.md、R1-uploaded.md）';
const fs = require('fs');
const { phone, enableSync, offline, until, cloud, act, ROOM } = require('./lib');
const PASS = d => ({ status: 'PASS', detail: d }), FAIL = d => ({ status: 'FAIL', detail: d });
const RESCUE = process.env.RESCUE_PATH || '/rescue/rescue.html';

const writes = (S, tag, from) => S.log.slice(from).filter(e => e.phone === tag && /PUT|PATCH|DELETE/.test(e.m));
const reqsOf = (S, tag, from) => S.log.slice(from).filter(e => e.phone === tag);
const fmt = w => w.map(e => `${e.m} ${e.p.replace(/^\/trips\/[^/]+\/?/, '')}`).join('、');

async function pressOff(ph) {
  await ph.p.click('#syncBtn'); await ph.p.waitForTimeout(200);
  await ph.p.click('#dlg [data-iv="off"]'); await ph.p.waitForTimeout(300);
  await ph.p.reload(); await ph.p.waitForFunction(() => typeof M === 'object'); await ph.p.waitForTimeout(300);
}
async function backupFile(ph) {
  await ph.p.click('#setBtn'); await ph.p.waitForTimeout(300);
  const [d] = await Promise.all([ph.p.waitForEvent('download'), ph.p.click('#dlg [data-bk]')]);
  const f = await d.path(); await ph.p.evaluate(() => dlg.close());
  const dir = fs.mkdtempSync(require('path').join(require('os').tmpdir(), 'bk-'));
  const named = require('path').join(dir, 'backup-' + ph.tag + '_2026-12-04.json'); // ASCII name: the test driver drops non-ASCII upload paths
  fs.copyFileSync(f, named); return named;
}

async function situation(br, S, { extra } = {}) {
  const A = await phone(br, S, 'A'); await enableSync(A);
  const B = await phone(br, S, 'B'); await enableSync(B);
  const e1 = await act.addExpense(A, { n: '咖啡', a: 500 });
  await until(() => cloud(S, 'exp/' + e1));
  await until(() => B.p.evaluate(i => M.exp.some(x => x.id === i), e1));
  await act.editExpenseUI(A, e1, { a: 777 });
  const tick = await A.p.evaluate(() => M.pk[0].t);
  await act.tickUI(A, 'pk', tick);
  const eB = await act.addExpense(B, { n: 'B 的晚餐', a: 3000 });
  await until(() => cloud(S, 'exp/' + eB));
  await A.p.waitForTimeout(500);
  const fileA = await backupFile(A), fileB = await backupFile(B);
  await pressOff(A); await pressOff(B);
  if (extra) await extra(A, B);
  return { A, B, e1, eB, tick, fileA, fileB };
}
const snapLS = p => p.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
async function openRescue(ctx, S) {
  const p = await ctx.newPage(); const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto(S.origin + RESCUE); await p.waitForSelector('#inv table'); await p.waitForTimeout(300);
  return Object.assign(p, { errors });
}
const rows = p => p.evaluate(() => ROWS.map(r => ({ p: r.p, unsure: r.unsure.length })));
async function readCloud(r) { await r.click('#btnCloud'); await r.waitForFunction(() => S.list.some(s => s.id === 'cloud') || S.cloudErr); await r.waitForTimeout(200); }
async function choose(r, path, srcPrefix) { await r.evaluate(([p, pre]) => { const sel = document.querySelector(`select[data-p="${CSS.escape(p)}"]`); const o = [...sel.options].find(x => x.value.startsWith(pre)); sel.value = o.value; sel.dispatchEvent(new Event('change', { bubbles: true })); }, [path, srcPrefix]); }
async function runRescue(r, dev = '測試A') {
  await r.fill('#dev', dev);
  await r.click('#btnRun'); await r.waitForSelector('#dlg[open]');
  const dl = r.waitForEvent('download', { timeout: 5000 }).catch(() => null);
  await r.click('#dlg [data-a="yes"]');
  await r.waitForFunction(() => document.querySelector('#dlg').open || /失敗|無法|不足/.test(document.querySelector('#result').textContent), null, { timeout: 8000 });
  const d = await dl;
  if (await r.evaluate(() => document.querySelector('#dlg').open)) { await r.click('#dlg [data-a="yes"]'); }
  await r.waitForFunction(() => /完成|失敗|無法|不足|取消/.test(document.querySelector('#result').textContent), null, { timeout: 15000 });
  await r.waitForTimeout(400);
  return { d, text: await r.$eval('#result', e => e.innerText) };
}
const exp1 = (S, id) => cloud(S, 'exp/' + id);
const cloudSansBackups = S => { const c = JSON.parse(JSON.stringify(cloud(S) || {})); delete c.backups; return JSON.stringify(c); };

module.exports = [
{
  id: 'R1-01', legacyOnly: LEG, issue: 'R1', title: '打開救援頁：不載入主程式、不註冊 service worker、不發出任何請求、不改任何本機資料',
  async run(br, S) {
    const s = await situation(br, S);
    const before = await snapLS(s.A.p); const mark = S.log.length;
    const r = await openRescue(s.A.ctx, S);
    await r.waitForTimeout(1500);
    const after = await snapLS(r);
    const g = await r.evaluate(async () => ({ M: typeof window.M, SY: typeof window.SY, startSync: typeof window.startSync, sw: navigator.serviceWorker ? (await navigator.serviceWorker.getRegistrations()).length : 0, scripts: [...document.scripts].filter(x => x.src).length }));
    const req = reqsOf(S, 'A', mark).filter(e => e.p.startsWith('/trips'));
    const same = JSON.stringify(before) === JSON.stringify(after);
    const ok = same && !req.length && g.M === 'undefined' && g.SY === 'undefined' && g.startSync === 'undefined' && !g.sw && !g.scripts && !r.errors.length;
    return (ok ? PASS : FAIL)(`儲存空間前後相同=${same}；雲端請求 ${req.length}；主程式變數 M/SY/startSync=${g.M}/${g.SY}/${g.startSync}；SW 註冊 ${g.sw}；外部腳本 ${g.scripts}；JS 錯誤 ${r.errors.length}`);
  },
},
{
  id: 'R1-02', legacyOnly: LEG, issue: 'R1', title: '讀取雲端資料：只有 GET，寫入 0 次',
  async run(br, S) {
    const s = await situation(br, S); const mark = S.log.length;
    const r = await openRescue(s.A.ctx, S); await readCloud(r);
    const w = writes(S, 'A', mark); const err = await r.evaluate(() => S.cloudErr);
    return (!w.length && !err ? PASS : FAIL)(`寫入 ${w.length}${w.length ? '：' + fmt(w) : ''}；讀取錯誤=${err}`);
  },
},
{
  id: 'R1-03', legacyOnly: LEG, issue: 'R1', title: '差異清單：本機獨有的修改（改金額、打勾）全部列出；對方已即時同步過來的記帳不列入；不多不少',
  async run(br, S) {
    const s = await situation(br, S);
    const r = await openRescue(s.A.ctx, S); await readCloud(r);
    const got = (await rows(r)).map(x => x.p).sort();
    const tickPath = await r.evaluate(t => { let h = 0; for (const c of t) h = (h * 31 + c.charCodeAt(0)) | 0; return 'pk/h' + Math.abs(h); }, s.tick);
    const want = ['exp/' + s.e1, tickPath].sort(); // B's expense reached A live before sync was closed, so it is not a difference
    const vals = await r.evaluate(([e1]) => { const L = S.list.find(x => x.id === 'local'), C = S.list.find(x => x.id === 'cloud'); return [L.W['exp/' + e1].a, C.W['exp/' + e1].a]; }, [s.e1]);
    const ok = JSON.stringify(got) === JSON.stringify(want) && vals[0] === 777 && vals[1] === 500;
    return (ok ? PASS : FAIL)(`列出 ${got.length} 筆：${got.join('、')}；預期 ${want.join('、')}；咖啡 本機=${vals[0]} 雲端=${vals[1]}`);
  },
},
{
  id: 'R1-04', legacyOnly: LEG, issue: 'R1', title: '載入兩支手機的備份檔：成為來源，不寫入；畫面上沒有推測的「修改時間」',
  async run(br, S) {
    const s = await situation(br, S); const mark = S.log.length;
    const r = await openRescue(s.A.ctx, S); await readCloud(r);
    await r.setInputFiles('#fJson', [s.fileA, s.fileB]); await r.waitForTimeout(500);
    const src = await r.evaluate(() => S.list.map(x => x.label));
    const txt = await r.$eval('#diff', e => e.innerText);
    const fake = /修改時間|最後修改/.test(txt);
    const w = writes(S, 'A', mark);
    const ok = src.filter(x => x.startsWith('備份檔')).length === 2 && !fake && !w.length;
    return (ok ? PASS : FAIL)(`來源：${src.join('、')}；出現「修改時間」字樣=${fake}；寫入 ${w.length}`);
  },
},
{
  id: 'R1-05', legacyOnly: LEG, issue: 'R1', title: '載入主程式匯出的 Excel → 讀得到記帳（只作參考、不能選來寫入），不寫入',
  async run(br, S) {
    const s = await situation(br, S);
    await s.A.p.click('#setBtn'); await s.A.p.waitForTimeout(300);
    if (!(await s.A.p.$('#dlg [data-xlsx]'))) { await s.A.p.evaluate(() => dlg.close()); await s.A.p.click('nav button:has-text("記帳")'); await s.A.p.waitForTimeout(300); }
    const [d] = await Promise.all([s.A.p.waitForEvent('download'), s.A.p.click((await s.A.p.$('#dlg [data-xlsx]')) ? '#dlg [data-xlsx]' : '[data-xlsx]')]);
    const dir = fs.mkdtempSync(require('path').join(require('os').tmpdir(), 'xl-')), f = require('path').join(dir, 'export-A.xlsx'); fs.copyFileSync(await d.path(), f);
    const mark = S.log.length;
    const r = await openRescue(s.A.ctx, S); await readCloud(r);
    await r.setInputFiles('#fXlsx', f); await r.waitForTimeout(800);
    const x = await r.evaluate(([e1]) => { const s = S.list.find(q => q.kind === 'xlsx'); if (!s) return null; const sel = document.querySelector(`select[data-p="exp/${e1}"]`); const info = S.xlsxRows[0];
      return { a: s.W['exp/' + e1] && s.W['exp/' + e1].a, n: Object.keys(s.W).length, selectable: s.selectable, inOptions: sel ? [...sel.options].some(o => o.value.startsWith('xlsx:')) : null,
        noId: info.noIdRows.length, noIdHas777: info.noIdRows.some(q => q.a === 777), shown: /無法對應/.test(document.querySelector('#srcs').innerText) }; }, [s.e1]);
    const w = writes(S, 'A', mark);
    // Excel with an ID column (uploaded version): matched by ID. Without one (deployed version): listed as 「無法對應」, never guessed.
    const matched = x && x.a === 777, listed = x && x.noId > 0 && x.noIdHas777 && x.shown && x.n === 0;
    const ok = x && (matched || listed) && !x.selectable && x.inOptions !== true && !w.length && !r.errors.length;
    return (ok ? PASS : FAIL)(x ? (matched ? `Excel 有編號欄：以編號對應，咖啡金額=${x.a}` : `Excel 沒有編號欄：${x.noId} 筆列為「無法對應」（含咖啡 777=${x.noIdHas777}），沒有自動配對`) + `；可選來寫入=${!!(x.selectable || x.inOptions)}；寫入 ${w.length}；JS 錯誤 ${r.errors.length}` : 'Excel 沒有成為來源：' + r.errors.join(' / '));
  },
},
{
  id: 'R1-06', legacyOnly: LEG, issue: 'R1', title: '同名清單項目（兩個「白色戀人」）→ 標示「⚠️ 無法判斷」，不能整類套用',
  async run(br, S) {
    const s = await situation(br, S, { extra: async A => A.p.evaluate(() => { M.sh.push({ t: '白色戀人', d: false, c: '' }, { t: '白色戀人', d: true, c: '' }); sv(); }) });
    const r = await openRescue(s.A.ctx, S); await readCloud(r);
    const row = (await rows(r)).find(x => x.p.startsWith('sh/'));
    await r.evaluate(() => { const sel = [...document.querySelectorAll('select[data-bulk]')].find(x => x.dataset.bulk === '購物清單'); const o = [...sel.options].find(x => x.value === 'local'); sel.value = o.value; sel.dispatchEvent(new Event('change', { bubbles: true })); });
    const chosen = await r.evaluate(() => Object.keys(CHOICE).filter(p => p.startsWith('sh/')).length);
    return (row && row.unsure && !chosen ? PASS : FAIL)(`同名列標示=${row ? row.unsure : '沒有這一列'}；整類套用後被選中的同名列 ${chosen} 筆`);
  },
},
{
  id: 'R1-07', legacyOnly: LEG, issue: 'R1', title: '分類以位置編號對應（S10）→ 標示「⚠️ 無法判斷」',
  async run(br, S) {
    const s = await situation(br, S, { extra: async A => A.p.evaluate(() => { M.cats[1].n = '交通（改）'; sv(); }) });
    const r = await openRescue(s.A.ctx, S); await readCloud(r);
    const row = (await rows(r)).find(x => x.p.startsWith('cats/'));
    return (row && row.unsure ? PASS : FAIL)(row ? `${row.p} 標示無法判斷=${!!row.unsure}` : '沒有列出分類差異');
  },
},
{
  id: 'R1-08', legacyOnly: LEG, issue: 'R1', title: '不做任何選擇：無法執行；本機與雲端都完全不變',
  async run(br, S) {
    const s = await situation(br, S); const c0 = cloudSansBackups(S);
    const before = await snapLS(s.A.p); const mark = S.log.length;
    const r = await openRescue(s.A.ctx, S); await readCloud(r);
    const dis = await r.$eval('#btnRun', b => b.disabled);
    await r.close();
    const after = await snapLS(s.A.p);
    const ok = dis && JSON.stringify(before) === JSON.stringify(after) && c0 === cloudSansBackups(S) && !writes(S, 'A', mark).length;
    return (ok ? PASS : FAIL)(`執行鈕停用=${dis}；本機不變=${JSON.stringify(before) === JSON.stringify(after)}；雲端不變=${c0 === cloudSansBackups(S)}`);
  },
},
{
  id: 'R1-09', legacyOnly: LEG, issue: 'R1', title: '記住跳過清單 → 只新增 hk-rescue-pending；重開後標示「上次跳過」',
  async run(br, S) {
    const s = await situation(br, S); const before = await snapLS(s.A.p);
    let r = await openRescue(s.A.ctx, S); await readCloud(r);
    r.once('dialog', d => d.accept()); await r.click('#btnSavePend'); await r.waitForTimeout(300); await r.close();
    const after = await snapLS(s.A.p);
    const added = Object.keys(after).filter(k => !(k in before)), changed = Object.keys(before).filter(k => before[k] !== after[k]);
    r = await openRescue(s.A.ctx, S); await readCloud(r);
    const pills = await r.$$eval('.pill', a => a.filter(x => x.textContent.includes('上次跳過')).length);
    const n = (await rows(r)).length;
    const ok = added.join() === 'hk-rescue-pending' && !changed.length && pills === n && n > 0;
    return (ok ? PASS : FAIL)(`新增 ${added.join('、') || '無'}；被改動的原有項目 ${changed.length}；重開後標示 ${pills} 筆（差異共 ${n} 筆）`);
  },
},
{
  id: 'R1-10', legacyOnly: LEG, issue: 'R1', title: '執行：咖啡、打勾都選本機 → 雲端只改這 2 筆並讀回確認；主程式本機資料不變',
  async run(br, S) {
    const s = await situation(br, S);
    const r = await openRescue(s.A.ctx, S); await readCloud(r);
    const rs = await rows(r); const tickP = rs.find(x => x.p.startsWith('pk/')).p;
    const c0 = JSON.parse(cloudSansBackups(S));
    const ls0 = await snapLS(s.A.p);
    await choose(r, 'exp/' + s.e1, 'local'); await choose(r, tickP, 'local');
    const { text } = await runRescue(r);
    const c1 = JSON.parse(cloudSansBackups(S));
    const ls1 = await snapLS(s.A.p);
    const changedPaths = []; for (const k of new Set([...Object.keys(c0), ...Object.keys(c1)])) { const a = c0[k] || {}, b = c1[k] || {}; if (typeof a !== 'object') { if (JSON.stringify(a) !== JSON.stringify(b)) changedPaths.push(k); continue; } for (const i of new Set([...Object.keys(a), ...Object.keys(b)])) if (JSON.stringify(a[i]) !== JSON.stringify(b[i])) changedPaths.push(k + '/' + i); }
    const mainKeys = ['hokkaido-winter-journal-v2', 'hokkaido-winter-journal-v1', 'hk-sync-pend', 'hk-sync-base'];
    const localSame = mainKeys.every(k => ls0[k] === ls1[k]);
    const ok = c1.exp[s.e1].a === 777 && changedPaths.sort().join() === ['exp/' + s.e1, tickP].sort().join() && localSame && /成功 2 筆/.test(text);
    return (ok ? PASS : FAIL)(`雲端變更：${changedPaths.join('、')}；咖啡=${c1.exp[s.e1].a}；主程式本機資料不變=${localSame}；結果「${text.split('\n').slice(0, 2).join(' ')}」`);
  },
},
{
  id: 'R1-11', legacyOnly: LEG, issue: 'R1', title: '執行前三份備份都存在且完整（下載檔、本機 hk-backup-rescue-*、雲端 backups/rescue-*）',
  async run(br, S) {
    const s = await situation(br, S);
    const r = await openRescue(s.A.ctx, S); await readCloud(r);
    const before = JSON.parse(cloudSansBackups(S));
    await choose(r, 'exp/' + s.e1, 'local');
    const { d } = await runRescue(r);
    const file = d ? JSON.parse(fs.readFileSync(await d.path(), 'utf8')) : null;
    const ls = await snapLS(s.A.p); const lk = Object.keys(ls).find(k => k.startsWith('hk-backup-rescue-'));
    const cb = cloud(S, 'backups'); const ck = cb && Object.keys(cb)[0];
    const fileOK = file && JSON.stringify(file.cloud.exp) === JSON.stringify(before.exp) && file.local['hokkaido-winter-journal-v2'] === ls['hokkaido-winter-journal-v2'];
    const lOK = lk && JSON.parse(ls[lk]).cloud.exp[s.e1].a === 500;
    const cOK = ck && JSON.parse(cb[ck].cloud).exp[s.e1].a === 500;
    return (fileOK && lOK && cOK ? PASS : FAIL)(`下載檔完整=${!!fileOK}（${d ? d.suggestedFilename() : '沒有下載'}）；本機快照=${!!lOK}；雲端快照=${!!cOK}`);
  },
},
{
  id: 'R1-12', legacyOnly: LEG, issue: 'R1', title: '執行前斷網 → 拒絕執行，雲端與本機都不變',
  async run(br, S) {
    const s = await situation(br, S);
    const r = await openRescue(s.A.ctx, S); await readCloud(r);
    await choose(r, 'exp/' + s.e1, 'local');
    const c0 = cloudSansBackups(S); const mark = S.log.length;
    await s.A.ctx.setOffline(true);
    await r.fill('#dev', '測試A'); await r.click('#btnRun'); await r.click('#dlg [data-a="yes"]'); await r.waitForTimeout(1500);
    const txt = await r.$eval('#result', e => e.innerText);
    await s.A.ctx.setOffline(false);
    const ok = c0 === cloudSansBackups(S) && !writes(S, 'A', mark).length && /沒有寫入/.test(txt);
    return (ok ? PASS : FAIL)(`訊息「${txt}」；雲端不變=${c0 === cloudSansBackups(S)}`);
  },
},
{
  id: 'R1-13', legacyOnly: LEG, issue: 'R1', title: '執行到一半有一筆寫入失敗（500）→ 失敗的標示清楚、列入待處理，不顯示全部成功',
  async run(br, S) {
    const s = await situation(br, S);
    const r = await openRescue(s.A.ctx, S); await readCloud(r);
    const tickP = (await rows(r)).find(x => x.p.startsWith('pk/')).p;
    await choose(r, 'exp/' + s.e1, 'local'); await choose(r, tickP, 'local');
    await r.route(u => u.pathname.includes('/pk/') && u.pathname.endsWith('.json'), route => route.request().method() === 'PUT' ? route.fulfill({ status: 500, body: 'null' }) : route.continue());
    const { text } = await runRescue(r);
    const pend = await r.evaluate(() => JSON.parse(localStorage.getItem('hk-rescue-pending') || '{}').paths || []);
    const ok = /成功 1 筆，未完成 1 筆/.test(text) && pend.includes(tickP) && exp1(S, s.e1).a === 777;
    return (ok ? PASS : FAIL)(`結果「${text.split('\n').slice(0, 2).join(' ')}」；待處理含失敗項目=${pend.includes(tickP)}`);
  },
},
{
  id: 'R1-14', legacyOnly: LEG, issue: 'R1', title: '雲端拒絕寫入（403）→ 提示「權限」，和斷網分開',
  async run(br, S) {
    const s = await situation(br, S);
    const r = await openRescue(s.A.ctx, S); await readCloud(r);
    await choose(r, 'exp/' + s.e1, 'local');
    await r.route(u => u.pathname.includes('/exp/') && u.pathname.endsWith('.json'), route => route.request().method() === 'PUT' ? route.fulfill({ status: 403, body: 'null' }) : route.continue());
    const { text } = await runRescue(r);
    return (/權限/.test(text) && exp1(S, s.e1).a === 500 ? PASS : FAIL)(`結果「${text.replace(/\n/g, ' ').slice(0, 120)}」`);
  },
},
{
  id: 'R1-15', legacyOnly: LEG, issue: 'R1', title: '讀取雲端後，另一支手機改了同一筆 → 救援略過這筆，不覆蓋',
  async run(br, S) {
    const s = await situation(br, S);
    const r = await openRescue(s.A.ctx, S); await readCloud(r);
    await choose(r, 'exp/' + s.e1, 'local');
    S.set('/trips/' + ROOM + '/exp/' + s.e1 + '/a', 999);
    const { text } = await runRescue(r);
    return (exp1(S, s.e1).a === 999 && /略過/.test(text) ? PASS : FAIL)(`雲端金額=${exp1(S, s.e1).a}；結果「${text.replace(/\n/g, ' ').slice(0, 120)}」`);
  },
},
{
  id: 'R1-16', legacyOnly: LEG, issue: 'R1', title: '手機上沒有主程式資料（例如 iPhone 主畫面模式讀不到），只有備份檔 → 仍能找出差異並救援',
  async run(br, S) {
    const s = await situation(br, S);
    const ctx = await br.newContext({ ignoreHTTPSErrors: true, serviceWorkers: 'block', extraHTTPHeaders: { 'x-test-phone': 'C' } });
    const r = await openRescue(ctx, S);
    const noLocal = await r.evaluate(() => !S.list.some(x => x.id === 'local'));
    await r.setInputFiles('#fJson', s.fileA); await r.waitForTimeout(400); await readCloud(r);
    const got = (await rows(r)).map(x => x.p);
    await choose(r, 'exp/' + s.e1, 'file:');
    await runRescue(r, '只有備份檔');
    const ok = noLocal && got.includes('exp/' + s.e1) && exp1(S, s.e1).a === 777;
    return (ok ? PASS : FAIL)(`沒有本機資料=${noLocal}；列出 ${got.length} 筆，含咖啡=${got.includes('exp/' + s.e1)}；救援後雲端=${exp1(S, s.e1).a}`);
  },
},
{
  id: 'R1-17', legacyOnly: LEG, issue: 'R1', title: '五種自動備份（含只有記帳的舊格式）都能讀取並列為來源',
  async run(br, S) {
    const s = await situation(br, S, { extra: async A => A.p.evaluate(() => {
      const t = new Date('2026-12-01T10:00:00Z').toISOString();
      localStorage.setItem('hk-backup-pre-stayfix', JSON.stringify({ t, exp: M.exp }));
      localStorage.setItem('hk-backup-presync', JSON.stringify({ t, why: 'test', M, favorites: {}, done: {} }));
      localStorage.setItem('hk-backup-prerebase', JSON.stringify({ t, n: 1, M }));
      localStorage.setItem('hokkaido-pre-import', JSON.stringify(JSON.stringify({ M })));
      if (!localStorage.getItem('hk-backup-pre-v4')) localStorage.setItem('hk-backup-pre-v4', JSON.stringify({ t, M, favorites: {}, done: {} }));
    }) });
    const r = await openRescue(s.A.ctx, S);
    const autos = await r.evaluate(() => S.list.filter(x => x.kind === 'auto').map(x => x.label + (x.partial ? '(部分)' : '') + (x.time ? '@' + x.time : '')));
    return (autos.length === 5 ? PASS : FAIL)(`自動備份來源 ${autos.length} 個：${autos.join('、')}`);
  },
},
{
  id: 'R1-18', legacyOnly: LEG, issue: 'R1', title: '還原到救援前：改回原值；救援後又被修改的那一筆略過不覆蓋',
  async run(br, S) {
    const s = await situation(br, S);
    const r = await openRescue(s.A.ctx, S); await readCloud(r);
    const tickP = (await rows(r)).find(x => x.p.startsWith('pk/')).p;
    await choose(r, 'exp/' + s.e1, 'local'); await choose(r, tickP, 'local');
    await runRescue(r);
    const tick0 = cloud(S, tickP);
    S.set('/trips/' + ROOM + '/' + tickP + '/d', false); // someone changed it after the rescue
    await r.click('#btnUndo'); await r.click('#dlg [data-a="yes"]');
    await r.waitForFunction(() => document.querySelector('#undoRes').innerText.length > 0, null, { timeout: 8000 });
    const txt = await r.$eval('#undoRes', e => e.innerText);
    const ok = exp1(S, s.e1).a === 500 && cloud(S, tickP).d === false && /略過/.test(txt);
    return (ok ? PASS : FAIL)(`咖啡還原為 ${exp1(S, s.e1).a}；被改過的打勾保持 ${cloud(S, tickP).d}（救援寫入時=${tick0 && tick0.d}）；結果「${txt.replace(/\n/g, ' ')}」`);
  },
},
];
