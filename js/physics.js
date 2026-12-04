// Basit ve hızlı çarpışma: harita tamamen eksen hizalı kutulardan (AABB) oluşur.
import { PHYS } from './config.js';

const EPS = 0.001;

export function overlapBox(boxes, x, y, z, hw, h) {
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (x + hw > b.minX + EPS && x - hw < b.maxX - EPS &&
        z + hw > b.minZ + EPS && z - hw < b.maxZ - EPS &&
        y + h > b.minY + EPS && y < b.maxY - EPS) return b;
  }
  return null;
}

export function pointInBoxes(boxes, x, y, z, pad = 0) {
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (x > b.minX - pad && x < b.maxX + pad && y > b.minY - pad && y < b.maxY + pad && z > b.minZ - pad && z < b.maxZ + pad) return b;
  }
  return null;
}

// body: { pos, vel, hw, height, onGround }
export function moveBody(boxes, body, dt) {
  const p = body.pos, v = body.vel, hw = body.hw, h = body.height;
  const maxD = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) * dt;
  const steps = Math.max(1, Math.ceil(maxD / 0.15));
  const sdt = dt / steps;
  const couldStep = body.onGround || v.y <= 0;
  let onGround = false;
  let stepped = 0;

  for (let s = 0; s < steps; s++) {
    // --- X ---
    if (v.x !== 0) {
      const nx = p.x + v.x * sdt;
      let b = overlapBox(boxes, nx, p.y, p.z, hw, h);
      if (b) {
        const rise = b.maxY - p.y;
        if (couldStep && rise > 0 && rise <= PHYS.stepHeight && !overlapBox(boxes, nx, b.maxY + EPS, p.z, hw, h)) {
          p.y = b.maxY + EPS; p.x = nx; stepped += rise;
        } else {
          p.x = v.x > 0 ? b.minX - hw - EPS : b.maxX + hw + EPS;
          v.x = 0;
        }
      } else p.x = nx;
    }
    // --- Z ---
    if (v.z !== 0) {
      const nz = p.z + v.z * sdt;
      let b = overlapBox(boxes, p.x, p.y, nz, hw, h);
      if (b) {
        const rise = b.maxY - p.y;
        if (couldStep && rise > 0 && rise <= PHYS.stepHeight && !overlapBox(boxes, p.x, b.maxY + EPS, nz, hw, h)) {
          p.y = b.maxY + EPS; p.z = nz; stepped += rise;
        } else {
          p.z = v.z > 0 ? b.minZ - hw - EPS : b.maxZ + hw + EPS;
          v.z = 0;
        }
      } else p.z = nz;
    }
    // --- Y ---
    const ny = p.y + v.y * sdt;
    const b = overlapBox(boxes, p.x, ny, p.z, hw, h);
    if (b) {
      if (v.y <= 0) { p.y = b.maxY; onGround = true; }
      else p.y = b.minY - h - EPS;
      v.y = 0;
    } else p.y = ny;
    if (p.y <= 0) { p.y = 0; if (v.y < 0) v.y = 0; onGround = true; }
  }
  // Yerde durma kontrolü (aşağıda hemen bir yüzey var mı?)
  if (!onGround && v.y <= 0) {
    if (p.y <= 0.002 || overlapBox(boxes, p.x, p.y - 0.03, p.z, hw, h)) onGround = true;
  }
  body.onGround = onGround;
  return stepped;
}

// Işın–kutu (slab). Dönüş: t veya -1. out.n = normal ekseni
export function rayBox(ox, oy, oz, dx, dy, dz, b, tmax, out) {
  let tmin = 0, t1 = tmax, axis = -1, sign = 0;
  // X
  if (Math.abs(dx) < 1e-9) { if (ox < b.minX || ox > b.maxX) return -1; }
  else {
    const inv = 1 / dx;
    let ta = (b.minX - ox) * inv, tb = (b.maxX - ox) * inv;
    let s = -1;
    if (ta > tb) { const t = ta; ta = tb; tb = t; s = 1; }
    if (ta > tmin) { tmin = ta; axis = 0; sign = s; }
    if (tb < t1) t1 = tb;
    if (tmin > t1) return -1;
  }
  if (Math.abs(dy) < 1e-9) { if (oy < b.minY || oy > b.maxY) return -1; }
  else {
    const inv = 1 / dy;
    let ta = (b.minY - oy) * inv, tb = (b.maxY - oy) * inv;
    let s = -1;
    if (ta > tb) { const t = ta; ta = tb; tb = t; s = 1; }
    if (ta > tmin) { tmin = ta; axis = 1; sign = s; }
    if (tb < t1) t1 = tb;
    if (tmin > t1) return -1;
  }
  if (Math.abs(dz) < 1e-9) { if (oz < b.minZ || oz > b.maxZ) return -1; }
  else {
    const inv = 1 / dz;
    let ta = (b.minZ - oz) * inv, tb = (b.maxZ - oz) * inv;
    let s = -1;
    if (ta > tb) { const t = ta; ta = tb; tb = t; s = 1; }
    if (ta > tmin) { tmin = ta; axis = 2; sign = s; }
    if (tb < t1) t1 = tb;
    if (tmin > t1) return -1;
  }
  if (axis < 0) return -1; // başlangıç kutunun içinde
  if (out) { out.axis = axis; out.sign = sign; }
  return tmin;
}

export function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
  const lx = ox - cx, ly = oy - cy, lz = oz - cz;
  const b = lx * dx + ly * dy + lz * dz;
  const c = lx * lx + ly * ly + lz * lz - r * r;
  const disc = b * b - c;
  if (disc < 0) return -1;
  const t = -b - Math.sqrt(disc);
  return t >= 0 ? t : -1;
}

const tmpOut = { axis: 0, sign: 0 };
// Dünya ışını: { t, x,y,z, nx,ny,nz, box } veya null
export function raycastWorld(boxes, o, d, maxDist) {
  let best = maxDist, bestBox = null, ax = -1, sg = 0;
  for (let i = 0; i < boxes.length; i++) {
    const t = rayBox(o.x, o.y, o.z, d.x, d.y, d.z, boxes[i], best, tmpOut);
    if (t >= 0 && t < best) { best = t; bestBox = boxes[i]; ax = tmpOut.axis; sg = tmpOut.sign; }
  }
  // zemin
  if (d.y < -1e-6) {
    const t = -o.y / d.y;
    if (t >= 0 && t < best) { best = t; bestBox = null; ax = 1; sg = 1; }
  }
  if (ax < 0) return null;
  const n = [0, 0, 0]; n[ax] = sg;
  return { t: best, x: o.x + d.x * best, y: o.y + d.y * best, z: o.z + d.z * best, nx: n[0], ny: n[1], nz: n[2], box: bestBox };
}

export function lineClear(boxes, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) return true;
  const ix = dx / len, iy = dy / len, iz = dz / len;
  for (let i = 0; i < boxes.length; i++) {
    const t = rayBox(a.x, a.y, a.z, ix, iy, iz, boxes[i], len, null);
    if (t >= 0 && t < len - 0.01) return false;
  }
  return true;
}
