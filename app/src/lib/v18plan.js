/* v18 行程更新（12/21 札幌站逛街＋JINS、12/23 午後休息、12/24 平安夜、12/25 早上補買）
   給「已經有旅程資料」的手機用一次，規則和舊版 index.html 的一次性更新相同：
   - 時間只在「還是舊的預設時間」時才改，自己改過的不動
   - 新的行程、改了時間的行程依時間插進當天順序，其他項目不動 */
import { cj } from './records.js';
import { places, placeWrites, slotFor, orderList, tk } from './model.js';

export const V18_KEY = 'hk3-v18h-plan';
/* [id, 舊的預設時間（v17 與前幾版開發版）, 新時間] */
export const V18_TIMES = [['4', ['10:00'], '10:15'], ['5', ['12:00'], '10:30'], ['6', ['13:00'], '11:45'], ['7', ['14:00'], '13:30'], ['8', ['16:00'], '15:30–17:30'], ['9', ['13:00'], '12:45'],
           ['10', ['15:00'], '14:30'], ['22', ['11:00', '09:30', '09:00'], '10:00'], ['23', ['17:30', '18:45', '18:15', '19:00'], '12:00'], ['24', ['17:00', '18:30', '20:15', '19:45', '20:30'], '13:15'], ['25', ['19:00', '20:00', '16:00', '16:45', '17:15', '17:45'], '15:15'],
           ['27', ['17:00'], '17:30'], ['28', ['13:00'], '13:45'], ['29', ['19:00'], '19:30'], ['30', ['12:00'], '10:45'],
           ['x5', ['18:30'], '17:30'], ['x6', ['19:00'], '18:15'], ['x7', ['08:00'], '10:00'], ['x9', ['12:00'], '11:40'], ['x21', ['09:00'], '10:00'], ['x25', ['15:00'], '15:30'], ['x26', ['09:00'], '08:00'], ['x27', ['11:00'], '10:00'], ['x28', ['13:00'], '12:45'],
           ['x17', ['09:00', '08:00', '10:30', '10:00', '11:00'], '10:45'], ['x18', ['10:00', '08:15', '11:00', '11:30'], '11:45'], ['x19', ['15:00', '15:30', '13:30', '12:00'], '18:15'], ['x20', ['16:00', '16:30', '14:00', '13:15', '19:45'], '19:30'],
           ['x30', ['14:00'], '14:15'], ['x31', ['10:00'], '08:30'], ['x32', ['15:00', '15:15', '16:00'], '17:45'], ['x33', ['21:00', '20:30', '21:15'], '14:15'], ['x34', ['21:15', '21:45', '20:00'], '20:30'], ['x35', ['13:15', '13:45', '20:30'], '20:00'], ['x37', ['16:30', '15:00'], '14:45']];
export const V18_NEW = ['x30', 'x31', 'x32', 'x33', 'x34', 'x35', 'x36', 'x37', 'x38', 'x39', 'x40'];

/** record writes that bring an older trip up to the v18 plan ([] when there is nothing to do) */
export function v18Writes(R) {
  const all = places(R), by = new Map(all.map(p => [String(p.id), p]));
  const todo = V18_TIMES.filter(([id, olds, b]) => { const p = by.get(id); return p && olds.includes(tk(p.tm)) && tk(p.tm) !== b; });
  const out = [], tmp = { ...R };
  for (const [id, , b] of todo) for (const [k, v] of placeWrites(tmp, id, { tm: b })) { out.push([k, v]); tmp[k] = cj(v); }
  const ord = orderList(R);
  if (!ord.length) return out;
  const moved = todo.map(x => x[0]).concat(V18_NEW.filter(id => by.has(id) && !ord.includes(id)));
  const now = places(tmp), get = id => now.find(p => String(p.id) === id);
  for (const d of new Set(moved.map(id => by.get(id).date))) {
    let ids = now.filter(p => p.date === d).map(p => String(p.id));
    for (const id of moved.filter(id => by.get(id).date === d)) {
      ids = ids.filter(x => x !== id);
      ids.splice(slotFor(ids.map(get), get(id).tm), 0, id);
    }
    out.push(['pos/' + d, ids]);
  }
  return out;
}
