// Elevation tiles: decoding a Terrarium pixel and finding the tiles around a place.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { terrariumHeight, tileX, tileY, wrapX } from '../src/street/terrain.js';

test('a Terrarium pixel decodes to metres', () => {
  assert.equal(terrariumHeight(128, 0, 0), 0); // sea level
  assert.equal(terrariumHeight(128, 100, 128), 100.5);
  assert.equal(terrariumHeight(127, 246, 0), -10); // below sea level (the Dead Sea goes to -430)
});

test('tile coordinates at zoom 15', () => {
  // Tel Aviv: the tile the elevation server is asked for.
  assert.equal(Math.floor(tileX(34.7681)), 19548);
  assert.equal(Math.floor(tileY(32.0809)), 13298);
  // North is a smaller tile row, east a larger tile column.
  assert.ok(tileY(32.1) < tileY(32.0));
  assert.ok(tileX(34.8) > tileX(34.7));
});

test('tile columns wrap round the 180° meridian', () => {
  const n = 2 ** 15;
  assert.equal(wrapX(n), 0);
  assert.equal(wrapX(-1), n - 1);
  assert.equal(wrapX(Math.floor(tileX(179.999)) + 1), 0);
});
