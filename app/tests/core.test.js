import { describe, it, expect } from 'vitest';
import F from './old-fixture.json';
import SEED from '../src/lib/seed-recs.json';
import { cj } from '../src/lib/records.js';
import { places, daySpots, calc, settleText, posWrites, placeWrites, slotFor, stays, stayOn, cats, list, names, rate, stayPriceWrites } from '../src/lib/model.js';
import { recsFromOld, recsFromBackup } from '../src/lib/legacy.js';
import { merge3, createSync } from '../src/lib/sync.js';
import { navOf } from '../src/lib/base.js';
import { sunFor, jpNow } from '../src/lib/time.js';
import { DAYS } from '../src/lib/base.js';

describe('model matches the old version', () => {
  it('itinerary order per day is the same as the old ALL()', () => {
    const all = places(F.recs);
    for (const d of DAYS) {
      const old = F.all.filter(id => { const p = all.find(x => String(x.id) === id); return p && p.date === d; });
      expect(daySpots(F.recs, d, all).map(p => String(p.id))).toEqual(old);
    }
    expect(all.map(p => String(p.id)).sort()).toEqual([...F.all].sort());
  });
  it('edits, deletes and added places come through', () => {
    const all = places(F.recs);
    expect(all.find(p => p.id === '5')).toBeUndefined();
    expect(all.find(p => p.id === '8').note).toBe('改時間');
    expect(all.find(p => p.id === 'n1765000000000').name).toBe('🍦 冰淇淋');
  });
  it('ledger settlement is the same as the old calc()', () => {
    const c = calc(F.recs);
    expect(c.paid[0]).toBeCloseTo(F.calc.paid[0], 6); expect(c.paid[1]).toBeCloseTo(F.calc.paid[1], 6);
    expect(c.bear[0]).toBeCloseTo(F.calc.bear[0], 6); expect(c.bear[1]).toBeCloseTo(F.calc.bear[1], 6);
    expect(c.pendN).toBe(F.calc.pendN); expect(c.pend).toBeCloseTo(F.calc.pend, 6);
    expect(settleText(F.recs).text).toBe('豬豬 要給 山羊 NT$369');
    expect(rate(F.recs)).toBe(0.205);
  });
  it('old local data converts to exactly the records the old sync would upload', () => {
    const R = recsFromOld(F.M, F.fav, F.done);
    const strip = o => Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith('pos/')));
    expect(strip(R)).toEqual(strip(F.recs));
    for (const d of DAYS) expect(daySpots(R, d).map(p => p.id)).toEqual(daySpots(F.recs, d).map(p => p.id));
  });
  it('old backup file format is accepted', () => {
    const R = recsFromBackup({ M: F.M, fav: F.fav, done: F.done });
    expect(R['exp/1765000000001']).toBe(F.recs['exp/1765000000001']);
    expect(() => recsFromBackup({ x: 1 })).toThrow();
  });
  it('a fresh phone shows the same days, stays, categories and packing list', () => {
    expect(places(SEED).length).toBe(72);
    expect(stays(SEED).length).toBe(4);
    expect(stayOn(SEED, '2026-12-22').name).toMatch(/VIA INN/);
    expect(stayOn(SEED, '2026-12-27')).toBeNull();
    expect(cats(SEED).map(c => c.n)).toEqual(['飲食', '購物', '門票', '交通', '住宿', '其他']);
    expect(list(SEED, 'pk').length).toBeGreaterThan(5);
    expect(names(SEED)).toEqual(['豬豬', '山羊']);
  });
});

describe('record writes', () => {
  it('base items change in ed/, added ones in add/', () => {
    expect(placeWrites(F.recs, '0', { note: 'x' })[0][0]).toBe('ed/0');
    expect(placeWrites(F.recs, 'n1765000000000', { note: 'x' })[0][1].name).toBe('🍦 冰淇淋');
  });
  it('pos is rewritten only for days whose order changed', () => {
    expect(posWrites(F.recs)).toEqual([]);
    const R = { ...F.recs };
    const [k, v] = placeWrites(R, '0', { date: '2026-12-20' })[0]; R[k] = cj(v);
    const w = posWrites(R).map(x => x[0]).sort();
    expect(w).toEqual(['pos/2026-12-19', 'pos/2026-12-20']);
  });
  it('new items go before the first later item', () => {
    const L = [{ id: 'a', tm: '09:00' }, { id: 'b', tm: '' }, { id: 'c', tm: '12:00' }];
    expect(slotFor(L, '10:00')).toBe(2); expect(slotFor(L, '13:00')).toBe(3); expect(slotFor(L, '')).toBe(3);
  });
  it('stay price also changes its ledger row', () => {
    const w = stayPriceWrites(SEED, 0, 7000);
    expect(w.map(x => x[0])).toEqual(['sn/0', 'exp/17000000000000']);
    expect(w[1][1].a).toBe(7000);
  });
});

