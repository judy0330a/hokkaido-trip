// Reads env.js (the single place where the test/dev Firebase projects are written down) for the deploy workflows.
//   node scripts/env-cfg.js development|staging   -> prints project=... and dburl=... (for $GITHUB_OUTPUT)
//   node scripts/env-cfg.js check                 -> fails if the two environments share a project or database
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const win = {}; vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../env.js'), 'utf8'), { window: win, location: { hostname: '' }, URL });
const C = win.HK_ENV_CFG, a = process.argv[2];
if (a === 'check') {
  const d = C.development, s = C.staging, bad = [];
  if (d.project && d.project === s.project) bad.push('開發與測試用了同一個 Firebase 專案');
  if (d.dbUrl && d.dbUrl === s.dbUrl) bad.push('開發與測試用了同一個資料庫');
  for (const [n, c] of Object.entries(C)) if (c.dbUrl && c.project && !new URL(c.dbUrl).hostname.startsWith(c.project + '-')) bad.push(`${n} 的資料庫網址不屬於專案 ${c.project}`);
  if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
  console.log('ok'); process.exit(0);
}
const c = C[a]; if (!c) { console.error('unknown environment ' + a); process.exit(2); }
console.log('project=' + c.project); console.log('dburl=' + c.dbUrl);
