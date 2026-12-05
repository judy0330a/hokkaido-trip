/* =====================================================================
   北海道旅行手冊：同步核心 v2
   - 每筆資料一個雲端位置：trips/{房號}/v2/r/{類別}/{id}
     內容 {d: 資料(JSON 字串), v: 版本, b: 依據的版本, by: 裝置, e: 事件ID, u: 雲端時間, t: 手機時間}
     刪除：{del:true, v, b, tid:刪除事件ID, snap:刪除前資料}；復原：{d, v, rid:復原事件ID, tid}
   - 本機：hk2-shadow（最後一次和雲端一致的每筆版本）、hk2-outbox（待上傳佇列，重新整理不會消失）、
           hk2-conflicts（衝突紀錄）、hk-device（裝置ID）
   - 修改偵測：每次存檔後，把畫面資料轉成「每筆一個字串」，和 shadow＋佇列比較。
     比較的是字串，不再和雲端快取共用物件（修正 S1）。
   - 上傳：每筆先讀 ETag，再用 if-match 條件寫入；412 時重新讀取、三方合併、重試；
     雲端的 e 等於自己的事件ID 時視為已成功（不重複寫入）。
   - 刪除優先：同一基準下一方改、一方刪 → 刪除；被蓋掉的修改進衝突紀錄。
     只有明確的「復原」才會讓已刪除的資料回來。
   - 不讀寫舊版同步的位置（trips/{房號} 底下的 exp、pk…）。第一次啟用時，只讀取舊資料、
     先在雲端備份，再建立 v2 資料；舊資料原封不動。
   ===================================================================== */
