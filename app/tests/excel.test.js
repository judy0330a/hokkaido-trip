import { describe, it, expect } from 'vitest';
import F from './old-fixture.json';
import { cj } from '../src/lib/records.js';
import * as Mo from '../src/lib/model.js';
import { exportRows, templateRows, buildXlsx, readXlsx, plan, applyPlan, SH } from '../src/lib/excel.js';

const roundTrip = async sheets => readXlsx(new Uint8Array(await (await buildXlsx(sheets)).arrayBuffer()));
const apply = (R, ch) => { const W = { ...R }; for (const [k, v] of ch) { if (v == null) delete W[k]; else W[k] = cj(v); } return W; };

describe('Excel', () => {
  it('export then import gives no changes and no errors', async () => {
    const book = await roundTrip(exportRows(F.recs));
    expect(Object.keys(book)).toEqual([SH.plan, SH.spot, SH.pk, SH.sh, SH.help, SH.exp, SH.todo, SH.stay, SH.memo, SH.sum]);
    const P = plan(book, F.recs);
    expect(P.err).toEqual([]);
    expect(P.sheets.reduce((a, s) => a + s.add + s.upd, 0)).toBe(0);
  });
  it('every row carries its ID', async () => {
    const rows = exportRows(F.recs);
    const trip = rows.find(r => r[0] === SH.plan)[1];
    expect(trip[0].at(-1)).toBe('系統識別碼（請勿修改）');
    expect(trip.slice(1).every(r => r.at(-1))).toBe(true);
  });
  it('edits by ID, new rows without ID, clear with 清除', async () => {
    const sheets = exportRows(F.recs);
    const trip = sheets.find(r => r[0] === SH.plan)[1];
    const i = trip.findIndex(r => r.at(-1) === '0');
    trip[i][8] = '從 Excel 改的備註';            // 備註
    trip[i][2] = '20:30';                          // 時間 → re-sorted
    trip.push(['新增', '2026-12-21', '10:00', '🍦 Excel 冰淇淋', '札幌', '美食', '', 45, '', '', '']);
    const exp = sheets.find(r => r[0] === SH.exp)[1];
    exp.push(['', '2026-12-22', '咖啡', '飲食', '¥', 600, '山羊', '兩人平分']);
    const pk = sheets.find(r => r[0] === SH.pk)[1];
    pk[1][2] = '清除';
    const P = plan(await roundTrip(sheets), F.recs);
    expect(P.err).toEqual([]);
    const ch = applyPlan(P, F.recs);
    const W = apply(F.recs, ch);
    const p0 = Mo.places(W).find(p => p.id === '0');
    expect(p0.note).toBe('從 Excel 改的備註'); expect(p0.tm).toBe('20:30');
    const day = Mo.daySpots(W, '2026-12-19').map(p => Mo.tk(p.tm)).filter(Boolean);
    expect(day.indexOf('20:30')).toBeGreaterThan(day.indexOf('20:00'));
    const added = Mo.places(W).find(p => p.name === '🍦 Excel 冰淇淋');
    expect(added.date).toBe('2026-12-21'); expect(JSON.parse(W['dur/' + added.id])).toBe(45);
    expect(Mo.expenses(W).find(x => x.n === '咖啡')).toMatchObject({ a: 600, c: '¥', p: 1, s: 'both' });
    expect(Mo.list(W, 'pk').find(x => x.id === pk[1].at(-1)).c).toBeUndefined();
  });
  it('one error blocks the whole file', async () => {
    const sheets = exportRows(F.recs);
    sheets.find(r => r[0] === SH.plan)[1].push(['新增', '2027-01-01', '', 'x', '', '景點', '', '', '', '', '']);
    const P = plan(await roundTrip(sheets), F.recs);
    expect(P.err.length).toBe(1);
    expect(P.err[0]).toMatch(/不在旅行期間/);
    expect(() => applyPlan(P, F.recs)).toThrow();
  });
  it('same name is flagged as a possible duplicate and only added when ticked', async () => {
    const sheets = templateRows(F.recs);
    sheets.find(r => r[0] === SH.spot)[1][2] = ['新增', '🎶 堺町通・音樂盒堂', '小樽', '購物', '', '', ''];
    const P = plan(await roundTrip(sheets), F.recs);
    expect(P.dups.length).toBe(1);
    expect(applyPlan(P, F.recs).length).toBe(0);
    expect(applyPlan(P, F.recs, new Set([0])).length).toBeGreaterThan(0);
  });
});
