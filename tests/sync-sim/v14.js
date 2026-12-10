// v14: ticking 完成 in the itinerary with sync on (two phones, mock Firebase; not a real phone).
'use strict';
const { phone, enableSync, until, cloud } = require('./lib');
const PASS = d => ({ status: 'PASS', detail: d }), FAIL = d => ({ status: 'FAIL', detail: d });
const tap = async (ph, id) => {
  const r = await ph.p.evaluate(id => { const e = document.querySelector(`#dayMain .timeline .place[data-pid="${id}"] [data-done]`); window.scrollTo({ top: scrollY + e.getBoundingClientRect().top - 300, behavior: 'instant' }); const b = e.getBoundingClientRect(); const x = b.left + b.width / 2, y = b.top + b.height / 2; const t = document.elementFromPoint(x, y); window.__lastTap = { id, x, y, top: t && (t.tagName + '.' + t.className + '|' + (t.closest('[data-done]') || {}).dataset?.done), dlg: [...document.querySelectorAll('dialog[open]')].map(d => d.id + ':' + d.className) }; return { x, y }; }, id);
  await ph.p.waitForTimeout(150); await ph.p.mouse.click(r.x, r.y);
};
const shown = (ph, id) => ph.p.evaluate(id => { const e = document.querySelector(`#dayMain .timeline .place[data-pid="${id}"]`); return { st: !!state.done[id], row: !!e && e.classList.contains('isdone') }; }, id);
module.exports = [
{
  id: 'V14-1', issue: '行程勾選', title: 'v14：開著同步，在行程勾選完成 → 馬上顯示、3 秒後仍是完成（沒有被同步改回去）、另一支手機收到；再取消也一樣',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await enableSync(A);
    const B = await phone(br, S, 'B'); await enableSync(B);
    const id = await A.p.evaluate(() => { const e = [...document.querySelectorAll('#dayMain .timeline .place [data-done]')].find(x => x.offsetParent); return e.dataset.done; });
    const log = [];
    for (const want of [true, false, true]) {
      await tap(A, id); await A.p.waitForTimeout(150); const s0 = await shown(A, id);
      await A.p.waitForTimeout(3000); const s3 = await shown(A, id);
      const okB = await until(() => B.p.evaluate(([id, w]) => !!state.done[id] === w, [id, want]), 6000);
      const sB = await shown(B, id);
      log.push({ want, s0, s3, cloud: !!cloud(S, 'dnx/' + id), okB, sB });
      if (!(s0.st === want && s0.row === want && s3.st === want && s3.row === want && !!cloud(S, 'dnx/' + id) === want && okB && sB.row === want)) return FAIL(JSON.stringify(log));
    }
    const errs = [...A.errors, ...B.errors];
    return errs.length ? FAIL(errs.join(' | ')) : PASS('勾選 → 取消 → 勾選：每次立刻顯示、3 秒後不變、雲端與另一支手機一致');
  },
},
{
  id: 'V14-2', issue: '行程勾選', title: 'v14：開著同步，手指按在勾選框上時，另一支手機的修改剛好傳進來（行程重畫）→ 放開手指仍然是勾選，不會變成打開編輯',
  async run(br, S) {
    const A = await phone(br, S, 'A'); await enableSync(A);
    const B = await phone(br, S, 'B'); await enableSync(B);
    const ids = await A.p.evaluate(() => [...document.querySelectorAll('#dayMain .timeline .place [data-done]')].filter(x => x.offsetParent).slice(0, 3).map(e => e.dataset.done));
    const log = [];
    for (const [k, id] of [[0, ids[2]], [1, ids[0]]]) {
      const r = await A.p.evaluate(id => { const e = document.querySelector(`#dayMain .timeline .place[data-pid="${id}"] [data-done]`); window.scrollTo({ top: scrollY + e.getBoundingClientRect().top - 300, behavior: 'instant' }); const b = e.getBoundingClientRect(); window.__rr = 0; return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; }, id);
      await A.p.mouse.move(r.x, r.y); await A.p.mouse.down();
      // the other phone changes something while the finger is down
      await B.p.evaluate(([k, o]) => { if (k) { state.done[o] = true; save(); sv(); } else { M.memo = 'B 改備忘 ' + Date.now(); sv(); } }, [k, ids[1]]);
      const arrived = await until(() => A.p.evaluate(([k, o]) => k ? !!state.done[o] : /B 改備忘/.test(M.memo || ''), [k, ids[1]]), 5000);
      await A.p.waitForTimeout(150);
      await A.p.mouse.up(); await A.p.waitForTimeout(300);
      const s1 = await shown(A, id), dlg = await A.p.evaluate(() => document.getElementById('dlg').open);
      await A.p.waitForTimeout(2500);
      const s2 = await shown(A, id);
      log.push({ id, arrived, s1, dlg, s2, cloud: !!cloud(S, 'dnx/' + id) });
      if (dlg) await A.p.evaluate(() => document.getElementById('dlg').close());
    }
    const other = await shown(A, ids[1]);
    const ok = log.every(l => l.arrived && l.s1.st && l.s1.row && !l.dlg && l.s2.st && l.s2.row && l.cloud) && other.st && other.row && !A.errors.length;
    return ok ? PASS('兩次「按住時另一支手機改資料」：放開後都是勾選、沒有打開編輯、3 秒後不變、雲端一致；另一支手機勾的那筆也顯示完成') : FAIL(JSON.stringify({ log, other, e: A.errors }));
  },
},
];
