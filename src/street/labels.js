// What the street's signs say and where they go: the kind of each building (house, apartments,
// office, school, synagogue…), its house number and the street it is on, and spots along named
// streets for street-name signs. Pure logic on local metres (x = east, z = south), no drawing.

// Building kinds. `label` is what a sign on the building says; `public` kinds get that sign,
// `shops` kinds get shop fronts on the ground floor, `home` kinds never do.
export const KINDS = {
  house: { label: 'בית פרטי', home: true },
  apartments: { label: 'בניין מגורים', home: true },
  office: { label: 'משרדים', public: true },
  shop: { label: 'חנויות', shops: true },
  school: { label: 'בית ספר', public: true },
  kindergarten: { label: 'גן ילדים', public: true },
  college: { label: 'מכללה', public: true },
  university: { label: 'אוניברסיטה', public: true },
  synagogue: { label: 'בית כנסת', public: true },
  church: { label: 'כנסייה', public: true },
  mosque: { label: 'מסגד', public: true },
  worship: { label: 'בית תפילה', public: true },
  hospital: { label: 'בית חולים', public: true },
  clinic: { label: 'מרפאה', public: true },
  hotel: { label: 'מלון', public: true },
  townhall: { label: 'עירייה', public: true },
  community: { label: 'מתנ"ס', public: true },
  library: { label: 'ספרייה', public: true },
  museum: { label: 'מוזיאון', public: true },
  police: { label: 'משטרה', public: true },
  fire: { label: 'תחנת כיבוי אש', public: true },
  post: { label: 'דואר', public: true },
  bank: { label: 'בנק', public: true },
  industrial: { label: 'תעשייה' },
};

// Stronger kinds win when a building holds several points of interest (a school with a café).
const RANK = ['hospital', 'university', 'college', 'school', 'kindergarten', 'synagogue', 'church', 'mosque', 'worship',
  'townhall', 'police', 'fire', 'museum', 'library', 'community', 'post', 'hotel', 'clinic', 'bank', 'office', 'shop',
  'industrial', 'apartments', 'house'];
const rank = (k) => (k ? RANK.indexOf(k) : 99);
const better = (a, b) => (rank(a) <= rank(b) ? a : b);

const RELIGION = { jewish: 'synagogue', christian: 'church', muslim: 'mosque' };

/** Kind of a point of interest from the vector tiles (OpenMapTiles `class` / `subclass`). */
export function kindOfPoi(cls = '', sub = '') {
  if (cls === 'place_of_worship') return RELIGION[sub] || 'worship';
  if (cls === 'school') return 'school';
  if (cls === 'kindergarten' || sub === 'kindergarten') return 'kindergarten';
  if (cls === 'college') return sub === 'university' ? 'university' : 'college';
  if (cls === 'hospital') return sub === 'hospital' ? 'hospital' : 'clinic';
  if (cls === 'doctors' || cls === 'dentist') return 'clinic';
  if (cls === 'lodging') return 'hotel';
  if (cls === 'town_hall') return sub === 'community_centre' ? 'community' : 'townhall';
  if (cls === 'library') return 'library';
  if (cls === 'museum') return 'museum';
  if (cls === 'police') return 'police';
  if (cls === 'fire_station') return 'fire';
  if (cls === 'post') return 'post';
  if (cls === 'bank') return 'bank';
  if (cls === 'office') return 'office';
  if (['shop', 'grocery', 'clothing_store', 'restaurant', 'cafe', 'fast_food', 'bakery', 'pharmacy', 'hairdresser', 'bar',
    'ice_cream', 'beer', 'alcohol_shop', 'butcher', 'jewelry', 'shoe', 'mobile_phone', 'florist', 'optician', 'books',
    'laundry', 'furniture', 'hardware', 'electronics', 'gift', 'toys', 'music', 'car', 'bicycle', 'stationery'].includes(cls)) return 'shop';
  return null;
}

