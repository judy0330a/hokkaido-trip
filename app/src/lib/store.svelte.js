/* 畫面用的資料中心：同步核心 + 每個動作（記帳、改行程…）。畫面只讀 app.R，所有修改都經過這裡。 */
import { PALETTES, DEFAULT_PALETTE } from './palettes.js';
import { createSync, LS } from './sync.js';
import { cj, parse, rnd } from './records.js';
import SEED from './seed-recs.json';
import * as Mo from './model.js';
import { stayExpId } from './base.js';
import { V18_KEY, v18Writes } from './v18plan.js';

const storage = typeof localStorage !== 'undefined' ? localStorage : { getItem: () => null, setItem() {}, removeItem() {} };
const env = typeof window !== 'undefined' ? window.HK_ENV : null;

export const ui = $state({
  tab: 'plan', planView: 'spots', flash: null, day: null, listTab: 'pk', owner: 'all',
  toast: null, dialog: null, syncText: '', syncState: 'off', online: true,
  theme: storage.getItem('hk3-theme') || 'auto',
  palette: storage.getItem('hk3-palette') || DEFAULT_PALETTE,
});
export const app = $state({ R: {}, conflicts: 0 });

let toastT = 0;
export function toast(msg, action, fn, secs = 5) {
  clearTimeout(toastT);
  ui.toast = { msg, action, fn, id: Math.random() };
  toastT = setTimeout(() => { ui.toast = null; }, secs * 1000);
}
/** a promise-based dialog (used by the sync core to ask before joining a room) */
export function ask(title, html, buttons) {
  return new Promise(res => { ui.dialog = { title, html, buttons, res }; });
}

const sync = createSync({
  storage,
  fetch: (...a) => fetch(...a),
  EventSource: typeof EventSource !== 'undefined' ? EventSource : class { addEventListener() {} close() {} },
  seed: SEED,
  envCheck: u => {
    if (env && env.check) return env.check(u);
    return typeof location !== 'undefined' && location.hostname === 'judy0330a.github.io' ? '' : '環境設定檔沒有載入，為了安全暫時不能同步';
  },
  onChange: () => { app.R = { ...sync.view() }; },
  onStatus: (t, s) => { ui.syncText = t; ui.syncState = s; },
  onConflict: c => {
    app.conflicts = sync.S.cf.length;
    toast(c.why === 'deleted-by-other' ? '這筆已被另一支手機刪除，你的修改存在「同步紀錄」' : c.why === 'delete-wins' ? '已刪除；另一支手機剛好也改了這筆，修改內容存在「同步紀錄」' : '兩支手機同時改了同一個欄位，先存的保留，另一個存在「同步紀錄」');
  },
  onStorageFail: e => toast('⚠️ 手機儲存空間不足，資料可能沒有存好：' + ((e && e.message) || e)),
  ask,
});
export { sync };
app.R = { ...sync.view() };
app.conflicts = sync.S.cf.length;
sync.status();

/* test/dev site: fill in its own database address */
if (env && env.dbUrl && !sync.S.cfg.url) { sync.S.cfg.url = env.dbUrl; }
if (sync.S.cfg.on && sync.S.cfg.url && sync.S.cfg.code) setTimeout(() => sync.start(sync.S.cfg.url, sync.S.cfg.code), 0);
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => { ui.online = true; sync.online(); });
  window.addEventListener('offline', () => { ui.online = false; sync.offline(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync.kick(); });
  setInterval(() => { if (sync.pending()) sync.kick(); }, 30000);
  ui.online = navigator.onLine !== false;
  window.__next = { app, ui, sync, Mo }; // for tests
}

