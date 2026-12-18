// End-to-end walk through the app on a 10-inch landscape tablet viewport.
// Needs: a static server on :8090 serving app/, and playwright-core (or playwright).
// Usage: CHROME_PATH=/usr/bin/google-chrome node tests/e2e.browser.mjs [outdir]
import { mkdirSync } from 'node:fs';
let chromium;
try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = await import('playwright-core')); }
const out = process.argv[2] || 'docs/screenshots';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5, hasTouch: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('dialog', (d) => d.accept());
let n = 0;
const shot = async (name, full = false) => {
  await page.evaluate(() => { document.getElementById('toast').hidden = true; document.getElementById('flash').hidden = true; });
  await page.screenshot({ path: `${out}/${String(++n).padStart(2, '0')}-${name}.png`, fullPage: full });
};
const click = (sel) => page.locator(sel).first().click();
const assert = (c, msg) => { if (!c) { console.error('FAIL', msg); process.exitCode = 1; } else console.log('ok  ', msg); };

await page.goto('http://localhost:8090/');
await page.waitForSelector('.nav-btn');
assert(await page.locator('.banner').count() === 1, 'empty board offers the demo');
await click('[data-act=demo]');
await page.waitForFunction(() => document.getElementById('clock').textContent.includes('DEMO'));
assert(await page.locator('.tile').count() === 20, 'board shows 20 stations');
assert(await page.locator('.tile.bottleneck').count() >= 1, 'a bottleneck station is flagged red');
await shot('board');

// Board in Swahili
await click('[data-lang=sw]');
await page.waitForTimeout(300);
assert((await page.textContent('.nav')).includes('Ubao wa laini'), 'Swahili navigation');
await shot('board-sw');
await click('[data-lang=en]');

// Big screen
await click('[data-act=big]');
await shot('board-bigscreen');
await click('[data-act=big]');

// Rebalance
await click('[data-go=balance]');
await page.waitForSelector('.limit');
const sugCount = await page.locator('.sug').count();
assert(sugCount >= 1, `rebalance suggestions shown (${sugCount})`);
await page.locator('.sug details').first().evaluate((d) => { d.open = true; });
await shot('rebalance');
const firstText = await page.textContent('.sug-text');
await click('[data-apply="0"]');
assert((await page.textContent('.moves')).includes(firstText.slice(0, 20)), 'applied move logged');
await shot('rebalance-applied');

// Scan: pick operator, then scan coupons via the hand-scanner box
await click('[data-go=scan]');
await click('[data-pick]:nth-child(7)');
await page.waitForSelector('.who');
await page.fill('#wedge', 'LB1|C|PL-100|C12-001|P05|10');
await page.press('#wedge', 'Enter');
await page.waitForSelector('#flash.ok');
assert((await page.textContent('#flash')).includes('+10'), 'coupon scan accepted with +10');
await page.waitForTimeout(150);
await shot('scan-ok');
await page.fill('#wedge', 'LB1|C|PL-100|C12-001|P05|10');
await page.press('#wedge', 'Enter');
await page.waitForSelector('#flash.bad');
assert((await page.textContent('#flash')).includes('Already scanned'), 'duplicate coupon rejected');
await page.screenshot({ path: `${out}/${String(++n).padStart(2, '0')}-scan-duplicate.png` });
await page.fill('#wedge', 'LB1|O|OP13');
await page.press('#wedge', 'Enter');
await page.waitForTimeout(200);
assert((await page.textContent('.who h2')).includes('Beatrice'), 'badge scan switches operator');
await page.waitForTimeout(1200);
await shot('scan-station');
await click('[data-act=change-op]');
await shot('scan-pick');

// Paper entry
await click('[data-go=paper]');
await click('[data-paper-op]:nth-child(3)');
await click('[data-qset="20"]');
await click('[data-act=paper-save]');
await page.waitForTimeout(300);
assert((await page.textContent('.paper-grid .moves')).includes('+20'), 'paper line saved');
await shot('paper');

// Tickets
await click('[data-go=tickets]');
await click('[data-act=make-tix]');
await page.waitForSelector('.ok-line');
assert((await page.textContent('.ok-line')).includes('12 bundles'), 'tickets: 120 pcs / 10 = 12 bundles');
await shot('tickets');

// Report at end of shift
await click('[data-go=setup]');
await shot('setup');
await click('[data-act=demo-end]');
await page.waitForSelector('.top3 li');
assert(await page.locator('.top3 li').count() === 3, 'report lists top 3 bottlenecks');
await shot('report', true);
// The WhatsApp image
const png = await page.evaluate(async () => {
  const m = await import('./js/report-image.js');
  const E = await import('./js/engine.js');
  const seed = await import('./js/seed.js');
  const i18n = await import('./js/i18n.js');
  const { S } = window.__lb;
  const n = new Date(Date.now() + S.clockOffset);
  const r = E.dayReport({ moves: S.moves, line: S.line, operations: S.operations, operators: S.operators, events: S.scans.filter((e) => e.scanned_at <= n.toISOString()), openingWip: S.line.opening_wip }, n, n);
  return m.drawReportImage(r, { line: S.line, factory: seed.FACTORY, style: seed.STYLE, operations: S.operations, t: i18n.t, L: i18n.L }).toDataURL('image/png');
});
const fs = await import('node:fs');
fs.writeFileSync(`${out}/${String(++n).padStart(2, '0')}-whatsapp-report.png`, Buffer.from(png.split(',')[1], 'base64'));
assert(png.length > 20000, 'WhatsApp report image drawn');

// Offline: reload with network off, app still opens from the service worker
await page.goto('http://localhost:8090/');
await page.waitForTimeout(800);
await ctx.setOffline(true);
await page.reload();
await page.waitForSelector('.nav-btn', { timeout: 5000 }).then(() => assert(true, 'opens offline'), () => assert(false, 'opens offline'));
await ctx.setOffline(false);

assert(errors.length === 0, `no console errors ${errors.join(' | ')}`);
await browser.close();
