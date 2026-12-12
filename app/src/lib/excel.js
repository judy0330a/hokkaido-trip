/* Excel 匯出／匯入：工作表名稱、欄位、規則都和舊版相同，所以兩邊匯出的檔案可以互相匯入。
   每筆資料的「系統識別碼」欄位就是資料的 ID；新增留空，修改保留。 */
import { cj, parse } from './records.js';
import * as Mo from './model.js';
import { DAYS, STAYS } from './base.js';

export const SH = { help: '填寫說明', trip: '行程景點', plan: '行程', spot: '景點', exp: '記帳明細', pk: '行李清單', sh: '購物清單', todo: '待辦', stay: '住宿', memo: '備忘錄', sum: '記帳總覽（匯入時略過）' };
const TRH = ['操作類型＊', '日期', '時間', '名稱＊', '地區', '分類＊', '交通方式', '停留時間（分鐘）', '備註', '相關網址', '系統識別碼（請勿修改）'];
const SPH = ['操作類型＊', '名稱＊', '地區', '分類＊', '備註', '相關網址', '系統識別碼（請勿修改）'];
const LSH = ['操作類型＊', '項目＊', '分類', '負責人', '完成（是／否）', '系統識別碼（請勿修改）'];
const TRC = ['操作類型', '日期', '時間', '名稱', '地區', '分類', '交通方式', '停留時間', '備註', '相關網址', '系統識別碼'];
const SPC = ['操作類型', '名稱', '地區', '分類', '備註', '相關網址', '系統識別碼'];
const LSC = ['操作類型', '項目', '分類', '負責人', '完成', '系統識別碼'];
const CLR = '清除';
const XLSX_MOD = () => import('xlsx');

const own = (x, N) => (x && x.w === 0 ? N[0] : x && x.w === 1 ? N[1] : '共用');
const bearLbl = (x, N) => { const b = Mo.bearOf(x); return b === 'both' ? '兩人平分' : '只有 ' + N[+b]; };

function helpRows(full, R) {
  const N = Mo.names(R), T4 = Mo.spotTypes(R);
  const r = [
    ['Excel 填寫說明（行程、景點、行李清單、購物清單）'], [],
    ['一、流程'], ['① 下載範本或「匯出目前資料」 → ② 在 Excel 填寫或修改 → ③ 回到網站「上傳 Excel」 → ④ 看預覽（新增、修改、可能重複、錯誤） → ⑤ 按「確認匯入」才會寫入。'], ['按「取消匯入」什麼都不會改變。有任何錯誤時整份檔案都不會匯入。'], [],
    ['二、四個工作表'], ['行程：有日期的行程（含交通、用餐）。新增時「日期」必填。日期填「清除」＝從行程移除，改到景點清單。'], ['景點：還沒排進行程的景點（收藏）。要排進行程，請在「行程」工作表用「修改」＋同一個系統識別碼填上日期。'], ['行李清單、購物清單：每一列一個項目。'], ['同一個系統識別碼只能出現在一個工作表、一列。'], [],
    ['三、操作類型與系統識別碼'], ['新增：系統識別碼留空，網站會自動產生唯一識別碼。'], ['修改：保留匯出時帶入的系統識別碼，網站用它找到原本那一筆更新。名稱相同不會被當成同一筆，也不會覆蓋。'], ['新增的名稱和現有資料相同時，預覽會標示「可能重複」，要勾選確認才會新增。'], ['「範例」開頭的列匯入時會略過。'], [],
    ['四、行程與景點欄位（＊＝必填）'], ['日期（行程）：旅行期間的日期，格式 2026-12-20。'], ['時間（行程）：24 小時制，例如 09:30。'], ['名稱＊：景點、餐廳或行程名稱。'], ['地區：例如 小樽、札幌（填新的地區會自動新增）。'], [`分類＊：${T4.join('／')}。`], ['交通方式（行程）：怎麼去，例如「JR 快速 Airport 40 分」。'], ['停留時間（行程，分鐘）：5～1440 的整數，例如 90。'], ['備註、相關網址：選填。相關網址可填 Google 地圖連結或地址，導航會優先使用。'], [],
    ['五、清單欄位'], ['項目＊：要帶的東西或要買的東西。'], ['分類：例如 衣物、證件；留空＝新增時自動分類，修改時保持不變。'], [`負責人：${N[0]}／${N[1]}／共用。留空＝新增時為共用，修改時保持不變。`], ['完成：是 或 否。'], [],
    ['六、空白與清除'], ['修改時，空白欄位＝不修改（保留網站上原本的內容）。'], ['要清空某個欄位，請填「清除」。名稱、項目、分類（行程／景點）不能清除。'], [],
    ['七、安全機制'], ['匯入前網站會自動備份；匯入完成後可以按「復原這次匯入」。'], ['不會刪除 Excel 裡沒有列出的資料。'],
  ];
  if (full) r.push([], ['八、其他工作表'], ['記帳明細、待辦、住宿、備忘錄：用 ID／序號對應更新。「記帳總覽」只是統計，匯入時會略過。']);
  return r;
}

