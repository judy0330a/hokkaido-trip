/* 從資料紀錄算出畫面要的內容（純函式，方便測試）。規則和舊版相同。 */
import { group, parse, cj, rnd } from './records.js';
import { BASE, BASE_BY_ID, STAYS, DAYS, DEFCATS, NODES, BUILTIN_TYPES, stayExpId } from './base.js';

export const tk = t => { const m = /(\d{1,2}):(\d{2})/.exec(t || ''); return m ? m[1].padStart(2, '0') + ':' + m[2] : ''; };
export const t2m = s => { const m = /(\d{1,2}):(\d{2})/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : null; };
export const m2t = n => { n = ((Math.round(n) % 1440) + 1440) % 1440; return String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0'); };
/** spot type shown in the app: 溫泉 counts as 景點, 交通 is kept as its own kind */
export const kindOf = t => (t === '溫泉' ? '景點' : t);
export const t4 = t => ({ 溫泉: '景點', 交通: '其他' }[t] || t || '其他');

export const fmtDate = d => { if (!d) return ''; const [, m, day] = d.split('-'); return `${Number(m)}/${Number(day)}`; };
export const weekday = d => ['日', '一', '二', '三', '四', '五', '六'][new Date(d + 'T12:00:00').getDay()];

/* ---------------- itinerary ---------------- */
export function orderList(R) {
  return [].concat(...group(R, 'pos').sort((a, b) => a[0].localeCompare(b[0])).map(x => (Array.isArray(x[1]) ? x[1] : [])));
}
/** every place (itinerary item or saved spot), in the same order as the old ALL() */
export function places(R) {
  const ed = Object.fromEntries(group(R, 'ed'));
  const del = new Set(group(R, 'del').map(x => x[0]));
  const add = group(R, 'add').map(x => x[1]).filter(x => x && x.id != null).sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const a = BASE.map(p => ({ ...p, ...(ed[p.id] || {}) })).filter(p => !del.has(p.id)).concat(add);
  const ord = orderList(R), idx = new Map(); ord.forEach((id, i) => { if (!idx.has(String(id))) idx.set(String(id), i); });
  const pos = p => { const i = idx.get(String(p.id)); return i == null ? 1e5 : i; }, key = p => (p.tm || '99:99').slice(0, 5);
  return a.map((p, i) => [p, i]).sort((x, y) => pos(x[0]) - pos(y[0]) || key(x[0]).localeCompare(key(y[0])) || x[1] - y[1]).map(x => x[0]);
}
export const daySpots = (R, d, all = places(R)) => all.filter(p => p.date === d);
export const isBase = id => String(id) in BASE_BY_ID;
export const isTransport = p => p.type === '交通';
/** item whose time is earlier than the previous timed item on the same day */
export function timeWarn(list, i) {
  const cur = tk(list[i].tm); if (!cur) return false;
  for (let j = i - 1; j >= 0; j--) { const pv = tk(list[j].tm); if (pv) return cur < pv; }
  return false;
}

/** record writes for one place: base items keep their changes in ed/{id}, added ones in add/{id} */
export function placeWrites(R, id, fields) {
  id = String(id);
  if (id[0] === 'n') {
    const cur = parse(R['add/' + id]); if (!cur) return [];
    return [['add/' + id, { ...cur, ...fields }]];
  }
  const cur = parse(R['ed/' + id]) || {};
  return [['ed/' + id, { ...cur, ...fields }]];
}
export const newPlaceId = () => 'n' + Date.now();

/** pos/{date} records that no longer match what the screen shows (rewrites only those) */
export function posWrites(R, all = places(R)) {
  const by = {};
  all.forEach(p => { if (p && p.date) (by[p.date] = by[p.date] || []).push(String(p.id)); });
  const out = [];
  for (const d in by) { const v = cj(by[d]); if (R['pos/' + d] !== v) out.push(['pos/' + d, by[d]]); }
  return out;
}
/** the position a new / retimed item should take: before the first later timed item */
export function slotFor(list, tm, skipId) {
  const t = tk(tm); const L = list.filter(p => String(p.id) !== String(skipId));
  if (!t) return L.length;
  const i = L.findIndex(p => tk(p.tm) && tk(p.tm) > t);
  return i < 0 ? L.length : i;
}

/* ---------------- stays ---------------- */
export function stays(R) {
  const sn = Object.fromEntries(group(R, 'sn'));
  return STAYS.map((s, i) => ({ ...s, ...(sn[i] || {}), i }));
}
const md2iso = s => { const m = /(\d{1,2})\/(\d{1,2})/.exec(s || ''); return m ? `2026-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : ''; };
export function stayRange(s) { const [a, b] = String(s.dates || '').split(/[—–]/); return [md2iso(a), md2iso(b)]; }
/** stay for the night of date d */
export function stayOn(R, d) { return stays(R).find(s => { const [a, b] = stayRange(s); return a && b && d >= a && d < b; }) || null; }

/* ---------------- ledger ---------------- */
export const rate = R => { const v = parse(R['cfg/rate']); return typeof v === 'number' && v > 0 ? v : 0.21; };
export const names = R => [parse(R['names/0']) || '豬豬', parse(R['names/1']) || '山羊'];
export const expenses = R => group(R, 'exp').map(x => x[1]).filter(x => x && x.id != null)
  .sort((a, b) => (Number(b.id) - Number(a.id)) || String(b.id).localeCompare(String(a.id)));
export const isPend = x => x && x.p == null;
export const bearOf = x => { const q = x.s || 'both', p = x.p || 0; return q === 'self' ? String(p) : q === 'other' ? String(1 - p) : String(q); };
export const twd = (x, r) => (Number(x.a) || 0) * (x.c === '¥' ? r : 1);
export function calc(R) {
  const E = expenses(R), r = rate(R), paid = [0, 0], bear = [0, 0];
  let pend = 0, pendN = 0, total = 0, jpy = 0, ntd = 0;
  for (const x of E) {
    const t = twd(x, r); total += t; if (x.c === '¥') jpy += Number(x.a) || 0; else ntd += Number(x.a) || 0;
    if (isPend(x)) { pend += t; pendN++; continue; }
    const p = x.p || 0, b = bearOf(x); paid[p] += t;
    if (b === 'both') { bear[0] += t / 2; bear[1] += t / 2; } else bear[+b] += t;
  }
  return { E, r, paid, bear, pend, pendN, total, jpy, ntd, net: [paid[0] - bear[0], paid[1] - bear[1]] };
}
/** "誰要給誰多少" in plain words */
export function settleText(R, c = calc(R)) {
  const N = names(R), b = Math.round(c.net[0]);
  if (b === 0) return { zero: true, text: '目前互不相欠' };
  return b > 0 ? { from: N[1], to: N[0], amount: b, text: `${N[1]} 要給 ${N[0]} NT$${b.toLocaleString()}` }
    : { from: N[0], to: N[1], amount: -b, text: `${N[0]} 要給 ${N[1]} NT$${(-b).toLocaleString()}` };
}
export function cats(R) {
  const cs = group(R, 'cat').map(x => x[1]).filter(c => c && c.n).sort((a, b) => ((a.o ?? 0) - (b.o ?? 0)) || String(a.id).localeCompare(String(b.id)));
  const out = cs.length ? cs : DEFCATS.map((c, i) => ({ ...c, id: 'c' + i, o: i }));
  for (const x of expenses(R)) if (x.k && !out.some(c => c.n === x.k)) out.push({ n: x.k, e: '🏷️', id: '', o: 999 });
  return out;
}
export const catEmoji = (R, k) => (cats(R).find(c => c.n === k) || {}).e || '🏷️';
export function byCategory(R, c = calc(R)) {
  const m = {}; for (const x of c.E) m[x.k || '其他'] = (m[x.k || '其他'] || 0) + twd(x, c.r);
  return Object.entries(m).sort((a, b) => b[1] - a[1]);
}
export const newExpId = () => '' + Date.now() + Math.floor(Math.random() * 1000);

/** a stay's price change also updates its ledger row (and the other way), like the old version */
export function stayPriceWrites(R, i, price) {
  const out = [['sn/' + i, { ...(parse(R['sn/' + i]) || {}), price }]];
  const x = parse(R['exp/' + stayExpId(i)]);
  if (x) out.push(['exp/' + x.id, { ...x, a: price, c: 'NT$' }]);
  return out;
}

/* ---------------- spot types and places ---------------- */
export function stags(R) { return group(R, 'stag').map(x => x[1]).filter(t => t && t.n).sort((a, b) => (a.o ?? 0) - (b.o ?? 0)); }
export function spotTypes(R) { const s = [...BUILTIN_TYPES]; stags(R).forEach(t => { if (!s.includes(t.n)) s.push(t.n); }); return s; }
export function areas(R) {
  const s = new Set(Object.keys(NODES));
  group(R, 'area').map(x => x[1]).sort((a, b) => (a?.o ?? 0) - (b?.o ?? 0)).forEach(a => { const n = typeof a === 'object' && a ? a.n : a; if (n) s.add(n); });
  return [...s];
}

/* ---------------- lists, notes ---------------- */
export const LISTS = { pk: '行李', sh: '購物', todo: '待辦' };
export function list(R, k) {
  return group(R, k).map(([id, x]) => (x && typeof x === 'object' ? { ...x, id: x.id || id } : null)).filter(Boolean)
    .sort((a, b) => ((a.o ?? 0) - (b.o ?? 0)) || String(a.id).localeCompare(String(b.id)));
}
export const newListId = () => rnd('i');
export const nextOrder = items => items.reduce((m, x) => Math.max(m, typeof x.o === 'number' ? x.o : -1), -1) + 1;
export const memo = R => parse(R['cfg/memo']) || '';
export const dayNote = (R, d) => { const v = parse(R['dn/' + d]); return typeof v === 'string' ? v : ''; };
export const isFav = (R, id) => R['fv/' + id] === 'true';
export const isDone = (R, id) => R['dnx/' + id] === 'true';
export const pkCat = t => {
  const r = [[/外套|衣|褲|襪|手套|帽|圍巾|鞋|睡/, '衣物'], [/藥|暖暖|唇|貼|繃/, '醫藥品'], [/牙|乳|洗|口罩|衛生/, '盥洗'], [/充電|電|轉接|網|耳機|eSIM/i, '電子用品'], [/護照|現金|日圓|卡|機票|證|駕照|保險/, '證件']].find(x => x[0].test(t));
  return r ? r[1] : '其他';
};
export { DAYS };
