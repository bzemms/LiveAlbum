// Building kinds, house numbers, street names and street-sign spots.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kindOfPoi, kindOfTags, numberLabel, pickNumber, says, styleOf, domeOf, canopyOf, wallFacing, annotateBuildings, streetSignSpots, KINDS } from '../src/street/labels.js';
import { fromElements } from '../src/street/osm.js';

const square = (x, z, s = 10) => [[x, z], [x + s, z], [x + s, z + s], [x, z + s]];

test('kindOfPoi: schools, synagogues, churches, mosques, offices, shops', () => {
  assert.equal(kindOfPoi('school', 'school'), 'school');
  assert.equal(kindOfPoi('place_of_worship', 'jewish'), 'synagogue');
  assert.equal(kindOfPoi('place_of_worship', 'christian'), 'church');
  assert.equal(kindOfPoi('place_of_worship', 'muslim'), 'mosque');
  assert.equal(kindOfPoi('place_of_worship', 'buddhist'), 'worship');
  assert.equal(kindOfPoi('office', 'government'), 'office');
  assert.equal(kindOfPoi('cafe', 'cafe'), 'shop');
  assert.equal(kindOfPoi('hospital', 'clinic'), 'clinic');
  assert.equal(kindOfPoi('bus', 'bus_stop'), null);
});

test('kindOfTags: building and amenity tags', () => {
  assert.equal(kindOfTags({ building: 'house' }), 'house');
  assert.equal(kindOfTags({ building: 'apartments' }), 'apartments');
  assert.equal(kindOfTags({ building: 'yes', amenity: 'place_of_worship', religion: 'jewish' }), 'synagogue');
  assert.equal(kindOfTags({ building: 'synagogue' }), 'synagogue');
  assert.equal(kindOfTags({ building: 'yes', amenity: 'school' }), 'school');
  assert.equal(kindOfTags({ building: 'office' }), 'office');
  assert.equal(kindOfTags({ building: 'yes' }), null);
  for (const k of ['house', 'apartments', 'synagogue', 'school', 'office']) assert.ok(KINDS[k].label);
});

test('numberLabel: one number, or a range sorted numerically', () => {
  assert.equal(numberLabel([]), null);
  assert.equal(numberLabel(['7']), '7');
  assert.equal(numberLabel(['12', '8', '10', '8']), '8-12');
  assert.equal(numberLabel(['3א', '3']), '3-3א');
});

test('wallFacing: the wall nearest the street, with its normal pointing at it', () => {
  // Street runs east-west at z = -6, north of a building spanning z 0..10.
  const f = wallFacing(square(0, 0), [{ pts: [[-50, -6], [50, -6]] }]);
  assert.equal(f.z, 0);
  assert.ok(Math.abs(f.nx) < 1e-9 && f.nz === -1, `normal ${f.nx},${f.nz}`);
  // Same for a footprint drawn the other way round.
  const g = wallFacing(square(0, 0).reverse(), [{ pts: [[-50, -6], [50, -6]] }]);
  assert.equal(g.z, 0);
  assert.equal(g.nz, -1);
});

test('annotateBuildings: numbers, street, kind and title from points around each building', () => {
  const streets = [{ name: 'הרצל', pts: [[-50, -6], [50, -6]] }];
  const buildings = [{ id: 1, pts: square(0, 0) }, { id: 2, pts: square(20, 0) }, { id: 3, pts: square(40, 0) }];
  annotateBuildings(buildings, {
    numbers: [{ x: 5, z: 5, number: '12' }, { x: 25, z: -1, number: '14' }], // the second one at the door, outside
    pois: [
      { x: 25, z: 5, name: 'בית הכנסת הגדול', cls: 'place_of_worship', sub: 'jewish' },
      { x: 45, z: 5, name: 'קפה', cls: 'cafe', sub: 'cafe' },
      { x: 46, z: 6, name: 'בלפור', cls: 'school', sub: 'school' }, // a school wins over its café
    ],
    streets,
  });
  const [a, b, c] = buildings;
  assert.equal(a.number, '12');
  assert.equal(a.street, 'הרצל');
  assert.equal(a.kind, null);
  assert.equal(a.title, null);
  assert.equal(b.number, '14');
  assert.equal(b.kind, 'synagogue');
  assert.equal(b.title, 'בית הכנסת הגדול');
  assert.equal(b.subtitle, null); // the name already says it
  assert.equal(c.kind, 'school');
  assert.equal(c.title, 'בלפור');
  assert.equal(c.subtitle, 'בית ספר');
  assert.equal(c.face.nz, -1);
});

