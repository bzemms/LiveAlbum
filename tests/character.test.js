// The visitor's character: every preset and option builds, and rebuilding in place keeps
// the parts the animation needs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeCharacter, dressCharacter, animateCharacter, PRESETS } from '../src/street/character.js';

test('every preset builds a character with legs, arms and a head', () => {
  for (const p of PRESETS) {
    const g = makeCharacter(p);
    const u = g.userData;
    for (const k of ['legL', 'legR', 'armL', 'armR', 'upper', 'head']) assert.ok(u[k], `${p.name}: ${k}`);
    assert.ok(u.height > 1 && u.height < 2);
  }
});

test('every hair, hat, top and bottom combination builds', () => {
  const base = PRESETS[0];
  for (const hair of ['short', 'long', 'ponytail', 'bun', 'curly', 'bald'])
    for (const hat of ['none', 'cap', 'beanie', 'sunhat'])
      for (const top of ['tshirt', 'hoodie', 'jacket', 'dress'])
        for (const bottom of ['pants', 'shorts', 'skirt'])
          makeCharacter({ ...base, hair, hat, top, bottom, glasses: true, backpack: true, body: hair === 'bun' ? 'kid' : 'adult' });
});

test('dressing again replaces the parts and keeps walking', () => {
  const g = makeCharacter(PRESETS[0]);
  g.userData.phase = 1.5;
  dressCharacter(g, PRESETS[3]);
  assert.equal(g.children.length, 1); // one figure, not two stacked
  assert.equal(g.userData.phase, 1.5);
  assert.equal(g.userData.height, 1.25); // the preset is a child
  for (let i = 0; i < 30; i++) animateCharacter(g, 4, 1 / 60);
  assert.notEqual(g.userData.legL.rotation.x, 0);
});
