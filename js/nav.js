// Izgara üzerinde A* yol bulma + yol yumuşatma (botlar için)
import * as THREE from 'three';
import { CELL } from './config.js';

export class Nav {
  constructor(map) {
    this.map = map;
    this.W = map.W; this.H = map.H;
    const N = this.W * this.H;
    this.walk = new Uint8Array(N);
    this.h = new Float32Array(N);
    for (let r = 0; r < this.H; r++) for (let c = 0; c < this.W; c++) {
      this.walk[r * this.W + c] = map.walkable(c, r) ? 1 : 0;
      this.h[r * this.W + c] = map.floorH(c, r);
    }
    this.g = new Float32Array(N);
    this.f = new Float32Array(N);
    this.parent = new Int32Array(N);
    this.state = new Uint8Array(N); // 0 yok, 1 açık, 2 kapalı
  }

  ok(c, r) { return c >= 0 && r >= 0 && c < this.W && r < this.H && this.walk[r * this.W + c] === 1; }
  hAt(c, r) { return this.h[r * this.W + c]; }

  nearestWalkable(c, r) {
    if (this.ok(c, r)) return [c, r];
    for (let rad = 1; rad < 6; rad++) {
      for (let dr = -rad; dr <= rad; dr++) for (let dc = -rad; dc <= rad; dc++) {
        if (Math.max(Math.abs(dr), Math.abs(dc)) !== rad) continue;
        if (this.ok(c + dc, r + dr)) return [c + dc, r + dr];
      }
    }
    return [c, r];
  }

  canStep(fromIdx, toIdx) {
    const dh = this.h[toIdx] - this.h[fromIdx];
    return dh <= 0.45 && dh >= -1.3;
  }

  findPath(from, to) {
    const W = this.W;
    let [sc, sr] = this.nearestWalkable(Math.floor(from.x / CELL), Math.floor(from.z / CELL));
    let [gc, gr] = this.nearestWalkable(Math.floor(to.x / CELL), Math.floor(to.z / CELL));
    const start = sr * W + sc, goal = gr * W + gc;
    this.state.fill(0);
    const open = [start];
    this.g[start] = 0;
    this.f[start] = Math.hypot(gc - sc, gr - sr);
    this.parent[start] = -1;
    this.state[start] = 1;
    let found = start === goal;
    let iter = 0;
    while (open.length && !found && iter++ < 4000) {
      // küçük ızgara: doğrusal arama yeterince hızlı
      let bi = 0;
      for (let i = 1; i < open.length; i++) if (this.f[open[i]] < this.f[open[bi]]) bi = i;
      const cur = open[bi];
      open[bi] = open[open.length - 1]; open.pop();
      if (cur === goal) { found = true; break; }
      this.state[cur] = 2;
      const cc = cur % W, cr = (cur / W) | 0;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const nc = cc + dc, nr = cr + dr;
        if (!this.ok(nc, nr)) continue;
        if (dr && dc && (!this.ok(cc + dc, cr) || !this.ok(cc, cr + dr))) continue;
        const ni = nr * W + nc;
        if (this.state[ni] === 2) continue;
        if (!this.canStep(cur, ni)) continue;
        if (dr && dc) { // çaprazda yükseklik farkı olmasın
          if (Math.abs(this.h[ni] - this.h[cur]) > 0.01 || Math.abs(this.h[cr * W + nc] - this.h[cur]) > 0.01 || Math.abs(this.h[nr * W + cc] - this.h[cur]) > 0.01) continue;
        }
        const ng = this.g[cur] + (dr && dc ? 1.4142 : 1);
        if (this.state[ni] === 1 && ng >= this.g[ni]) continue;
        this.g[ni] = ng;
        this.f[ni] = ng + Math.hypot(gc - nc, gr - nr);
        this.parent[ni] = cur;
        if (this.state[ni] !== 1) { this.state[ni] = 1; open.push(ni); }
      }
    }
    if (!found) return [new THREE.Vector3(to.x, 0, to.z)];
    const cells = [];
    for (let i = goal; i !== -1; i = this.parent[i]) cells.push(i);
    cells.reverse();
    const pts = cells.map(i => new THREE.Vector3(((i % W) + 0.5) * CELL, this.h[i], (((i / W) | 0) + 0.5) * CELL));
    // ilk noktayı gerçek başlangıç, sonuncuyu gerçek hedef yap
    pts[0] = new THREE.Vector3(from.x, pts[0].y, from.z);
    if (this.ok(Math.floor(to.x / CELL), Math.floor(to.z / CELL))) pts[pts.length - 1] = new THREE.Vector3(to.x, pts[pts.length - 1].y, to.z);
    return this.smooth(pts);
  }

  // a → b doğrusu yürünebilir mi (0.42 m yarıçap boşluk)
  clearLine(a, b) {
    const dx = b.x - a.x, dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    const steps = Math.ceil(len / 0.35);
    let prevH = null;
    const R = 0.42;
    for (let i = 0; i <= steps; i++) {
      const t = i / Math.max(1, steps);
      const x = a.x + dx * t, z = a.z + dz * t;
      const c = Math.floor(x / CELL), r = Math.floor(z / CELL);
      if (!this.ok(c, r)) return false;
      const hc = this.hAt(c, r);
      if (prevH !== null && (hc - prevH > 0.45 || hc - prevH < -1.3)) return false;
      prevH = hc;
      for (const [ox, oz] of [[-R, -R], [R, -R], [-R, R], [R, R]]) {
        const cc = Math.floor((x + ox) / CELL), rr = Math.floor((z + oz) / CELL);
        if (!this.ok(cc, rr)) return false;
        if (this.hAt(cc, rr) - hc > 0.45) return false;
      }
    }
    return true;
  }

  smooth(pts) {
    if (pts.length <= 2) return pts;
    const out = [pts[0]];
    let i = 0;
    while (i < pts.length - 1) {
      let j = pts.length - 1;
      while (j > i + 1 && !this.clearLine(pts[i], pts[j])) j--;
      out.push(pts[j]);
      i = j;
    }
    return out;
  }

  randomCellNear(x, z, minR, maxR, rand = Math.random) {
    for (let k = 0; k < 40; k++) {
      const a = rand() * Math.PI * 2, d = minR + rand() * (maxR - minR);
      const c = Math.floor((x + Math.cos(a) * d) / CELL), r = Math.floor((z + Math.sin(a) * d) / CELL);
      if (this.ok(c, r)) return new THREE.Vector3((c + 0.5) * CELL, this.hAt(c, r), (r + 0.5) * CELL);
    }
    return new THREE.Vector3(x, 0, z);
  }
}