/** Kind of a building from its OpenStreetMap tags (the Overpass fallback has every tag). */
export function kindOfTags(t = {}) {
  const a = t.amenity, b = t.building;
  if (a === 'place_of_worship' || ['synagogue', 'church', 'cathedral', 'chapel', 'mosque', 'temple'].includes(b)) {
    if (b === 'synagogue' || t.religion === 'jewish') return 'synagogue';
    if (b === 'mosque' || t.religion === 'muslim') return 'mosque';
    if (['church', 'cathedral', 'chapel'].includes(b) || t.religion === 'christian') return 'church';
    return 'worship';
  }
  const fromAmenity = { school: 'school', kindergarten: 'kindergarten', college: 'college', university: 'university',
    hospital: 'hospital', clinic: 'clinic', doctors: 'clinic', townhall: 'townhall', community_centre: 'community',
    library: 'library', police: 'police', fire_station: 'fire', post_office: 'post', bank: 'bank' }[a];
  if (fromAmenity) return fromAmenity;
  if (t.tourism === 'hotel' || t.tourism === 'hostel' || b === 'hotel') return 'hotel';
  if (t.tourism === 'museum') return 'museum';
  const fromBuilding = { school: 'school', kindergarten: 'kindergarten', college: 'college', university: 'university',
    hospital: 'hospital', office: 'office', commercial: 'office', retail: 'shop', supermarket: 'shop', kiosk: 'shop',
    apartments: 'apartments', residential: 'apartments', dormitory: 'apartments', house: 'house', detached: 'house',
    semidetached_house: 'house', terrace: 'house', bungalow: 'house', villa: 'house', farm: 'house', public: 'townhall',
    civic: 'townhall', government: 'townhall', fire_station: 'fire', industrial: 'industrial', warehouse: 'industrial' }[b];
  if (fromBuilding) return fromBuilding;
  if (t.office) return 'office';
  if (t.shop) return 'shop';
  return null;
}

export function pointIn(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

function segDist(x, z, [ax, az], [bx, bz]) {
  const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2));
  return Math.hypot(x - (ax + t * dx), z - (az + t * dz));
}
// Distance from (x, z) to a polygon's outline (closed) or a line (open).
function distTo(x, z, pts, closed) {
  let d = Infinity;
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) d = Math.min(d, segDist(x, z, pts[i], pts[(i + 1) % pts.length]));
  return d;
}
const bboxOf = (pts) => pts.reduce((b, [x, z]) => [Math.min(b[0], x), Math.min(b[1], z), Math.max(b[2], x), Math.max(b[3], z)], [Infinity, Infinity, -Infinity, -Infinity]);

/** "12", or "12-14" for a building with several numbers (sorted, numbers before letters). */
export function numberLabel(list) {
  const uniq = [...new Set(list.map((s) => String(s).trim()).filter(Boolean))];
  uniq.sort((a, b) => (parseFloat(a) || 0) - (parseFloat(b) || 0) || a.localeCompare(b));
  if (uniq.length <= 1) return uniq[0] || null;
  return `${uniq[0]}-${uniq[uniq.length - 1]}`;
}

/**
 * The house number to show on a building: the numbers whose points lie by its street-facing wall
 * (nearer that wall than any other), as a range ("46-48"). A corner building also has numbers on
 * the side street; those lie by another wall and belong to that street. Without a facing wall, or
 * with no number by it, the number nearest the street wall's middle (or the first) is used.
 */
export function pickNumber(points, face, pts = null) {
  if (!points.length) return null;
  let keep = points;
  if (face && pts && pts.length > 2) {
    const ax = face.x + face.nz * face.len / 2, az = face.z - face.nx * face.len / 2;
    const bx = face.x - face.nz * face.len / 2, bz = face.z + face.nx * face.len / 2;
    const byFace = points.filter((p) => segDist(p.x, p.z, [ax, az], [bx, bz]) <= distTo(p.x, p.z, pts, true) + 0.01);
    if (byFace.length) keep = byFace;
  }
  if (keep === points && points.length > 1) {
    const at = face ? [face.x, face.z] : [points[0].x, points[0].z];
    keep = [[...points].sort((a, b) => Math.hypot(a.x - at[0], a.z - at[1]) - Math.hypot(b.x - at[0], b.z - at[1]))[0]];
  }
  return numberLabel(keep.map((p) => p.number));
}

