// Two-phone helpers on top of the mock server. Each "phone" is an isolated browser context
// (own localStorage), so closing and reopening one keeps its data like a real phone.
'use strict';
const { chromium } = require('playwright');
const ROOM = 'hokkaido-sim-room-01';

async function launch() { return chromium.launch(); }

async function phone(browser, S, tag, storageState) {
  const ctx = await browser.newContext({
    viewport: { width: 400, height: 800 }, ignoreHTTPSErrors: true, serviceWorkers: 'block',
    extraHTTPHeaders: { 'x-test-phone': tag }, storageState: storageState || undefined,
  });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(S.origin + '/index.html');
  await p.waitForFunction(() => typeof M === 'object' && typeof startSync === 'function');
  await p.waitForTimeout(300);
  const ph = { tag, ctx, p, errors, S };
  // if sync was on before, the app reconnects by itself; wait for it
  if (await p.evaluate(() => !!(M.sy && M.sy.on && M.sy.url))) await waitSynced(ph);
  return ph;
}

async function waitSynced(ph, ms = 8000) {
  await ph.p.waitForFunction(() => typeof SY === 'object' && SY.on && ((SY.es && SY.es.readyState === 1) || (window.__v2 && __v2.es && __v2.es.readyState === 1)), null, { timeout: ms });
  await ph.p.waitForTimeout(400);
}

async function enableSync(ph, answer = 'ok') {
  await ph.p.evaluate(([u, c]) => { M.sy = { url: u, code: c, on: true }; sv(); window.__es = startSync(); }, [ph.S.origin, ROOM]);
  // the new version asks before joining or creating cloud data: answer like a person would
  const t0 = Date.now();
  while (Date.now() - t0 < 8000) {
    if (await ph.p.$('#v2dlg[open] [data-v2a]')) { await ph.p.click(`#v2dlg[open] [data-v2a="${answer}"]`); }
    if (await ph.p.evaluate(() => typeof SY === 'object' && SY.on && ((SY.es && SY.es.readyState === 1) || (window.__v2 && __v2.es && __v2.es.readyState === 1)))) break;
    await ph.p.waitForTimeout(100);
  }
  await waitSynced(ph);
}
/** answer an open new-version dialog (join / restore / invite) */
async function answer(ph, a = 'ok', ms = 4000) {
  await ph.p.waitForSelector('#v2dlg[open] [data-v2a]', { timeout: ms });
  await ph.p.click(`#v2dlg[open] [data-v2a="${a}"]`); await ph.p.waitForTimeout(200);
}

/** close the phone like quitting the app; returns its saved storage to reopen later */
async function quit(ph) { const st = await ph.ctx.storageState(); await ph.ctx.close(); return st; }

/** network off/on for one phone (also cuts its live stream) */
async function offline(ph, on) {
  await ph.ctx.setOffline(on);
  if (on) ph.S.dropStreams(ph.tag);
  await ph.p.waitForTimeout(300);
}

/** poll until fn() is truthy (node side), else return last value */
async function until(fn, ms = 4000, step = 100) {
  const t0 = Date.now(); let v;
  while (Date.now() - t0 < ms) { v = await fn(); if (v) return v; await new Promise(r => setTimeout(r, step)); }
  return v;
}

const decK = x => String(x).replace(/%([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
/** cloud data as the app sees it. New format (v2/r/{type}/{id} = {d,v,...}) is unpacked; old format is read as-is. */
function cloud(S, sub) {
  const root = S.get('/trips/' + ROOM) || {};
  if (!(root.v2 && root.v2.r)) return S.get('/trips/' + ROOM + (sub ? '/' + sub : ''));
  const t = {};
  for (const ty in root.v2.r) for (const id in root.v2.r[ty]) { const r = root.v2.r[ty][id]; if (!r || r.del) continue; (t[decK(ty)] = t[decK(ty)] || {})[decK(id)] = JSON.parse(r.d); }
  if (!sub) return t;
  let o = t; for (const k of sub.split('/')) { if (o == null || typeof o !== 'object') return undefined; o = o[k]; }
  return o;
}
/** the raw v2 record (with version, tombstone fields) */
const rec = (S, key) => { const i = key.indexOf('/'); return S.get('/trips/' + ROOM + '/v2/r/' + key.slice(0, i) + '/' + key.slice(i + 1).replace(/[%.$#\[\]\/]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0'))); };

// ---- app actions through the app's own code paths ----
const act = {
  /** new expense through the quick-add save function */
  async addExpense(ph, { n = '測試', a = 1000, c = '¥', k = '飲食', d = '2026-12-20', p = 0, s = 'both' } = {}) {
    return ph.p.evaluate(o => { const x = { id: '' + Date.now() + Math.floor(Math.random() * 1000), ...o }; M.exp.unshift(x); sv(); return x.id; }, { n, a, c, k, d, p, s });
  },
  /** edit an expense through the real edit dialog */
  async editExpenseUI(ph, id, fields) {
    await ph.p.evaluate(i => openExp(i), id);
    for (const [f, v] of Object.entries(fields)) {
      const sel = '#x_' + f;
      const tag = await ph.p.$eval(sel, e => e.tagName);
      if (tag === 'SELECT' || (await ph.p.$eval(sel, e => e.type)) === 'hidden') await ph.p.$eval(sel, (e, v) => { e.value = v; }, String(v));
      else await ph.p.fill(sel, String(v));
    }
    await ph.p.click('#dlg [data-xsave]');
    await ph.p.waitForTimeout(300);
  },
  /** delete an expense through the real dialog (two taps) */
  async deleteExpenseUI(ph, id) {
    await ph.p.evaluate(i => openExp(i), id);
    await ph.p.click('#dlg [data-xdel]'); await ph.p.waitForTimeout(150);
    await ph.p.click('#dlg [data-xdel]'); await ph.p.waitForTimeout(300);
  },
  async gotoList(ph, mt = 'pk', ow = 'b') {
    await ph.p.click('nav button:has-text("清單")'); await ph.p.waitForTimeout(200);
    if (mt === 'sh') { await ph.p.click('[data-mt="sh"]'); await ph.p.waitForTimeout(150); }
    if (ow) { const b = await ph.p.$(`[data-ow="${ow}"]`); if (b) { await b.click(); await ph.p.waitForTimeout(150); } }
  },
  /** tick a checklist item by its text through the real button */
  async tickUI(ph, mt, text) {
    await act.gotoList(ph, mt, null);
    const i = await ph.p.evaluate(([k, t]) => M[k].findIndex(x => x.t === t), [mt, text]);
    if (!(await ph.p.$('[data-ow]'))) { // older version without owner filter buttons
      const b = await ph.p.$(`[data-lt="${mt}|${i}"]`);
      if (b) { await b.click(); await ph.p.waitForTimeout(300); return true; }
      return false;
    }
    for (const ow of ['b', '0', '1']) {
      await ph.p.click(`[data-ow="${ow}"]`); await ph.p.waitForTimeout(100);
      const b = await ph.p.$(`#memoBox .row:not(.ownhide) [data-lt="${mt}|${i}"]`);
      if (b) { await b.click(); await ph.p.waitForTimeout(300); return true; }
    }
    return false;
  },
};

module.exports = { launch, phone, enableSync, waitSynced, quit, offline, until, cloud, rec, answer, act, ROOM };