test('annotateBuildings: a building far from any named street has no face', () => {
  const [b] = annotateBuildings([{ id: 1, pts: square(0, 0) }], { streets: [{ name: 'x', pts: [[-50, -100], [50, -100]] }] });
  assert.equal(b.face, null);
  assert.equal(b.street, null);
});

test('streetSignSpots: beside the road, alternating sides, not in buildings, no near repeats', () => {
  const streets = [{ name: 'יפו', width: 8, pts: [[-100, 0], [100, 0]] }];
  const spots = streetSignSpots(streets, { radius: 200, every: 50, gap: 45 });
  assert.ok(spots.length >= 3);
  for (const s of spots) assert.ok(Math.abs(Math.abs(s.z) - 5.4) < 1e-9, `off the road edge: ${s.z}`);
  assert.ok(spots.some((s) => s.z > 0) && spots.some((s) => s.z < 0));
  const none = streetSignSpots(streets, { blocked: () => true });
  assert.equal(none.length, 0);
  const capped = streetSignSpots(streets, { radius: 200, every: 10, gap: 0, max: 5 });
  assert.equal(capped.length, 5);
  assert.ok(Math.hypot(capped[0].x, capped[0].z) <= Math.hypot(capped[4].x, capped[4].z));
});

test('fromElements: building kind, address and number points from Overpass', () => {
  const g = (pts) => pts.map(([lat, lon]) => ({ lat, lon }));
  const els = [
    { type: 'way', id: 1, tags: { building: 'yes', amenity: 'school', 'addr:housenumber': '5', 'addr:street': 'Herzl', name: 'Balfour' }, geometry: g([[32, 34], [32, 34.0002], [32.0002, 34.0002], [32.0002, 34], [32, 34]]) },
    { type: 'node', id: 2, lat: 32.0001, lon: 34.0001, tags: { 'addr:housenumber': '7' } },
    { type: 'node', id: 3, lat: 32.0001, lon: 34.0001, tags: { amenity: 'place_of_worship', religion: 'jewish', name: 'Ohel' } },
    { type: 'way', id: 4, tags: { highway: 'residential', name: 'Herzl' }, geometry: g([[32, 34], [32.001, 34]]) },
  ];
  const a = fromElements(els, 32, 34);
  assert.equal(a.buildings[0].kind, 'school');
  assert.equal(a.buildings[0].number, '5');
  assert.equal(a.buildings[0].street, 'Herzl');
  assert.equal(a.numbers.length, 1);
  assert.equal(a.pois[0].kind, 'synagogue');
  assert.equal(a.streets.length, 1);
});

test('pickNumber: a corner building shows the numbers by its street wall, not the side street', () => {
  const pts = square(0, 0); // street wall at z = 0, side street along x = 10
  const face = { x: 5, z: 0, nx: 0, nz: -1, len: 10 };
  const nums = [{ x: 4, z: -1, number: '3' }, { x: 6, z: 1, number: '1' }, { x: 11, z: 5, number: '5' }];
  assert.equal(pickNumber(nums, face, pts), '1-3');
  // Only a side-street number: nothing better to show.
  assert.equal(pickNumber([{ x: 11, z: 5, number: '5' }], face, pts), '5');
  assert.equal(pickNumber([], face, pts), null);
});

