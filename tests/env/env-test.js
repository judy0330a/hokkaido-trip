// Unit test of env.js: which site is which environment, and which databases each may use.
// Runs env.js in a sandbox with a fake address and fake fetch/EventSource. Usage: node tests/env/env-test.js
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const SRC = fs.readFileSync(path.resolve(__dirname, '../../env.js'), 'utf8');
function load(host, cfg) {
  const calls = [];
  const win = { fetch: u => { calls.push(u); return Promise.resolve('ok'); }, EventSource: function (u) { calls.push('ES ' + u); } };
  const src = cfg ? SRC.replace(/var CFG = \{[\s\S]*?\n  \};/, 'var CFG = ' + JSON.stringify(cfg) + ';') : SRC;
  const ctx = { window: win, location: { hostname: host }, URL, Promise, TypeError };
  vm.runInNewContext(src, ctx);
  return { E: win.HK_ENV, win, calls };
}
const CFG = { development: { project: 'hk-dev-x1', dbUrl: 'https://hk-dev-x1-default-rtdb.asia-southeast1.firebasedatabase.app', label: '開發版', color: '#000' },
  staging: { project: 'hk-stg-x1', dbUrl: 'https://hk-stg-x1-default-rtdb.asia-southeast1.firebasedatabase.app', label: '測試版', color: '#000' } };
const PROD_DB = 'https://some-real-project-default-rtdb.firebaseio.com';
const rows = []; const t = (name, ok, detail) => rows.push({ name, ok: !!ok, detail });
(async () => {
  let r = load('judy0330a.github.io', CFG);
  t('正式網址 → production、不限制任何資料庫、不改 fetch', r.E.name === 'production' && r.E.check(PROD_DB) === '' && r.E.check(CFG.staging.dbUrl) === '' && !r.E.blocked, r.E.name);
  for (const [n, c] of Object.entries(CFG)) for (const host of [c.project + '.web.app', c.project + '.firebaseapp.com']) {
    r = load(host, CFG);
    const other = n === 'staging' ? CFG.development.dbUrl : CFG.staging.dbUrl;
    t(`${host} → ${n}`, r.E.name === n, r.E.name);
    t(`${host}：自己的資料庫可以`, r.E.check(c.dbUrl) === '', r.E.check(c.dbUrl));
    t(`${host}：正式資料庫拒絕`, r.E.check(PROD_DB) !== '', r.E.check(PROD_DB));
    t(`${host}：另一個環境的資料庫拒絕`, r.E.check(other) !== '', r.E.check(other));
    let rej = 0; await r.win.fetch(PROD_DB + '/trips/x.json').catch(() => rej++);
    let es = 0; try { new r.win.EventSource(PROD_DB + '/trips/x.json'); } catch (_) { es++; }
    await r.win.fetch(c.dbUrl + '/trips/x.json'); await r.win.fetch('https://' + host + '/index.html');
    t(`${host}：底層 fetch/EventSource 連正式資料庫被擋、自己的可通`, rej === 1 && es === 1 && r.calls.length === 2 && !r.calls.some(x => x.includes('some-real')), JSON.stringify(r.calls));
  }
  r = load('hk-stg-x1.web.app', { development: { project: '', dbUrl: '' }, staging: { project: 'hk-stg-x1', dbUrl: '' } });
  t('測試網站尚未設定資料庫 → 不能同步任何資料庫', r.E.name === 'staging' && r.E.check(PROD_DB) !== '' && r.E.check(CFG.staging.dbUrl) !== '', r.E.check(PROD_DB));
  r = load('someone-else.example.com', CFG);
  t('不認得的網址 → 不能同步任何資料庫', r.E.name === 'unknown' && r.E.check(PROD_DB) !== '' && r.E.check(CFG.staging.dbUrl) !== '', r.E.name);
  r = load('judy0330a.github.io.evil.com', CFG);
  t('仿冒網址（github.io.evil.com）→ 不是正式版', r.E.name === 'unknown', r.E.name);
  r = load('localhost', CFG);
  t('本機測試 → 只能連本機模擬資料庫', r.E.name === 'local' && r.E.check('https://localhost:9000') === '' && r.E.check(PROD_DB) !== '', r.E.name);
  for (const x of rows) console.log(`${x.ok ? 'PASS' : 'FAIL'}  ${x.name}${x.ok ? '' : '  ← ' + x.detail}`);
  const bad = rows.filter(x => !x.ok).length;
  console.log(`\n${rows.length - bad}/${rows.length} PASS`);
  process.exit(bad ? 1 : 0);
})();
