// Ground elevation around a photo spot, so streets climb hills and buildings stand on slopes.
// Source: the open Terrarium elevation tiles on AWS (Mapzen/Tilezen: SRTM, NED and others),
// one PNG per tile where each pixel's colour encodes the height in metres.
// Heights come back relative to the photo spot (0 there), in the street scene's metres.

const URL = (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
const Z = 15; // ~4.8 m per pixel at the equator, finer towards the poles

export const tileX = (lng) => ((lng + 180) / 360) * 2 ** Z;
export const tileY = (lat) => {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** Z;
};

/** Metres above sea level from a Terrarium pixel. */
export const terrariumHeight = (r, g, b) => r * 256 + g + b / 256 - 32768;
/** Tile column wrapped round the 180° meridian. */
export const wrapX = (x) => ((x % 2 ** Z) + 2 ** Z) % 2 ** Z;

async function tilePixels(x, y) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 7000);
  try {
    const r = await fetch(URL(Z, wrapX(x), y), { signal: ctl.signal });
    if (!r.ok) throw new Error(`terrain ${r.status}`);
    const bmp = await createImageBitmap(await r.blob());
    const c = document.createElement('canvas');
    c.width = bmp.width; c.height = bmp.height;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(bmp, 0, 0);
    return g.getImageData(0, 0, c.width, c.height).data;
  } finally {
    clearTimeout(timer);
  }
}

const FLAT = { at: () => 0, relief: 0, source: 'flat' };

/**
 * A height field covering ±half metres around (lat, lng), sampled every `cell` metres.
 * Returns { at(x, z), relief, source }. Falls back to flat ground if the tiles don't load.
 */
async function fetchTerrain(lat, lng, half = 400, cell = 4) {
  const kx = Math.cos((lat * Math.PI) / 180) * 111320, kz = 110540;
  const dLng = half / kx, dLat = half / kz;
  const x0 = Math.floor(tileX(lng - dLng)), x1 = Math.floor(tileX(lng + dLng));
  const y0 = Math.floor(tileY(lat + dLat)), y1 = Math.floor(tileY(lat - dLat));
  const tiles = new Map();
  const jobs = [];
  // A tile that fails leaves a hole, filled below, rather than flattening the whole place.
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) jobs.push(tilePixels(x, y).then((px) => tiles.set(`${x},${y}`, px), () => {}));
  await Promise.all(jobs);
  if (!tiles.size) return FLAT;

  // Elevation at a fractional tile coordinate (bilinear between pixels).
  const raw = (tx, ty) => {
    const px = tx * 256 - 0.5, py = ty * 256 - 0.5;
    const ix = Math.floor(px), iy = Math.floor(py), fx = px - ix, fy = py - iy;
    const v = (gx, gy) => {
      const t = tiles.get(`${Math.floor(gx / 256)},${Math.floor(gy / 256)}`);
      if (!t) return NaN;
      const i = ((((gy % 256) + 256) % 256) * 256 + (((gx % 256) + 256) % 256)) * 4;
      return terrariumHeight(t[i], t[i + 1], t[i + 2]);
    };
    const a = v(ix, iy), b = v(ix + 1, iy), c = v(ix, iy + 1), d = v(ix + 1, iy + 1);
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy; // NaN at a hole
  };

  // Sample onto the local grid (x east, z south), then smooth: the source is a few metres
  // per pixel and noisy in cities, while streets should read as gentle slopes.
  const n = Math.round((half * 2) / cell) + 1;
  let h = new Float32Array(n * n);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = -half + i * cell, z = -half + j * cell;
      const v = raw(tileX(lng + x / kx), tileY(lat - z / kz));
      h[j * n + i] = Number.isFinite(v) ? v : NaN;
    }
  }
  // Fill holes (missing tiles) with the mean.
  let sum = 0, cnt = 0;
  for (const v of h) if (Number.isFinite(v)) { sum += v; cnt++; }
  if (!cnt) return FLAT;
  const mean = sum / cnt;
  for (let k = 0; k < h.length; k++) if (!Number.isFinite(h[k])) h[k] = mean;
  const blur = (src, r) => {
    const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      let s = 0, c = 0;
      for (let d = -r; d <= r; d++) { const ii = i + d; if (ii >= 0 && ii < n) { s += src[j * n + ii]; c++; } }
      tmp[j * n + i] = s / c;
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      let s = 0, c = 0;
      for (let d = -r; d <= r; d++) { const jj = j + d; if (jj >= 0 && jj < n) { s += tmp[jj * n + i]; c++; } }
      out[j * n + i] = s / c;
    }
    return out;
  };
  h = blur(blur(h, 2), 2);

  const sample = (x, z) => {
    const fx = Math.min(n - 1.001, Math.max(0, (x + half) / cell)), fz = Math.min(n - 1.001, Math.max(0, (z + half) / cell));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, w = fz - j;
    const a = h[j * n + i], b = h[j * n + i + 1], c = h[(j + 1) * n + i], d = h[(j + 1) * n + i + 1];
    return (a * (1 - u) + b * u) * (1 - w) + (c * (1 - u) + d * u) * w;
  };
  const base = sample(0, 0);
  let lo = Infinity, hi = -Infinity;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = -half + i * cell, z = -half + j * cell;
    if (x * x + z * z > 260 * 260) continue;
    const v = h[j * n + i];
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  return { at: (x, z) => sample(x, z) - base, relief: hi - lo, half, cell, n, source: 'terrarium' };
}

const cache = new Map();
/** Cached per place; never rejects (flat ground on any failure or after 8 s). */
export function loadTerrain(lat, lng) {
  const key = `${lat.toFixed(5)},${lng.toFixed(5)}`;
  if (!cache.has(key)) {
    const p = Promise.race([fetchTerrain(lat, lng), new Promise((r) => setTimeout(() => r(FLAT), 8000))]).catch(() => FLAT);
    cache.set(key, p);
    p.then((t) => { if (t === FLAT) cache.delete(key); });
  }
  return cache.get(key);
}