/**
 * The wall of a footprint that faces a street most directly: the edge whose midpoint is nearest a
 * street line, with its outward normal. Returns { x, z, nx, nz, len, d } or null.
 */
export function wallFacing(pts, lines) {
  if (pts.length < 3 || !lines.length) return null;
  const ccw = pts.reduce((s, [x1, z1], i) => { const [x2, z2] = pts[(i + 1) % pts.length]; return s + x1 * z2 - x2 * z1; }, 0) > 0;
  let best = null;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], c = pts[(i + 1) % pts.length];
    const dx = c[0] - a[0], dz = c[1] - a[1], len = Math.hypot(dx, dz);
    if (len < 2) continue; // too narrow for a plaque
    let nx = dz / len, nz = -dx / len;
    if (ccw) { nx = -nx; nz = -nz; }
    const x = (a[0] + c[0]) / 2, z = (a[1] + c[1]) / 2;
    if (pointIn(x + nx * 0.05, z + nz * 0.05, pts)) { nx = -nx; nz = -nz; }
    // Look a little way out from the wall: a street behind the building doesn't count.
    let d = Infinity;
    for (const l of lines) d = Math.min(d, distTo(x + nx * 3, z + nz * 3, l.pts, false));
    if (!best || d < best.d) best = { x, z, nx, nz, len, d };
  }
  return best;
}

// Short forms a name may use instead of the kind's label.
const ABBR = { school: ['ביה"ס', 'בי"ס', 'בית-ספר'], synagogue: ['ביה"כ', 'בית-כנסת', 'בית-הכנסת'], kindergarten: ['גן', 'גני'],
  community: ['מתנ"ס', 'מרכז קהילתי'], hospital: ['ביה"ח', 'בי"ח'], clinic: ['קופת', 'מרכז רפואי'], hotel: ['hotel'],
  townhall: ['עיריית', 'מועצה', 'מועצת'], post: ['סניף דואר'], bank: ['bank'], church: ['כנסיית', 'church'], mosque: ['مسجد', 'mosque'],
  museum: ['museum'], university: ['university'], college: ['ישיבת', 'college'] };

// Whether a name already says what the kind's label says, allowing Hebrew's "ה" prefix and short
// forms: "בית הכנסת הגדול" says "בית כנסת", "ביה״ס בלפור" says "בית ספר".
export function says(name, kind) {
  const norm = (t) => t.replace(/[״”]/g, '"').replace(/־/g, '-').toLowerCase();
  const text = norm(name), words = text.split(/[\s]+/);
  const label = KINDS[kind]?.label || '';
  if (label.split(/\s+/).every((w) => words.includes(w) || words.includes('ה' + w) || words.some((x) => x.startsWith(w + '-') || x.startsWith('ה' + w + '-')))) return true;
  return (ABBR[kind] || []).some((a) => (' ' + text + ' ').includes(' ' + norm(a)) || words.includes(norm(a)));
}

/**
 * Fills in, on each building: `kind` (a key of KINDS or null), `title` (a name or the kind's label,
 * for public buildings), `number` (house number text), `street` (the nearest named street) and
 * `face` (the wall facing that street). `numbers` are { x, z, number } points, `pois` are
 * { x, z, name, cls, sub } (or { x, z, name, kind }) and `streets` are { name, pts } lines.
 */
