// Usage: node tests/sync-sim/run.js [label] [testId ...]
// Runs every test against a fresh mock database and fresh phones; writes a markdown report.
'use strict';
const fs = require('fs');
const path = require('path');
const { createServer } = require('./server');
const { launch } = require('./lib');
const TESTS = [...require('./tests'), ...require('./v2'), ...require('./ui'), ...require('./r0b'), ...require('./r1'), ...require('./v14')];

(async () => {
  const label = process.argv[2] || 'run';
  const only = process.argv.slice(3);
  const S = await createServer().listen();
  const br = await launch();
  const rows = [];
  for (const t of TESTS) {
    if (only.length && !only.includes(t.id)) continue;
    S.reset();
    if (t.legacyOnly && fs.existsSync(path.join(process.env.SITE_DIR || path.resolve(__dirname, '../..'), 'sync-v2.js'))) {
      const row = { ...t, status: 'N/A', detail: t.legacyOnly, ms: 0 }; rows.push(row);
      console.log(`N/A     ${t.id.padEnd(6)} ${t.title}\n        ${row.detail}`); continue;
    }
    const before = new Set(br.contexts());
    let r;
    const t0 = Date.now();
    try { r = await Promise.race([t.run(br, S), new Promise((_, j) => setTimeout(() => j(new Error('timeout 120s')), 120000))]); }
    catch (e) { r = { status: 'ERROR', detail: String(e.message || e).split('\n')[0] }; }
    for (const c of br.contexts()) if (!before.has(c)) await c.close().catch(() => {});
    S.dropStreams();
    const row = { ...t, ...r, ms: Date.now() - t0 };
    rows.push(row);
    console.log(`${row.status.padEnd(7)} ${t.id.padEnd(6)} ${t.title}\n        ${row.detail}`);
  }
  await br.close(); await S.close();
  const sha = require('child_process').execSync('git rev-parse --short HEAD', { cwd: path.resolve(__dirname, '../..') }).toString().trim();
  const md = [`# 同步模擬測試結果：${label}`, '',
    `- 測試時間：${new Date().toISOString()}`, (process.env.SITE_LABEL ? `- 受測網站檔案：${process.env.SITE_LABEL}（測試工具版本 commit ${sha}）` : `- 程式版本：commit ${sha}（加上工作區未提交的修改，如有）`),
    '- 環境：本機模擬 Firebase（`tests/sync-sim/server.js`）＋ 兩到三個獨立瀏覽器（Chromium），**不是真實 Firebase、不是真手機**', '',
    '| 結果 | 編號 | 問題 | 測試 | 說明 |', '|---|---|---|---|---|',
    ...rows.map(r => `| ${r.status === 'PASS' ? '✅ PASS' : r.status === 'FAIL' ? '❌ FAIL' : r.status === 'BLOCKED' ? '⏸ BLOCKED' : r.status === 'N/A' ? '➖ 不適用' : '⚠️ ' + r.status} | ${r.id} | ${r.issue} | ${r.title} | ${String(r.detail).replace(/\|/g, '／')} |`), ''];
  const out = path.resolve(__dirname, '../../docs/test-results');
  fs.mkdirSync(out, { recursive: true });
  const f = path.join(out, `${label}.md`);
  fs.writeFileSync(f, md.join('\n'));
  console.log('\n報告：' + path.relative(path.resolve(__dirname, '../..'), f));
})().catch(e => { console.error(e); process.exit(1); });