describe('navigation', () => {
  it('transport items now have a destination', () => {
    const all = places(SEED);
    expect(navOf(all.find(p => p.id === 'x1'))).toMatch(/destination=%E5%B0%8F%E6%A8%BD%E9%A7%85/);
    expect(navOf(all.find(p => p.id === 'x0'))).toMatch(/destination=/);
    expect(navOf(all.find(p => p.id === 'x29'))).toBe('');
    expect(navOf({ id: 'n1', name: '🍦 冰淇淋', area: '小樽', type: '美食' })).toMatch(/destination=/);
    expect(navOf({ id: 'n1', name: 'x', map: 'https://maps.app.goo.gl/abc' })).toBe('https://maps.app.goo.gl/abc');
  });
});

describe('time', () => {
  it('sunset in Sapporo in late December is about 16:00', () => {
    const s = sunFor('2026-12-23', '札幌');
    expect(s.set).toBeGreaterThan(15 * 60 + 50); expect(s.set).toBeLessThan(16 * 60 + 10);
    expect(s.rise).toBeGreaterThan(6 * 60 + 55); expect(s.rise).toBeLessThan(7 * 60 + 10);
  });
  it('Japan time', () => { expect(jpNow(new Date('2026-12-19T15:30:00Z'))).toEqual({ date: '2026-12-20', min: 30 }); });
});

describe('merge3 (same as sync-v2.js)', () => {
  it('merges different fields, flags the same field', () => {
    const b = cj({ a: 1, n: 'x' }), m = cj({ a: 2, n: 'x' }), t = cj({ a: 1, n: 'y' });
    expect(merge3(b, m, t)).toEqual({ val: cj({ a: 2, n: 'y' }), conf: [] });
    const r = merge3(b, cj({ a: 2, n: 'x' }), cj({ a: 3, n: 'x' }));
    expect(r.conf).toEqual(['a']); expect(JSON.parse(r.val).a).toBe(3);
  });
});

/* ---- in-memory Firebase for the sync engine ---- */
function fakeFirebase() {
  const db = { root: {} }; let n = 0;
  const seg = p => p.split('/').filter(Boolean);
  const get = p => { let o = db.root; for (const k of seg(p)) { if (!o || typeof o !== 'object' || !(k in o)) return null; o = o[k]; } return o == null ? null : JSON.parse(JSON.stringify(o)); };
  const set = (p, v) => { const s = seg(p); let o = db.root; for (let i = 0; i < s.length - 1; i++) { o[s[i]] = o[s[i]] || {}; o = o[s[i]]; } if (v == null) delete o[s[s.length - 1]]; else o[s[s.length - 1]] = v; };
  const tag = p => 'e' + JSON.stringify(get(p)).length + ':' + JSON.stringify(get(p));
  const svT = v => { if (v && typeof v === 'object') { if (v['.sv']) return ++n; for (const k in v) v[k] = svT(v[k]); } return v; };
  const res = (status, body, etag) => ({ status, ok: status < 300, headers: { get: h => (h === 'etag' ? etag : null) }, json: async () => body });
  const fetch = async (url, o = {}) => {
    const u = new URL(url); const p = decodeURIComponent(u.pathname.replace(/\.json$/, ''));
    const m = o.method || 'GET', h = o.headers || {};
    if (h['if-match'] && h['if-match'] !== tag(p)) return res(412, get(p), tag(p));
    if (m === 'GET') return res(200, get(p), tag(p));
    if (m === 'PUT') { set(p, svT(JSON.parse(o.body))); return res(200, get(p), tag(p)); }
    if (m === 'PATCH') { const v = svT(JSON.parse(o.body)); for (const k in v) set(p + '/' + k, v[k]); return res(200, v); }
    if (m === 'DELETE') { set(p, null); return res(200, null); }
  };
  class ES { constructor() { this.l = {}; } addEventListener(e, f) { this.l[e] = f; } close() {} }
  return { db, fetch, EventSource: ES, get };
}
const mem = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; };
const wait = ms => new Promise(r => setTimeout(r, ms));