(function () {
'use strict';
const VER = '2.0.0';
const LS = { sh: 'hk2-shadow', ob: 'hk2-outbox', cf: 'hk2-conflicts', dev: 'hk-device' };
const ld = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (_) { return d; } };
const rnd = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
let DEV = localStorage.getItem(LS.dev);
if (!DEV) { DEV = rnd('d'); try { localStorage.setItem(LS.dev, DEV); } catch (_) {} }

/** canonical JSON: sorted keys, so equal data always gives the same string */
function cj(v) {
  if (v === undefined) return 'null';
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(x => x === undefined ? 'null' : cj(x)).join(',') + ']';
  return '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + cj(v[k])).join(',') + '}';
}
const enc = s => String(s).replace(/[%.$#\[\]\/]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0'));
const dec = s => String(s).replace(/%([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));

const V = window.__v2 = {
  ver: VER, dev: DEV,
  shadow: ld(LS.sh, { room: null, recs: {} }),
  ob: ld(LS.ob, []),
  cf: ld(LS.cf, []),
  cloud: {}, es: null, base: '', busy: false, sending: false,
  last: null, undo: [], redo: [], allow: new Set(), mode: null,
  rej: '', retryT: 0, log: [],
};
if (!V.shadow || typeof V.shadow !== 'object' || !V.shadow.recs) V.shadow = { room: null, recs: {} };
V.ob.forEach(e => { delete e.sending; });
const saveSh = () => { try { localStorage.setItem(LS.sh, JSON.stringify(V.shadow)); } catch (e) { storeFail(e); } };
const saveOb = () => { try { localStorage.setItem(LS.ob, JSON.stringify(V.ob)); } catch (e) { storeFail(e); } };
const saveCf = () => { try { localStorage.setItem(LS.cf, JSON.stringify(V.cf.slice(-200))); } catch (_) {} };
function storeFail(e) { try { flash('⚠️ 手機儲存空間不足，同步資料無法保存：' + (e && e.message || e)); } catch (_) {} }
const joined = () => !!V.shadow.room;

/* ---------------- app data <-> records ---------------- */
function recs() {
  const R = {};
  (M.exp || []).forEach(x => { if (x && x.id != null) R['exp/' + x.id] = cj(x); });
  ['pk', 'sh', 'todo'].forEach(k => (M[k] || []).forEach((x, i) => {
    if (!x || typeof x !== 'object') return;
    if (!x.id) x.id = rnd('i');
    R[k + '/' + x.id] = cj({ ...x, o: typeof x.o === 'number' ? x.o : i });
  }));
  Object.entries(M.ed || {}).forEach(([i, x]) => { if (x != null) R['ed/' + i] = cj(x); });
  (M.add || []).forEach(x => { if (x && x.id != null) R['add/' + x.id] = cj(x); });
  (M.del || []).forEach(i => { R['del/' + i] = 'true'; });
  Object.entries(state.favorites || {}).forEach(([i, t]) => { if (t) R['fv/' + i] = 'true'; });
  Object.entries(state.done || {}).forEach(([i, t]) => { if (t) R['dnx/' + i] = 'true'; });
  Object.entries(M.dn || {}).forEach(([d, t]) => { if (t) R['dn/' + d] = cj(t); });
  Object.entries(M.sn || {}).forEach(([i, x]) => { if (x != null) R['sn/' + i] = cj(x); });
  Object.entries(M.dur || {}).forEach(([i, x]) => { if (x != null) R['dur/' + i] = cj(x); });
  Object.entries(M.fx || {}).forEach(([i, x]) => { if (x != null) R['fx/' + i] = cj(x); });
  Object.entries(M.sl || {}).forEach(([d, a]) => { if (a != null) R['sl/' + d] = cj(a); });
  if (Array.isArray(M.names)) { R['names/0'] = cj(M.names[0] == null ? '' : M.names[0]); R['names/1'] = cj(M.names[1] == null ? '' : M.names[1]); }
  if (M.rate != null) R['cfg/rate'] = cj(M.rate);
  R['cfg/memo'] = cj(M.memo || '');
  // itinerary order: one record per day (S8)
  try {
    const by = {};
    ALL().forEach(p => { if (p && p.date) (by[p.date] = by[p.date] || []).push(String(p.id)); });
    Object.entries(by).forEach(([d, ids]) => { R['pos/' + d] = cj(ids); });
  } catch (_) {}
  // categories, tags, places: stable ids instead of array positions (S10)
  [['cats', 'cat', 'c'], ['stags', 'stag', 's'], ['areas', 'area', 'a']].forEach(([f, t, p]) => {
    if (!Array.isArray(M[f])) return;
    if (f === 'areas') { // places are plain names (unique): keyed by the name itself
      M.areas.forEach((n, i) => { if (typeof n === 'string' && n) R['area/' + n] = cj({ n, o: i }); });
      return;
    }
    // keep each entry's order number while the order is unchanged, so deleting one entry
    // does not rewrite every entry after it (which would collide with an edit on the other phone)
    let prev = -Infinity;
    M[f].forEach(c => {
      if (!c || typeof c !== 'object') return;
      if (!c.id) c.id = rnd(p);
      if (!(typeof c.o === 'number' && c.o > prev)) c.o = prev === -Infinity ? 0 : Math.floor(prev) + 1;
      prev = c.o;
      R[t + '/' + c.id] = cj(c);
    });
  });
  return R;
}
function fromRecs(R) {
  const g = t => Object.keys(R).filter(k => k.startsWith(t + '/')).map(k => [k.slice(t.length + 1), JSON.parse(R[k])]);
  const byO = (a, b) => ((a.o ?? 0) - (b.o ?? 0)) || String(a.id).localeCompare(String(b.id));
  M.exp = g('exp').map(x => x[1]).sort((a, b) => (Number(b.id) - Number(a.id)) || String(b.id).localeCompare(String(a.id)));
  ['pk', 'sh', 'todo'].forEach(k => { M[k] = g(k).map(x => x[1]).sort(byO); });
  M.ed = Object.fromEntries(g('ed'));
  M.add = g('add').map(x => x[1]).sort((a, b) => String(a.id).localeCompare(String(b.id)));
  M.del = g('del').map(x => x[0]);
  state.favorites = Object.fromEntries(g('fv').map(([k]) => [k, true]));
  state.done = Object.fromEntries(g('dnx').map(([k]) => [k, true]));
  M.dn = Object.fromEntries(g('dn'));
  M.sn = Object.fromEntries(g('sn'));
  M.dur = Object.fromEntries(g('dur'));
  M.fx = Object.fromEntries(g('fx'));
  M.sl = Object.fromEntries(g('sl'));
  const nm = g('names'); if (nm.length) { const n = Array.isArray(M.names) ? [...M.names] : ['', '']; nm.forEach(([i, v]) => { n[+i] = v; }); M.names = n; }
  const cf = Object.fromEntries(g('cfg')); if ('rate' in cf) M.rate = cf.rate; if ('memo' in cf) M.memo = cf.memo;
  M.ord = [].concat(...g('pos').sort((a, b) => a[0].localeCompare(b[0])).map(x => x[1]));
  const cs = g('cat').map(x => x[1]).sort(byO);
  if (cs.length) M.cats = cs;
  M.stags = g('stag').map(x => x[1]).sort(byO);
  M.areas = g('area').map(x => x[1]).sort(byO).map(a => typeof a === 'object' && a && 'n' in a && !a.id ? a.n : a);
  try { Object.keys(M.sn).forEach(i => { if (STAYS[+i]) Object.assign(STAYS[+i], M.sn[i]); }); } catch (_) {}
  try { applyCats(); } catch (_) {}
  try { applySTags(); } catch (_) {}
}
/** save app data locally without starting another detection round */
function persist() {
  try { localStorage.setItem(MK, JSON.stringify(M)); } catch (e) { storeFail(e); }
  try { if (typeof save === 'function') save(); } catch (_) {}
}
function rerender() {
  try { renderStays(); } catch (_) {}
  try { tot(); } catch (_) {}
  const ae = document.activeElement, typing = ae && /INPUT|TEXTAREA|SELECT/.test(ae.tagName) && ae.closest && ae.closest('dialog[open]');
  if (typing) { V.pendingRender = true; return; }
  try { cap(); } catch (_) {}
  const f = { plan: window.renderDay, spots: window.renderSpots, ledger: window.rLedger, memo: window.rMemo }[state.tab];
  try { if (f) f(); } catch (_) {}
  try { const pc = document.getElementById('placeCount'); if (pc) pc.textContent = ALL().filter(p => !String(p.id).startsWith('x')).length + ' 個'; } catch (_) {}
}
// remember what the records looked like when a dialog opened (for the S7 merge above)
(() => { const sm = HTMLDialogElement.prototype.showModal, sh = HTMLDialogElement.prototype.show;
  const mark = d => { if (d.id !== 'v2dlg') { detect(); V.dlgSnap = { ...V.mv }; V.dlgDone = false; } };
  HTMLDialogElement.prototype.showModal = function () { try { mark(this); } catch (_) {} return sm.apply(this, arguments); };
  HTMLDialogElement.prototype.show = function () { try { mark(this); } catch (_) {} return sh.apply(this, arguments); };
})();
document.addEventListener('close', e => { if (e.target && e.target.tagName === 'DIALOG' && e.target.id !== 'v2dlg' && V.dlgSnap) { V.dlgDone = true; setTimeout(() => detect(), 40); } }, true);
document.addEventListener('close', e => { if (e.target && e.target.tagName === 'DIALOG' && V.pendingRender) { V.pendingRender = false; setTimeout(rerender, 0); } }, true);

/** shadow (what the cloud has) overlaid with the local queue = what this phone should show */
function view() {
  const R = {};
  for (const k in V.shadow.recs) { const s = V.shadow.recs[k]; if (!s.del) R[k] = s.h; }
  for (const e of V.ob) { if (e.op === 'del') delete R[e.k]; else R[e.k] = e.val; }
  return R;
}

/* ---------------- change detection ---------------- */
let detecting = false;
function detect(opts = {}) {
  if (detecting) return; detecting = true;
  try {
    const cur = recs();
    // 1. undo history (works with or without sync)
    if (V.last && !opts.noUndo) {
      const b = {}, a = {}; let n = 0, dels = 0;
      for (const k in cur) if (cur[k] !== V.last[k]) { b[k] = V.last[k] ?? null; a[k] = cur[k]; n++; }
      for (const k in V.last) if (!(k in cur)) { b[k] = V.last[k]; a[k] = null; n++; dels++; }
      if (n) {
        const item = { b, a, t: Date.now(), dels };
        if (V.mode === 'undo') V.redo.push(item);
        else if (V.mode === 'redo') V.undo.push(item);
        else { V.undo.push(item); V.redo.length = 0; if (dels) toastUndo(dels, item); }
        if (V.undo.length > 50) V.undo.shift();
      }
    }
    V.last = cur;
    // 2. sync queue: only what changed on this phone since the screen last matched the records (V.mv)
    const prev = V.mv || null; V.mv = cur;
    if (!joined()) return;
    const vw = view(), base = prev || vw; let blocked = false;
    // an edit dialog saves every field it showed; if the record changed (other phone) while it was open,
    // keep only the fields the person actually changed in the dialog (S7)
    const snap = V.dlgSnap; let merged = false;
    if (snap && V.dlgDone) { V.dlgSnap = null; V.dlgDone = false; }
    if (snap) for (const k in cur) {
      if (cur[k] === base[k] || !(k in snap) || !(k in base) || base[k] === snap[k] || cur[k] === snap[k]) continue;
      const m = merge3(snap[k], cur[k], base[k]);
      if (m.conf.length) addConflict({ k, why: 'same-field', fields: m.conf, mine: cur[k], cloud: base[k] });
      if (m.val !== cur[k]) { cur[k] = m.val; merged = true; }
    }
    if (merged) { fromRecs(cur); persist(); V.last = V.mv = recs(); Object.assign(cur, V.mv); setTimeout(rerender, 0); }
    for (const k in cur) {
      if (cur[k] === base[k] || cur[k] === vw[k]) continue;
      const s = V.shadow.recs[k], queued = V.ob.some(e => e.k === k);
      if (s && s.del && !queued) {
        if (V.allow.has(k)) { enqueue(k, 'restore', cur[k]); V.allow.delete(k); }
        else { blocked = true; logEv('已刪除的資料不會被自動加回：' + k); }
        continue;
      }
      enqueue(k, 'put', cur[k]);
    }
    for (const k in base) if (!(k in cur) && (k in vw)) enqueue(k, 'del', null);
    saveOb();
    if (blocked) { fromRecs(view()); persist(); V.last = V.mv = recs(); setTimeout(rerender, 0); }
    status();
    kick();
  } finally { detecting = false; }
}
function enqueue(k, op, val) {
  const s = V.shadow.recs[k];
  let last = null; for (let i = V.ob.length - 1; i >= 0; i--) if (V.ob[i].k === k) { last = V.ob[i]; break; }
  if (last && !last.sending && !last.tries) { // an entry already tried may have landed under its event id: keep it, chain a new one
    if (op === 'del' && last.op !== 'del' && !last.chain && !s) { V.ob.splice(V.ob.indexOf(last), 1); return; } // created and deleted before upload
    last.op = op === 'put' && last.op === 'restore' ? 'restore' : op;
    last.val = val; last.eid = rnd('e'); last.lu = Date.now();
    return;
  }
  V.ob.push({ eid: rnd('e'), k, op, val, base: s ? s.v : 0, baseVal: s && !s.del ? s.h : null, chain: !!last, lu: Date.now(), tries: 0 });
}
function logEv(t) { V.log.push({ t: Date.now(), m: t }); if (V.log.length > 100) V.log.shift(); }

/* ---------------- merge ---------------- */
function merge3(base, mine, theirs) {
  if (mine === theirs) return { val: theirs, conf: [] };
  if (base === theirs) return { val: mine, conf: [] };
  if (base === mine) return { val: theirs, conf: [] };
  let B, Mi, T;
  try { B = base == null ? {} : JSON.parse(base); Mi = JSON.parse(mine); T = JSON.parse(theirs); } catch (_) { return { val: theirs, conf: ['（整筆）'] }; }
  const obj = x => x && typeof x === 'object' && !Array.isArray(x);
  if (!obj(Mi) || !obj(T) || !obj(B)) return { val: theirs, conf: ['（整筆）'] };
  const out = {}, conf = [];
  for (const f of new Set([...Object.keys(B), ...Object.keys(Mi), ...Object.keys(T)])) {
    const b = cj(B[f]), m = cj(Mi[f]), t = cj(T[f]);
    let r;
    if (m === t) r = T[f]; else if (b === t) r = Mi[f]; else if (b === m) r = T[f]; else { r = T[f]; conf.push(f); }
    if (r !== undefined) out[f] = r;
  }
  return { val: cj(out), conf };
}
function addConflict(c) {
  const x = { id: rnd('cf'), t: Date.now(), by: DEV, ...c };
  V.cf.push(x); saveCf();
  if (V.base) fetch(V.base + '/v2/conflicts/' + x.id + '.json', { method: 'PUT', body: JSON.stringify({ ...x, u: { '.sv': 'timestamp' } }) }).catch(() => {});
  try { flash(c.why === 'deleted-by-other' ? '這筆已被另一支手機刪除，你的修改已存在「同步紀錄」' : c.why === 'delete-wins' ? '已刪除；另一支手機剛好也改了這筆，修改內容存在「同步紀錄」' : '兩支手機同時改了同一個欄位，先存的保留，另一個存在「同步紀錄」'); } catch (_) {}
}

/* ---------------- upload ---------------- */
// the key is stored with %XX escapes; the URL escapes the % again so Firebase keeps it literally
const recUrl = k => { const i = k.indexOf('/'); return V.base + '/v2/r/' + encodeURIComponent(enc(k.slice(0, i))) + '/' + encodeURIComponent(enc(k.slice(i + 1))) + '.json'; };
function setShadow(k, c) {
  if (!c) delete V.shadow.recs[k];
  else V.shadow.recs[k] = { v: c.v, h: c.del ? null : c.d, del: !!c.del, e: c.e || null, tid: c.tid || null, rid: c.rid || null };
}
async function sendOne(e) {
  const url = recUrl(e.k);
  for (let i = 0; i < 6; i++) {
    let g; try { g = await fetch(url, { headers: { 'X-Firebase-ETag': 'true' }, cache: 'no-store' }); } catch (_) { return 'net'; }
    if (g.status === 401 || g.status === 403) return 'rej';
    if (!g.ok) return 'net';
    const etag = g.headers.get('etag');
    const c = await g.json();
    if (c && c.e === e.eid) { setShadow(e.k, c); return 'ok'; }       // our earlier write did land
    const s = V.shadow.recs[e.k];
    const base = e.chain ? (s ? s.v : 0) : e.base, baseVal = e.chain ? (s && !s.del ? s.h : null) : e.baseVal;
    const cv = c ? c.v : 0;
    let rec, conflict = null;
    if (e.op === 'del') {
      if (!c || c.del) { setShadow(e.k, c); return 'ok'; }
      rec = { del: true, v: cv + 1, b: cv, tid: e.eid, snap: c.d };
      if (cv !== base) conflict = { k: e.k, why: 'delete-wins', cloud: c.d, mine: null };
    } else if (e.op === 'restore') {
      rec = { d: e.val, v: cv + 1, b: cv, rid: e.eid, tid: c && c.tid || null };
    } else {
      if (c && c.del) { addConflict({ k: e.k, why: 'deleted-by-other', mine: e.val, cloud: null, tid: c.tid }); setShadow(e.k, c); V.needRebuild = true; return 'ok'; }
      if (!c || cv === base) rec = { d: e.val, v: cv + 1, b: cv };
      else {
        const m = merge3(baseVal, e.val, c.d);
        if (m.conf.length) conflict = { k: e.k, why: 'same-field', fields: m.conf, mine: e.val, cloud: c.d };
        if (m.val !== e.val) V.needRebuild = true;
        if (m.val === c.d) { setShadow(e.k, c); if (conflict) addConflict(conflict); return 'ok'; }
        rec = { d: m.val, v: cv + 1, b: cv };
      }
    }
    rec.by = DEV; rec.e = e.eid; rec.t = Date.now(); rec.u = { '.sv': 'timestamp' };
    const h = {}; if (etag) h['if-match'] = etag;
    let p; try { p = await fetch(url, { method: 'PUT', headers: h, body: JSON.stringify(rec) }); } catch (_) { return 'net'; }
    if (p.status === 412) continue;
    if (p.status === 401 || p.status === 403) return 'rej';
    if (!p.ok) return 'net';
    let saved = null; try { saved = await p.json(); } catch (_) {}
    setShadow(e.k, saved && saved.v ? saved : rec);
    if (conflict) addConflict(conflict);
    return 'ok';
  }
  return 'busy';
}
function kick() { clearTimeout(V.kickT); V.kickT = setTimeout(pump, 20); }
async function pump() {
  if (V.sending || !SY.on || !V.base) return;
  V.sending = true; V.rej = '';
  let stop = '';
  try {
    while (V.ob.length && SY.on) {
      const e = V.ob[0]; e.sending = true;
      const r = await sendOne(e);
      delete e.sending;
      if (r === 'ok') { V.ob.shift(); saveOb(); saveSh(); continue; }
      e.tries = (e.tries || 0) + 1; saveOb();
      stop = r; break;
    }
  } finally {
    V.sending = false;
    if (V.needRebuild) { V.needRebuild = false; rebuild(); }
    if (stop === 'rej') V.rej = '雲端拒絕寫入（權限）';
    if (stop && stop !== 'rej') { clearTimeout(V.retryT); const n = Math.min(6, (V.ob[0] && V.ob[0].tries) || 1); V.retryT = setTimeout(pump, Math.min(60000, 1000 * 2 ** n)); }
    status();
  }
}

/* ---------------- incoming ---------------- */
function onCloud(tree) {
  let ch = false;
  for (const t in tree || {}) {
    const m = tree[t]; if (!m || typeof m !== 'object') continue;
    for (const ei in m) {
      const rec = m[ei]; if (!rec || typeof rec !== 'object' || rec.v == null) continue;
      const k = dec(t) + '/' + dec(ei);
      if (V.ob.some(e => e.k === k)) continue;      // ours is pending: the upload merges it
      const s = V.shadow.recs[k];
      if (!s || rec.v > s.v) { setShadow(k, rec); ch = true; }
    }
  }
  if (ch) { saveSh(); rebuild(); }
}
function rebuild() {
  detect();                    // keep any local edit made just before
  fromRecs(view());
  persist();
  V.last = V.mv = recs();
  rerender();
}
function setAt(root, path, data) {
  const p = path.split('/').filter(Boolean);
  if (!p.length) return data || {};
  let o = root; for (let i = 0; i < p.length - 1; i++) { if (!o[p[i]] || typeof o[p[i]] !== 'object') o[p[i]] = {}; o = o[p[i]]; }
  if (data == null) delete o[p[p.length - 1]]; else o[p[p.length - 1]] = data;
  return root;
}
function listen() {
  if (V.es) V.es.close();
  const es = new EventSource(V.base + '/v2/r.json'); V.es = es;
  const put = ev => { try { const m = JSON.parse(ev.data); V.cloud = setAt(V.cloud, m.path, m.data); onCloud(V.cloud); } catch (_) {} };
  const patch = ev => { try { const m = JSON.parse(ev.data); for (const k in m.data || {}) V.cloud = setAt(V.cloud, (m.path.replace(/\/$/, '') + '/' + k), m.data[k]); onCloud(V.cloud); } catch (_) {} };
  es.addEventListener('put', put); es.addEventListener('patch', patch);
  es.onopen = () => { V.offline = false; status(); kick(); };
  es.onerror = () => { V.offline = true; status(); };
}

/* ---------------- status text ---------------- */
function status() {
  if (!SY.on) return;
  const n = V.ob.length;
  let t;
  if (V.rej) t = '⚠️ 同步失敗：' + V.rej + `，${n} 筆尚未上傳`;
  else if (V.offline || !navigator.onLine) t = `☁️ 離線中，${n ? n + ' 筆修改會在連線後上傳' : '連線後會自動同步'}`;
  else if (n) t = `⏳ ${n} 筆尚未上傳`;
  else t = '✅ 已同步';
  try { setSt(t); } catch (_) { SY.msg = t; }
}

/* ---------------- dialogs ---------------- */
function ask(html, buttons) {
  return new Promise(res => {
    let d = document.getElementById('v2dlg');
    if (!d) { d = document.createElement('dialog'); d.id = 'v2dlg'; d.className = 'v2dlg'; document.body.appendChild(d); }
    d.innerHTML = `<div class="v2body">${html}</div><div class="ex3 v2btns">${buttons.map(([v, l, pri]) => `<button type="button" class="${pri ? 'pri' : 'filter'}" data-v2a="${v}">${l}</button>`).join('')}</div>`;
    d.onclick = e => { const b = e.target.closest('[data-v2a]'); if (b) { d.close(); res(b.dataset.v2a); } };
    d.oncancel = () => res('no');
    d.showModal();
  });
}
V.ask = ask;

/* ---------------- start / stop / join ---------------- */
const roomBase = c => c.url.trim().replace(/\/+$/, '') + '/trips/' + encodeURIComponent(String(c.code).replace(/[.$#\[\]\/]/g, '-'));
async function getJ(url, etag) {
  const r = await fetch(url, { headers: etag ? { 'X-Firebase-ETag': 'true' } : {}, cache: 'no-store' });
  if (r.status === 401 || r.status === 403) { const e = new Error('雲端拒絕讀取（權限）'); e.rej = 1; throw e; }
  if (!r.ok) throw new Error('雲端回應 ' + r.status);
  return { val: await r.json(), etag: r.headers.get('etag') };
}
const verLT = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); } return false; };

/** legacy cloud tree (old sync format) -> app data, without touching the old data in the cloud */
function legacyToM(L) {
  const F = {}; const CT = ['exp', 'pk', 'sh', 'todo', 'ed', 'add', 'del', 'fv', 'dnx', 'sn', 'dn', 'sl', 'names', 'dur', 'fx', 'cats', 'stags', 'areas', 'tagmeta'];
  CT.forEach(k => { const m = L[k]; if (m && typeof m === 'object') for (const i in m) if (m[i] != null) F[k + '/' + i] = m[i]; });
  const pick = k => Object.entries(F).filter(([p]) => p.startsWith(k + '/')).map(([p, x]) => [p.slice(k.length + 1), x]);
  const num = (a, b) => +a[0] - +b[0];
  M.exp = pick('exp').map(x => x[1]).sort((a, b) => Number(b.id) - Number(a.id));
  ['pk', 'sh', 'todo'].forEach(k => { M[k] = pick(k).map(([key, x]) => ({ ...x, id: x.id || key })).sort((a, b) => (a.o ?? 0) - (b.o ?? 0)); });
  M.ed = Object.fromEntries(pick('ed')); M.add = pick('add').map(x => x[1]); M.del = pick('del').map(x => x[0]);
  try { M.ord = L.ord ? JSON.parse(L.ord) : []; } catch (_) { M.ord = []; }
  M.dur = Object.fromEntries(pick('dur')); M.fx = Object.fromEntries(pick('fx'));
  M.sl = {}; pick('sl').forEach(([d, t]) => { try { M.sl[d] = typeof t === 'string' ? JSON.parse(t) : t; } catch (_) {} });
  M.dn = Object.fromEntries(pick('dn')); M.sn = Object.fromEntries(pick('sn'));
  if (L.memo != null) M.memo = L.memo;
  if (F['names/0'] != null && F['names/1'] != null) M.names = [F['names/0'], F['names/1']];
  if (L.rate != null) M.rate = L.rate;
  state.favorites = Object.fromEntries(pick('fv')); state.done = Object.fromEntries(pick('dnx'));
  const cs = pick('cats').sort(num).map(([i, c]) => ({ ...c, id: c.id || 'c' + i })); if (cs.length) M.cats = cs;
  const tm = L.tagmeta || {};
  if (tm.stagsN != null) M.stags = pick('stags').sort(num).slice(0, +tm.stagsN).map(([i, c]) => ({ ...c, id: c.id || 's' + i }));
  if (tm.areasN != null) M.areas = pick('areas').sort(num).slice(0, +tm.areasN).map(([i, c]) => typeof c === 'string' ? c : ({ ...c, id: c.id || 'a' + i }));
  try { Object.keys(M.sn).forEach(i => { if (STAYS[+i]) Object.assign(STAYS[+i], M.sn[i]); }); } catch (_) {}
  try { applyCats(); } catch (_) {} try { applySTags(); } catch (_) {}
}
const hasUserData = () => (M.exp || []).length > 0 || Object.keys(M.ed || {}).length > 0 || (M.add || []).length > 0;
function snapshotLocal(why) {
  const k = 'hk2-prejoin-' + new Date().toISOString().replace(/[:.]/g, '-');
  try { localStorage.setItem(k, JSON.stringify({ t: new Date().toISOString(), why, M, favorites: state.favorites, done: state.done })); return k; } catch (e) { storeFail(e); return null; }
}
async function seed(base, R, why, legacy) {
  // lock: only one phone may create the v2 data
  const meta = await getJ(base + '/v2/meta.json', true);
  if (meta.val) return 'exists';
  const h = {}; if (meta.etag) h['if-match'] = meta.etag;
  const lk = await fetch(base + '/v2/meta.json', { method: 'PUT', headers: h, body: JSON.stringify({ schema: 1, minClient: VER, by: DEV, why, u: { '.sv': 'timestamp' } }) });
  if (lk.status === 412) return 'exists';
  if (!lk.ok) throw new Error('雲端回應 ' + lk.status);
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  if (legacy) {
    const b = await fetch(base + '/v2/backups/premigrate-' + ts + '.json', { method: 'PUT', body: JSON.stringify({ t: new Date().toISOString(), by: DEV, legacy: JSON.stringify(legacy) }) });
    if (!b.ok) throw new Error('備份舊資料失敗（' + b.status + '）');
  }
  const P = {}, eid = rnd('e');
  for (const k in R) { const i = k.indexOf('/'); P['r/' + enc(k.slice(0, i)) + '/' + enc(k.slice(i + 1))] = { d: R[k], v: 1, b: 0, by: DEV, e: eid, t: Date.now(), u: { '.sv': 'timestamp' } }; }
  const w = await fetch(base + '/v2.json', { method: 'PATCH', body: JSON.stringify(P) });
  if (!w.ok) { await fetch(base + '/v2/meta.json', { method: 'DELETE' }).catch(() => {}); throw new Error('建立雲端資料失敗（' + w.status + '）'); }
  V.shadow = { room: base, recs: {} };
  for (const k in R) V.shadow.recs[k] = { v: 1, h: R[k], del: false, e: eid };
  V.ob = []; saveSh(); saveOb();
  return 'ok';
}
async function join(base, v2) {
  const cloudR = (v2 && v2.r) || {};
  const legacyPend = (() => { try { return Object.keys(JSON.parse(localStorage.getItem('hk-sync-pend') || '{}')).length; } catch (_) { return 0; } })();
  if (Object.keys(cloudR).length) {
    const cur = recs(); const cv = {};
    for (const t in cloudR) for (const ei in cloudR[t]) { const r = cloudR[t][ei]; if (r && !r.del) cv[dec(t) + '/' + dec(ei)] = r.d; }
    let n = 0; for (const k in cur) if (cur[k] !== cv[k]) n++; for (const k in cv) if (!(k in cur)) n++;
    const a = await ask(`<b style="font-size:19px">加入同步</b><p>雲端已經有你們的資料，這支手機會<b>以雲端資料為準</b>。</p>${n ? `<p>這支手機有 <b>${n}</b> 筆和雲端不同。這些內容會先完整保存在這支手機的備份中，<b>不會上傳、也不會刪除</b>；需要時可以用救援頁查看。</p>` : ''}`, [['ok', '加入同步', 1], ['no', '先不要']]);
    if (a !== 'ok') return false;
    if (n) snapshotLocal('join: local differs from cloud');
    V.shadow = { room: base, recs: {} }; V.ob = [];
    for (const t in cloudR) for (const ei in cloudR[t]) { const r = cloudR[t][ei]; if (r && r.v != null) setShadow(dec(t) + '/' + dec(ei), r); }
    saveSh(); saveOb();
    fromRecs(view()); persist(); V.last = V.mv = recs(); rerender();
    return true;
  }
  // no v2 data yet: first phone to switch to the new sync
  const L = (await getJ(base + '.json')).val || {};
  delete L.v2;
  const legacyHas = ['exp', 'pk', 'sh', 'todo', 'ed', 'add'].some(k => L[k] && Object.keys(L[k]).length);
  if (legacyHas) {
    const a = await ask(`<b style="font-size:19px">第一次使用新版同步</b><p>要用<b>雲端目前的資料</b>建立新版同步資料嗎？</p><ul><li>舊的雲端資料會<b>原封不動保留</b>，並先在雲端另存一份備份。</li><li>這支手機目前的資料會先完整保存在這支手機的備份中，不會上傳、不會刪除。</li><li>建立後，兩支手機都要更新到新版才能同步。</li></ul>`, [['ok', '建立新版同步', 1], ['no', '先不要']]);
    if (a !== 'ok') return false;
    snapshotLocal('before migrate');
    const keep = JSON.stringify({ M, f: state.favorites, d: state.done });
    legacyToM(L);
    const R = recs();
    let r;
    try { r = await seed(base, R, 'migrate', L); }
    catch (e) { const o = JSON.parse(keep); Object.keys(M).forEach(k => delete M[k]); Object.assign(M, o.M); state.favorites = o.f; state.done = o.d; persist(); rerender(); throw e; }
    if (r === 'exists') { const o = JSON.parse(keep); Object.keys(M).forEach(k => delete M[k]); Object.assign(M, o.M); state.favorites = o.f; state.done = o.d; return join(base, (await getJ(base + '/v2.json')).val); }
  } else {
    const n = Object.keys(recs()).length;
    const a = await ask(`<b style="font-size:19px">開啟同步</b><p>雲端目前沒有資料。要把<b>這支手機的資料</b>（${n} 筆）上傳成雲端資料嗎？</p>`, [['ok', '上傳並開啟同步', 1], ['no', '先不要']]);
    if (a !== 'ok') return false;
    const r = await seed(base, recs(), 'seed', null);
    if (r === 'exists') return join(base, (await getJ(base + '/v2.json')).val);
  }
  persist(); V.last = V.mv = recs(); rerender();
  // the old pending queue belongs to the old sync: keep a copy, then empty it so the old code cannot send it
  try { if (legacyPend) { localStorage.setItem('hk-legacy-pend-backup', localStorage.getItem('hk-sync-pend')); for (const k in SY.pend) delete SY.pend[k]; } } catch (_) {}
  return true;
}
window.startSync = async function () {
  if (V.busy) return; V.busy = true;
  const c = SYC();
  try {
    const u = (c.url || '').trim();
    if (!/^https:\/\/.+/.test(u)) { setSt('請先填入正確的資料庫網址（https 開頭）'); return; }
    // each site may only use its own database (test/dev sites can never reach the production one)
    const E = window.HK_ENV;
    const why = E ? E.check(u) : (location.hostname === 'judy0330a.github.io' ? '' : '環境設定檔沒有載入，為了安全暫時不能同步');
    if (why) { SY.on = false; c.on = false; persist(); setSt('⚠️ ' + why); return; }
    const base = roomBase(c);
    setSt('連線中…');
    const v2 = (await getJ(base + '/v2.json')).val || {};
    if (v2.meta && v2.meta.minClient && verLT(VER, v2.meta.minClient)) { setSt('⚠️ 這個版本太舊，請重新整理更新後再同步'); return; }
    if (V.shadow.room !== base) {
      if (V.shadow.room && V.ob.length) { try { localStorage.setItem('hk2-outbox-other-room', JSON.stringify({ room: V.shadow.room, ob: V.ob })); } catch (_) {} }
      const ok = await join(base, v2);
      if (!ok) { SY.on = false; c.on = false; persist(); setSt('尚未開啟同步：資料只存在這支手機'); return; }
    }
    V.base = base; SY.on = true; c.on = true; V.offline = false; persist();
    detect({ noUndo: true });
    V.cloud = v2.r || (await getJ(base + '/v2/r.json')).val || {};
    onCloud(V.cloud);
    fetch(base + '/v2/clients/' + encodeURIComponent(enc(DEV)) + '.json', { method: 'PUT', body: JSON.stringify({ ver: VER, seen: { '.sv': 'timestamp' } }) }).catch(() => {});
    listen(); status(); kick();
  } catch (e) {
    SY.on = false;
    setSt(e && e.rej ? '⚠️ 連不上資料庫：雲端拒絕（權限）' : '連不上資料庫：請檢查網路與網址（' + (e && e.message || e) + '）');
  } finally { V.busy = false; try { window.__upBtn && window.__upBtn(); } catch (_) {} }
};
window.stopSync = function () {
  if (V.es) { V.es.close(); V.es = null; }
  SY.on = false; try { SYC().on = false; } catch (_) {}
  V.base = ''; persist(); clearTimeout(V.retryT);
  setSt('已關閉同步（資料仍保留在這支手機）');
};
window.syncOut = function () { clearTimeout(V.dt); V.dt = setTimeout(() => detect(), 30); };
window.flushPend = function () {};               // old queue is never sent by the new version
window.apply = function () {};                   // old cloud->app path is retired
window.addEventListener('online', () => { V.offline = false; status(); kick(); });
window.addEventListener('offline', () => { V.offline = true; status(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) detect(); else { kick(); } });
setInterval(() => { detect(); if (V.ob.length) kick(); }, 30000);

/* ---------------- undo / redo ---------------- */
function applyRecs(target) {
  fromRecs(target); persist(); rerender();
  detect();  // V.mv still holds the pre-undo records, so the restored values are queued as edits
}
function undo() {
  const it = V.undo.pop(); if (!it) { flash('沒有可以復原的動作'); return; }
  detect();
  const cur = recs();
  for (const k in it.a) if ((cur[k] ?? null) !== (it.a[k] ?? null)) { flash('這筆資料之後又被修改過（可能是另一支手機），無法直接復原'); return; }
  const T = { ...cur };
  for (const k in it.b) { if (it.b[k] == null) delete T[k]; else { T[k] = it.b[k]; const s = V.shadow.recs[k]; if (s && s.del) V.allow.add(k); } }
  V.mode = 'undo'; try { applyRecs(T); } finally { V.mode = null; }
  toast('已復原', '重做', redo);
}
function redo() {
  const it = V.redo.pop(); if (!it) { flash('沒有可以重做的動作'); return; }
  detect();
  const cur = recs();
  for (const k in it.a) if ((cur[k] ?? null) !== (it.a[k] ?? null)) { flash('資料之後又被修改過，無法重做'); return; }
  const T = { ...cur };
  for (const k in it.b) { if (it.b[k] == null) delete T[k]; else { T[k] = it.b[k]; const s = V.shadow.recs[k]; if (s && s.del) V.allow.add(k); } }
  V.mode = 'redo'; try { applyRecs(T); } finally { V.mode = null; }
  toast('已重做', '復原', undo);
}
V.undoFn = undo; V.redoFn = redo;
function toast(msg, act, fn, secs = 3) {
  // short notice with a visible countdown; disappears by itself after `secs` seconds
  let t = document.getElementById('v2toast');
  if (!t) { t = document.createElement('div'); t.id = 'v2toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  clearTimeout(V.toastT); clearInterval(V.toastI);
  let left = secs;
  const draw = () => { t.innerHTML = `<span>${msg}</span>${act ? `<button type="button" data-v2t="1">${act}<small class="v2cd">（${left}）</small></button>` : `<small class="v2cd">${left}</small>`}`; };
  draw(); t.classList.add('on');
  const hide = () => { clearInterval(V.toastI); clearTimeout(V.toastT); t.classList.remove('on'); };
  t.onclick = e => { if (e.target.closest('[data-v2t]')) { hide(); fn && fn(); } };
  V.toastI = setInterval(() => { left--; if (left > 0) draw(); }, 1000);
  V.toastT = setTimeout(hide, secs * 1000);
}
function toastUndo(n) { setTimeout(() => toast(`已刪除 ${n} 筆`, '復原', undo), 0); }
V.toast = toast;

/* ---------------- backup restore keeps sync settings (S11) and goes through confirmation (S4) ---------------- */
window.restore = function (inp) {
  const f = inp.files && inp.files[0]; if (!f) return;
  const rd = new FileReader();
  rd.onload = async () => {
    let o; try { o = JSON.parse(rd.result); if (!o || !o.M) throw 0; } catch (_) { flash('備份檔格式不對'); inp.value = ''; return; }
    detect();
    const before = recs(), keep = JSON.stringify({ M, f: state.favorites, d: state.done });
    const sy = M.sy, lastBk = M.lastBk;
    Object.keys(M).forEach(k => delete M[k]); Object.assign(M, o.M); M.sy = sy; if (lastBk) M.lastBk = lastBk;
    state.favorites = o.fav || {}; state.done = o.done || {};
    const after = recs();
    let add = 0, chg = 0, del = 0; for (const k in after) { if (!(k in before)) add++; else if (after[k] !== before[k]) chg++; } for (const k in before) if (!(k in after)) del++;
    const back = JSON.parse(keep); Object.keys(M).forEach(k => delete M[k]); Object.assign(M, back.M); state.favorites = back.f; state.done = back.d;
    const a = await ask(`<b style="font-size:19px">還原備份</b><p>${esc(f.name)}</p><p>會新增 <b>${add}</b> 筆、修改 <b>${chg}</b> 筆、刪除 <b>${del}</b> 筆。同步設定與這支手機的裝置資訊不會改變。${SY.on ? '<br>這些變更會同步到另一支手機。' : ''}</p><p class="sm">還原後可以按「復原」回到還原前。</p>`, [['ok', '還原', 1], ['no', '取消']]);
    inp.value = '';
    if (a !== 'ok') { flash('已取消，沒有還原'); return; }
    try { localStorage.setItem('hk-backup-prerestore', JSON.stringify({ t: new Date().toISOString(), M, favorites: state.favorites, done: state.done })); } catch (_) {}
    Object.keys(M).forEach(k => delete M[k]); Object.assign(M, o.M); M.sy = sy; if (lastBk) M.lastBk = lastBk;
    state.favorites = o.fav || {}; state.done = o.done || {};
    (o.stays || []).forEach((s, i) => STAYS[i] && Object.assign(STAYS[i], s));
    try { applyCats(); } catch (_) {} try { applySTags(); } catch (_) {}
    sv(); try { save(); } catch (_) {}
    try { renderStays(); tot(); refresh(); if (state.tab === 'ledger') rLedger(); } catch (_) {}
    flash('已還原備份');
  };
  rd.readAsText(f);
};

/* ---------------- sync record viewer (settings) ---------------- */
V.openLog = function () {
  const rows = V.cf.slice(-30).reverse().map(c => {
    const why = { 'delete-wins': '刪除優先（對方同時修改）', 'deleted-by-other': '對方已刪除，你的修改未套用', 'same-field': '同一欄位同時修改：' + (c.fields || []).join('、') }[c.why] || c.why;
    let mine = ''; try { const x = JSON.parse(c.mine || 'null'); mine = x && typeof x === 'object' ? (x.n || x.t || x.name || '') + (x.a != null ? ' ' + (x.c || '') + x.a : '') : String(x ?? ''); } catch (_) {}
    return `<li><b>${esc(new Date(c.t).toLocaleString('zh-TW', { hour12: false }))}</b>｜${esc(why)}<br><span class="sm">${esc(c.k)}${mine ? '｜你的版本：' + esc(mine) : ''}</span></li>`;
  }).join('');
  ask(`<b style="font-size:19px">同步紀錄</b><p class="sm">版本 ${VER}｜待上傳 ${V.ob.length} 筆｜衝突紀錄 ${V.cf.length} 筆</p>${rows ? `<ul class="v2log">${rows}</ul>` : '<p>沒有衝突紀錄。</p>'}`, [['ok', '完成', 1]]);
};

/* ---------------- boot ---------------- */
// test/dev site: fill in its own database address so nobody has to type (or paste a wrong) one
try { const E = window.HK_ENV, c = SYC(); if (E && E.dbUrl && !c.url) { c.url = E.dbUrl; persist(); } } catch (_) {}
V.last = recs();
V.detect = detect; V.recs = recs; V.view = view; V.fromRecs = fromRecs; V.pump = pump; V.cj = cj;
const inv = window.__inviteHash;
if (inv) {
  window.__inviteHash = null;
  setTimeout(async () => {
    const c = SYC();
    const same = c.url === inv.u && c.code === inv.c;
    const a = same && c.on ? 'ok' : await ask(`<b style="font-size:19px">邀請連結</b><p>要加入這個同步房間嗎？</p>${hasUserData() ? '<p>這支手機目前的資料會先完整保存在這支手機的備份中。</p>' : ''}`, [['ok', '加入', 1], ['no', '不要']]);
    if (a !== 'ok') { flash('沒有加入同步'); return; }
    if (!same && hasUserData()) snapshotLocal('invite');
    M.sy = { url: inv.u, code: inv.c, on: true }; persist();
    window.startSync();
  }, 0);
} else if (window.__bootSync) {
  setTimeout(() => window.startSync(), 0);
}
})();
