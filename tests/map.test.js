// Map data helpers: projection, OSM elements to local shapes, the generated neighbourhood,
// and route finding on the walkable grid.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projector, fromElements, generated } from '../src/street/osm.js';
import { makeGrid } from '../src/street/navgrid.js';

test('projector: metres east and south of the origin', () => {
  const p = projector(32, 34);
  assert.deepEqual(p(32, 34).map((v) => Math.abs(v)), [0, 0]);
  const [x, z] = p(32.001, 34.001);
  assert.ok(x > 90 && x < 100, `x ${x}`); // ~94 m east at latitude 32
  assert.ok(z < -100 && z > -120, `z ${z}`); // north is negative z
});

test('fromElements: buildings with heights and roads with widths', () => {
  const g = (pts) => pts.map(([lat, lon]) => ({ lat, lon }));
  const els = [
    { type: 'way', id: 1, tags: { building: 'yes', 'building:levels': '4' }, geometry: g([[32, 34], [32, 34.0002], [32.0002, 34.0002], [32.0002, 34], [32, 34]]) },
    { type: 'way', id: 2, tags: { highway: 'residential', name: 'Herzl' }, geometry: g([[32, 34], [32.001, 34]]) },
    { type: 'way', id: 3, tags: { highway: 'footway' }, geometry: g([[32, 34], [32, 34.001]]) },
    { type: 'way', id: 4, tags: { building: 'roof' }, geometry: g([[32, 34], [32, 34.0001], [32.0001, 34.0001], [32, 34]]) },
  ];
  const a = fromElements(els, 32, 34);
  assert.equal(a.buildings.length, 1); // the roof is skipped
  assert.equal(a.buildings[0].pts.length, 4); // closing point dropped
  assert.equal(a.buildings[0].h, 4 * 3.2 + 1.2);
  assert.equal(a.roads.length, 2);
  assert.equal(a.roads.find((r) => r.name === 'Herzl').width, 6.5);
  assert.equal(a.roads.find((r) => !r.name).foot, true);
});

test('generated: the same seed gives the same neighbourhood, with a venue at the centre', () => {
  const a = generated(42), b = generated(42);
  assert.deepEqual(a, b);
  assert.ok(a.buildings.length > 50);
  assert.ok(a.buildings.some((bd) => bd.pts.every(([x, z]) => Math.abs(x) <= 11 && Math.abs(z) <= 8)));
});

test('grid path goes around a wall', () => {
  const wall = (x, z) => Math.abs(x) < 2 && z > -30; // a wall with a gap at the far end
  const g = makeGrid(50, 2, wall);
  const path = g.path(-10, 10, 10, 10);
  assert.ok(path && path.length > 2);
  for (const [x, z] of path) assert.ok(!wall(x, z), `path crosses the wall at ${x},${z}`);
  assert.ok(Math.min(...path.map(([, z]) => z)) < -28, 'goes round through the gap');
});
