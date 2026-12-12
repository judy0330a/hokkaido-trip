/* 舊版資料 → 紀錄。規則照抄舊版 sync-v2.js 的 recs()，用在：
   1. 同一個網站上，這支手機舊版的資料（localStorage）
   2. 舊版「下載備份」的 JSON 檔 */
import { cj, rnd } from './records.js';
import { places, posWrites } from './model.js';

export const OLD_KEYS = { M: 'hokkaido-winter-journal-v2', state: 'hokkaido-winter-journal-v1' };

export function recsFromOld(M, favorites = {}, done = {}) {
  M = M || {};
  const R = {};
  (M.exp || []).forEach(x => { if (x && x.id != null) R['exp/' + x.id] = cj(x); });
  ['pk', 'sh', 'todo'].forEach(k => (M[k] || []).forEach((x, i) => {
    if (!x || typeof x !== 'object') return;
    const id = x.id || rnd('i');
    R[k + '/' + id] = cj({ ...x, id, o: typeof x.o === 'number' ? x.o : i });
  }));
  Object.entries(M.ed || {}).forEach(([i, x]) => { if (x != null) R['ed/' + i] = cj(x); });
  (M.add || []).forEach(x => { if (x && x.id != null) R['add/' + x.id] = cj(x); });
  (M.del || []).forEach(i => { R['del/' + i] = 'true'; });
  Object.entries(favorites || {}).forEach(([i, t]) => { if (t) R['fv/' + i] = 'true'; });
  Object.entries(done || {}).forEach(([i, t]) => { if (t) R['dnx/' + i] = 'true'; });
  Object.entries(M.dn || {}).forEach(([d, t]) => { if (t) R['dn/' + d] = cj(t); });
  Object.entries(M.sn || {}).forEach(([i, x]) => { if (x != null) R['sn/' + i] = cj(x); });
  Object.entries(M.dur || {}).forEach(([i, x]) => { if (x != null) R['dur/' + i] = cj(x); });
  Object.entries(M.fx || {}).forEach(([i, x]) => { if (x != null) R['fx/' + i] = cj(x); });
  Object.entries(M.sl || {}).forEach(([d, a]) => { if (a != null) R['sl/' + d] = cj(a); });
  if (Array.isArray(M.names)) { R['names/0'] = cj(M.names[0] == null ? '' : M.names[0]); R['names/1'] = cj(M.names[1] == null ? '' : M.names[1]); }
  if (M.rate != null) R['cfg/rate'] = cj(M.rate);
  R['cfg/memo'] = cj(M.memo || '');
  [['cats', 'cat', 'c'], ['stags', 'stag', 's']].forEach(([f, t, p]) => {
    if (!Array.isArray(M[f])) return;
    let prev = -Infinity;
    M[f].forEach(c => {
      if (!c || typeof c !== 'object') return;
      const x = { ...c, id: c.id || rnd(p) };
      if (!(typeof x.o === 'number' && x.o > prev)) x.o = prev === -Infinity ? 0 : Math.floor(prev) + 1;
      prev = x.o;
      R[t + '/' + x.id] = cj(x);
    });
  });
  if (Array.isArray(M.areas)) M.areas.forEach((n, i) => { if (typeof n === 'string' && n) R['area/' + n] = cj({ n, o: i }); });
  // itinerary order: the old app kept one list (M.ord); records keep one list per day
  if (Array.isArray(M.ord) && M.ord.length) {
    const tmp = { ...R, 'pos/0000-old-order': cj(M.ord.map(String)) };
    for (const [k, v] of posWrites({}, places(tmp))) R[k] = cj(v);
  }
  return R;
}

/** the old app's data on this phone (same website), or null */
export function readOldLocal(storage) {
  try {
    const M = JSON.parse(storage.getItem(OLD_KEYS.M) || 'null');
    if (!M || typeof M !== 'object') return null;
    const s = JSON.parse(storage.getItem(OLD_KEYS.state) || '{}') || {};
    const sy = M.sy && M.sy.url && M.sy.code ? { url: M.sy.url, code: M.sy.code, on: !!M.sy.on } : null;
    const n = (M.exp || []).length + (M.pk || []).length + (M.sh || []).length + Object.keys(M.ed || {}).length;
    return { M, favorites: s.favorites || {}, done: s.done || {}, sync: sy, size: n };
  } catch (_) { return null; }
}

/** old backup file {M, fav, done, stays} or new backup file {app:'hokkaido-next', recs} → records */
export function recsFromBackup(o) {
  if (o && o.app === 'hokkaido-next' && o.recs && typeof o.recs === 'object') return { ...o.recs };
  if (o && o.M) {
    const R = recsFromOld(o.M, o.fav || o.favorites || {}, o.done || {});
    (o.stays || []).forEach((s, i) => { if (s && typeof s === 'object' && !R['sn/' + i]) R['sn/' + i] = cj(s); });
    return R;
  }
  throw new Error('備份檔格式不對');
}
