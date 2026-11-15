import { createRequire } from 'node:module';
const require = createRequire('/Users/markus/.claude/skills/prodvid/scripts/package.json');
const { chromium } = require('playwright-core');
// Captures the label renders in assets/ from the dev app (dev@labeleur.test).
// Usage: node capture.mjs assets  (Labeleur dev mode on :8081; requests to :8080 are routed there so the Keycloak redirect URI still matches)
const out = process.argv[2] ?? 'assets';
const b = await chromium.launch({args:['--hide-scrollbars','--force-color-profile=srgb']});
const ctx = await b.newContext({ viewport: { width: 1600, height: 960 }, deviceScaleFactor: 3 });
await ctx.route('http://localhost:8080/**', async r => { const req=r.request(); const resp = await r.fetch({url: req.url().replace(':8080',':8081'), headers:{...req.headers(), host:'localhost:8080'}, maxRedirects:0}); await r.fulfill({response: resp}); });
const p = await ctx.newPage();
await p.goto('http://localhost:8080/');
await p.waitForTimeout(2500);
await p.screenshot({ path: `${out}/landing.png` });
await p.goto('http://localhost:8080/login');
await p.fill('#username', 'dev@labeleur.test');
await p.fill('#password', 'labeleur-dev');
await p.click('[type=submit]');
await p.waitForURL(/localhost:8080.*code=/); await p.goto(p.url()); for (let i=0;i<5 && /code=|\/login/.test(p.url());i++){await p.waitForTimeout(1000);} if (!(await p.$('.rail'))) await p.goto('http://localhost:8080/'); console.log(p.url()); await p.waitForSelector('.rail', { timeout: 20000 });
await p.waitForTimeout(2000);
const kinds = ['Address','Asset tag','Storage location','Case contents','Food date','Sign'];
const lab = '.stage [role=img][aria-label$="selected"]';
for (const k of kinds) {
  await p.click(`.rail button:has-text("${k}")`);
  await p.waitForTimeout(1500);
  const n = k.split(' ')[0].toLowerCase();
  await (await p.$(lab)).screenshot({ path: `${out}/label-${n}.png` });
  if (n==='address'||n==='asset'||n==='food') {
    await p.click('.seg button:has-text("Print dots")'); await p.waitForTimeout(1200);
    await (await p.$(lab)).screenshot({ path: `${out}/dots-${n}.png` });
    if (n==='address') await p.screenshot({ path: `${out}/app-dots.png` });
    await p.click('.seg button:has-text("Preview")'); await p.waitForTimeout(800);
  }
}
await b.close();
