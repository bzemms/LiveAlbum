// Which layout a screen gets: panels at the side (computers, phones held sideways) or at the
// bottom (phones upright). The CSS media queries and this helper must agree.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { panelAtSide, PHONE_MQ } from '../src/street/layout.js';

test('panels sit at the side on computers and phones held sideways, at the bottom upright', () => {
  const cases = [
    [1280, 760, true], // laptop
    [375, 667, false], // iPhone SE
    [393, 659, false], // iPhone 15 Pro
    [430, 739, false], // iPhone 15 Pro Max
    [734, 343, true], // iPhone 15 Pro, sideways
    [814, 380, true], // iPhone 15 Pro Max, sideways (wider than 760)
    [700, 900, false], // narrow window
  ];
  for (const [w, h, side] of cases) assert.equal(panelAtSide(w, h), side, `${w}×${h}`);
});

test('the CSS uses the same phone queries as the code', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  for (const q of PHONE_MQ.split(', ')) {
    const cond = q.replace(/^\(|\)$/g, '');
    assert.ok(css.includes(`@media ${q}`) || css.includes(`@media (${cond})`), `style.css has no @media ${q}`);
  }
});
