// Browser smoke test: starts the dev server, opens the sample album, goes down to the street,
// opens the character panel, walks, and goes back to the globe. Fails on any page error or if
// the street doesn't open in time. Screenshots go to tests/screens/ (not committed).
//
// Needs Playwright with a Chromium (`npm i -D playwright && npx playwright install chromium`
// on a machine without it). Run: npm run test:smoke
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch {
  console.error('Playwright is not installed: npm i -D playwright && npx playwright install chromium');
  process.exit(2);
}

const PORT = 5199;
const out = new URL('./screens/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });

// Started in its own process group so the whole server can be stopped at the end.
const server = spawn(process.execPath, [new URL('../node_modules/vite/bin/vite.js', import.meta.url).pathname, '--port', String(PORT), '--strictPort'], { stdio: 'pipe', detached: true });
const ready = new Promise((res, rej) => {
  server.stdout.on('data', (d) => { if (String(d).includes(`${PORT}`)) res(); });
  server.on('exit', (c) => rej(new Error(`vite exited ${c}`)));
  setTimeout(() => rej(new Error('vite did not start')), 30000);
});

const errors = [];
const step = (name) => console.log(`• ${name}`);
let browser;
try {
  await ready;
  // Software WebGL so it runs on machines without a GPU too.
  browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
  page.on('pageerror', (e) => errors.push(e.message));

  step('globe and sample album');
  await page.goto(`http://localhost:${PORT}/`);
  await page.waitForSelector('.item', { timeout: 60000 });
  await page.click('.item >> nth=0');
  await page.waitForTimeout(1000);

  step('down to the street');
  const t0 = Date.now();
  await page.click('#v-street');
  await page.waitForFunction(() => window.__street, null, { timeout: 60000 });
  console.log(`  street opened in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  await page.waitForTimeout(1500);
  const game = page.locator('[data-nav="game"]');
  try { await game.click({ timeout: 40000 }); } catch { /* the mode was already chosen */ }
  await page.screenshot({ path: out + 'street.png' });

  step('character panel');
  await page.click('[data-act="avatar"]');
  await page.click('[data-preset="3"]');
  await page.waitForTimeout(800);
  await page.screenshot({ path: out + 'character.png' });
  await page.keyboard.press('Escape');

  step('walk');
  const before = await page.evaluate(() => window.__street.debug.player.position.toArray());
  await page.keyboard.down('KeyW'); await page.waitForTimeout(1500); await page.keyboard.up('KeyW');
  const after = await page.evaluate(() => window.__street.debug.player.position.toArray());
  if (Math.hypot(after[0] - before[0], after[2] - before[2]) < 0.5) errors.push('the character did not move');
  await page.screenshot({ path: out + 'walk.png' });

  step('back to the globe');
  await page.click('[data-act="exit"]');
  await page.waitForFunction(() => document.getElementById('street').hidden, null, { timeout: 10000 });
} catch (e) {
  errors.push(e.message);
} finally {
  await browser?.close();
  try { process.kill(-server.pid); } catch { server.kill(); }
}

if (errors.length) {
  console.error(`\n✗ smoke test failed:\n  ${errors.join('\n  ')}`);
  process.exit(1);
}
console.log(`\n✓ smoke test passed (screenshots in tests/screens/)`);
process.exit(0);