/** rows for every sheet of a full export (same layout as the old version) */
export function exportRows(R) {
  const N = Mo.names(R), A = Mo.places(R);
  const dur = id => { const v = parse(R['dur/' + id]); return typeof v === 'number' && v ? v : ''; };
  const dated = [], seen = new Set();
  DAYS.forEach(d => A.filter(p => p.date === d).forEach(p => { if (!seen.has(p.id)) { seen.add(p.id); dated.push(p); } }));
  A.filter(p => p.date && !seen.has(p.id)).forEach(p => { seen.add(p.id); dated.push(p); });
  const trip = [TRH, ...dated.map(p => ['修改', p.date || '', p.date ? Mo.tk(p.tm) : '', p.name, p.area || '', Mo.t4(p.type), p.tr || '', dur(p.id), p.note || '', p.map || '', String(p.id)])];
  const spot = [SPH, ...A.filter(p => !p.date).map(p => ['修改', p.name, p.area || '', Mo.t4(p.type), p.note || '', p.map || '', String(p.id)])];
  const sorted = [...Mo.expenses(R)].sort((a, c) => String(a.d).localeCompare(c.d) || Number(a.id) - Number(c.id));
  const exp = [['ID', '日期', '品項', '分類', '幣別', '金額', '付款人', '負擔方式'], ...sorted.map(x => [String(x.id), x.d || '', x.n || '', x.k || '', x.c || '', Number(x.a) || 0, x.p == null ? '未指定' : N[x.p], x.p == null ? '未指定' : bearLbl(x, N)])];
  const lst = k => [LSH, ...Mo.list(R, k).map(x => ['修改', x.t, x.c || (k === 'pk' ? Mo.pkCat(x.t) : ''), own(x, N), x.d ? '是' : '否', String(x.id || '')])];
  const todo = [['項目', '完成（是／否）'], ...Mo.list(R, 'todo').map(x => [x.t, x.d ? '是' : '否'])];
  const stay = [['序號', '住宿名稱', '地區', '日期', '晚數', '餐點', '價格（NT$）', '地址', 'Google 地點'], ...Mo.stays(R).map((s, i) => [i + 1, s.name, s.area, s.dates, s.nights, s.meal, Number(s.price) || 0, s.addr || '', s.map || ''])];
  const memo = [['備忘錄'], [Mo.memo(R)]];
  const c = Mo.calc(R);
  const sum = [['以下只是統計，匯入時會略過'], [], ['項目', '金額'], ['總支出（換算台幣）', Math.round(c.total)], ['匯率（¥1＝NT$）', c.r], [], ['雙人結算', '已付款', '應負擔'], ...N.map((n, i) => [n, Math.round(c.paid[i]), Math.round(c.bear[i])]), [Mo.settleText(R, c).text]];
  return [
    [SH.plan, trip, [18, 13, 8, 26, 10, 9, 28, 15, 30, 34, 26]], [SH.spot, spot, [18, 26, 10, 9, 30, 34, 26]],
    [SH.pk, lst('pk'), [18, 28, 12, 10, 14, 24]], [SH.sh, lst('sh'), [18, 28, 12, 10, 14, 24]], [SH.help, helpRows(true, R), [96]],
    [SH.exp, exp, [16, 12, 22, 10, 8, 12, 10, 12]], [SH.todo, todo, [30, 14]], [SH.stay, stay, [8, 34, 10, 16, 8, 14, 14, 30, 40]],
    [SH.memo, memo, [80]], [SH.sum, sum, [26, 16, 16]],
  ];
}
export function templateRows(R) {
  const d0 = DAYS[1] || DAYS[0];
  const trip = [TRH, ['範例（匯入時略過）', d0, '10:00', '白色戀人公園', '札幌', '景點', '地鐵東西線 宮之澤站 步行 7 分', 90, '可以做巧克力', 'https://maps.google.com/?q=白色戀人公園', '']];
  for (let i = 0; i < 30; i++) trip.push(['新增', ...Array(10).fill('')]);
  const sp = [SPH, ['範例（匯入時略過）', '小樽音樂盒堂', '小樽', '購物', '營業到 18:00', '', '']];
  for (let i = 0; i < 30; i++) sp.push(['新增', ...Array(6).fill('')]);
  const ls = ex => { const r = [LSH, ['範例（匯入時略過）', ex[0], ex[1], '共用', '否', '']]; for (let i = 0; i < 20; i++) r.push(['新增', '', '', '', '', '']); return r; };
  return [[SH.help, helpRows(false, R), [96]], [SH.plan, trip, [18, 13, 8, 26, 10, 9, 28, 15, 30, 34, 26]], [SH.spot, sp, [18, 26, 10, 9, 30, 34, 26]], [SH.pk, ls(['暖暖包', '醫藥品']), [18, 28, 12, 10, 14, 24]], [SH.sh, ls(['白色戀人', '伴手禮']), [18, 28, 12, 10, 14, 24]]];
}
export async function buildXlsx(sheets) {
  const X = await XLSX_MOD();
  const wb = X.utils.book_new();
  for (const [name, rows, widths] of sheets) {
    const ws = X.utils.aoa_to_sheet(rows);
    ws['!cols'] = widths.map(w => ({ wch: w }));
    X.utils.book_append_sheet(wb, ws, name.slice(0, 31));
  }
  return new Blob([X.write(wb, { type: 'array', bookType: 'xlsx' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
export async function readXlsx(buf) {
  const X = await XLSX_MOD();
  const wb = X.read(buf, { type: 'array' });
  const book = {};
  for (const n of wb.SheetNames) book[n] = X.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '' });
  return book;
}

/* ---------------- import: same rules as the old version ---------------- */
const sv_ = v => (v == null ? '' : typeof v === 'number' ? String(v) : String(v).trim());
const idv = v => (typeof v === 'number' ? String(Math.round(v)) : sv_(v));
const pad = n => String(n).padStart(2, '0');
function nDate(v) { if (v === '' || v == null) return ''; if (typeof v === 'number' && v > 20000 && v < 80000) return new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 864e5).toISOString().slice(0, 10); const s = sv_(v); let m = /^(\d{4})[-\/.年](\d{1,2})[-\/.月](\d{1,2})日?$/.exec(s); if (m) return m[1] + '-' + pad(m[2]) + '-' + pad(m[3]); m = /^(\d{1,2})[\/-](\d{1,2})$/.exec(s); if (m) return '2026-' + pad(m[1]) + '-' + pad(m[2]); return null; }
function nTime(v) { if (v === '' || v == null) return ''; if (typeof v === 'number' && v >= 0 && v < 1) { const t = Math.round(v * 1440); return pad(Math.floor(t / 60)) + ':' + pad(t % 60); } const m = /^(\d{1,2})[:：](\d{2})/.exec(sv_(v)); return m && +m[1] < 24 && +m[2] < 60 ? pad(m[1]) + ':' + m[2] : null; }
const yes = v => /^(是|y|yes|true|1|✓|v|完成|已完成)$/i.test(sv_(v));
const nrm = s => sv_(s).replace(/\s+/g, '').toLowerCase();
function table(rows, want) {
  if (!rows) return null; const hi = rows.findIndex(r => r && r.some(c => sv_(c) !== '')); if (hi < 0) return [];
  const hd = rows[hi].map(h => sv_(h)), idx = {}; want.forEach(w => { idx[w] = hd.findIndex(h => h.startsWith(w)); });
  const out = []; for (let i = hi + 1; i < rows.length; i++) { const r = rows[i]; if (!r || r.every(c => sv_(c) === '')) continue; const f = {}; want.forEach(w => { f[w] = idx[w] >= 0 ? r[idx[w]] : undefined; }); out.push({ no: i + 1, f }); }
  return out;
}
const isNewTrip = rows => { const r = (rows || []).find(r => r && r.some(c => sv_(c) !== '')); return !!r && r.some(c => sv_(c).startsWith('操作類型')); };

/** a working copy of the records that import steps change, and the final list of writes */
function work(R) {
  const W = { ...R }; let k = 0;
  const api = {
    W, get: key => parse(W[key]), set: (key, v) => { if (v == null) delete W[key]; else W[key] = cj(v); },
    uid: p => p + Date.now() + (k++),
    setPlace(id, o) { for (const [key, v] of Mo.placeWrites(W, id, o)) api.set(key, v); },
    ensureArea(a) { if (a && !Mo.areas(W).includes(a)) api.set('area/' + a, { n: a, o: Mo.areas(W).length }); },
    placeByTime(date, id, tm) {
      const others = Mo.places(W).filter(x => x.date === date && String(x.id) !== String(id));
      const day = others.map(x => String(x.id)); day.splice(Mo.slotFor(others, tm), 0, String(id));
      api.set('pos/' + date, day);
    },
  };
  return api;
}

/**
 * read a workbook and work out what would change.
 * @returns {sheets, err, rows, ops, dups} — ops are run by applyPlan()
 */
export function plan(book, R) {
  const P = { sheets: [], ops: [], err: [], rows: [] };
  const N = Mo.names(R), A = Mo.places(R), T4 = Mo.spotTypes(R);
  const S = (name, fn) => { const rows = book[name]; if (!rows) return; const st = { name, add: 0, upd: 0, same: 0, err: 0, dup: 0 }; P.sheets.push(st); fn(rows, st, m => { st.err++; P.err.push(`「${name}」第 ${m.no} 列：${m.t}`); }); };
  const ids = new Map(), newNames = new Map();

  function trip(rows, st, bad, mode) {
    const COLS = mode === 'spot' ? SPC : TRC;
    const tb = table(rows, COLS); if (!tb) return;
    const SN = st.name, PRP = r => P.rows.push({ ...r, sh: SN });
    const F = (f, c) => { const v = sv_(f[c]); return v === '' ? undefined : v; };
    const errRow = (no, op, name, t) => { bad({ no, t }); PRP({ no, op, name, kind: 'err', msg: t }); };
    for (const { no, f } of tb) {
      const op = sv_(f['操作類型']), id = idv(f['系統識別碼']);
      if (/^範例/.test(op)) continue;
      const user = COLS.slice(1, -1).some(c => F(f, c) !== undefined);
      if (!user && !id && (op === '' || op === '新增')) continue;
      const nm = F(f, '名稱') || '', ds = F(f, '日期');
      if (op !== '新增' && op !== '修改') { errRow(no, op || '（空白）', nm, '操作類型請填「新增」或「修改」'); continue; }
      if (id) { if (ids.has(id)) { errRow(no, op, nm, `系統識別碼「${id}」在${ids.get(id)}也出現過（同一個檔案不能重複）`); continue; } ids.set(id, `「${SN}」第 ${no} 列`); }
      let date, tm, dur, type; const o = {};
      if (ds !== undefined) { if (ds === CLR) date = ''; else { date = nDate(f['日期']); if (date === null || !DAYS.includes(date)) { errRow(no, op, nm, `日期「${ds}」格式錯誤或不在旅行期間（請填 ${DAYS[0]} ～ ${DAYS[DAYS.length - 1]}，格式 2026-12-20）`); continue; } } }
      const ts = F(f, '時間'); if (ts !== undefined) { if (ts === CLR) tm = ''; else { tm = nTime(f['時間']); if (!tm) { errRow(no, op, nm, `時間「${ts}」格式錯誤（請填 24 小時制，例如 09:30）`); continue; } } }
      const us = F(f, '停留時間'); if (us !== undefined) { if (us === CLR) dur = null; else { dur = Number(us); if (!(dur >= 5 && dur <= 1440 && Number.isInteger(dur))) { errRow(no, op, nm, `停留時間「${us}」要是 5～1440 的整數（分鐘）`); continue; } } }
      const ty = F(f, '分類'); if (ty !== undefined) { if (ty === CLR) { errRow(no, op, nm, '分類不能清除'); continue; } if (!T4.includes(ty)) { errRow(no, op, nm, `分類「${ty}」不存在（請選：${T4.join('、')}）`); continue; } type = ty; }
      if (F(f, '名稱') === CLR) { errRow(no, op, nm, '名稱不能清除'); continue; }
      [['名稱', 'name'], ['地區', 'area'], ['交通方式', 'tr'], ['備註', 'note'], ['相關網址', 'map']].forEach(([c, q]) => { const v = F(f, c); if (v !== undefined) o[q] = v === CLR ? '' : v; });
      if (date !== undefined) o.date = date; if (type !== undefined) o.type = type;
      if (op === '新增') {
        if (id) { errRow(no, op, nm, A.some(x => x.id === id) ? `系統識別碼「${id}」已經存在：要修改這一筆請把操作類型改成「修改」；要新增請把識別碼留空` : '新增時系統識別碼請留空（系統會自動產生）'); continue; }
        if (!o.name) { errRow(no, op, nm, '缺少必填欄位：名稱'); continue; }
        if (!o.type) { errRow(no, op, nm, '缺少必填欄位：分類'); continue; }
        if (mode === 'plan' && !o.date) { errRow(no, op, nm, '「行程」工作表新增時日期必填；只想收藏的景點請填在「景點」工作表'); continue; }
        if (tm && !o.date) { errRow(no, op, nm, '有時間但沒有日期：請填日期，或把時間留空'); continue; }
        const rec = { area: '', tr: '', cost: null, name: o.name, date: o.date || '', tm: o.date ? (tm || '') : '', type: o.type, note: o.note || '', map: o.map || '', ...(o.area !== undefined ? { area: o.area } : {}), ...(o.tr !== undefined ? { tr: o.tr } : {}) };
        const fn = w => { const nid = w.uid('n'); w.set('add/' + nid, { ...rec, id: nid }); w.ensureArea(rec.area); if (rec.date) w.placeByTime(rec.date, nid, rec.tm); if (dur) w.set('dur/' + nid, dur); };
        const same = A.find(x => nrm(x.name) === nrm(rec.name)), twin = newNames.get(nrm(rec.name)); newNames.set(nrm(rec.name), `「${SN}」第 ${no} 列`);
        const after = [['日期', rec.date || '（只收藏）'], ['時間', rec.tm || '—'], ['地區', rec.area || '—'], ['分類', rec.type]];
        if (same || twin) { st.dup++; PRP({ no, op, name: rec.name, kind: 'dup', after, msg: same ? `網站上已經有「${same.name}」${same.date ? '（' + Mo.fmtDate(same.date) + '）' : '（只收藏）'}，可能重複` : `和${twin}名稱相同，可能重複`, fn }); continue; }
        st.add++; PRP({ no, op, name: rec.name, kind: 'add', after }); P.ops.push(fn); continue;
      }
      if (!id) { errRow(no, op, nm, '修改需要系統識別碼：請用「匯出目前資料」產生的檔案修改；要新增請把操作類型改成「新增」'); continue; }
      const cur = A.find(x => String(x.id) === id); if (!cur) { errRow(no, op, nm, `找不到系統識別碼「${id}」對應的資料（可能已被刪除）`); continue; }
      if (tm !== undefined && tm && !(o.date !== undefined ? o.date : cur.date)) { errRow(no, op, nm || cur.name, '這一筆沒有日期，不能只設定時間：請同時填日期'); continue; }
      if (o.date === '') tm = '';
      if (tm !== undefined) o.tm = tm;
      const L = { name: '名稱', date: '日期', tm: '時間', area: '地區', type: '分類', tr: '交通方式', note: '備註', map: '相關網址' };
      const shown = (q, v) => (q === 'date' ? (v ? Mo.fmtDate(v) : '（只收藏）') : q === 'tm' ? (Mo.tk(v) || '—') : q === 'type' ? Mo.t4(v) : (v || '—'));
      const diff = []; Object.keys(o).forEach(q => { const a = q === 'type' ? Mo.t4(cur.type) : q === 'tm' ? Mo.tk(cur.tm) : sv_(cur[q]), b = q === 'tm' ? Mo.tk(o[q]) : sv_(o[q]); if (a !== b) diff.push([L[q], shown(q, cur[q]), shown(q, o[q])]); else delete o[q]; });
      const d0 = parse(R['dur/' + id]); if (dur !== undefined && (dur || null) !== (d0 || null)) diff.push(['停留時間', d0 ? d0 + ' 分' : '—', dur ? dur + ' 分' : '—']); else dur = undefined;
      if (!diff.length) { st.same++; PRP({ no, op, name: cur.name, kind: 'same' }); continue; }
      st.upd++; PRP({ no, op, name: cur.name, kind: 'upd', diff });
      P.ops.push(w => {
        const old = Mo.places(w.W).find(x => String(x.id) === id) || {};
        if (Object.keys(o).length) w.setPlace(id, o); if (o.area) w.ensureArea(o.area);
        const nd = o.date !== undefined ? o.date : old.date, nt = o.tm !== undefined ? o.tm : old.tm;
        if (nd && (old.date !== nd || Mo.tk(old.tm) !== Mo.tk(nt))) w.placeByTime(nd, id, nt);
        if (dur !== undefined) w.set('dur/' + id, dur || null);
      });
    }
  }
  const badHead = cols => (rows, st, bad) => bad({ no: 1, t: `第一列要是欄位名稱（${cols}…），請用網站下載的範本` });
  if (book[SH.plan]) S(SH.plan, isNewTrip(book[SH.plan]) ? (r, s, b) => trip(r, s, b, 'plan') : badHead('操作類型、日期、時間、名稱'));
  if (book[SH.spot]) S(SH.spot, isNewTrip(book[SH.spot]) ? (r, s, b) => trip(r, s, b, 'spot') : badHead('操作類型、名稱、地區'));
  if (book[SH.trip] && isNewTrip(book[SH.trip])) S(SH.trip, (r, s, b) => trip(r, s, b, 'trip'));

  S(SH.exp, (rows, st, bad) => {
    const tb = table(rows, ['ID', '日期', '品項', '分類', '幣別', '金額', '付款人', '負擔方式']); if (!tb) return;
    const cats = Mo.cats(R).map(c => c.n), E = Mo.expenses(R);
    for (const { no, f } of tb) {
      const id = idv(f['ID']), d = nDate(f['日期']), n = sv_(f['品項']), kk = sv_(f['分類']);
      const cu = /日|¥|jpy|yen/i.test(sv_(f['幣別'])) ? '¥' : /台|nt|twd/i.test(sv_(f['幣別'])) ? 'NT$' : null;
      const a = Number(typeof f['金額'] === 'number' ? f['金額'] : sv_(f['金額']).replace(/,/g, ''));
      if (!d) { bad({ no, t: `日期「${sv_(f['日期'])}」格式不對` }); continue; }
      if (!n) { bad({ no, t: '品項是空的' }); continue; }
      if (!cats.includes(kk)) { bad({ no, t: `分類「${kk}」不存在（現有：${cats.join('、')}）` }); continue; }
      if (!cu) { bad({ no, t: `幣別「${sv_(f['幣別'])}」請填 ¥ 或 NT$` }); continue; }
      if (!(a > 0)) { bad({ no, t: `金額「${sv_(f['金額'])}」要是大於 0 的數字` }); continue; }
      const ps = sv_(f['付款人']); let p;
      if (ps === '' || ps === '未指定') p = null; else { p = N.indexOf(ps); if (p < 0) { bad({ no, t: `付款人「${ps}」要填 ${N.join('／')} 或 未指定` }); continue; } }
      const bs = sv_(f['負擔方式']); let s;
      if (p == null) s = undefined; else if (/平分|兩人/.test(bs) || bs === '') s = 'both';
      else { const m = /只有\s*(.+)/.exec(bs), who = m ? N.indexOf(m[1].trim()) : -1; if (who < 0) { bad({ no, t: `負擔方式「${bs}」要填 兩人平分 或 只有 ${N.join('／只有 ')}` }); continue; } s = who === p ? 'self' : 'other'; }
      const cur = id ? E.find(x => String(x.id) === id) : null;
      if (id) {
        if (!cur) { bad({ no, t: `ID「${id}」不存在（可能已被刪除）；要新增請把 ID 留空` }); continue; }
        const ns = p == null ? cur.s : s;
        const diff = cur.d !== d || cur.n !== n || cur.k !== kk || cur.c !== cu || Number(cur.a) !== a || (cur.p == null ? null : cur.p) !== p || (p != null && Mo.bearOf(cur) !== Mo.bearOf({ p, s: ns }));
        if (!diff) { st.same++; continue; }
        st.upd++; P.ops.push(w => { const x = w.get('exp/' + id); if (!x) return; const nx = { ...x, d, n, k: kk, c: cu, a }; if (p == null) nx.p = null; else { nx.p = p; nx.s = s; } w.set('exp/' + id, nx); });
      } else {
        if (E.some(x => x.d === d && x.n === n && Number(x.a) === a && x.c === cu && x.k === kk && (x.p == null ? null : x.p) === p)) { st.same++; continue; }
        st.add++; P.ops.push(w => { const nid = String(Date.now()) + String(Math.floor(Math.random() * 1000)); w.set('exp/' + nid, { id: nid, n, a, c: cu, k: kk, d, p, s: p == null ? 'both' : s }); });
      }
    }
  });

  [['pk', SH.pk], ['sh', SH.sh]].forEach(([key, name]) => S(name, (rows, st, bad) => {
    const L = Mo.list(R, key), seen = new Map(), fresh = new Map();
    const hd = (rows || []).find(r => r && r.some(c => sv_(c) !== '')) || [], isNew = hd.some(c => sv_(c).startsWith('系統識別碼'));
    const PRP = r => P.rows.push({ ...r, sh: name }); const err = (no, op, nm, t) => { bad({ no, t }); PRP({ no, op, name: nm, kind: 'err', msg: t }); };
    const ownOf = v => { const x = sv_(v); if (x === '') return undefined; if (x === '共用' || x === '兩人') return 2; const i = N.indexOf(x); return i < 0 ? null : i; };
    const tb = table(rows, isNew ? LSC : ['項目', '分類', '完成']); if (!tb) return;
    for (const { no, f } of tb) {
      const op = isNew ? sv_(f['操作類型']) : '新增', id = isNew ? idv(f['系統識別碼']) : '', t = sv_(f['項目']);
      if (/^範例/.test(op)) continue;
      const any = ['項目', '分類', '負責人', '完成'].some(c => f[c] !== undefined && sv_(f[c]) !== '');
      if (!any && !id && (op === '' || op === '新增')) continue;
      if (op !== '新增' && op !== '修改') { err(no, op || '（空白）', t, '操作類型請填「新增」或「修改」'); continue; }
      if (t === CLR) { err(no, op, t, '項目不能清除'); continue; }
      const cs = sv_(f['分類']), c = cs === '' ? undefined : cs === CLR ? '' : cs, ds = sv_(f['完成']), d = ds === '' ? undefined : yes(ds);
      if (ds !== '' && !yes(ds) && !/^(否|n|no|false|0|未完成)$/i.test(ds)) { err(no, op, t, `完成「${ds}」請填「是」或「否」`); continue; }
      const w = isNew ? ownOf(f['負責人']) : undefined; if (w === null) { err(no, op, t, `負責人「${sv_(f['負責人'])}」請填 ${N[0]}／${N[1]}／共用`); continue; }
      if (id) { if (seen.has(id)) { err(no, op, t, `系統識別碼「${id}」在第 ${seen.get(id)} 列也出現過（同一個檔案不能重複）`); continue; } seen.set(id, no); }
      if (op === '新增') {
        if (id) { err(no, op, t, L.some(x => x.id === id) ? `系統識別碼「${id}」已經存在：要修改請把操作類型改成「修改」` : '新增時系統識別碼請留空（系統會自動產生）'); continue; }
        if (!t) { err(no, op, t, '缺少必填欄位：項目'); continue; }
        let cc = c; if (cc === undefined && key === 'pk') cc = Mo.pkCat(t);
        const rec = { t, d: !!d, ...(cc ? { c: cc } : {}), w: w === undefined ? 2 : w };
        const after = [['分類', rec.c || '—'], ['負責人', own(rec, N)], ['完成', rec.d ? '是' : '否']];
        const fn = wk => { const nid = wk.uid('i'); const items = Mo.list(wk.W, key); wk.set(key + '/' + nid, { ...rec, id: nid, o: Mo.nextOrder(items) }); };
        const same = L.find(x => nrm(x.t) === nrm(t)), twin = fresh.get(nrm(t)); fresh.set(nrm(t), no);
        if (same || twin) { st.dup++; PRP({ no, op, name: t, kind: 'dup', after, msg: same ? `清單裡已經有「${same.t}」，可能重複` : `和第 ${twin} 列名稱相同，可能重複`, fn }); continue; }
        st.add++; PRP({ no, op, name: t, kind: 'add', after }); P.ops.push(fn); continue;
      }
      if (!id) { err(no, op, t, '修改需要系統識別碼：請用「匯出目前資料」產生的檔案修改；要新增請把操作類型改成「新增」'); continue; }
      const cur = L.find(x => x.id === id); if (!cur) { err(no, op, t, `找不到系統識別碼「${id}」對應的項目（可能已被刪除）`); continue; }
      const o = {}; if (t && t !== cur.t) o.t = t; if (c !== undefined && c !== (cur.c || '')) o.c = c; if (w !== undefined && w !== (cur.w === 0 || cur.w === 1 ? cur.w : 2)) o.w = w; if (d !== undefined && d !== !!cur.d) o.d = d;
      const LB = { t: '項目', c: '分類', w: '負責人', d: '完成' }, sh = (q, v) => (q === 'd' ? (v ? '是' : '否') : q === 'w' ? own({ w: v }, N) : (v || '—'));
      const diff = Object.keys(o).map(q => [LB[q], sh(q, q === 'w' ? (cur.w === 0 || cur.w === 1 ? cur.w : 2) : cur[q]), sh(q, o[q])]);
      if (!diff.length) { st.same++; PRP({ no, op, name: cur.t, kind: 'same' }); continue; }
      st.upd++; PRP({ no, op, name: cur.t, kind: 'upd', diff });
      P.ops.push(wk => { const x = wk.get(key + '/' + id); if (!x) return; const nx = { ...x, ...o }; if (o.c === '') delete nx.c; wk.set(key + '/' + id, nx); });
    }
  }));

  S(SH.todo, (rows, st, bad) => {
    const tb = table(rows, ['項目', '完成']); if (!tb) return;
    const T = Mo.list(R, 'todo');
    for (const { no, f } of tb) {
      const t = sv_(f['項目']); if (!t) { bad({ no, t: '項目是空的' }); continue; }
      const d = yes(f['完成']), ex = T.find(x => nrm(x.t) === nrm(t));
      if (ex) { if (!!ex.d === d) { st.same++; continue; } st.upd++; P.ops.push(w => { const x = w.get('todo/' + ex.id); if (x) w.set('todo/' + ex.id, { ...x, d }); }); }
      else { st.add++; P.ops.push(w => { const nid = w.uid('i'); w.set('todo/' + nid, { id: nid, t, d, o: Mo.nextOrder(Mo.list(w.W, 'todo')) }); }); }
    }
  });
  S(SH.stay, (rows, st, bad) => {
    const tb = table(rows, ['序號', '住宿名稱', '地區', '日期', '晚數', '餐點', '價格', '地址', 'Google']); if (!tb) return;
    const ST = Mo.stays(R);
    for (const { no, f } of tb) {
      const i = Number(f['序號']) - 1; if (!(i >= 0 && i < STAYS.length)) { bad({ no, t: `序號「${sv_(f['序號'])}」要是 1–${STAYS.length}（不能新增住宿）` }); continue; }
      const name = sv_(f['住宿名稱']); if (!name) { bad({ no, t: '住宿名稱是空的' }); continue; }
      const pr = Number(typeof f['價格'] === 'number' ? f['價格'] : sv_(f['價格']).replace(/,/g, '')); if (!(pr >= 0)) { bad({ no, t: '價格要是數字' }); continue; }
      const dts = sv_(f['日期']).replace(/[–-]/g, '—'); if (!/^\d{2}\/\d{2}—\d{2}\/\d{2}$/.test(dts)) { bad({ no, t: `日期「${sv_(f['日期'])}」格式要像 12/19—12/21` }); continue; }
      const o = { name, area: sv_(f['地區']), dates: dts, map: sv_(f['Google']), nights: sv_(f['晚數']), meal: sv_(f['餐點']), price: pr, addr: sv_(f['地址']) }, s = ST[i];
      if (['name', 'area', 'dates', 'nights', 'meal', 'price'].every(k => String(s[k] ?? '') === String(o[k])) && sv_(s.addr) === o.addr && sv_(s.map) === o.map) { st.same++; continue; }
      st.upd++;
      P.ops.push(w => {
        w.set('sn/' + i, { ...(w.get('sn/' + i) || {}), ...o });
        const x = w.get('exp/' + '17000000000' + String(i).padStart(3, '0'));
        if (x && x.src === 'stay') w.set('exp/' + x.id, { ...x, a: pr, c: 'NT$' });
      });
    }
  });
  S(SH.memo, (rows, st) => {
    const r = (rows || []).filter(x => x && x.some(c => sv_(c) !== '')); const txt = r.length > 1 ? sv_(r[1][0]) : '';
    if (txt === sv_(Mo.memo(R))) { st.same++; return; }
    st.upd++; P.ops.push(w => w.set('cfg/memo', txt));
  });
  P.dups = P.rows.filter(r => r.kind === 'dup');
  return P;
}

/** run the planned steps (plus the duplicates the person ticked) → list of record writes */
export function applyPlan(P, R, acceptDup = new Set()) {
  if (P.err.length) throw new Error('有錯誤，不能匯入');
  const w = work(R);
  P.ops.forEach(fn => fn(w));
  P.dups.forEach((d, i) => { if (acceptDup.has(i)) d.fn(w); });
  const ch = [];
  for (const k in w.W) if (w.W[k] !== R[k]) ch.push([k, JSON.parse(w.W[k])]);
  for (const k in R) if (!(k in w.W)) ch.push([k, null]);
  return ch;
}
