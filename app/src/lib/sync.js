/* 同步核心：和舊版 sync-v2.js 使用同一個雲端格式與同一套規則，所以新舊版可以在同一個房間同時使用。
   - 每筆資料一個雲端位置：trips/{房號}/v2/r/{類別}/{id}
     內容 {d: 資料(JSON 字串), v: 版本, b: 依據的版本, by: 裝置, e: 事件ID, u: 雲端時間, t: 手機時間}
     刪除：{del:true, v, b, tid, snap}；復原：{d, v, rid, tid}
   - 本機：shadow（最後一次和雲端一致的每筆版本）、outbox（待上傳，重新整理不會消失）、conflicts（衝突紀錄）
   - 上傳：先讀 ETag，再用 if-match 條件寫入；412 時重讀、三方合併、重試
   - 刪除優先；只有明確的「復原」才會讓已刪除的資料回來
   和舊版不同的地方只有「怎麼知道哪裡改了」：舊版每次比對整份畫面資料，新版由每個動作直接告訴同步核心。 */
import { cj, enc, dec, rnd } from './records.js';

export const VER = '2.1.0';
export const LS = { local: 'hk3-local', sh: 'hk3-shadow', ob: 'hk3-outbox', cf: 'hk3-conflicts', dev: 'hk3-device', cfg: 'hk3-sync' };

