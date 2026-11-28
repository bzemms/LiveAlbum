// Browser smoke test: starts the dev server and, on a desktop screen and on iPhone screens,
// opens the sample album, goes down to the street, opens the character panel, walks and goes
// back to the globe. On every screen it also checks the layout: no sideways scrolling, every
// control inside the screen, and no two controls on top of each other.
// Fails on any page error, layout problem, or if the street doesn't open in time.
// Screenshots go to tests/screens/<screen>-<step>.png (not committed).
//
// Needs Playwright with a Chromium (`npm i -D playwright && npx playwright install chromium`
// on a machine without it). Run: npm run test:smoke   (one screen: npm run test:smoke -- iphone-se)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const require = createRequire(import.meta.url);
let chromium, devices;
try { ({ chromium, devices } = require('playwright')); } catch {
  console.error('Playwright is not installed: npm i -D playwright && npx playwright install chromium');
  process.exit(2);
}

// iPhone profiles use Safari's visible area (screen minus the browser bars), touch and the
// iPhone user agent; they run in Chromium, so WebKit-only quirks still need a real iPhone.
const iphone = (name) => {
  if (!devices[name]) { console.error(`Playwright has no "${name}" device: update Playwright (npm i -D playwright@latest).`); process.exit(2); }
  const { defaultBrowserType, ...d } = devices[name];
  return d;
};
const SCREENS = {
  desktop: { viewport: { width: 1280, height: 760 } },
  'iphone-se': iphone('iPhone SE (3rd gen)'),
  'iphone-15-pro': iphone('iPhone 15 Pro'),
  'iphone-15-pro-max': iphone('iPhone 15 Pro Max'),
  'iphone-landscape': iphone('iPhone 15 Pro landscape'),
  'iphone-max-landscape': iphone('iPhone 15 Pro Max landscape'), // wider than 760px
};
const only = process.argv[2];
const screens = Object.entries(SCREENS).filter(([n]) => !only || n === only);
if (!screens.length) { console.error(`No screen named "${only}". Screens: ${Object.keys(SCREENS).join(', ')}`); process.exit(2); }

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

// Layout check, run in the page: the visible controls in `sels` must sit inside the screen and
// must not overlap one another (by more than a couple of pixels).
function layoutProblems(sels) {
  const W = innerWidth, H = innerHeight, problems = [];
  if (document.documentElement.scrollWidth > W + 1) problems.push(`page scrolls sideways (${document.documentElement.scrollWidth} > ${W})`);
  const seen = (el) => {
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (e.hidden || cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return false;
    }
    return true;
  };
  const boxes = [];
  for (const sel of sels) {
    for (const el of document.querySelectorAll(sel)) {
      if (!seen(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) problems.push(`${sel} goes off the screen (${Math.round(r.left)},${Math.round(r.top)} → ${Math.round(r.right)},${Math.round(r.bottom)} on ${W}×${H})`);
      boxes.push({ sel, r, el });
    }
  }
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i].r, b = boxes[j].r;
    const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left), oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (boxes[i].el.contains(boxes[j].el) || boxes[j].el.contains(boxes[i].el)) continue; // one is part of the other
    if (ox > 2 && oy > 2) problems.push(`${boxes[i].sel} overlaps ${boxes[j].sel}`);
  }
  return problems;
}
const STREET_UI = ['.st-actions', '.st-place', '.st-radar', '.st-album', '.st-strip', '.st-help', '.st-joy', '.st-prompt', '.st-count', '.st-toast'];
const GLOBE_UI = ['.brand', '.panel', '.viewer', '#show-panel'];
const PANEL_UI = ['.st-actions', '.st-avatar'];
const ALBUM_UI = ['.st-actions', '.st-photo figure', '.st-photo-actions', '.st-go', '.st-side', '.st-place-btn'];

