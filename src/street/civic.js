// What marks a public building beyond its facade (see styleOf in labels.js): a Star of David or a
// cross standing on top of the street wall, a dome with a crescent on a mosque's roof, and a
// canopy on posts over a school's entrance. Built after the buildings (b.top is the roof height)
// and placed at final heights, so the caller marks it as already on the terrain.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { styleOf, domeOf, canopyOf, onRoad } from './labels.js';

function emblemTexture(kind) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.lineJoin = 'round';
  if (kind === 'star') {
    // Two interlaced triangles.
    g.strokeStyle = '#2f5fa8'; g.lineWidth = 22;
    for (const flip of [1, -1]) {
      g.beginPath();
      for (let k = 0; k < 3; k++) {
        const a = -Math.PI / 2 * flip + (k * 2 * Math.PI) / 3;
        g[k ? 'lineTo' : 'moveTo'](128 + Math.cos(a) * 104, 128 + Math.sin(a) * 104);
      }
      g.closePath(); g.stroke();
    }
  } else if (kind === 'cross') {
    g.fillStyle = '#6b5a45';
    g.fillRect(108, 10, 40, 236);
    g.fillRect(48, 64, 160, 40);
  } else {
    // Crescent: a gold disc with an offset disc cut out.
    g.fillStyle = '#d4aa3f';
    g.beginPath(); g.arc(128, 128, 100, 0, Math.PI * 2); g.fill();
    g.globalCompositeOperation = 'destination-out';
    g.beginPath(); g.arc(168, 112, 86, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}


/**
 * Adds the marks to `scene`; returns { posts: [{ x, z }] } for the canopy posts, which are solid.
 * `ground(x, z)` is the terrain height; a canopy whose posts would stand in a building
 * (`blocked`) or on a road for cars (`roads`) is left out.
 */
export function buildCivic(scene, { solids, venue, night = false, shadows = false, ground = () => 0, roads = [], blocked = () => false }) {
  const emblems = { star: [], cross: [], crescent: [] };
  const domes = [], canopies = [], posts = [];
  for (const b of solids) {
    const style = b !== venue ? styleOf(b.kind) : null;
    if (!style || b.top == null) continue;
    const f = b.face;
    if (style.emblem && f) {
      // Standing on the top of the wall (on the parapet, which buildings 6 m and taller have).
      const size = Math.min(Math.max(f.len * 0.18, 1.3), 2.6);
      const y = b.top + (b.h >= 6 ? 0.55 : 0) + size / 2;
      emblems[style.emblem].push({ x: f.x + f.nx * 0.03, y, z: f.z + f.nz * 0.03, nx: f.nx, nz: f.nz, size });
    }
    const dome = style.dome && domeOf(b.pts);
    if (dome) {
      domes.push({ ...dome, y: b.top });
      const size = Math.max(0.9, dome.r * 0.28);
      emblems.crescent.push({ x: dome.x, y: b.top + 0.8 + dome.r + 0.9 + size * 0.4, z: dome.z, nx: f ? f.nx : 0, nz: f ? f.nz : 1, size });
    }
    const canopy = style.canopy && canopyOf(f, b.h);
    if (canopy && ![...canopy.posts, canopy.front].some((p) => blocked(p.x, p.z) || onRoad(p.x, p.z, roads, 0.3))) canopies.push({ b, f, c: canopy });
  }

  // Emblems: flat cut-outs, seen from both sides (they are symmetric).
  for (const [kind, list] of Object.entries(emblems)) {
    if (!list.length) continue;
    const geos = list.map((e) => {
      const g = new THREE.PlaneGeometry(e.size, e.size);
      g.rotateY(Math.atan2(e.nx, e.nz));
      g.translate(e.x, e.y, e.z);
      return g;
    });
    const mat = new THREE.MeshLambertMaterial({ map: emblemTexture(kind), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, ...(night ? { emissive: 0x332a18 } : {}) });
    scene.add(new THREE.Mesh(mergeGeometries(geos), mat));
    geos.forEach((g) => g.dispose());
  }

  // Domes: a short drum, a hemisphere and a finial.
  if (domes.length) {
    const geos = [];
    for (const d of domes) {
      const drum = new THREE.CylinderGeometry(d.r, d.r, 0.8, 32); drum.translate(d.x, d.y + 0.4, d.z);
      const cap = new THREE.SphereGeometry(d.r, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2); cap.translate(d.x, d.y + 0.8, d.z);
      const fin = new THREE.CylinderGeometry(0.06, 0.06, 0.9, 6); fin.translate(d.x, d.y + 0.8 + d.r + 0.45, d.z);
      for (const g of [drum, cap, fin]) { g.deleteAttribute('uv'); geos.push(g.index ? g.toNonIndexed() : g); }
    }
    const m = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshLambertMaterial({ color: night ? 0x8f7a3e : 0xd6b45a }));
    m.castShadow = shadows;
    scene.add(m);
  }

  // School canopy: a slab over the entrance at the middle of the street wall, on two posts that
  // reach down to the pavement (lower than the floor on a slope).
  if (canopies.length) {
    const geos = [];
    for (const { b, f, c } of canopies) {
      const y = b.base + 2.9;
      const slab = new THREE.BoxGeometry(c.w, 0.22, c.depth);
      slab.rotateY(Math.atan2(f.nx, f.nz));
      slab.translate(f.x + f.nx * c.depth / 2, y, f.z + f.nz * c.depth / 2);
      geos.push(slab);
      for (const p of c.posts) {
        const g0 = Math.min(ground(p.x, p.z), b.base);
        const post = new THREE.CylinderGeometry(0.09, 0.09, y - g0, 8);
        post.translate(p.x, (y + g0) / 2, p.z);
        geos.push(post);
        posts.push(p);
      }
    }
    const m = new THREE.Mesh(mergeGeometries(geos.map((g) => { g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; })), new THREE.MeshLambertMaterial({ color: 0xe8e4da }));
    m.castShadow = shadows; m.receiveShadow = shadows;
    scene.add(m);
  }
  return { posts };
}
