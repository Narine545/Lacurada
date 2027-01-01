// CastleMage forestFlora, MIT © 2026 Narine545. Pure geometry excerpt;
// no landmarks, world state, enemies, map or UI. Uses this project’s terrain.
import {groundHeight as soil,valueNoise as forestNoise} from "../approachPlan";
const PI = Math.PI, TAU = PI * 2, GOLD = 2.399963;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (a, b, v) => { const u = clamp01((v - a) / (b - a)); return u * u * (3 - 2 * u); };
const wrapPi = (a) => { a = (a + PI) % TAU; return (a < 0 ? a + TAU : a) - PI; };

/**
 * One drooping bough: a gabled strip of painted spray plus the curtain of twigs hanging
 * beneath it. Normals follow the real surface; the shader decides which side is seen.
 * `spray` 0 = weeping old growth, 1 = stiff young growth (two halves of one atlas).
 */
export function bough(b, p, az, len, wid, { rise = 0.1, droop = 0.35, lift = 0.1, rows = 2, shade = 1, ao = 0.8, sway = 0.12, tint = [1, 1, 1], roll = 0, spray = 0, curtain = 0 } = {}) {
  const dx = Math.cos(az), dz = Math.sin(az), sx = -dz, sz = dx;
  const W = spray ? (rows === 3 ? [0.62, 1, 0.80, 0.24] : [0.72, 0.96, 0.24]) : (rows === 3 ? [0.40, 0.86, 1, 0.66] : [0.44, 1, 0.62]);
  const Y = (t) => p[1] + len * (rise * t - droop * t * t + lift * t * t * t), V = (t) => (spray ? 0.015 + t * 0.97 : 1 - t * 0.97), U = (q) => (spray + 0.5 + q * 0.488) * 0.5;
  b.tint = tint;
  const base = b.n;
  for (let i = 0; i <= rows; i++) {
    const t = i / rows, w = W[i] * wid * 0.5, y = Y(t), x = p[0] + dx * len * t, z = p[2] + dz * len * t;
    const slope = rise - 2 * droop * t + 3 * lift * t * t, k = 0.30 + 0.30 * t;
    for (const s of [-1, 0, 1]) {
      const fold = Math.abs(s) * k * w + s * roll * w, side = s * k + roll;
      b.v(x + sx * s * w, y - fold, z + sz * s * w, dx * (0.24 - slope) + sx * side, 1, dz * (0.24 - slope) + sz * side,
        U(s * W[i]), V(t), ao * (0.34 + 0.66 * t) * (1 - 0.12 * (1 - Math.abs(s))), sway * t * (0.6 + 0.4 * Math.abs(s)), 0, shade * (0.74 + 0.26 * t));
    }
  }
  for (let i = 0; i < rows; i++) for (let s = 0; s < 2; s++) {
    const a = base + i * 3 + s;
    b.t(a, a + 1, a + 4); b.t(a, a + 4, a + 3);
  }
  if (!curtain) return;
  const c = b.n, drop = curtain * len, kx = sx * 0.12 * len * roll, kz = sz * 0.12 * len * roll;
  for (const t of [0.10, 0.55, 0.98]) {
    const x = p[0] + dx * len * t, z = p[2] + dz * len * t, y = Y(t) - 0.02, d = drop * (1.1 - t * 0.55);
    b.v(x, y, z, sx, 0.25, sz, U(0), V(t), ao * (0.36 + 0.4 * t), sway * t * 0.6, 0, shade * 0.8);
    b.v(x + kx + dx * d * 0.12, y - d, z + kz + dz * d * 0.12, sx, 0.05, sz, U(-0.94), V(t), ao * (0.46 + 0.5 * t), sway * (0.3 + t), 0, shade * 0.95);
  }
  for (let i = 0; i < 2; i++) { const a = c + i * 2; b.t(a, a + 1, a + 3); b.t(a, a + 3, a + 2); }
}
/** Upright spray used as the living tip of every spire. */
const TIP_UV = [0.512, 0.02, 0.99, 0.995];

/** A distant tree of the bank: still trunk and boughs, only fewer of them. */
function spire(bark, leaf, { x, y, z, H, R, crown, L, n, yaw, tint, tone, spray }, rng) {
  bark.set({ tint: tone }).tube([[x, y - 0.5, z], [x, y + H * 0.45, z], [x, y + H * 0.92, z]], [R * 1.25, R * 0.62, R * 0.12], { sides: 5, u: Math.max(2, Math.round(R * 5)), v: 1.6, ao: (i) => [0.7, 0.42, 0.25][i] });
  for (let i = 0; i < n; i++) {
    const q = (i + rng() * 0.8) / n, len = L * ((q < 0.12 ? 0.6 + q * 3.3 : 1) * (1 - q) ** 0.72 + 0.10) * (0.72 + rng() * 0.5);
    bough(leaf, [x, y + H * lerp(crown, 0.985, q ** 0.9), z], yaw + i * GOLD + (rng() - 0.5) * 0.5, len, len * 1.12 + 0.3, {
      rise: 0.08, droop: 0.42 + rng() * 0.16, rows: 2, spray, shade: 0.76 + 0.4 * rng(), ao: 0.42 + 0.58 * q, sway: 0.14, tint, roll: (rng() - 0.5) * 0.3,
    });
  }
  cards(leaf, x, y + H * 0.94, z, H * 0.055, H * 0.085, 2, yaw, TIP_UV, { sway: 0.2, tint, foot: 0.8 });
}

