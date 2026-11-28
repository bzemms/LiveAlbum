// What kind of place a spot is, from the map around it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreMap, decide } from '../src/street/placetype.js';

const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
// A grid of buildings around the spot, leaving a street through the middle (z = -6..6).
const block = (n = 50) => {
  const b = [];
  for (let i = 0; b.length < n; i++) {
    const x = -110 + (i % 12) * 20, z = (Math.floor(i / 12) % 2 ? 10 : -26) + Math.floor(i / 24) * 40 * (i % 2 ? 1 : -1);
    b.push({ id: i, pts: rect(x, z, x + 14, z + 14), h: 15 });
  }
  return b;
};
const area = (o) => ({ buildings: [], roads: [], water: [], parks: [], sand: [], wild: [], pois: [], ...o });

test('a dense street a block from the beach is the city (Tel Aviv, HaYarkon)', () => {
  // As on the map there: a stretch of sand from 80 m west (its corners about 100 m away), the
  // sea beyond it, and buildings all around the spot.
  const a = area({ buildings: block(), sand: [rect(-200, -60, -80, 60)], water: [rect(-400, -100, -130, 100)] });
  assert.equal(decide(scoreMap(a), null), 'city');
});

test('standing on the sand is the beach', () => {
  const a = area({ buildings: block(6).map((b) => ({ ...b, pts: b.pts.map(([x, z]) => [x + 150, z]) })), sand: [rect(-60, -300, 30, 300)], water: [rect(-400, -300, -40, 300)] });
  assert.equal(decide(scoreMap(a), null), 'beach');
});

test('a sand strip measured to its outline, not its corners', () => {
  // A long beach whose corners are far away but whose edge is 10 m from the spot.
  const a = area({ sand: [rect(-400, -2000, -10, 2000)], water: [rect(-900, -2000, -300, 2000)] });
  assert.ok(scoreMap(a).beach >= 3);
});

test('few buildings and woods around is nature', () => {
  const a = area({ wild: [rect(-300, -300, 300, 300)], parks: [rect(-50, -50, 50, 50)] });
  assert.equal(decide(scoreMap(a), null), 'nature');
});

test('a restaurant at the spot tips a street to a restaurant', () => {
  const a = area({ buildings: block(8), pois: [{ x: 5, z: 3, cls: 'restaurant', name: 'x' }] });
  assert.equal(decide(scoreMap(a), null), 'restaurant');
});

test('photo cues can outweigh a weak map guess', () => {
  const a = area({ buildings: block(8) });
  assert.equal(decide(scoreMap(a), { event: 2, city: 0, beach: 0, nature: 0, home: 0, restaurant: 0 }), 'event');
});

test('nothing at all falls back to the city', () => {
  assert.equal(decide({}, null), 'city');
});