describe('sync engine', () => {
  const URL0 = 'https://db.example', CODE = 'room-code-1234';
  it('first phone seeds the room, second joins it, edits travel both ways and merge per field', async () => {
    const fb = fakeFirebase();
    const A = createSync({ storage: mem(), fetch: fb.fetch, EventSource: fb.EventSource, seed: SEED, ask: async () => 'ok' });
    expect((await A.start(URL0, CODE)).ok).toBe(true);
    expect(Object.keys(fb.get('/trips/' + CODE + '/v2/r')).length).toBeGreaterThan(5);
    const B = createSync({ storage: mem(), fetch: fb.fetch, EventSource: fb.EventSource, seed: {}, ask: async () => 'ok' });
    expect((await B.start(URL0, CODE)).ok).toBe(true);
    expect(B.view()).toEqual(A.view());
    // both edit different fields of the same expense
    const x = JSON.parse(A.view()['exp/17000000000000']);
    A.write([['exp/' + x.id, { ...x, n: '改名' }]]); await wait(60);
    B.write([['exp/' + x.id, { ...x, p: 1, s: 'both' }]]); await wait(60);
    const cloud = JSON.parse(fb.get('/trips/' + CODE + '/v2/r/exp/' + x.id).d);
    expect(cloud.n).toBe('改名'); expect(cloud.p).toBe(1);
  });
  it('delete wins, and a deleted record is not brought back by an edit', async () => {
    const fb = fakeFirebase();
    const A = createSync({ storage: mem(), fetch: fb.fetch, EventSource: fb.EventSource, seed: SEED, ask: async () => 'ok' });
    await A.start(URL0, CODE);
    const B = createSync({ storage: mem(), fetch: fb.fetch, EventSource: fb.EventSource, seed: {}, ask: async () => 'ok' });
    await B.start(URL0, CODE);
    const k = Object.keys(A.view()).find(k => k.startsWith('pk/'));
    const v = JSON.parse(A.view()[k]);
    A.write([[k, null]]); await wait(60);
    B.write([[k, { ...v, d: true }]]); await wait(80);
    const rec = fb.get('/trips/' + CODE + '/v2/r/pk/' + k.slice(3));
    expect(rec.del).toBe(true);
    expect(B.S.cf.some(c => c.why === 'deleted-by-other')).toBe(true);
    // explicit restore brings it back
    A.write([[k, v, { restore: true }]]); await wait(60);
    expect(fb.get('/trips/' + CODE + '/v2/r/pk/' + k.slice(3)).del).toBeUndefined();
  });
  it('offline edits wait in the outbox and survive a restart', async () => {
    const fb = fakeFirebase(); const st = mem();
    let down = false; const f2 = (u, o) => (down ? Promise.reject(new TypeError('offline')) : fb.fetch(u, o));
    const A = createSync({ storage: st, fetch: f2, EventSource: fb.EventSource, seed: SEED, ask: async () => 'ok' });
    await A.start(URL0, CODE);
    down = true;
    A.write([['exp/123', { id: '123', n: '離線記的', a: 500, c: '¥', k: '飲食', d: '2026-12-20', p: 0, s: 'both' }]]);
    await wait(60);
    expect(A.pending()).toBe(1);
    A.stop();
    down = false;
    const A2 = createSync({ storage: st, fetch: f2, EventSource: fb.EventSource, seed: {}, ask: async () => 'ok' });
    expect(A2.pending()).toBe(1);
    expect(JSON.parse(A2.view()['exp/123']).n).toBe('離線記的');
    await A2.start(URL0, CODE); await wait(80);
    expect(A2.pending()).toBe(0);
    expect(JSON.parse(fb.get('/trips/' + CODE + '/v2/r/exp/123').d).n).toBe('離線記的');
  });
  it('refuses weak codes and databases this site may not use', async () => {
    const fb = fakeFirebase();
    const A = createSync({ storage: mem(), fetch: fb.fetch, EventSource: fb.EventSource, seed: SEED, envCheck: u => (u.includes('prod') ? '不能連正式資料庫' : '') });
    expect((await A.start(URL0, 'short')).ok).toBe(false);
    expect((await A.start('https://prod.example', CODE)).msg).toBe('不能連正式資料庫');
  });
});

import SEED17 from './seed-v17.json';
import { v18Writes } from '../src/lib/v18plan.js';
describe('v18 itinerary update', () => {
  const apply = (R, ch) => { const o = { ...R }; for (const [k, v] of ch) o[k] = cj(v); return o; };
  it('a phone that started on the v17 plan ends up with the same days as a fresh phone', () => {
    const R = apply(SEED17, v18Writes(SEED17));
    for (const d of DAYS) {
      const a = daySpots(R, d).map(p => p.id + ' ' + (p.tm || '').slice(0, 5));
      const b = daySpots(SEED, d).map(p => p.id + ' ' + (p.tm || '').slice(0, 5));
      expect(a).toEqual(b);
    }
  });
  it('runs to nothing on a fresh phone, and keeps a time the user changed', () => {
    expect(v18Writes(SEED)).toEqual([]);
    const R0 = { ...SEED17, 'ed/25': cj({ tm: '19:30' }) };
    const R = apply(R0, v18Writes(R0));
    expect(daySpots(R, '2026-12-24').find(p => p.id === '25').tm).toBe('19:30');
  });
});
