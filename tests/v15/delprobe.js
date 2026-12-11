// one-off probe (WebKit): open an itinerary item's delete confirm and screenshot it. Fresh test browser only.
const pw = require('playwright'); const fs = require('fs');
(async () => { const br = await pw.webkit.launch(); fs.mkdirSync('probe', { recursive: true });
  for (const [w, z, cs] of [[390, 1, 'light'], [390, 1, 'dark'], [375, 1.25, 'light']]) {
    const c = await br.newContext({ viewport: { width: Math.round(w / z), height: Math.round(844 / z) }, deviceScaleFactor: z, colorScheme: cs, hasTouch: true, serviceWorkers: 'block' }); const p = await c.newPage();
    await p.goto(process.env.SITE); await p.waitForFunction(() => typeof M === 'object' && document.querySelectorAll('nav button').length >= 4); await p.waitForTimeout(1500);
    await p.click('#dayMain .timeline .place .pname'); await p.waitForTimeout(500);
    await p.screenshot({ path: `probe/ed-${w}-${z}-${cs}.png` });
    const t = await p.evaluate(() => { const b = document.querySelector('#dlg [data-pdel]'); b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await p.waitForTimeout(300); await p.touchscreen.tap(t.x, t.y); await p.waitForTimeout(600);
    console.log(w, z, cs, JSON.stringify(await p.evaluate(() => { const d = document.getElementById('dlg'); return { open: d.open, k: d.dataset.k, btn: [...d.querySelectorAll('button')].map(b => { const r = b.getBoundingClientRect(), s = getComputedStyle(b); return b.textContent.trim() + ' ' + Math.round(r.left) + ',' + Math.round(r.top) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' ' + s.backgroundColor + '/' + s.color + ' vis=' + s.visibility + ' op=' + s.opacity; }), vh: innerHeight, dlg: (r => [Math.round(r.top), Math.round(r.height)])(d.getBoundingClientRect()) }; })));
    await p.screenshot({ path: `probe/del-${w}-${z}-${cs}.png` }); await c.close(); }
  await br.close(); })();