/** Vertical crossed cards; `uv` = [u0, v0, u1, v1]. */
export function cards(b, x, y, z, w, h, n, yaw, uv, { sway = 0.1, ao = 0.9, tint = [1, 1, 1], lean = 0, up = 0.7, foot = 0.35, shade = 1 } = {}) {
  b.tint = tint;
  for (let i = 0; i < n; i++) {
    const a = yaw + (i / n) * PI, c = Math.cos(a) * w * 0.5, s = Math.sin(a) * w * 0.5;
    const lx = -Math.sin(a) * lean * h, lz = Math.cos(a) * lean * h, nx = -Math.sin(a) * 0.5, nz = Math.cos(a) * 0.5;
    const o = b.n;
    b.v(x - c, y, z - s, nx, up, nz, uv[0], uv[1], ao * foot, 0, 0, shade); b.v(x + c, y, z + s, nx, up, nz, uv[2], uv[1], ao * foot, 0, 0, shade);
    b.v(x + c + lx, y + h, z + s + lz, nx, up, nz, uv[2], uv[3], ao, sway, 0, shade); b.v(x - c + lx, y + h, z - s + lz, nx, up, nz, uv[0], uv[3], ao, sway, 0, shade);
    b.t(o, o + 1, o + 2); b.t(o, o + 2, o + 3);
  }
}

/** Hanging card (lichen, ivy): pinned along the top edge. */
export function hanging(b, p0, p1, drop, uv, { sway = 0.16, ao = 0.85, tint = [1, 1, 1], out = [0, 0] } = {}) {
  b.tint = tint;
  const o = b.n, nx = p1[2] - p0[2], nz = p0[0] - p1[0];
  b.v(...p0, nx, 0.4, nz, uv[0], uv[3], ao, 0); b.v(...p1, nx, 0.4, nz, uv[2], uv[3], ao, 0);
  b.v(p1[0] + out[0], p1[1] - drop, p1[2] + out[1], nx, 0.4, nz, uv[2], uv[1], ao, sway); b.v(p0[0] + out[0], p0[1] - drop, p0[2] + out[1], nx, 0.4, nz, uv[0], uv[1], ao, sway);
  b.t(o, o + 1, o + 2); b.t(o, o + 2, o + 3);
}

/** A root that crawls over the real terrain, humps, forks and dives under the litter. */
export function groundRoot(b, x, y0, z, a, start, len, r0, rng, { sides = 5, segs = 5, moss = 0.55, lift = 0.42, wander = 0.5 } = {}) {
  const path = [], rad = [];
  let ang = a;
  let px = x + Math.cos(a) * start, pz = z + Math.sin(a) * start;
  const step = (len - start) / segs;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, r = r0 * (1 - t) ** 0.72 + 0.025;
    const g = soil(px, pz);
    path.push([px, i === 0 ? y0 : g + r * lift * (1 - t * 0.9) + (i % 2 ? 0.035 : -0.01) - (i === segs ? 0.12 : 0), pz]);
    rad.push(r);
    ang += (rng() - 0.5) * wander;
    px += Math.cos(ang) * step; pz += Math.sin(ang) * step;
  }
  b.tube(path, rad, { sides, u: Math.max(1, Math.round(r0 * 5)), v: 1.3, under: 0.65, ao: (i, t) => 0.55 + 0.3 * t });
  return path;
}

/**
 * Fluted trunk with a flared, lobed foot aligned to its surface roots.
 * `carve(angle, h)` returns a radius multiplier (used for the Elder hollow).
 */