/* ---------------- write helpers ---------------- */
const R = () => app.R;
const ENTITY = new Set(['exp', 'pk', 'sh', 'todo', 'add', 'cat', 'stag', 'area']);
/** write changes; keeps itinerary order records (pos/{date}) in step */
function commit(changes, { pos = false } = {}) {
  if (pos) {
    const tmp = { ...R() };
    for (const [k, v] of changes) { if (v == null) delete tmp[k]; else tmp[k] = cj(v); }
    changes = changes.concat(Mo.posWrites(tmp));
  }
  // switches and settings (done, favourite, day note, order…) may always be turned back on;
  // "delete wins" only protects real items (expenses, list items, added places) from coming back by accident
  changes = changes.map(c => (c[1] != null && !ENTITY.has(c[0].slice(0, c[0].indexOf('/'))) && !c[2] ? [c[0], c[1], { restore: true }] : c));
  const refused = sync.write(changes);
  if (refused) toast('這筆已在另一支手機刪除，沒有加回來');
  return refused;
}
/** delete with a 5-second undo */
function removeWithUndo(keys, label) {
  const before = keys.map(k => [k, R()[k]]).filter(x => x[1] != null);
  commit(keys.map(k => [k, null]));
  toast(`已刪除${label ? '「' + label + '」' : ''}`, '復原', () => {
    commit(before.map(([k, v]) => [k, parse(v), { restore: true }]));
    toast('已復原');
  });
}