test('says: names that already say the kind need no subtitle', () => {
  assert.ok(says('בית הכנסת הגדול', 'synagogue'));
  assert.ok(says('ביה״ס בלפור', 'school'));
  assert.ok(says('בית-ספר אחד העם', 'school'));
  assert.ok(!says('בלפור', 'school'));
  assert.ok(!says('אהל מועד', 'synagogue'));
  assert.ok(says('כנסיית מרים', 'church'));
});

test('streetSignSpots: not on the carriageway of a crossing road', () => {
  const streets = [{ name: 'יפו', width: 8, pts: [[-100, 0], [100, 0]] }];
  const all = streetSignSpots(streets, { radius: 200, every: 50, gap: 0 });
  const cross = { width: 10, pts: [[all[0].x, -50], [all[0].x, 50]] };
  const some = streetSignSpots(streets, { radius: 200, every: 50, gap: 0, roads: [cross] });
  assert.equal(some.length, all.length - 1);
  assert.ok(!some.some((p) => Math.abs(p.x - all[0].x) < 1));
});

test('annotateBuildings: a route number is not a street name', () => {
  const [b] = annotateBuildings([{ id: 1, pts: square(0, 0) }], {
    numbers: [{ x: 5, z: 5, number: '4' }],
    streets: [{ name: '668', pts: [[-50, -4], [50, -4]] }, { name: 'יפו', pts: [[-50, -20], [50, -20]] }],
  });
  assert.equal(b.street, 'יפו');
});

test('styleOf: schools and houses of worship have their own look, other buildings none', () => {
  assert.equal(styleOf('school').facade, 'school');
  assert.ok(styleOf('school').canopy);
  assert.equal(styleOf('kindergarten').facade, 'school');
  assert.equal(styleOf('synagogue').facade, 'worship');
  assert.equal(styleOf('synagogue').emblem, 'star');
  assert.equal(styleOf('church').emblem, 'cross');
  assert.ok(styleOf('mosque').dome);
  for (const k of ['house', 'apartments', 'office', 'shop', null, undefined]) assert.equal(styleOf(k), null);
  for (const k of ['school', 'synagogue', 'church', 'mosque', 'worship']) assert.ok(styleOf(k).walls.length);
});

test('domeOf: a dome that stays on the roof', () => {
  const big = domeOf(square(0, 0, 20));
  assert.deepEqual([big.x, big.z], [10, 10]);
  assert.ok(Math.abs(big.r - 6) < 1e-9); // sqrt(400) * 0.3
  // A long narrow roof: capped by the distance to the long walls, not by the area.
  const narrow = domeOf([[0, 0], [40, 0], [40, 5], [0, 5]]);
  assert.ok(narrow.r <= 2.5 - 0.5 + 1e-9, `r ${narrow.r}`);
  assert.equal(domeOf([[0, 0], [40, 0], [40, 3], [0, 3]]), null); // no room
  // An L whose vertex average falls outside the footprint.
  assert.equal(domeOf([[0, 0], [30, 0], [30, 2], [2, 2], [2, 30], [0, 30]]), null);
});

test('canopyOf: two posts out from the middle of a wide street wall, none on small buildings', () => {
  const face = { x: 5, z: 0, nx: 0, nz: -1, len: 10 };
  const c = canopyOf(face, 9);
  assert.equal(c.w, 4);
  for (const p of c.posts) assert.ok(Math.abs(p.z + 2) < 1e-9, `post 2 m out: ${p.z}`);
  assert.deepEqual(c.posts.map((p) => p.x).sort((a, b) => a - b), [3.2, 6.8]);
  assert.equal(canopyOf(face, 4), null);
  assert.equal(canopyOf({ ...face, len: 5 }, 9), null);
  assert.equal(canopyOf(null, 9), null);
});
