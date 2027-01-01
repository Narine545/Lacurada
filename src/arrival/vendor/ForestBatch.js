// CastleMage, MIT © 2026 Narine545. Adapted entry imports only.
// Compact static geometry accumulator for the forest: world-space vertices with
// tint + moss, and an `aux` channel = (ambient occlusion, sway, foxfire, lantern light).
// Lantern and foxfire light is baked per vertex, so any number of lamps costs nothing.
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { BoundingInfo } from '@babylonjs/core/Culling/boundingInfo';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';

const grow = (arr, need) => {
  if (need <= arr.length) return arr;
  const next = new arr.constructor(Math.max(need, arr.length * 2));
  next.set(arr);
  return next;
};
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export class LightField {
  constructor() { this.warm = []; this.fox = []; this.lamps = []; }
  addWarm(x, y, z, radius = 9, power = 1) { this.warm.push([x, y, z, radius, power]); }
  addFox(x, y, z, radius = 4, power = 1) { this.fox.push([x, y, z, radius, power]); }
  static sum(list, x, y, z, nx, ny, nz, wrap) {
    let s = 0;
    for (const l of list) {
      const dx = l[0] - x, dy = l[1] - y, dz = l[2] - z, d2 = dx * dx + dy * dy + dz * dz, r2 = l[3] * l[3];
      if (d2 >= r2) continue;
      const f = 1 - d2 / r2, d = Math.sqrt(d2) || 1;
      const nl = Math.max(0, (dx * nx + dy * ny + dz * nz) / d);
      s += (l[4] * f * f * (wrap + (1 - wrap) * nl)) / (1 + d2 * 0.22);
    }
    return s;
  }
}

