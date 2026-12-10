// one-off probe: tap an itinerary name with a finger (WebKit) and log what happens. Read-only test browser storage.
const pw = require('playwright');
(async () => { const URL0 = process.env.SITE; const br = await pw.webkit.launch();
  for (const touch of [true, false]) {
  const c = await br.newContext({ viewport: { width: 390, height: 844 }, hasTouch: touch, serviceWorkers: 'block' }); const p = await c.newPage();
  await p.goto(URL0); await p.waitForFunction(() => typeof M === 'object' && document.querySelectorAll('nav button').length >= 4); await p.waitForTimeout(1500);
  await p.click('#tab-plan'); await p.click('.date-btn[data-day="2026-12-20"]'); await p.waitForTimeout(400);
  await p.evaluate(() => { window.__ev = []; ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup', 'click'].forEach(t => addEventListener(t, e => window.__ev.push(t + ':' + (e.target.className || e.target.tagName) + (e.defaultPrevented ? '!' : '')), true)); const so = HTMLDialogElement.prototype.showModal; HTMLDialogElement.prototype.showModal = function () { window.__ev.push('showModal'); return so.apply(this, arguments); }; const cl = HTMLDialogElement.prototype.close; HTMLDialogElement.prototype.close = function () { window.__ev.push('close ' + new Error().stack.split('\n')[1]); return cl.apply(this, arguments); }; });
  const r = await p.evaluate(() => { const e = document.querySelectorAll('#dayMain .timeline .place .pname')[1]; window.scrollTo({ top: scrollY + e.getBoundingClientRect().top - 300, behavior: 'instant' }); const b = e.getBoundingClientRect(); return { x: b.left + 10, y: b.top + b.height / 2 }; });
  await p.waitForTimeout(200);
  if (touch) await p.touchscreen.tap(r.x, r.y); else await p.mouse.click(r.x, r.y);
  await p.waitForTimeout(600);
  console.log(URL0, touch ? 'touch' : 'mouse', JSON.stringify(await p.evaluate(() => ({ open: document.getElementById('dlg').open, ev: window.__ev }))));
  await c.close(); }
  await br.close(); })();