export function trunk(b, { x, y, z, R, H, sides, heights, lobes = [], lobeAmp = 0.7, flare = 0.55, bend = [0, 0], twist = 0, uRep, broken = null, carve = null, aoFn = null, mossFn = null, uFn = null, shadeFn = null, angles = null }) {
  const base = b.n, S = sides, st = S + 1;
  const radius = (a, h) => {
    const t = clamp01(h / H);
    let r = R * (0.10 + 0.90 * (1 - t) ** 0.82) * (1 + flare * Math.exp(-Math.max(0, h) * 1.35 / R * 0.8));
    let lobe = 0;
    for (const l of lobes) { const d = wrapPi(a - l) / 0.36; lobe += Math.exp(-d * d); }
    r *= 1 + lobeAmp * lobe * Math.exp(-Math.max(0, h) * 1.25 / Math.sqrt(R));
    r *= 1 + 0.045 * Math.sin(a * 5 + h * 0.8) + 0.03 * Math.sin(a * 3 - h * 1.7);
    return carve ? r * carve(a, h) : r;
  };
  const centre = (h) => {
    const t = h / H;
    return [x + bend[0] * t * H + Math.sin(t * PI * 1.4) * bend[1] * H * 0.35, z + bend[1] * t * H - Math.sin(t * PI * 1.4) * bend[0] * H * 0.35];
  };
  const ang = (s) => (angles ? angles[s % S] : (s % S) / S * TAU);
  heights.forEach((h0, i) => {
    for (let s = 0; s <= S; s++) {
      const a = ang(s), h = broken && i === heights.length - 1 ? h0 + broken[s % S] : h0;
      const aa = a + twist * h, [cx, cz] = centre(h), r = radius(a, h);
      const da = (radius(a + 0.12, h) - radius(a - 0.12, h)) / 0.24, dh = (radius(a, h + 0.15) - radius(a, h - 0.15)) / 0.3;
      const c = Math.cos(aa), sn = Math.sin(aa);
      b.v(cx + c * r, y + h, cz + sn * r, c * r + sn * da, -dh * r, sn * r - c * da, (s / S) * uRep + (uFn ? uFn(a, h) : 0), h / 1.55 + 0.16 * Math.sin(a + 0.7),
        aoFn ? aoFn(a, h) : 0.48 + 0.52 * smooth(0, 1.6, h), 0, mossFn ? mossFn(a, h) : 0, shadeFn ? shadeFn(a, h) : 1);
    }
  });
  for (let i = 0; i < heights.length - 1; i++) for (let s = 0; s < S; s++) {
    const a = base + i * st + s;
    b.t(a, a + 1, a + st + 1); b.t(a, a + st + 1, a + st);
  }
  return { centre, radius };
}

/** Dry snapped branch: thin, slightly drooping, tapering spike. */
function deadBranch(b, p, az, len, r, rng, droop = 0.25) {
  const dx = Math.cos(az), dz = Math.sin(az), k = (rng() - 0.5) * 0.5;
  const mid = [p[0] + dx * len * 0.5 - dz * k * len * 0.3, p[1] + len * 0.05, p[2] + dz * len * 0.5 + dx * k * len * 0.3];
  const end = [p[0] + dx * len - dz * k * len * 0.6, p[1] - len * droop, p[2] + dz * len + dx * k * len * 0.6];
  b.tube([p, mid, end], [r, r * 0.6, 0.008], { sides: 3, u: 1, v: 1 });
  return [mid, end];
}

/**
 * Shelf fungus: a solid hoof with a ridged crust, a swollen pale rim and a pored underside,
 * sunk into the bark so it reads as volume from every side, including from below.
 */
const SHELF = [[0, 0.50, 1], [0.34, 0.46, 0.80], [0.62, 0.34, 0.56], [0.84, 0.19, 0.32], [0.97, 0.05, 0.14], [1.0, -0.06, 0.07], [0.95, -0.15, 0.04], [0.66, -0.20, 0.05], [0.30, -0.30, 0.08], [0, -0.48, 0.14]];
const SHELF_SMALL = [SHELF[0], SHELF[2], SHELF[4], SHELF[5], SHELF[6], SHELF[8], SHELF[9]];   // under a hand's width
export function bracket(b, p, az, r, { thick = 0.8, fox = 0, tint = [1, 1, 1], seed = 0, sides = 10 } = {}) {
  const small = r < 0.20, P = small ? SHELF_SMALL : SHELF, S = r < 0.12 ? 6 : small ? 7 : sides, sink = r * 0.24, cx = p[0] - Math.cos(az) * sink, cz = p[2] - Math.sin(az) * sink, moss = b.moss;
  b.skin(P.length - 1, S, (i, j) => {
    const [q, h, v] = P[i], a = az + (j / S - 0.5) * PI * 1.16, e = a - az;
    const wob = 1 + 0.07 * Math.sin(e * 3 + seed * 7) + 0.05 * Math.sin(e * 6.3 + seed * 13), R = r * q * wob * (1.12 - 0.18 * Math.abs(e / PI));
    const under = i > (small ? 4 : 6) ? 1 : 0;
    return {
      p: [cx + Math.cos(a) * R, p[1] + h * r * thick - q * r * 0.05 + (i > 0 && i < 5 ? Math.sin(q * 21 + seed) * 0.012 * r : 0), cz + Math.sin(a) * R],
      uv: [0.5 + e * 0.42 + seed * 0.37, v], ao: under ? 0.36 + 0.40 * q : 0.55 + 0.45 * q, moss: 0,
      fox: fox * (under ? 0.75 : 0.18 + 0.82 * q * q * q), tint: under ? tint.map((c) => c * 0.82) : tint,
    };
  }, (m) => [m[0] - cx, (m[1] - p[1]) * 1.3, m[2] - cz]);
  b.fox = 0; b.moss = moss;
}