export function merge3(base, mine, theirs) {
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

export const roomBase = (url, code) => String(url).trim().replace(/\/+$/, '') + '/trips/' + encodeURIComponent(String(code).replace(/[.$#\[\]\/]/g, '-'));
const verLT = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); } return false; };

/**
 * @param o.storage  {getItem,setItem,removeItem}
 * @param o.fetch, o.EventSource
 * @param o.onChange() view changed; o.onStatus(text, state); o.onConflict(c); o.ask(title, html, buttons) -> Promise<value>
 * @param o.envCheck(url) -> '' when this site may use that database, else the reason
 * @param o.seed  records for a brand-new phone
 */
export function createSync(o) {
  const st = o.storage;
  const ld = (k, d) => { try { const v = JSON.parse(st.getItem(k) || 'null'); return v == null ? d : v; } catch (_) { return d; } };
  const sv = (k, v) => { try { st.setItem(k, JSON.stringify(v)); return true; } catch (e) { o.onStorageFail && o.onStorageFail(e); return false; } };
  let DEV = st.getItem(LS.dev); if (!DEV) { DEV = rnd('n'); try { st.setItem(LS.dev, DEV); } catch (_) {} }

  const S = {
    dev: DEV, ver: VER,
    local: ld(LS.local, null),
    shadow: ld(LS.sh, { room: null, recs: {} }),
    ob: ld(LS.ob, []),
    cf: ld(LS.cf, []),
    cfg: ld(LS.cfg, { url: '', code: '', on: false }),
    base: '', on: false, es: null, sending: false, busy: false, offline: false, rej: '', retryT: 0, kickT: 0,
    log: [], needRebuild: false, cloud: {},
  };
  if (!S.shadow || !S.shadow.recs) S.shadow = { room: null, recs: {} };
  S.ob.forEach(e => { delete e.sending; });
  if (!S.local) { S.local = { ...(o.seed || {}) }; sv(LS.local, S.local); }

  const saveSh = () => sv(LS.sh, S.shadow), saveOb = () => sv(LS.ob, S.ob), saveCf = () => sv(LS.cf, S.cf.slice(-200));
  const saveLocal = () => sv(LS.local, S.local), saveCfg = () => sv(LS.cfg, S.cfg);
  const joined = () => !!S.shadow.room;
  const logEv = t => { S.log.push({ t: Date.now(), m: t }); if (S.log.length > 100) S.log.shift(); };
  const changed = () => { try { o.onChange && o.onChange(); } catch (e) { console.error(e); } };

  /** shadow (what the cloud has) overlaid with the local queue = what this phone shows */
  function view() {
    if (!joined()) return S.local;
    const R = {};
    for (const k in S.shadow.recs) { const s = S.shadow.recs[k]; if (!s.del) R[k] = s.h; }
    for (const e of S.ob) { if (e.op === 'del') delete R[e.k]; else R[e.k] = e.val; }
    return R;
  }

  function enqueue(k, op, val) {
    const s = S.shadow.recs[k];
    let last = null; for (let i = S.ob.length - 1; i >= 0; i--) if (S.ob[i].k === k) { last = S.ob[i]; break; }
    if (last && !last.sending && !last.tries) {
      if (op === 'del' && last.op !== 'del' && !last.chain && !s) { S.ob.splice(S.ob.indexOf(last), 1); return; } // created and deleted before upload
      last.op = op === 'put' && last.op === 'restore' ? 'restore' : op;
      last.val = val; last.eid = rnd('e'); last.lu = Date.now();
      return;
    }
    S.ob.push({ eid: rnd('e'), k, op, val, base: s ? s.v : 0, baseVal: s && !s.del ? s.h : null, chain: !!last, lu: Date.now(), tries: 0 });
  }

  /**
   * apply changes made on this phone.
   * @param changes [[key, value|null, {restore:true}?], ...]  value is an object (stored as canonical JSON) or null to delete
   * @returns number of changes refused (already deleted on the other phone)
   */
  function write(changes) {
    let refused = 0;
    if (!joined()) {
      for (const [k, v] of changes) { if (v == null) delete S.local[k]; else S.local[k] = cj(v); }
      saveLocal(); changed(); return 0;
    }
    const vw = view();
    for (const [k, v, opt] of changes) {
      if (v == null) { if (k in vw) { enqueue(k, 'del', null); delete vw[k]; } continue; }
      const val = cj(v);
      if (vw[k] === val) continue;
      const s = S.shadow.recs[k], queued = S.ob.some(e => e.k === k);
      if (s && s.del && !queued) {
        if (opt && opt.restore) enqueue(k, 'restore', val);
        else { refused++; logEv('已刪除的資料不會被自動加回：' + k); }
        continue;
      }
      enqueue(k, opt && opt.restore && s && s.del ? 'restore' : 'put', val);
      vw[k] = val;
    }
    saveOb(); changed(); status(); kick();
    return refused;
  }

  function addConflict(c) {
    const x = { id: rnd('cf'), t: Date.now(), by: DEV, ...c };
    S.cf.push(x); saveCf();
    if (S.base) o.fetch(S.base + '/v2/conflicts/' + x.id + '.json', { method: 'PUT', body: JSON.stringify({ ...x, u: { '.sv': 'timestamp' } }) }).catch(() => {});
    o.onConflict && o.onConflict(x);
  }

  /* ---------------- upload ---------------- */
  const recUrl = k => { const i = k.indexOf('/'); return S.base + '/v2/r/' + encodeURIComponent(enc(k.slice(0, i))) + '/' + encodeURIComponent(enc(k.slice(i + 1))) + '.json'; };
  function setShadow(k, c) {
    if (!c) delete S.shadow.recs[k];
    else S.shadow.recs[k] = { v: c.v, h: c.del ? null : c.d, del: !!c.del, e: c.e || null, tid: c.tid || null, rid: c.rid || null };
  }
  async function sendOne(e) {
    const url = recUrl(e.k);
    for (let i = 0; i < 6; i++) {
      let g; try { g = await o.fetch(url, { headers: { 'X-Firebase-ETag': 'true' }, cache: 'no-store' }); } catch (_) { return 'net'; }
      if (g.status === 401 || g.status === 403) return 'rej';
      if (!g.ok) return 'net';
      const etag = g.headers.get('etag');
      const c = await g.json();
      if (c && c.e === e.eid) { setShadow(e.k, c); return 'ok'; }
      const s = S.shadow.recs[e.k];
      const base = e.chain ? (s ? s.v : 0) : e.base, baseVal = e.chain ? (s && !s.del ? s.h : null) : e.baseVal;
      const cv = c ? c.v : 0;
      let rec, conflict = null;
      if (e.op === 'del') {
        if (!c || c.del) { setShadow(e.k, c); return 'ok'; }
        rec = { del: true, v: cv + 1, b: cv, tid: e.eid, snap: c.d };
        if (cv !== base) conflict = { k: e.k, why: 'delete-wins', cloud: c.d, mine: null };
      } else if (e.op === 'restore') {
        rec = { d: e.val, v: cv + 1, b: cv, rid: e.eid, tid: (c && c.tid) || null };
      } else {
        if (c && c.del) { addConflict({ k: e.k, why: 'deleted-by-other', mine: e.val, cloud: null, tid: c.tid }); setShadow(e.k, c); S.needRebuild = true; return 'ok'; }
        if (!c || cv === base) rec = { d: e.val, v: cv + 1, b: cv };
        else {
          const m = merge3(baseVal, e.val, c.d);
          if (m.conf.length) conflict = { k: e.k, why: 'same-field', fields: m.conf, mine: e.val, cloud: c.d };
          if (m.val !== e.val) S.needRebuild = true;
          if (m.val === c.d) { setShadow(e.k, c); if (conflict) addConflict(conflict); return 'ok'; }
          rec = { d: m.val, v: cv + 1, b: cv };
        }
      }
      rec.by = DEV; rec.e = e.eid; rec.t = Date.now(); rec.u = { '.sv': 'timestamp' };
      const h = {}; if (etag) h['if-match'] = etag;
      let p; try { p = await o.fetch(url, { method: 'PUT', headers: h, body: JSON.stringify(rec) }); } catch (_) { return 'net'; }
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
  function kick() { clearTimeout(S.kickT); S.kickT = setTimeout(pump, 20); }
  async function pump() {
    if (S.sending || !S.on || !S.base) return;
    S.sending = true; S.rej = '';
    let stop = '';
    try {
      while (S.ob.length && S.on) {
        const e = S.ob[0]; e.sending = true;
        const r = await sendOne(e);
        delete e.sending;
        if (r === 'ok') { S.ob.shift(); saveOb(); saveSh(); continue; }
        e.tries = (e.tries || 0) + 1; saveOb();
        stop = r; break;
      }
    } finally {
      S.sending = false;
      if (S.needRebuild) S.needRebuild = false;
      changed();
      if (stop === 'rej') S.rej = '雲端拒絕寫入（權限）';
      if (stop && stop !== 'rej') { clearTimeout(S.retryT); const n = Math.min(6, (S.ob[0] && S.ob[0].tries) || 1); S.retryT = setTimeout(pump, Math.min(60000, 1000 * 2 ** n)); }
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
        if (S.ob.some(e => e.k === k)) continue;      // ours is pending: the upload merges it
        const s = S.shadow.recs[k];
        if (!s || rec.v > s.v) { setShadow(k, rec); ch = true; }
      }
    }
    if (ch) { saveSh(); changed(); }
  }
  function setAt(root, path, data) {
    const p = path.split('/').filter(Boolean);
    if (!p.length) return data || {};
    let x = root; for (let i = 0; i < p.length - 1; i++) { if (!x[p[i]] || typeof x[p[i]] !== 'object') x[p[i]] = {}; x = x[p[i]]; }
    if (data == null) delete x[p[p.length - 1]]; else x[p[p.length - 1]] = data;
    return root;
  }
  function listen() {
    if (S.es) S.es.close();
    const es = new o.EventSource(S.base + '/v2/r.json'); S.es = es;
    const put = ev => { try { const m = JSON.parse(ev.data); S.cloud = setAt(S.cloud, m.path, m.data); onCloud(S.cloud); } catch (_) {} };
    const patch = ev => { try { const m = JSON.parse(ev.data); for (const k in m.data || {}) S.cloud = setAt(S.cloud, m.path.replace(/\/$/, '') + '/' + k, m.data[k]); onCloud(S.cloud); } catch (_) {} };
    es.addEventListener('put', put); es.addEventListener('patch', patch);
    es.onopen = () => { S.offline = false; status(); kick(); };
    es.onerror = () => { S.offline = true; status(); };
  }

  /* ---------------- status ---------------- */
  function status() {
    let t, state;
    const n = S.ob.length;
    if (!S.on) { t = joined() ? '同步已暫停，資料存在這支手機' : '只存在這支手機（未開啟同步）'; state = 'off'; }
    else if (S.rej) { t = '同步失敗：' + S.rej + `，${n} 筆尚未上傳`; state = 'error'; }
    else if (S.offline || (typeof navigator !== 'undefined' && navigator.onLine === false)) { t = n ? `離線中，${n} 筆修改已存在手機，連線後會上傳` : '離線中，連線後會自動同步'; state = 'offline'; }
    else if (n) { t = `${n} 筆上傳中…`; state = 'pending'; }
    else { t = '已同步'; state = 'ok'; }
    S.statusText = t; S.state = state;
    o.onStatus && o.onStatus(t, state);
  }

  /* ---------------- start / stop / join ---------------- */
  async function getJ(url, etag) {
    const r = await o.fetch(url, { headers: etag ? { 'X-Firebase-ETag': 'true' } : {}, cache: 'no-store' });
    if (r.status === 401 || r.status === 403) { const e = new Error('雲端拒絕讀取（權限）'); e.rej = 1; throw e; }
    if (!r.ok) throw new Error('雲端回應 ' + r.status);
    return { val: await r.json(), etag: r.headers.get('etag') };
  }
  function snapshotLocal(why) {
    const k = 'hk3-prejoin-' + new Date().toISOString().replace(/[:.]/g, '-');
    sv(k, { t: new Date().toISOString(), why, recs: view() });
    return k;
  }
  async function seed(base, R, why) {
    const meta = await getJ(base + '/v2/meta.json', true);
    if (meta.val) return 'exists';
    const h = {}; if (meta.etag) h['if-match'] = meta.etag;
    const lk = await o.fetch(base + '/v2/meta.json', { method: 'PUT', headers: h, body: JSON.stringify({ schema: 1, minClient: '2.0.0', by: DEV, why, u: { '.sv': 'timestamp' } }) });
    if (lk.status === 412) return 'exists';
    if (!lk.ok) throw new Error('雲端回應 ' + lk.status);
    const P = {}, eid = rnd('e');
    for (const k in R) { const i = k.indexOf('/'); P['r/' + enc(k.slice(0, i)) + '/' + enc(k.slice(i + 1))] = { d: R[k], v: 1, b: 0, by: DEV, e: eid, t: Date.now(), u: { '.sv': 'timestamp' } }; }
    const w = await o.fetch(base + '/v2.json', { method: 'PATCH', body: JSON.stringify(P) });
    if (!w.ok) { await o.fetch(base + '/v2/meta.json', { method: 'DELETE' }).catch(() => {}); throw new Error('建立雲端資料失敗（' + w.status + '）'); }
    S.shadow = { room: base, recs: {} };
    for (const k in R) S.shadow.recs[k] = { v: 1, h: R[k], del: false, e: eid };
    S.ob = []; saveSh(); saveOb();
    return 'ok';
  }
  async function join(base, v2) {
    const cloudR = (v2 && v2.r) || {};
    const ask = o.ask || (async () => 'ok');
    if (Object.keys(cloudR).length) {
      const cur = view(), cv = {};
      for (const t in cloudR) for (const ei in cloudR[t]) { const r = cloudR[t][ei]; if (r && !r.del) cv[dec(t) + '/' + dec(ei)] = r.d; }
      let n = 0; for (const k in cur) if (cur[k] !== cv[k]) n++; for (const k in cv) if (!(k in cur)) n++;
      const a = await ask('加入同步', `<p>雲端已經有你們的資料，這支手機會<b>以雲端資料為準</b>。</p>${n ? `<p>這支手機有 <b>${n}</b> 筆和雲端不同，會先完整備份在這支手機，<b>不會上傳、也不會刪除</b>。</p>` : ''}`, [['ok', '加入同步', 1], ['no', '先不要']]);
      if (a !== 'ok') return false;
      if (n) snapshotLocal('join: local differs from cloud');
      S.shadow = { room: base, recs: {} }; S.ob = [];
      for (const t in cloudR) for (const ei in cloudR[t]) { const r = cloudR[t][ei]; if (r && r.v != null) setShadow(dec(t) + '/' + dec(ei), r); }
      saveSh(); saveOb(); changed();
      return true;
    }
    const L = (await getJ(base + '.json?shallow=true')).val || {};
    if (['exp', 'pk', 'sh', 'todo', 'ed', 'add'].some(k => k in L)) {
      await ask('這個房間還是舊格式', '<p>這個同步房間的資料還是很早期的格式。請先用<b>原本的網站</b>開一次同步（它會自動轉換並備份），再回來這裡加入。</p>', [['ok', '知道了', 1]]);
      return false;
    }
    const R = view(), n = Object.keys(R).length;
    const a = await ask('開啟同步', `<p>雲端目前沒有資料。要把<b>這支手機的資料</b>（${n} 筆）上傳成雲端資料嗎？</p>`, [['ok', '上傳並開啟同步', 1], ['no', '先不要']]);
    if (a !== 'ok') return false;
    const r = await seed(base, R, 'seed');
    if (r === 'exists') return join(base, (await getJ(base + '/v2.json')).val);
    changed();
    return true;
  }

  async function start(url, code) {
    if (S.busy) return { ok: false, msg: '正在連線' };
    S.busy = true;
    try {
      const u = String(url || '').trim();
      if (!/^https:\/\/.+/.test(u)) return { ok: false, msg: '請填入正確的資料庫網址（https 開頭）' };
      if (String(code || '').trim().length < 10) return { ok: false, msg: '同步暗號至少 10 個字，才不會被別人猜到' };
      const why = o.envCheck ? o.envCheck(u) : '';
      if (why) return { ok: false, msg: why };
      const base = roomBase(u, code);
      o.onStatus && o.onStatus('連線中…', 'pending');
      const v2 = (await getJ(base + '/v2.json')).val || {};
      if (v2.meta && v2.meta.minClient && verLT(VER, v2.meta.minClient)) return { ok: false, msg: '這個版本太舊，請重新整理更新後再同步' };
      if (S.shadow.room !== base) {
        if (S.shadow.room && S.ob.length) sv('hk3-outbox-other-room', { room: S.shadow.room, ob: S.ob });
        const ok = await join(base, v2);
        if (!ok) { status(); return { ok: false, msg: '尚未開啟同步：資料只存在這支手機' }; }
      }
      S.base = base; S.on = true; S.offline = false;
      S.cfg = { url: u, code: String(code).trim(), on: true }; saveCfg();
      S.cloud = v2.r || {};
      onCloud(S.cloud);
      o.fetch(base + '/v2/clients/' + encodeURIComponent(enc(DEV)) + '.json', { method: 'PUT', body: JSON.stringify({ ver: VER, app: 'next', seen: { '.sv': 'timestamp' } }) }).catch(() => {});
      listen(); status(); kick();
      return { ok: true };
    } catch (e) {
      S.on = false; status();
      return { ok: false, msg: e && e.rej ? '連不上資料庫：雲端拒絕（權限）' : '連不上資料庫：請檢查網路與網址（' + ((e && e.message) || e) + '）' };
    } finally { S.busy = false; }
  }
  function stop() {
    if (S.es) { S.es.close(); S.es = null; }
    S.on = false; S.base = ''; clearTimeout(S.retryT);
    S.cfg = { ...S.cfg, on: false }; saveCfg();
    status();
  }
  /** leave the room for good: this phone keeps a copy of what it showed, as local data */
  function leave() {
    const R = view();
    stop();
    S.local = { ...R }; saveLocal();
    S.shadow = { room: null, recs: {} }; S.ob = []; saveSh(); saveOb();
    changed(); status();
  }
  /** replace everything on this phone (restore a backup / import the old version's data) */
  function replaceAll(R) {
    const cur = view(), ch = [];
    for (const k in R) if (cur[k] !== R[k]) ch.push([k, JSON.parse(R[k]), { restore: true }]);
    for (const k in cur) if (!(k in R)) ch.push([k, null]);
    if (!joined()) { S.local = { ...R }; saveLocal(); changed(); return ch.length; }
    write(ch); return ch.length;
  }
  function online() { S.offline = false; status(); kick(); }
  function offline() { S.offline = true; status(); }

  return {
    S, view, write, start, stop, leave, replaceAll, kick, pump, status, online, offline, joined, merge3,
    pending: () => S.ob.length,
  };
}