export class Batch {
  constructor() {
    this.n = 0; this.m = 0;
    this.pos = new Float32Array(3072); this.nor = new Float32Array(3072); this.uv = new Float32Array(2048);
    this.col = new Uint8Array(4096); this.aux = new Uint8Array(4096); this.idx = new Uint32Array(6144);
    this.tint = [1, 1, 1]; this.moss = 0; this.ao = 1; this.sway = 0; this.fox = 0; this.warm = 0;
    this.pivots = null;   // [first vertex, x, y, z] runs of hanging things
  }
  /** Everything emitted from here on swings about this point (materials with a `pivot` attribute). */
  hang(x, y, z) { (this.pivots ??= []).push([this.n, x, y, z]); return this; }
  set(o) { Object.assign(this, { tint: [1, 1, 1], moss: 0, ao: 1, sway: 0, fox: 0, warm: 0 }, o); return this; }
  v(x, y, z, nx, ny, nz, u, v, ao = this.ao, sway = this.sway, moss = this.moss, shade = 1) {
    const i = this.n++;
    if (i * 3 + 3 > this.pos.length) {
      this.pos = grow(this.pos, i * 3 + 3); this.nor = grow(this.nor, i * 3 + 3);
      this.uv = grow(this.uv, this.pos.length); this.col = grow(this.col, this.pos.length * 2); this.aux = grow(this.aux, this.pos.length * 2);
    }
    const p = i * 3, q = i * 4, c = this.tint, l = Math.hypot(nx, ny, nz) || 1;
    this.pos[p] = x; this.pos[p + 1] = y; this.pos[p + 2] = z;
    this.nor[p] = nx / l; this.nor[p + 1] = ny / l; this.nor[p + 2] = nz / l;
    this.uv[i * 2] = u; this.uv[i * 2 + 1] = v;
    const b = (k) => Math.max(0, Math.min(255, Math.round(k * 255)));
    // Tints above 1 are legal in authoring; stored at half range and doubled by material gain.
    this.col[q] = b(c[0] * shade * 0.5); this.col[q + 1] = b(c[1] * shade * 0.5); this.col[q + 2] = b(c[2] * shade * 0.5); this.col[q + 3] = b(moss);
    this.aux[q] = b(ao); this.aux[q + 1] = b(sway); this.aux[q + 2] = b(this.fox); this.aux[q + 3] = b(this.warm);
    return i;
  }
  t(a, b, c) {
    if (this.m + 3 > this.idx.length) this.idx = grow(this.idx, this.m + 3);
    this.idx[this.m++] = a; this.idx[this.m++] = b; this.idx[this.m++] = c;
  }
  /** Quad in perimeter order, wound to face `f`. */
  quad(p0, p1, p2, p3, f, uvs, o = {}) {
    let n = norm(cross(sub(p2, p0), sub(p1, p0)));
    const flip = n[0] * f[0] + n[1] * f[1] + n[2] * f[2] < 0;
    if (flip) n = n.map((c) => -c);
    const nn = o.normal || n, pts = [p0, p1, p2, p3], base = this.n;
    for (let i = 0; i < 4; i++) {
      this.v(...pts[i], ...nn, uvs[i][0], uvs[i][1], o.aos ? o.aos[i] : this.ao, o.sways ? o.sways[i] : this.sway, this.moss, o.shades ? o.shades[i] : 1);
    }
    if (flip) { this.t(base, base + 2, base + 1); this.t(base, base + 3, base + 2); }
    else { this.t(base, base + 1, base + 2); this.t(base, base + 2, base + 3); }
  }
  tri(p0, p1, p2, f, uvs) {
    let n = norm(cross(sub(p2, p0), sub(p1, p0)));
    const flip = n[0] * f[0] + n[1] * f[1] + n[2] * f[2] < 0;
    if (flip) n = n.map((c) => -c);
    const base = this.n;
    this.v(...p0, ...n, ...uvs[0]); this.v(...p1, ...n, ...uvs[1]); this.v(...p2, ...n, ...uvs[2]);
    if (flip) this.t(base, base + 2, base + 1); else this.t(base, base + 1, base + 2);
  }
  /**
   * Smooth tube along `path` with radius per point. `o`: sides, u (repeats around), v (metres per tile),
   * ao(i,t), wob(i,angle) radial multiplier, capEnd, capStart, sway(t).
   */
  tube(path, radii, o = {}) {
    const S = o.sides ?? 6, N = path.length, uRep = o.u ?? 1, vm = o.v ?? 1.6;
    let T = norm(sub(path[1], path[0]));
    let R = Math.abs(T[1]) < 0.92 ? norm(cross([0, 1, 0], T)) : norm(cross([1, 0, 0], T));
    let vAcc = o.v0 ?? 0;
    const base = this.n;
    for (let i = 0; i < N; i++) {
      const T1 = norm(sub(path[Math.min(N - 1, i + 1)], path[Math.max(0, i - 1)]));
      const dt = R[0] * T1[0] + R[1] * T1[1] + R[2] * T1[2];
      R = norm([R[0] - T1[0] * dt, R[1] - T1[1] * dt, R[2] - T1[2] * dt]);
      T = T1;
      const B = cross(R, T);
      if (i) vAcc += Math.hypot(...sub(path[i], path[i - 1])) / vm;
      const slope = i < N - 1 ? (radii[i] - radii[i + 1]) / (Math.hypot(...sub(path[i + 1], path[i])) || 1) : 0;
      const t = i / (N - 1);
      const ao = o.ao ? o.ao(i, t) : this.ao, sw = o.sway ? o.sway(t) : this.sway;
      if (o.tint) this.tint = o.tint(t);
      for (let s = 0; s <= S; s++) {
        const a = ((s % S) / S) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
        const r = radii[i] * (o.wob ? o.wob(i, a) : 1);
        const nx = R[0] * c + B[0] * sn, ny = R[1] * c + B[1] * sn, nz = R[2] * c + B[2] * sn;
        const under = o.under ? 1 - o.under * Math.max(0, -ny) : 1;
        this.v(path[i][0] + nx * r, path[i][1] + ny * r, path[i][2] + nz * r, nx + T[0] * slope, ny + T[1] * slope, nz + T[2] * slope, (s / S) * uRep, vAcc, ao * under, sw);
      }
    }
    const st = S + 1;
    for (let i = 0; i < N - 1; i++) for (let s = 0; s < S; s++) {
      const a = base + i * st + s, b = a + 1, c = b + st, d = a + st;
      this.t(a, b, c); this.t(a, c, d);
    }
    const cap = (i, dir) => {
      const b0 = this.n, ring = base + i * st, d = dir > 0 ? T : norm(sub(path[0], path[1]));
      this.v(...path[i], ...d, 0.5, 0.5);
      for (let s = 0; s <= S; s++) {
        const k = (ring + s) * 3, a = (s / S) * Math.PI * 2;
        this.v(this.pos[k], this.pos[k + 1], this.pos[k + 2], ...d, 0.5 + 0.22 * Math.cos(a), 0.5 + 0.22 * Math.sin(a));
      }
      for (let s = 0; s < S; s++) dir > 0 ? this.t(b0, b0 + 2 + s, b0 + 1 + s) : this.t(b0, b0 + 1 + s, b0 + 2 + s);
    };
    if (o.capEnd) cap(N - 1, 1);
    if (o.capStart) cap(0, -1);
  }
  /** Oriented box; `ax` = [right, up, forward] unit axes. Chamfer is implied by smooth-ish shading. */
  box(c, half, ax, uvm = 1.6, o = {}) {
    const [r, u, f] = ax;
    const P = (i, j, k) => [0, 1, 2].map((q) => c[q] + r[q] * half[0] * i + u[q] * half[1] * j + f[q] * half[2] * k);
    const w = half[0] * 2 / uvm, h = half[1] * 2 / uvm, d = half[2] * 2 / uvm, ou = o.ou ?? 0, ov = o.ov ?? 0;
    const q = (a, b, g, e, n, x, y) => this.quad(a, b, g, e, n, [[ou, ov], [ou + x, ov], [ou + x, ov + y], [ou, ov + y]]);
    const neg = (a) => a.map((v) => -v);
    q(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), f, w, h);
    q(P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1), neg(f), w, h);
    q(P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), r, d, h);
    q(P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), neg(r), d, h);
    if (!o.noTop) q(P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), u, w, d);
    if (o.bottom) q(P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), neg(u), w, d);
  }
  /** Surface of revolution around +Y. profile: [r, y] bottom to top. */
  lathe(x, y, z, profile, sides = 8, o = {}) {
    const base = this.n, st = sides + 1, L = profile.length;
    let arc = 0;
    for (let i = 0; i < L; i++) {
      const a = profile[Math.max(0, i - 1)], b = profile[Math.min(L - 1, i + 1)];
      const dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy) || 1;
      if (i) arc += Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]);
      for (let s = 0; s <= sides; s++) {
        const an = ((s % sides) / sides) * Math.PI * 2 + (o.rot ?? 0), c = Math.cos(an), sn = Math.sin(an);
        const sx = o.sx ?? 1, sz = o.sz ?? 1, lx = (o.lx ?? 0) * profile[i][1], lz = (o.lz ?? 0) * profile[i][1];
        this.v(x + c * profile[i][0] * sx + lx, y + profile[i][1], z + sn * profile[i][0] * sz + lz, c * dy / l, -dr / l, sn * dy / l, (s / sides) * (o.u ?? 1), arc / (o.v ?? 1.6), o.aoFn ? o.aoFn(i / (L - 1)) : this.ao);
      }
    }
    for (let i = 0; i < L - 1; i++) for (let s = 0; s < sides; s++) {
      const a = base + i * st + s, b = a + 1, c = b + st, d = a + st;
      if (profile[i][0] > 1e-4) this.t(a, b, c);
      if (profile[i + 1][0] > 1e-4) this.t(a, c, d);
    }
  }
  /**
   * Smooth skin over a grid of points: `at(i, j)` returns { p, uv, ao?, moss?, shade?, fox?, tint? }.
   * Normals come from the surface itself; `out(p)` only tells which side is outside.
   */
  skin(rows, cols, at, out, { wrap = false } = {}) {
    const g = [], N = [], base = this.n, id = (i, j) => i * (cols + 1) + j;
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) { g.push(at(i, j)); N.push([0, 0, 0]); }
    const tris = [];
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) for (const t of [[id(i, j), id(i, j + 1), id(i + 1, j + 1)], [id(i, j), id(i + 1, j + 1), id(i + 1, j)]]) {
      const [A, B, C] = t.map((k) => g[k].p); let n = cross(sub(C, A), sub(B, A)); if (Math.hypot(...n) < 1e-10) continue;
      const m = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3, (A[2] + B[2] + C[2]) / 3], o = out(m);
      if (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0) { n = n.map((v) => -v); t.reverse(); }
      for (const k of t) for (let q = 0; q < 3; q++) N[k][q] += n[q];
      tris.push(t);
    }
    if (wrap) for (let i = 0; i <= rows; i++) { const a = N[id(i, 0)], b = N[id(i, cols)]; for (let q = 0; q < 3; q++) a[q] = b[q] = a[q] + b[q]; }
    // Collapsed rows (a pole) share one normal.
    for (let i = 0; i <= rows; i += rows) { const a = g[id(i, 0)].p, b = g[id(i, cols >> 1)].p; if (Math.hypot(...sub(a, b)) < 1e-6) { const s = [0, 0, 0]; for (let j = 0; j <= cols; j++) for (let q = 0; q < 3; q++) s[q] += N[id(i, j)][q]; for (let j = 0; j <= cols; j++) N[id(i, j)] = s; } }
    g.forEach((v, k) => {
      if (v.fox !== undefined) this.fox = v.fox; if (v.tint) this.tint = v.tint;
      this.v(...v.p, ...N[k], v.uv[0], v.uv[1], v.ao ?? this.ao, this.sway, v.moss ?? this.moss, v.shade ?? 1);
    });
    for (const t of tris) this.t(base + t[0], base + t[1], base + t[2]);
  }
  /** Copy a legacy GeoBuilder (portal arch) into this batch. */
  absorb(g) {
    const base = this.n, P = g.positions, N = g.normals, U = g.uvs, I = g.indices;
    for (let i = 0; i < P.length / 3; i++) this.v(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * 3], N[i * 3 + 1], N[i * 3 + 2], U[i * 2], U[i * 2 + 1]);
    for (let i = 0; i < I.length; i += 3) this.t(base + I[i], base + I[i + 1], base + I[i + 2]);
  }
  bake(lights, wrap = 0.12) {
    if (!lights) return;
    const near = (list) => {
      const map = new Map();
      for (const l of list) for (let i = Math.floor((l[0] - l[3]) / 8); i <= Math.floor((l[0] + l[3]) / 8); i++) for (let j = Math.floor((l[2] - l[3]) / 8); j <= Math.floor((l[2] + l[3]) / 8); j++) {
        const k = i * 4096 + j; if (!map.has(k)) map.set(k, []); map.get(k).push(l);
      }
      return map;
    };
    const W = lights._w ??= near(lights.warm), F = lights._f ??= near(lights.fox);
    for (let i = 0; i < this.n; i++) {
      const p = i * 3, x = this.pos[p], y = this.pos[p + 1], z = this.pos[p + 2], k = Math.floor(x / 8) * 4096 + Math.floor(z / 8);
      const w = W.get(k), f = F.get(k);
      if (w) this.aux[i * 4 + 3] = Math.min(255, this.aux[i * 4 + 3] + 255 * LightField.sum(w, x, y, z, this.nor[p], this.nor[p + 1], this.nor[p + 2], wrap));
      if (f) this.aux[i * 4 + 2] = Math.min(255, this.aux[i * 4 + 2] + 255 * LightField.sum(f, x, y, z, this.nor[p], this.nor[p + 1], this.nor[p + 2], wrap));
    }
  }
  toMesh(name, scene, material, { lights = null, wrap = 0.12, pad = 0.4 } = {}) {
    if (!this.m) return null;
    this.bake(lights, wrap);
    const mesh = new Mesh(name, scene), engine = scene.getEngine();
    const n = this.n;
    const f = (kind, data, size) => mesh.setVerticesBuffer(new VertexBuffer(engine, data, kind, false, false, size, false, 0, size));
    const b = (kind, data) => mesh.setVerticesBuffer(new VertexBuffer(engine, data, kind, false, false, 4, false, 0, 4, VertexBuffer.UNSIGNED_BYTE, true, true));
    f(VertexBuffer.PositionKind, this.pos.slice(0, n * 3), 3);
    f(VertexBuffer.NormalKind, this.nor.slice(0, n * 3), 3);
    f(VertexBuffer.UVKind, this.uv.slice(0, n * 2), 2);
    b(VertexBuffer.ColorKind, this.col.slice(0, n * 4));
    b('aux', this.aux.slice(0, n * 4));
    if (this.pivots) {
      const data = new Float32Array(n * 3);
      this.pivots.forEach(([from, x, y, z], k) => { for (let i = from; i < (this.pivots[k + 1]?.[0] ?? n); i++) { data[i * 3] = x; data[i * 3 + 1] = y; data[i * 3 + 2] = z; } });
      f('pivot', data, 3);
    }
    mesh.setIndices(n < 65536 ? new Uint16Array(this.idx.subarray(0, this.m)) : this.idx.slice(0, this.m), n);
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const v = this.pos[i * 3 + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
    mesh.setBoundingInfo(new BoundingInfo(new Vector3(lo[0] - pad, lo[1] - pad, lo[2] - pad), new Vector3(hi[0] + pad, hi[1] + pad, hi[2] + pad)));
    mesh.material = material;
    mesh.isPickable = false;
    mesh.freezeWorldMatrix();
    mesh.doNotSyncBoundingInfo = true;
    mesh.metadata = { center: [(lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2], triangles: this.m / 3 };
    this.pos = this.nor = this.uv = this.col = this.aux = this.idx = null;
    return mesh;
  }
}

/** Spatial buckets so the frustum and distance LOD can work on a merged forest. */
export class CellSet {
  constructor(size, ox, oz) { this.size = size; this.ox = ox; this.oz = oz; this.map = new Map(); }
  at(x, z) {
    const k = `${Math.floor((x - this.ox) / this.size)}_${Math.floor((z - this.oz) / this.size)}`;
    let b = this.map.get(k);
    if (!b) this.map.set(k, b = new Batch());
    return b;
  }
  toMeshes(name, scene, material, opts) {
    return [...this.map].map(([k, b]) => b.toMesh(`${name}_${k}`, scene, material, opts)).filter(Boolean);
  }
}
