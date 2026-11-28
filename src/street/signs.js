// Signs in the street: a house-number plaque (number and street name) on the wall of each
// building facing its street, a name board on public buildings (school, synagogue, clinic…),
// and street-name signs on poles along named streets. Texts come from labels.js; every sign of
// a kind is drawn into one canvas atlas and merged into one mesh, so hundreds of signs cost a
// few draw calls.
import * as THREE from 'three';
import { streetSignSpots } from './labels.js';

const FONT = 'Rubik, Heebo, system-ui, sans-serif';

// Largest font size (<= size) at which `text` fits in `maxW` pixels.
function fit(g, text, size, maxW, weight = 700) {
  let s = size;
  do { g.font = `${weight} ${s}px ${FONT}`; } while (g.measureText(text).width > maxW && (s -= 2) > 10);
  return s;
}

// One canvas holding `items.length` cells of cellW x cellH; draw(g, item, x0, y0) paints one.
// Returns the texture and each item's uv rectangle [u0, v0, u1, v1].
function atlas(items, cellW, cellH, draw) {
  const cols = Math.max(1, Math.floor(2048 / cellW));
  const rows = Math.ceil(items.length / cols);
  const c = document.createElement('canvas');
  c.width = cols * cellW; c.height = rows * cellH;
  const g = c.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
  const uvs = items.map((it, i) => {
    const x0 = (i % cols) * cellW, y0 = Math.floor(i / cols) * cellH;
    g.save();
    // Clip to the cell, so text too long even at the smallest size can't spill into the next sign.
    g.beginPath(); g.rect(x0, y0, cellW, cellH); g.clip();
    draw(g, it, x0, y0);
    g.restore();
    // Half a pixel in, so neighbouring cells don't bleed in when the texture is filtered.
    return [(x0 + 0.5) / c.width, 1 - (y0 + cellH - 0.5) / c.height, (x0 + cellW - 0.5) / c.width, 1 - (y0 + 0.5) / c.height];
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { tex, uvs };
}

function board(g, x0, y0, w, h, bg, edge) {
  g.fillStyle = edge;
  g.beginPath(); g.roundRect(x0 + 2, y0 + 2, w - 4, h - 4, 12); g.fill();
  g.fillStyle = bg;
  g.beginPath(); g.roundRect(x0 + 8, y0 + 8, w - 16, h - 16, 8); g.fill();
}

// A vertical rectangle centred at (x, y, z), facing horizontal normal (nx, nz).
function plate(b, x, y, z, nx, nz, w, h, [u0, v0, u1, v1]) {
  const rx = nz, rz = -nx; // the viewer's right when looking at the face
  const hw = w / 2, hh = h / 2;
  const A = [x - rx * hw, y - hh, z - rz * hw], B = [x + rx * hw, y - hh, z + rz * hw];
  const C = [x + rx * hw, y + hh, z + rz * hw], D = [x - rx * hw, y + hh, z - rz * hw];
  for (const [p, u, v] of [[A, u0, v0], [B, u1, v0], [C, u1, v1], [A, u0, v0], [C, u1, v1], [D, u0, v1]]) {
    b.p.push(...p); b.n.push(nx, 0, nz); b.uv.push(u, v);
  }
}

function mesh(b, tex, night) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
  // Lit signs at night; in daylight they take the sun like the walls around them.
  const mat = night ? new THREE.MeshBasicMaterial({ map: tex, color: 0xd8d8d8 }) : new THREE.MeshLambertMaterial({ map: tex });
  mat.polygonOffset = true; mat.polygonOffsetFactor = -2; mat.polygonOffsetUnits = -2;
  return new THREE.Mesh(g, mat);
}

const TITLE_COLORS = {
  school: ['#2f7d4f', '#f4f1e6'], kindergarten: ['#e8a33b', '#3a2a10'], college: ['#2f5f9c', '#f4f1e6'], university: ['#2f5f9c', '#f4f1e6'],
  synagogue: ['#1f3358', '#e8c66a'], church: ['#5a3a2a', '#f1e3c4'], mosque: ['#24614f', '#f1e9cf'], worship: ['#3d3a5a', '#efe6cf'],
  hospital: ['#f4f4f2', '#c0282d'], clinic: ['#f4f4f2', '#c0282d'], hotel: ['#6b1f2f', '#f2dfb0'], police: ['#1d3f8a', '#ffffff'],
  fire: ['#b8262a', '#ffffff'], post: ['#d63a2f', '#ffffff'], bank: ['#24364f', '#f2f2ee'], office: ['#3b4250', '#f2f2ee'],
};

/**
 * Adds the signs to `scene`. `solids` are buildings annotated by labels.annotateBuildings and
 * already built (b.base is the ground floor's height). `streets` are named street lines,
 * `ground(x, z)` the terrain height and `blocked(x, z)` true inside a building.
 * Everything is placed at its final height, so the caller marks it as already on the terrain.
 */
export function buildSigns(scene, { solids, venue, streets = [], roads = [], ground = () => 0, blocked = () => false, night = false, radius = 170 }) {
  const close = (b) => b.face && Math.hypot(b.face.x, b.face.z) < radius;
  const dist = (b) => Math.hypot(b.face.x, b.face.z);
  // A public building's name board: centred on the street wall, leaving room beside it for the
  // number plaque. Too narrow a wall for both keeps only the board.
  const titled = solids.filter((b) => b !== venue && b.title && close(b) && b.face.len >= 3).sort((a, b) => dist(a) - dist(b)).slice(0, 32);
  const boardW = (b) => Math.min(b.face.len * 0.75, 4.4, b.number ? b.face.len - 2.2 : Infinity);
  for (const b of titled) b.board = boardW(b) >= 1.6 ? boardW(b) : Math.min(b.face.len * 0.75, 4.4);
  const plaqueFits = (b) => !b.board || b.board === boardW(b);

  // ----- House numbers -----
  const numbered = solids.filter((b) => b !== venue && b.number && close(b) && plaqueFits(b))
    .sort((a, b) => dist(a) - dist(b)).slice(0, 160);
  if (numbered.length) {
    const W = 160, H = 100;
    const { tex, uvs } = atlas(numbered, W, H, (g, b, x0, y0) => {
      board(g, x0, y0, W, H, '#1d4f91', '#f4f6fa');
      g.fillStyle = '#ffffff';
      if (b.street) {
        fit(g, b.street, 22, W - 28, 500);
        g.fillText(b.street, x0 + W / 2, y0 + 28);
        fit(g, b.number, 46, W - 28);
        g.fillText(b.number, x0 + W / 2, y0 + 66);
      } else {
        fit(g, b.number, 56, W - 28);
        g.fillText(b.number, x0 + W / 2, y0 + H / 2 + 2);
      }
    });
    const geo = { p: [], n: [], uv: [] };
    numbered.forEach((b, i) => {
      const f = b.face;
      // Off to one side of the wall's middle, by the entrance; past the name board if there is one.
      const along = b.board ? b.board / 2 + 0.6 : Math.min(f.len * 0.3, 3.5);
      const x = f.x + f.nz * along + f.nx * 0.07, z = f.z - f.nx * along + f.nz * 0.07;
      plate(geo, x, (b.base ?? 0) + 2.4, z, f.nx, f.nz, 0.8, 0.5, uvs[i]);
    });
    scene.add(mesh(geo, tex, night));
  }

  // ----- Name boards on public buildings -----
  if (titled.length) {
    const W = 512, H = 128;
    const { tex, uvs } = atlas(titled, W, H, (g, b, x0, y0) => {
      const [bg, fg] = TITLE_COLORS[b.kind] || ['#33302b', '#f3ede0'];
      board(g, x0, y0, W, H, bg, fg);
      g.fillStyle = fg;
      if (b.subtitle) {
        fit(g, b.subtitle, 30, W - 50, 500);
        g.fillText(b.subtitle, x0 + W / 2, y0 + 36);
        fit(g, b.title, 50, W - 50);
        g.fillText(b.title, x0 + W / 2, y0 + 84);
      } else {
        fit(g, b.title, 64, W - 50);
        g.fillText(b.title, x0 + W / 2, y0 + H / 2 + 3);
      }
    });
    const geo = { p: [], n: [], uv: [] };
    titled.forEach((b, i) => {
      const f = b.face;
      const w = b.board;
      const y = (b.base ?? 0) + Math.max(Math.min(b.h - w / 8 - 0.3, 4.4), 1.4);
      plate(geo, f.x + f.nx * 0.09, y, f.z + f.nz * 0.09, f.nx, f.nz, w, w / 4, uvs[i]);
    });
    scene.add(mesh(geo, tex, night));
  }

  // ----- Street-name signs on poles -----
  const spots = streetSignSpots(streets, { radius, blocked, roads });
  if (spots.length) {
    const W = 512, H = 128;
    const { tex, uvs } = atlas(spots, W, H, (g, s, x0, y0) => {
      board(g, x0, y0, W, H, '#1f4e8c', '#ffffff');
      g.fillStyle = '#ffffff';
      fit(g, s.name, 66, W - 56);
      g.fillText(s.name, x0 + W / 2, y0 + H / 2 + 3);
    });
    const geo = { p: [], n: [], uv: [] };
    const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.045, 2.6, 6), new THREE.MeshLambertMaterial({ color: 0x5b6068 }), spots.length);
    const m = new THREE.Matrix4();
    spots.forEach((s, i) => {
      const y = ground(s.x, s.z);
      // The board runs along the street, readable from both sides of it.
      const nx = -Math.sin(s.angle), nz = Math.cos(s.angle);
      plate(geo, s.x + nx * 0.02, y + 2.75, s.z + nz * 0.02, nx, nz, 1.5, 0.375, uvs[i]);
      plate(geo, s.x - nx * 0.02, y + 2.75, s.z - nz * 0.02, -nx, -nz, 1.5, 0.375, uvs[i]);
      pole.setMatrixAt(i, m.makeTranslation(s.x, y + 1.3, s.z)); // up to the board's lower edge
    });
    scene.add(mesh(geo, tex, night));
    scene.add(pole);
  }
  return { numbers: numbered.length, titles: titled.length, streets: spots.length, poles: spots.map(({ x, z }) => ({ x, z })) };
}