let flashT = 0;
export const act = {
  /* ---- itinerary ---- */
  flash(id) { ui.flash = String(id); clearTimeout(flashT); flashT = setTimeout(() => { ui.flash = null; }, 1700); },
  toggleDone(id) { const k = 'dnx/' + id; commit([[k, R()[k] === 'true' ? null : true]]); },
  toggleFav(id) { const k = 'fv/' + id; commit([[k, R()[k] === 'true' ? null : true]]); },
  savePlace(id, fields, before) {
    const all = Mo.places(R());
    if (!id) { // new
      const nid = Mo.newPlaceId();
      const p = { id: nid, name: '', area: '', type: '景點', date: '', tm: '', note: '', tr: '', map: '', cost: null, ...fields };
      const ch = [['add/' + nid, p], ['dur/' + nid, 60]];
      if (p.date) {
        const day = all.filter(x => x.date === p.date).map(x => String(x.id));
        day.splice(Mo.slotFor(all.filter(x => x.date === p.date), p.tm), 0, nid);
        ch.push(['pos/' + p.date, day]);
      }
      commit(ch, { pos: true }); act.flash(nid);
      return nid;
    }
    // only the fields changed in the dialog are written, so an edit on the other phone to other fields is kept
    const cur = all.find(x => String(x.id) === String(id)) || {};
    const diff = {}; for (const f in fields) if (cj(fields[f]) !== cj(before ? before[f] : cur[f])) diff[f] = fields[f];
    if (!Object.keys(diff).length) return id;
    const ch = Mo.placeWrites(R(), id, diff);
    const nd = 'date' in diff ? diff.date : cur.date;
    if (nd && ('tm' in diff || 'date' in diff)) {
      const others = all.filter(x => x.date === nd && String(x.id) !== String(id));
      const day = others.map(x => String(x.id));
      day.splice(Mo.slotFor(others, 'tm' in diff ? diff.tm : cur.tm), 0, String(id));
      ch.push(['pos/' + nd, day]);
    }
    commit(ch, { pos: true }); act.flash(id);
    return id;
  },
  deletePlace(id) {
    const p = Mo.places(R()).find(x => String(x.id) === String(id)); if (!p) return;
    if (String(id)[0] === 'n') removeWithUndo(['add/' + id], p.name);
    else {
      commit([['del/' + id, true]], { pos: true });
      toast(`已刪除「${p.name}」`, '復原', () => { commit([['del/' + id, null]], { pos: true }); toast('已復原'); });
    }
  },
  unschedule(id) { commit(Mo.placeWrites(R(), id, { date: '' }), { pos: true }); toast('已從行程移除，留在「景點收藏」'); },
  move(id, dir) {
    const all = Mo.places(R()), p = all.find(x => String(x.id) === String(id)); if (!p) return;
    const day = all.filter(x => x.date === p.date).map(x => String(x.id));
    const j = day.indexOf(String(id)), k = j + dir; if (k < 0 || k >= day.length) return;
    [day[j], day[k]] = [day[k], day[j]];
    commit([['pos/' + p.date, day]]);
  },
  setDayNote(d, t) { commit([['dn/' + d, t ? t : null]]); },

  /* ---- ledger ---- */
  saveExpense(id, fields, before) {
    if (!id) { const nid = Mo.newExpId(); commit([['exp/' + nid, { id: nid, ...fields }]]); act.flash(nid); return nid; }
    const cur = parse(R()['exp/' + id]); if (!cur) return id;
    const diff = {}; for (const f in fields) if (cj(fields[f]) !== cj(before ? before[f] : cur[f])) diff[f] = fields[f];
    const nx = { ...cur, ...diff };
    if (nx.tmp && nx.p != null) delete nx.tmp;
    const ch = [['exp/' + id, nx]];
    if (cur.src === 'stay' && 'a' in diff && nx.c === 'NT$') { const i = Number(String(id).slice(11)); const sn = parse(R()['sn/' + i]) || {}; ch.push(['sn/' + i, { ...sn, price: nx.a }]); }
    commit(ch);
    return id;
  },
  deleteExpense(id) { const x = parse(R()['exp/' + id]); removeWithUndo(['exp/' + id], x && x.n); },
  setRate(v) { const n = Number(v); if (n > 0 && n < 10) commit([['cfg/rate', n]]); },
  setNames(a, b) { commit([['names/0', a || '豬豬'], ['names/1', b || '山羊']]); },
  addCat(n, e) {
    n = String(n || '').trim(); if (!n) return;
    const cs = Mo.cats(R()); if (cs.some(c => c.n === n)) return;
    const id = rnd('c'); commit([['cat/' + id, { id, n, e: e || '🏷️', o: Math.max(-1, ...cs.map(c => c.o ?? 0)) + 1 }]]);
  },

  /* ---- stays ---- */
  saveStay(i, fields) {
    const cur = parse(R()['sn/' + i]) || {};
    const ch = [['sn/' + i, { ...cur, ...fields }]];
    const x = parse(R()['exp/' + stayExpId(i)]);
    if (x && x.src === 'stay') {
      const nx = { ...x };
      if ('price' in fields && fields.price != null) { nx.a = fields.price; nx.c = 'NT$'; }
      if (fields.name) nx.n = '住宿｜' + String(fields.name).replace(/（.*?）/g, '');
      if (cj(nx) !== cj(x)) ch.push(['exp/' + x.id, nx]);
    }
    commit(ch);
  },

  /* ---- lists ---- */
  addItem(k, t, w = 2) {
    t = String(t || '').trim(); if (!t) return;
    const items = Mo.list(R(), k), id = Mo.newListId();
    const x = { id, t, d: false, w, o: Mo.nextOrder(items) };
    if (k === 'pk') x.c = Mo.pkCat(t);
    commit([[k + '/' + id, x]]); act.flash(id);
  },
  saveItem(k, id, fields) { const cur = parse(R()[k + '/' + id]); if (cur) commit([[k + '/' + id, { ...cur, ...fields }]]); },
  toggleItem(k, id) { const cur = parse(R()[k + '/' + id]); if (cur) commit([[k + '/' + id, { ...cur, d: !cur.d }]]); },
  deleteItem(k, id) { const cur = parse(R()[k + '/' + id]); removeWithUndo([k + '/' + id], cur && cur.t); },
  setMemo(t) { commit([['cfg/memo', t || '']]); },

  /* ---- whole data ---- */
  replaceAll(recs) { return sync.replaceAll(recs); },
  writeRaw(changes) { return commit(changes, { pos: true }); },
};

/* v18 行程更新：已經有旅程資料的手機只跑一次（新手機的初始資料已經是新行程，不會有變動） */
try {
  if (!storage.getItem(V18_KEY)) {
    const ch = v18Writes(app.R);
    if (ch.length) commit(ch);
    storage.setItem(V18_KEY, new Date().toISOString());
  }
} catch (_) {}

export function setPalette(p) {
  ui.palette = p; try { storage.setItem('hk3-palette', p); } catch (_) {}
  applyTheme();
}
export function setTheme(t) {
  ui.theme = t; try { storage.setItem('hk3-theme', t); } catch (_) {}
  applyTheme();
}
export function applyTheme() {
  const dark = ui.theme === 'dark' || (ui.theme === 'auto' && typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches);
  const el = document.documentElement;
  el.dataset.theme = dark ? 'dark' : 'light';
  el.dataset.palette = PALETTES.some((x) => x.k === ui.palette) ? ui.palette : DEFAULT_PALETTE;
  const m = document.querySelector('meta[name=theme-color]');
  if (m) m.content = getComputedStyle(el).getPropertyValue('--paper').trim() || '#fffaf0';
}
export { LS };