export function mushroom(b, x, y, z, h, r, rng, { cap = [1.3, 0.5, 0.36], stem = [1.5, 1.42, 1.2], fox = 0 } = {}) {
  const lx = (rng() - 0.5) * 0.4, lz = (rng() - 0.5) * 0.4;
  b.set({ tint: stem, ao: 0.75, fox: fox * 0.5 });
  b.lathe(x, y - 0.02, z, [[r * 0.26, 0], [r * 0.17, h * 0.5], [r * 0.15, h]], 5, { lx, lz });
  b.set({ tint: cap, ao: 1, fox });
  b.lathe(x + lx * h, y + h - r * 0.16, z + lz * h, [[r * 0.12, r * 0.10], [r, 0], [r * 0.90, r * 0.22], [r * 0.52, r * 0.50], [0.0001, r * 0.62]], 7, { aoFn: (t) => (t < 0.2 ? 0.3 : 0.6 + 0.4 * t) });
  b.set({});
}

/** Weathered boulder: displaced icosphere, flattened foot, moss on its back. */
export function boulder(b, x, y, z, s, yaw, seed, { flat = 0.72, detail = 1, sink = 0.28 } = {}) {
  const { V, F } = ico(detail), base = b.n, P = [], cy = Math.cos(yaw), sy = Math.sin(yaw);
  const ex = 1 + (forestNoise(seed * 3.1, 7) - 0.5) * 0.7, ez = 1 + (forestNoise(seed * 5.7, 13) - 0.5) * 0.6;
  for (const [vx, vy, vz] of V) {
    const n = forestNoise(vx * 1.6 + seed * 11, vz * 1.6 + vy * 2.1 + seed) * 0.6 + forestNoise(vx * 3.7 - vy * 3 + seed, vz * 3.7) * 0.3;
    const r = 0.62 + n * 0.72;
    const px = vx * r * ex, py = Math.max(-0.4, vy * r * flat), pz = vz * r * ez;
    P.push([x + (px * cy + pz * sy) * s, y + (py + 0.5 - sink - 0.22) * s, z + (-px * sy + pz * cy) * s]);
  }
  const N = P.map(() => [0, 0, 0]);
  for (const [i, j, k] of F) {
    const A = P[i], B = P[j], C = P[k];
    const u = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], v = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const q of [i, j, k]) { N[q][0] += n[0]; N[q][1] += n[1]; N[q][2] += n[2]; }
  }
  P.forEach((p, i) => b.v(...p, ...N[i], (V[i][0] + V[i][1] * 0.4) * s * 0.55 + seed, (V[i][2] + V[i][1] * 0.6) * s * 0.55, 0.45 + 0.55 * smooth(-0.1 * s, 0.55 * s, p[1] - y)));
  for (const [i, j, k] of F) b.t(base + i, base + j, base + k);
}
const icoCache = {};
function ico(detail) {
  if (icoCache[detail]) return icoCache[detail];
  const t = (1 + Math.sqrt(5)) / 2;
  let V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]]
    .map((v) => { const l = Math.hypot(...v); return v.map((c) => c / l); });
  let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let d = 0; d < detail; d++) {
    const mid = new Map(), out = [];
    const m = (a, b) => {
      const k = a < b ? a * 4096 + b : b * 4096 + a;
      if (!mid.has(k)) { const v = [0, 1, 2].map((i) => V[a][i] + V[b][i]); const l = Math.hypot(...v); mid.set(k, V.push(v.map((c) => c / l)) - 1); }
      return mid.get(k);
    };
    for (const [a, b, c] of F) { const x = m(a, b), y = m(b, c), z = m(c, a); out.push([a, x, z], [b, y, x], [c, z, y], [x, y, z]); }
    F = out;
  }
  // Babylon front face: (c-a)x(b-a) must point outward.
  F = F.map(([a, b, c]) => {
    const A = V[a], B = V[b], C = V[c], u = C.map((v, i) => v - A[i]), v = B.map((q, i) => q - A[i]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    return n[0] * A[0] + n[1] * A[1] + n[2] * A[2] > 0 ? [a, b, c] : [a, c, b];
  });
  return (icoCache[detail] = { V, F });
}
