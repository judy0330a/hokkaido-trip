/* 資料紀錄：和舊版 sync-v2.js 完全相同的格式。
   每筆資料一個 key「類別/ID」，值是排序過欄位的 JSON 字串（canonical JSON）。
   新版畫面上的所有內容都是從這份紀錄算出來的，所以新舊版可以同時讀寫同一個雲端房間。 */

/** canonical JSON: sorted keys, so equal data always gives the same string (same as sync-v2.js) */
export function cj(v) {
  if (v === undefined) return 'null';
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(x => (x === undefined ? 'null' : cj(x))).join(',') + ']';
  return '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + cj(v[k])).join(',') + '}';
}
export const enc = s => String(s).replace(/[%.$#\[\]\/]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0'));
export const dec = s => String(s).replace(/%([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
export const rnd = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const parse = s => { try { return JSON.parse(s); } catch (_) { return null; } };
export const typeOf = k => k.slice(0, k.indexOf('/'));
export const idOf = k => k.slice(k.indexOf('/') + 1);

/** every record of one type: [[id, value], ...] */
export function group(R, t) {
  const p = t + '/', out = [];
  for (const k in R) if (k.startsWith(p)) { const v = parse(R[k]); out.push([k.slice(p.length), v]); }
  return out;
}

/** record types the app knows (anything else is kept untouched) */
export const TYPES = {
  exp: '記帳', pk: '行李清單', sh: '購物清單', todo: '待辦', ed: '行程修改', add: '新增行程', del: '刪除行程',
  fv: '收藏', dnx: '完成', dn: '每日備註', sn: '住宿修改', dur: '停留時間', fx: '固定時間', sl: '舊版時間表',
  names: '名字', cfg: '設定', pos: '排序', cat: '記帳分類', stag: '景點分類', area: '地區',
};