export function annotateBuildings(buildings, { numbers = [], pois = [], streets = [] } = {}) {
  const boxes = buildings.map((b) => bboxOf(b.pts));
  // The building a point falls in, or the nearest within `pad` metres (numbers are often drawn
  // just outside, at the entrance).
  const owner = (x, z, pad) => {
    let best = -1, bd = pad;
    buildings.forEach((b, i) => {
      const bx = boxes[i];
      if (x < bx[0] - pad || x > bx[2] + pad || z < bx[1] - pad || z > bx[3] + pad) return;
      if (pointIn(x, z, b.pts)) { best = i; bd = -1; return; }
      if (bd < 0) return;
      const d = distTo(x, z, b.pts, true);
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  };
  const nums = buildings.map(() => []);
  for (const n of numbers) {
    const i = owner(n.x, n.z, 6);
    if (i >= 0) nums[i].push(n);
  }
  const named = buildings.map(() => null);
  for (const p of pois) {
    const k = p.kind || kindOfPoi(p.cls, p.sub);
    if (!k) continue;
    const i = owner(p.x, p.z, 0);
    if (i < 0) continue;
    const b = buildings[i];
    const kind = better(k, b.kind || null);
    if (kind !== b.kind) { b.kind = kind; named[i] = null; }
    if (kind === k && p.name && !named[i]) named[i] = p.name;
  }
  // A name with no letters is a route number ("668"), not a street name.
  const named2 = streets.filter((s) => s.name && /\p{L}/u.test(s.name) && s.pts.length > 1);
  const sboxes = named2.map((st) => bboxOf(st.pts));
  buildings.forEach((b, i) => {
    b.kind = b.kind || null;
    // Only streets that pass within 40 m of the building (a city has thousands of segments).
    const bx = boxes[i], near = named2.filter((st, k) => {
      const sb = sboxes[k];
      return sb[0] < bx[2] + 40 && sb[2] > bx[0] - 40 && sb[1] < bx[3] + 40 && sb[3] > bx[1] - 40;
    });
    const face = wallFacing(b.pts, near);
    b.face = face && face.d < 30 ? face : null;
    b.number = b.number || pickNumber(nums[i], b.face, b.pts);
    if (!b.street && b.face) {
      let best = null;
      for (const s of near) {
        const d = distTo(b.face.x + b.face.nx * 3, b.face.z + b.face.nz * 3, s.pts, false);
        if (!best || d < best.d) best = { d, name: s.name };
      }
      b.street = best?.name || null;
    }
    b.street = b.street || null;
    const info = KINDS[b.kind];
    b.title = info?.public ? (b.name || named[i] || info.label) : null;
    // The kind's word goes above a name that doesn't already say it ("בית ספר" over "בלפור").
    b.subtitle = info?.public && !says(b.title, b.kind) ? info.label : null;
  });
  return buildings;
}

/**
 * Spots for street-name signs: along each named street, every `every` metres, on the side of the
 * road (offset by half the road width plus the sidewalk), within `radius` of the centre. A spot
 * that falls in a building (`blocked`) or on a road for cars (`roads`) is skipped, and the same name is not repeated within
 * `gap` metres. Returns { x, z, angle, name } where angle is the street's heading (radians, atan2(dz, dx)).
 */
export function streetSignSpots(streets, { radius = 170, every = 70, gap = 45, blocked = () => false, max = 40, roads = [] } = {}) {
  const spots = [];
  // Not on another road's carriageway (a spot near a junction can land on the side street).
  const onCarRoad = (x, z) => onRoad(x, z, roads);
  for (const s of streets) {
    if (!s.name || s.pts.length < 2) continue;
    const off = (s.width || 6) / 2 + 1.4;
    let walked = 0, next = 12, side = 1;
    for (let i = 0; i < s.pts.length - 1; i++) {
      const [ax, az] = s.pts[i], [bx, bz] = s.pts[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.01) continue;
      const ux = (bx - ax) / len, uz = (bz - az) / len;
      while (next <= walked + len) {
        const t = next - walked;
        next += every;
        side = -side;
        const x = ax + ux * t - uz * off * side, z = az + uz * t + ux * off * side;
        if (Math.hypot(x, z) > radius || blocked(x, z) || onCarRoad(x, z)) continue;
        if (spots.some((p) => p.name === s.name && Math.hypot(p.x - x, p.z - z) < gap)) continue;
        spots.push({ x, z, angle: Math.atan2(uz, ux), name: s.name, d: Math.hypot(x, z) });
      }
      walked += len;
    }
  }
  // Nearest the visitor first, then cap the count.
  return spots.sort((a, b) => a.d - b.d).slice(0, max).map(({ d, ...p }) => p);
}

// How a building of each kind looks: `facade` picks the wall texture ('school' has long classroom
// windows with a coloured band, 'worship' has stone walls with tall arched windows), `walls` are
// its wall colours, `emblem` stands on top of the street wall, `dome` sits on the roof and
// `canopy` shelters the entrance. Kinds not listed look like any other building.
const SCHOOL_WALLS = ['#f1d6a4', '#ecc3a8', '#dfe4c3', '#f3e3bd'];
const STYLES = {
  school: { facade: 'school', walls: SCHOOL_WALLS, canopy: true },
  college: { facade: 'school', walls: SCHOOL_WALLS, canopy: true },
  university: { facade: 'school', walls: SCHOOL_WALLS, canopy: true },
  kindergarten: { facade: 'school', walls: ['#f6d06b', '#a9d8e8', '#f4b3a6', '#bfe0a0'] },
  synagogue: { facade: 'worship', walls: ['#eadbb8', '#e4d2aa'], emblem: 'star' },
  church: { facade: 'worship', walls: ['#e3d6c0', '#d9c9ad'], emblem: 'cross' },
  mosque: { facade: 'worship', walls: ['#efe7d4', '#e8dcc2'], dome: true },
  worship: { facade: 'worship', walls: ['#e6d8bd'] },
};
/** The look of a building of `kind` (see STYLES), or null for an ordinary building. */
export function styleOf(kind) {
  return STYLES[kind] || null;
}

/**
 * A dome for a footprint: centred on the vertex average when that lies inside, with a radius from
 * the roof's area but never past the nearest wall (keeping 0.5 m of roof round it). Null when the
 * roof has no room for a dome at least 1.5 m across the radius.
 */
export function domeOf(pts) {
  if (pts.length < 3) return null;
  const x = pts.reduce((s, p) => s + p[0], 0) / pts.length, z = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  if (!pointIn(x, z, pts)) return null;
  const area = Math.abs(pts.reduce((s, [x1, z1], i) => { const [x2, z2] = pts[(i + 1) % pts.length]; return s + x1 * z2 - x2 * z1; }, 0)) / 2;
  const r = Math.min(Math.sqrt(area) * 0.3, 8, distTo(x, z, pts, true) - 0.5);
  return r >= 1.5 ? { x, z, r } : null;
}

/**
 * An entrance canopy for a street wall `face` (see wallFacing) of a building `h` metres tall: a
 * slab `w` wide reaching `depth` out from the middle of the wall, on two posts at its outer
 * corners. Null for a wall under 7 m or a building under 6 m (no room beside the name board).
 */
export function canopyOf(face, h) {
  if (!face || face.len < 7 || h < 6) return null;
  const w = Math.min(face.len * 0.4, 6), depth = 2.2;
  const posts = [-1, 1].map((side) => ({
    x: face.x + face.nx * (depth - 0.2) + face.nz * side * (w / 2 - 0.2),
    z: face.z + face.nz * (depth - 0.2) - face.nx * side * (w / 2 - 0.2),
  }));
  return { w, depth, posts, front: { x: face.x + face.nx * depth, z: face.z + face.nz * depth } };
}

/** Whether (x, z) is on the carriageway of a road for cars, with `pad` metres to spare. */
export function onRoad(x, z, roads, pad = 0.6) {
  return roads.some((r) => !r.foot && distTo(x, z, r.pts, false) < r.width / 2 + pad);
}