const errors = [];
const log = (s) => console.log(s);
let browser;
try {
  await ready;
  // Software WebGL so it runs on machines without a GPU too.
  browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const [name, profile] of screens) {
    const err = (m) => errors.push(`[${name}] ${m}`);
    const shot = (step) => page.screenshot({ path: `${out}${name}-${step}.png` });
    const layout = async (step, sels) => { for (const p of await page.evaluate(layoutProblems, sels)) err(`${step}: ${p}`); };
    log(`\n${name} (${profile.viewport.width}×${profile.viewport.height})`);
    const ctx = await browser.newContext(profile);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => err(e.message));
    try {
      log('  • globe and sample album');
      await page.goto(`http://localhost:${PORT}/`);
      await page.waitForSelector('.item', { timeout: 60000 });
      await page.waitForTimeout(800);
      await shot('globe');
      await page.locator('.item').first().click();
      await page.waitForTimeout(1000);
      await shot('photo');
      await layout('photo viewer', GLOBE_UI);

      log('  • down to the street');
      const t0 = Date.now();
      await page.click('#v-street');
      await page.waitForTimeout(2200);
      await shot('loading');
      await page.waitForFunction(() => window.__street, null, { timeout: 60000 });
      log(`    opened in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
      try { await page.locator('[data-nav="game"]').click({ timeout: 40000 }); } catch { /* mode already chosen */ }
      // Phones show the help once as a toast: check the layout with it, then without it.
      await page.waitForTimeout(400);
      await shot('street-help');
      await layout('street with the help toast', STREET_UI);
      await page.waitForFunction(() => document.querySelector('.st-toast')?.hidden !== false, null, { timeout: 8000 });
      await page.waitForTimeout(600);
      await shot('street');
      await layout('street', STREET_UI);

      log('  • character panel');
      await page.click('[data-act="avatar"]');
      await page.click('[data-preset="3"]');
      await page.waitForTimeout(800);
      await shot('character');
      await layout('character panel', PANEL_UI);
      // Close it with Escape on a keyboard, with the done button on a phone.
      if (profile.hasTouch) await page.click('[data-av="done"]');
      else await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
      if (await page.locator('.st-avatar').isVisible()) err('the character panel did not close');

      log('  • walk');
      const before = await page.evaluate(() => window.__street.debug.player.position.toArray());
      const joy = page.locator('.st-joy');
      if (await joy.isVisible()) {
        // Touch screens: drag the joystick forward.
        const b = await joy.boundingBox();
        const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
        await page.mouse.move(cx, cy); await page.mouse.down();
        await page.mouse.move(cx, cy - b.height * 0.45, { steps: 5 });
        await page.waitForTimeout(1500);
        await page.mouse.up();
      } else {
        await page.keyboard.down('KeyW'); await page.waitForTimeout(1500); await page.keyboard.up('KeyW');
      }
      const after = await page.evaluate(() => window.__street.debug.player.position.toArray());
      if (Math.hypot(after[0] - before[0], after[2] - before[2]) < 0.5) err('the character did not move');
      await shot('walk');

      log('  • game mode has no next button');
      if (await page.locator('.st-album').isVisible()) err('the album next button shows in game mode');
      if (await page.locator('.st-photo-actions [data-act="next"]').count()) err('the open photo has a next button in game mode');
      const p0 = await page.evaluate(() => window.__street.debug.player.position.toArray());
      await page.keyboard.press('Space');
      await page.waitForTimeout(1500);
      const p1 = await page.evaluate(() => window.__street.debug.player.position.toArray());
      if (Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) > 0.5 || await page.locator('.st-photo').isVisible()) err('Space jumped to the next photo in game mode');

      log('  • album mode: next circle, neighbours beside it, always on screen');
      await page.click('[data-act="nav-mode"]');
      await page.waitForSelector('.st-photo:not([hidden])', { timeout: 20000 });
      await page.waitForTimeout(800);
      await shot('album');
      await layout('album', ALBUM_UI);
      // Make the open photo very tall: the circle must stay on screen and not be covered.
      await page.evaluate(() => {
        const c = document.createElement('canvas'); c.width = 400; c.height = 2000;
        const g = c.getContext('2d'); g.fillStyle = '#4a7'; g.fillRect(0, 0, 400, 2000);
        document.querySelector('.st-photo img').src = c.toDataURL();
      });
      await page.waitForTimeout(500);
      const box = await page.locator('.st-go').boundingBox();
      const vh = page.viewportSize().height;
      if (!box || box.y < 0 || box.y + box.height > vh) err('the next circle is off screen with a tall photo open');
      const onTop = await page.evaluate(() => { const r = document.querySelector('.st-go').getBoundingClientRect(); return !!document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('.st-go'); });
      if (!onTop) err('the next circle is covered');
      // The photo and its buttons must not run under the circle (below it, or beside it when sideways).
      const under = await page.evaluate(() => {
        const g = document.querySelector('.st-go').getBoundingClientRect();
        return ['.st-photo figure', '.st-photo-actions'].some((q) => {
          const r = document.querySelector(q).getBoundingClientRect();
          return r.left < g.right && r.right > g.left && r.top < g.bottom && r.bottom > g.top;
        });
      });
      if (under) err('the open photo runs under the next circle');
      // The first sample place has one photo: no photos either side of the circle, which stays in this
      // place (disabled on its last photo), and a separate button to the next place (none before the first).
      const sides = await page.$$eval('.st-side', (b) => b.map((x) => x.className));
      if (!sides.every((c) => /\bnone\b/.test(c))) err(`photos of other places beside the circle: ${sides}`);
      if (!(await page.locator('.st-go').isDisabled())) err('the circle is not disabled on the last photo of the place');
      if (!(await page.locator('.st-place-btn.next').isVisible()) || await page.locator('.st-place-btn.prev').isVisible()) err('wrong place buttons on the first place');
      // The circle's arrow points up.
      const d = await page.$eval('.st-go path', (e) => e.getAttribute('d'));
      if (d !== 'M5 15l7-7 7 7') err(`the circle's arrow does not point up (${d})`);
      await shot('album-tall');
      await layout('album with a tall photo', ALBUM_UI);
      // Space on the last photo of a place must not fly to another place.
      await page.keyboard.press('Space');
      await page.waitForTimeout(1600);
      if (await page.evaluate(() => document.getElementById('street').hidden)) err('next on the last photo left for another place');
      await page.click('[data-act="close-photo"]');
      await page.click('[data-act="nav-mode"]');

      log('  • back to the globe');
      await page.click('[data-act="exit"]');
      await page.waitForFunction(() => document.getElementById('street').hidden, null, { timeout: 10000 });
    } catch (e) {
      err(e.message.split('\n')[0]);
    }
    await ctx.close();
  }
} catch (e) {
  errors.push(e.message);
} finally {
  await browser?.close();
  try { process.kill(-server.pid); } catch { server.kill(); }
}

if (errors.length) {
  console.error(`\n✗ smoke test failed (${errors.length}):\n  ${errors.join('\n  ')}`);
  process.exit(1);
}
console.log(`\n✓ smoke test passed on ${screens.length} screens (screenshots in tests/screens/)`);
process.exit(0);
