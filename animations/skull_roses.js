'use strict';

const RAMP = [' ', '.', '·', ':', '-', '=', '+', '*', '#', '%', '▒', '▓', '█'];
const Y0 = 1.35;
const SK = 1.16;

const cl = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

function hash(a, b, c) {
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h & 0x7fffffff) / 2147483647;
}

function vn2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);

  const a = hash(xi, yi, 3);
  const b = hash(xi + 1, yi, 3);
  const c = hash(xi, yi + 1, 3);
  const d = hash(xi + 1, yi + 1, 3);

  return (a * (1 - fx) + b * fx) * (1 - fy) +
         (c * (1 - fx) + d * fx) * fy;
}

function charFor(l, g = 0.85) {
  l = cl(l, 0, 1);
  let i = Math.floor(Math.pow(l, g) * (RAMP.length - 0.001));
  if (i < 1 && l > 0.02) i = 1;
  return RAMP[i];
}

function blockChar(l) {
  if (l < 0.10) return '·';
  if (l < 0.26) return '░';
  if (l < 0.46) return '▒';
  if (l < 0.72) return '▓';
  return '█';
}

// ───────────────────────── модель черепа ─────────────────────────

function ell(x, y, z, cx, cy, cz, rx, ry, rz) {
  const qx = x - cx, qy = y - cy, qz = z - cz;

  const k0 = Math.sqrt(
    qx * qx / (rx * rx) +
    qy * qy / (ry * ry) +
    qz * qz / (rz * rz)
  );

  let k1 = Math.sqrt(
    qx * qx / (rx * rx * rx * rx) +
    qy * qy / (ry * ry * ry * ry) +
    qz * qz / (rz * rz * rz * rz)
  );

  if (k1 < 1e-6) k1 = 1e-6;
  return k0 * (k0 - 1) / k1;
}

function smin(a, b, k) {
  const h = cl(0.5 + 0.5 * (b - a) / k, 0, 1);
  return b * (1 - h) + a * h - k * h * (1 - h);
}

const smax = (a, b, k) => -smin(-a, -b, k);

function upper(x, y, z) {
  const ax = Math.abs(x);

  let d = ell(x, y, z, 0, 0.27, -0.05, 0.88, 0.77, 0.95);
  d = smin(d, ell(x, y, z, 0, -0.30, 0.22, 0.62, 0.52, 0.55), 0.2);
  d = smin(d, ell(ax, y, z, 0.52, -0.27, 0.40, 0.23, 0.18, 0.22), 0.12);
  d = smin(d, ell(ax, y, z, 0.33, 0.14, 0.56, 0.30, 0.07, 0.26), 0.08);
  d = smin(d, ell(x, y, z, 0, -0.17, 0.72, 0.08, 0.15, 0.09), 0.06);
  d = smax(d, -ell(ax, y, z, 0.86, 0.10, 0.12, 0.13, 0.30, 0.40), 0.06);
  d = smax(d, -ell(ax, y, z, 0.33, -0.06, 0.66, 0.265, 0.225, 0.34), 0.05);

  const n = smin(
    ell(x, y, z, 0, -0.33, 0.66, 0.09, 0.16, 0.28),
    ell(x, y, z, 0, -0.49, 0.66, 0.16, 0.11, 0.28),
    0.05
  );

  d = smax(d, -n, 0.03);

  let xm = (x + 0.0575) % 0.115;
  if (xm < 0) xm += 0.115;
  xm -= 0.0575;

  let slot = Math.max(
    Math.max(Math.abs(xm) - 0.010, Math.abs(y + 0.66) - 0.09),
    0.50 - z
  );

  slot = Math.max(slot, Math.abs(x) - 0.40);
  d = Math.max(d, -slot);
  d = Math.max(d, -0.78 - y);

  return d;
}

function lower(x, y, z) {
  let d = ell(x, y, z, 0, -0.93, 0.20, 0.50, 0.26, 0.50);
  d = smin(d, ell(x, y, z, 0, -1.04, 0.48, 0.22, 0.14, 0.15), 0.1);

  let xm = x % 0.115;
  if (xm < 0) xm += 0.115;
  xm -= 0.0575;

  let slot = Math.max(
    Math.max(Math.abs(xm) - 0.010, Math.abs(y + 0.82) - 0.08),
    0.45 - z
  );

  slot = Math.max(slot, Math.abs(x) - 0.38);
  d = Math.max(d, -slot);
  d = Math.max(d, y + 0.74);

  return d;
}

// ───────────────────────── сцена ─────────────────────────

const ROSE_COLORS = [
  [0.98, 0.05, 0.14],
  [0.95, 0.08, 0.55],
  [1.00, 0.30, 0.10]
];

class Scene {
  constructor(W, H) {
    this.W = W;
    this.H = H;
    this.S = H * 2 / 3;
    this.XE = W / (2 * this.S);

    this.ch = new Array(W * H).fill(' ');
    this.col = new Int32Array(W * H).fill(-1);

    this.jc = 1;
    this.js = 0;
    this.flick = 1;
    this.light = [0, 0, 1];

    const XE = this.XE;

    const setRose = (x, y, R, delay, ph, v) => {
      const lim = Math.max(0.3, XE - R * 1.15 - 0.03);

      return {
        x: Math.sign(x) * Math.min(Math.abs(x), lim),
        y: Math.max(y, -1.65 + R * 1.05 + 0.02),
        R, delay, ph, v
      };
    };

    this.roses = [
      setRose(-1.25, -1.10, 0.56, 1.0, 0.3, 0),
      setRose(1.25, -1.10, 0.56, 1.6, 2.1, 1),
      setRose(-2.00, -0.30, 0.44, 2.2, 4.0, 2),
      setRose(2.00, -0.30, 0.44, 2.6, 5.2, 0),
      setRose(-1.55, 0.62, 0.30, 3.2, 1.2, 1),
      setRose(1.55, 0.62, 0.30, 3.6, 3.3, 2)
    ];

    this.sockRose = {
      R: 0.27,
      delay: 4.6,
      ph: 0.9,
      v: 0
    };

    const v = (x0, y0, x1, y1, ax, ay, fr, ph, dl) => ({
      x0, y0, x1, y1, ax, ay, fr, ph, dl
    });

    this.vines = [
      v(-XE * 0.96, -1.62, -1.00, 0.75, 0.25, 0.05, 3.0, 0.5, 0.2),
      v(XE * 0.96, -1.62, 1.00, 0.75, 0.25, 0.05, 3.0, 2.3, 0.5),
      v(-XE * 0.95, -1.55, XE * 0.95, -1.45, 0.00, 0.14, 6.0, 1.0, 0.8),
      v(-XE * 0.95, -0.10, -0.95, 1.05, 0.15, 0.04, 2.5, 4.0, 1.0),
      v(XE * 0.95, -0.10, 0.95, 1.05, 0.15, 0.04, 2.5, 5.0, 1.2)
    ];

    this.petals = Array.from({ length: 18 }, (_, i) => ({
      x: hash(i, 1, 9) * 2 - 1,
      v: hash(i, 2, 9),
      p: hash(i, 3, 9)
    }));

    this.embers = Array.from({ length: 44 }, (_, i) => ({
      x: hash(i, 4, 9) * 2 - 1,
      v: hash(i, 5, 9),
      p: hash(i, 6, 9)
    }));

    this.stars = [];

    for (let r = 0; r < H; r++) {
      for (let c = 0; c < W; c++) {
        if (hash(c, r, 77) < 0.006) {
          this.stars.push([c, r, hash(c, r, 78)]);
        }
      }
    }
  }

  put(c, r, k, R, G, B) {
    const { W, H } = this;

    if (c < 0 || c >= W || r < 0 || r >= H) return;

    const ri = Math.floor(cl(R, 0, 1) * 255) & 0xF8;
    const gi = Math.floor(cl(G, 0, 1) * 255) & 0xF8;
    const bi = Math.floor(cl(B, 0, 1) * 255) & 0xF8;

    const i = r * W + c;

    this.ch[i] = k;
    this.col[i] = (ri << 16) | (gi << 8) | bi;
  }

  sdf(x, y, z) {
    const by = y + 0.05;
    const bd = Math.sqrt(x * x + by * by + z * z) - 1.45;

    if (bd > 0.15) return bd;

    const u = upper(x, y, z);

    const qy = y + 0.25;
    const qz = z + 0.10;

    const ny = qy * this.jc + qz * this.js - 0.25;
    const nz = -qy * this.js + qz * this.jc - 0.10;

    const l = lower(x, ny, nz);

    return u < l ? u : l;
  }

  drawBackground(t) {
    const { W, H, S } = this;

    const pulse = 0.85 + 0.15 * Math.sin(t * 2.2) * Math.sin(t * 0.7);
    const tf = Math.floor(t * 6);

    for (let r = 0; r < H; r++) {
      const dy = (Y0 - (r + 0.5) * 2 / S - 0.1) / 1.6;

      for (let c = 0; c < W; c++) {
        const dx = (c + 0.5 - W * 0.5) / S / 1.9;
        const q = Math.exp(-(dx * dx + dy * dy) * 1.1) * 0.30 * pulse;

        if (hash(c, r, tf) < q) {
          const b = 0.35 + 0.65 * hash(r, c, 3);
          const mix = cl(dy * 0.5 + 0.5, 0, 1);

          this.put(
            c, r,
            hash(c, r, 5) < 0.5 ? '·' : ':',
            (0.62 - 0.25 * mix) * b,
            0.10 * b,
            (0.55 + 0.35 * mix) * b
          );
        }
      }
    }

    for (const [c, r, h] of this.stars) {
      const b = (0.35 + 0.55 * h) * (0.7 + 0.3 * Math.sin(t * 2 + h * 40));

      if (this.ch[r * W + c] === ' ') {
        this.put(c, r, b > 0.6 ? '+' : '.', 0.7 * b, 0.8 * b, b);
      }
    }
  }

  drawSkull(t) {
    const { W, H, S } = this;

    const yaw = 0.42 * Math.sin(t * 0.45) + 0.08 * Math.sin(t * 1.1);
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);

    this.yaw = yaw;

    let open = 0.17 * Math.pow(Math.max(0, Math.sin(t * 0.8 - 1.0)), 4);
    open += 0.015 * Math.sin(t * 23) * (open > 0.02 ? 1 : 0);

    this.jc = Math.cos(open);
    this.js = Math.sin(open);

    const lx = -0.50 + 0.30 * Math.cos(t * 0.5);
    const ly = 0.65 + 0.10 * Math.sin(t * 0.4);
    const lz = 0.72;

    const ln = Math.hypot(lx, ly, lz);
    const L = [lx / ln, ly / ln, lz / ln];

    const toS = (v) => [
      v[0] * cy - v[2] * sy,
      v[1],
      v[0] * sy + v[2] * cy
    ];

    const Ls = toS(L);

    const Fs = toS([0.90, 0.05, 0.55].map((v, _, a) => v / Math.hypot(...a)));
    const Bs = toS([0.55, 0.45, -0.70].map((v, _, a) => v / Math.hypot(...a)));

    const V = [-sy, 0, cy];

    const Hh = [Ls[0] + V[0], Ls[1], Ls[2] + V[2]];
    const hn = Math.hypot(...Hh);

    Hh[0] /= hn;
    Hh[1] /= hn;
    Hh[2] /= hn;

    const fade = Math.pow(cl((t - 0.3) / 2.5, 0, 1), 2);
    const pulse = 0.55 + 0.45 * Math.sin(t * 3.1);
    const flick = this.flick;

    for (let r = 0; r < H; r++) {
      const Y = -0.03 + (Y0 - (r + 0.5) * 2 / S + 0.03) / SK;

      if (Y > 1.3 || Y < -1.4) continue;

      for (let c = 0; c < W; c++) {
        const X = (c + 0.5 - W * 0.5) / S / SK;

        if (X < -1.25 || X > 1.25) continue;

        let tt = 0;
        let hit = false;
        let px = 0;
        let pz = 0;

        for (let i = 0; i < 56; i++) {
          const wz = 1.7 - tt;

          px = X * cy - wz * sy;
          pz = X * sy + wz * cy;

          const d = this.sdf(px, Y, pz);

          if (d < 0.004) {
            hit = true;
            break;
          }

          tt += d * 0.85;

          if (tt > 3.4) break;
        }

        if (!hit) continue;

        const py = Y;
        const e = 0.004;

        let nx = this.sdf(px + e, py, pz) - this.sdf(px - e, py, pz);
        let ny = this.sdf(px, py + e, pz) - this.sdf(px, py - e, pz);
        let nz = this.sdf(px, py, pz + e) - this.sdf(px, py, pz - e);

        const nl = Math.hypot(nx, ny, nz) + 1e-9;

        nx /= nl;
        ny /= nl;
        nz /= nl;

        const diff = Math.max(0, nx * Ls[0] + ny * Ls[1] + nz * Ls[2]);

        let sh = 1;
        let st = 0.03;

        for (let i = 0; i < 14; i++) {
          const d = this.sdf(
            px + nx * 0.012 + Ls[0] * st,
            py + ny * 0.012 + Ls[1] * st,
            pz + nz * 0.012 + Ls[2] * st
          );

          sh = Math.min(sh, cl(7 * d / st, 0, 1));
          st += cl(d, 0.03, 0.25);

          if (st > 1.6) break;
        }

        let occ = 0;

        for (let k = 1; k <= 3; k++) {
          const hh = 0.08 * k;

          occ += cl(
            hh - this.sdf(px + nx * hh, py + ny * hh, pz + nz * hh),
            0, 1
          ) * (0.9 / k);
        }

        const ao = cl(1 - occ, 0, 1);

        const ndh = Math.max(0, nx * Hh[0] + ny * Hh[1] + nz * Hh[2]);
        const spec = Math.pow(ndh, 36) * 0.55 * sh;
        const ndv = Math.max(0, nx * V[0] + nz * V[2]);

        const fill = Math.max(0, nx * Fs[0] + ny * Fs[1] + nz * Fs[2]);
        const back = Math.max(0, nx * Bs[0] + ny * Bs[1] + nz * Bs[2]);

        const rim = Math.pow(1 - ndv, 3) * (0.25 + 0.75 * back);

        const pores = 0.90 + 0.20 * vn2(px * 38 + 3, py * 38 + pz * 38);
        const stain = 0.88 + 0.24 * vn2(px * 5 + 11, py * 5 + pz * 5);
        const crackN = vn2(px * 12 + 7, py * 12 + pz * 12 + 2);
        const crack = Math.abs(crackN - 0.5) < 0.012 ? 0.55 : 1.0;

        const bone = pores * stain * crack;

        let hole = 1;

        for (let sg = -1; sg <= 1; sg += 2) {
          const q = ((px - sg * 0.33) / 0.30) ** 2 +
                    ((py + 0.06) / 0.26) ** 2;

          if (q < 1.5 && pz < 0.52) {
            hole = Math.min(hole, 0.05 + 0.95 * cl((q - 0.35) / 1.0, 0, 1));
          }
        }

        const qn = (px / 0.19) ** 2 + ((py + 0.41) / 0.31) ** 2;

        if (qn < 1.5 && pz < 0.56) {
          hole = Math.min(hole, 0.05 + 0.95 * cl((qn - 0.35) / 1.0, 0, 1));
        }

        const lit = diff * sh * (0.25 + 0.75 * ao) * hole;

        const aR = 0.66 * bone;
        const aG = 0.67 * bone;
        const aB = 0.71 * bone;

        const fl = flick * 1.10;

        let R = aR * (0.09 * ao * hole + lit * fl + 0.46 * fill * ao * hole + 0.22 * back * ao * hole) + spec * hole;
        let G = aG * (0.09 * ao * hole + lit * fl + 0.42 * fill * ao * hole + 0.18 * back * ao * hole) + spec * hole;
        let B = aB * (0.11 * ao * hole + lit * fl + 0.50 * fill * ao * hole + 0.14 * back * ao * hole) + spec * hole;

        R += rim * 0.22 * hole;
        G += rim * 0.26 * hole;
        B += rim * 0.45 * hole;

        for (let sg = -1; sg <= 1; sg += 2) {
          const ex = (px - sg * 0.33) / 0.20;
          const ey = (py + 0.06) / 0.17;

          if (pz < 0.58) {
            const gq = 1 - (ex * ex + ey * ey);

            if (gq > 0) {
              const ge = Math.pow(gq, 1.6) *
                (0.4 + 0.6 * pulse) *
                (0.8 + 0.2 * Math.sin(t * 13 + sg));

              R += ge * 1.2;
              G += ge * 0.22;
              B += ge * 0.03;
            }
          }

          const dd = (px - sg * 0.33) ** 2 +
                     (py + 0.06) ** 2 +
                     (pz - 0.55) ** 2;

          const gl = Math.exp(-dd * 6) * 0.32 * (0.5 + 0.5 * pulse) * ao;

          R += gl;
          G += gl * 0.20;
          B += gl * 0.03;
        }

        R *= fade;
        G *= fade;
        B *= fade;

        R = 1 - Math.exp(-1.9 * R);
        G = 1 - Math.exp(-1.9 * G);
        B = 1 - Math.exp(-1.9 * B);

        const lum = 0.299 * R + 0.587 * G + 0.114 * B;

        this.put(c, r, charFor(lum * 1.1, 0.60), R, G, B);
      }
    }
  }

  static roseH(lx, ly, rot) {
    const d = Math.hypot(lx, ly);

    if (d > 1.25) return 0;

    const a = Math.atan2(ly, lx) + rot;
    const dome = 0.55 * Math.sqrt(Math.max(0, 1 - d * d));

    return dome +
      0.30 * (0.35 + 0.65 * Math.min(d, 1)) * Math.sin(3 * a - 11 * Math.pow(d, 0.55)) +
      0.06 * Math.sin(7 * a - 17 * d);
  }

  drawRose(ro, cx0, cy0, t) {
    const { W, H, S } = this;

    let bt = (t - ro.delay) / 3.2;

    if (bt <= 0) return;

    bt = Math.min(bt, 1);

    const bloom = 1 - Math.pow(1 - bt, 3);
    const ph = ro.ph;

    const sc = ro.R * bloom * (1 + 0.025 * Math.sin(t * 1.6 + ph));

    if (sc < 0.03) return;

    const cxu = cx0 + 0.02 * Math.sin(t * 0.9 + ph);
    const cyu = cy0 + 0.015 * Math.sin(t * 1.3 + ph * 2) - (1 - bloom) * 0.1;

    const rot = 0.18 * Math.sin(t * 0.7 + ph) + (1 - bloom) * 3.5;
    const bc = ROSE_COLORS[ro.v];

    const rc = Math.floor(sc * S * 1.12) + 2;
    const rr = Math.floor(sc * S * 0.56) + 2;

    const c0 = Math.floor(W * 0.5 + cxu * S);
    const r0 = Math.floor((Y0 - cyu) * S * 0.5);

    const e = 0.05;
    const L = this.lightW;

    for (let r = r0 - rr; r <= r0 + rr; r++) {
      if (r < 0 || r >= H) continue;

      for (let c = c0 - rc; c <= c0 + rc; c++) {
        if (c < 0 || c >= W) continue;

        const lx = ((c + 0.5 - W * 0.5) / S - cxu) / sc;
        const ly = ((Y0 - (r + 0.5) * 2 / S) - cyu) / sc;

        const d = Math.hypot(lx, ly);
        const a = Math.atan2(ly, lx) + rot;

        const edge = 1 + 0.07 * Math.sin(5 * a + ph) + 0.05 * Math.sin(8 * a + 2 * ph);

        if (d > edge) continue;

        const dn = d / edge;

        const gx = (Scene.roseH(lx + e, ly, rot) - Scene.roseH(lx - e, ly, rot)) / (2 * e);
        const gy = (Scene.roseH(lx, ly + e, rot) - Scene.roseH(lx, ly - e, rot)) / (2 * e);

        let nx = -gx * 0.45;
        let ny = -gy * 0.45;
        let nz = 1;

        const nl = Math.hypot(nx, ny, nz);

        nx /= nl;
        ny /= nl;
        nz /= nl;

        const diff = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
        const rid = 0.5 + 0.5 * Math.sin(3 * a - 11 * Math.pow(dn, 0.55));

        const shade = 0.42 + 0.58 * Math.pow(rid, 0.7);
        const cen = 0.45 + 0.55 * Math.sqrt(dn);
        const rim = dn > 0.92 ? 0.8 : 1;

        const lum = (0.22 + 1.0 * diff) * shade * cen * rim * this.flick;

        const hh = Math.max(0, nx * L[0] * 0.3 + ny * L[1] * 0.3 + nz * (L[2] + 1) * 0.5);
        const spec = Math.pow(hh, 22) * 0.6 * rid;

        const R = bc[0] * lum * 1.35 + spec;
        const G = bc[1] * lum * 1.35 + spec * 0.7;
        const B = bc[2] * lum * 1.35 + spec * 0.7;

        this.put(c, r, blockChar(0.05 + 0.60 * lum + 0.55 * spec), R, G, B);
      }
    }
  }

  vinePt(v, s, t) {
    const env = Math.sin(s * Math.PI);

    return [
      v.x0 + (v.x1 - v.x0) * s +
        v.ax * Math.sin(v.fr * s * Math.PI + v.ph) * (0.3 + 0.7 * env) +
        0.05 * s * Math.sin(t * 0.9 + s * 4 + v.ph),

      v.y0 + (v.y1 - v.y0) * s +
        v.ay * Math.sin(v.fr * 1.7 * s * Math.PI + v.ph * 2) * env +
        0.02 * s * Math.sin(t * 1.2 + s * 3)
    ];
  }

  drawLeaf(cx, cy, ang, len, wid) {
    const { W, H, S } = this;

    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const ext = len * 0.55;
    const L = this.lightW;

    const c0 = Math.floor(W * 0.5 + (cx - ext) * S) - 1;
    const c1 = Math.ceil(W * 0.5 + (cx + ext) * S) + 1;

    const r0 = Math.floor((Y0 - (cy + ext)) * S * 0.5) - 1;
    const r1 = Math.ceil((Y0 - (cy - ext)) * S * 0.5) + 1;

    const lv = -L[0] * sa + L[1] * ca;

    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const dx = (c + 0.5 - W * 0.5) / S - cx;
        const dy = (Y0 - (r + 0.5) * 2 / S) - cy;

        const u = (dx * ca + dy * sa) / (len * 0.5);
        const v = (-dx * sa + dy * ca) / (wid * 0.5);

        if (u < -1 || u > 1) continue;

        const lim = Math.sqrt(1 - u * u);

        if (Math.abs(v) > lim) continue;

        const nv = v / Math.max(lim, 0.2);
        const hz = Math.sqrt(Math.max(0, 1 - nv * nv));

        const dif = cl(0.30 + 0.70 * (nv * lv * 0.8 + hz * L[2] * 0.9), 0, 1) * this.flick;
        const vein = Math.abs(v) < 0.12 ? 1 : 0;

        const Lm = 0.30 + 1.0 * dif;

        this.put(
          c, r,
          blockChar(0.12 + 0.55 * dif + 0.25 * vein),
          (0.10 + 0.25 * vein) * Lm,
          (0.78 + 0.15 * vein) * Lm,
          (0.18 + 0.12 * vein) * Lm
        );
      }
    }
  }

  drawVine(v, t) {
    const { W, S } = this;

    let g = cl((t - v.dl) / 3.2, 0, 1);
    g = 1 - (1 - g) * (1 - g);

    if (g <= 0.001) return;

    const N = 170;

    for (let i = 0; i <= N; i++) {
      const s = i / N;

      if (s > g) break;

      const [x, y] = this.vinePt(v, s, t);
      const [x2, y2] = this.vinePt(v, Math.min(1, s + 0.012), t);

      const dc = (x2 - x) * S;
      const dr = -(y2 - y) * S * 0.5;

      const c = Math.floor(W * 0.5 + x * S);
      const r = Math.floor((Y0 - y) * S * 0.5);

      const ad = Math.abs(dc);
      const ar = Math.abs(dr);

      const k = ar > 2.2 * ad ? '|' :
        ad > 2.2 * ar ? '-' :
        (dc * dr > 0 ? '\\' : '/');

      const sh = 0.60 + 0.35 * Math.sin(s * 17 - t * 0.6) + 0.1 * Math.sin(s * 41);

      this.put(c, r, k, 0.22 * sh, 0.85 * sh, 0.25 * sh);

      if (s < 0.35) {
        this.put(c + 1, r, k, 0.16 * sh, 0.65 * sh, 0.20 * sh);
      }

      if (i % 24 === 11) {
        this.put(c, r - 1, '^', 0.85, 0.62, 0.25);
      }
    }

    for (let j = 0; j < 5; j++) {
      const s = 0.16 + j * 0.17;

      if (s > g) break;

      const [x, y] = this.vinePt(v, s, t);
      const [x2, y2] = this.vinePt(v, s + 0.012, t);

      const tang = Math.atan2(y2 - y, x2 - x);
      const side = j % 2 === 0 ? 1 : -1;

      const ang = tang + side * (0.85 + 0.12 * Math.sin(t * 1.3 + j + v.ph));
      const len = 0.30;

      this.drawLeaf(
        x + Math.cos(ang) * len * 0.5,
        y + Math.sin(ang) * len * 0.5,
        ang,
        len,
        0.15
      );
    }
  }

  drawParticles(t) {
    const { W, H, S, XE } = this;

    if (t > 5) {
      const PET = ',`"~';

      this.petals.forEach((p, i) => {
        const v = 0.18 + 0.22 * p.v;

        const yy = Y0 - ((t * v + p.p * 3) % 3.1);
        const xx = p.x * XE +
          0.25 * Math.sin(t * 0.9 + p.p * 6.28) +
          0.10 * Math.sin(t * 2.3 + i);

        const b = 0.65 + 0.35 * Math.sin(t * 3 + i);

        this.put(
          Math.floor(W * 0.5 + xx * S),
          Math.floor((Y0 - yy) * S * 0.5),
          PET[(Math.floor(t * 4) + i) % 4],
          1.0 * b,
          0.10 * b,
          0.28 * b
        );
      });
    }

    this.embers.forEach((p, i) => {
      const v = 0.12 + 0.20 * p.v;

      const yy = -1.6 + ((t * v + p.p * 3) % 3.0);
      const xx = p.x * XE * 0.95 + 0.12 * Math.sin(t * 1.7 + i * 1.9);

      const life = (yy + 1.6) / 3;
      const bright = (1 - life) * (0.5 + 0.5 * Math.sin(t * 9 + i * 3));

      if (bright < 0.08) return;

      this.put(
        Math.floor(W * 0.5 + xx * S),
        Math.floor((Y0 - yy) * S * 0.5),
        bright > 0.55 ? '*' : '.',
        1.0 * bright,
        0.62 * bright,
        0.15 * bright
      );
    });
  }

  frame(t) {
    const { W, H } = this;

    this.ch.fill(' ');
    this.col.fill(-1);

    this.flick =
      0.93 +
      0.05 * Math.sin(t * 17.1) +
      0.03 * Math.sin(t * 9.3 + 1.3) +
      0.02 * Math.sin(t * 29);

    const lx = -0.55 + 0.5 * Math.cos(t * 0.5);
    const ly = 0.55 + 0.1 * Math.sin(t * 0.4);
    const lz = 0.75;

    const ln = Math.hypot(lx, ly, lz);

    this.lightW = [lx / ln, ly / ln, lz / ln];

    this.drawBackground(t);

    for (const v of this.vines) {
      this.drawVine(v, t);
    }

    this.drawSkull(t);

    const yaw = this.yaw;
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);

    const ex = (0.33 * cy + 0.62 * sy) * SK;
    const ey = -0.03 + (-0.06 + 0.03) * SK;

    const sockVis = cl((cy * 0.62 - 0.33 * sy) * 3, 0, 1) > 0.05;

    if (sockVis) {
      const sv = {
        x0: ex,
        y0: ey,
        x1: 1.0,
        y1: -1.0,
        ax: 0.10,
        ay: 0.03,
        fr: 2.0,
        ph: 3.0,
        dl: 5.2
      };

      this.drawVine(sv, t);
      this.drawRose(this.sockRose, ex, ey + 0.02, t);
    }

    const order = [4, 5, 2, 3, 0, 1];

    for (const k of order) {
      this.drawRose(this.roses[k], this.roses[k].x, this.roses[k].y, t);
    }

    this.drawParticles(t);
  }
}

// ───────────────────────── HTML-вывод ─────────────────────────

function sceneToHTML(scene) {
  const { W, H, ch, col } = scene;
  const parts = [];

  for (let r = 0; r < H; r++) {
    let line = '';
    let last = -2;

    for (let c = 0; c < W; c++) {
      const i = r * W + c;
      const k = ch[i];

      if (k === ' ' || col[i] < 0) {
        line += ' ';
        continue;
      }

      if (col[i] !== last) {
        if (last !== -2) line += '</span>';

        last = col[i];

        const R = (last >> 16) & 255;
        const G = (last >> 8) & 255;
        const B = last & 255;

        line += `<span style="color:rgb(${R},${G},${B})">`;
      }

      line += k.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    if (last !== -2) line += '</span>';

    parts.push(line);
  }

  return parts.join('\n');
}

// ───────────────────────── запуск для сайта ─────────────────────────

function startSkullRoses(root) {
  const screen = document.createElement('pre');

  Object.assign(root.style, {
    position: 'relative',
    width: '100%',
    height: '100%',
    minHeight: '100%',
    overflow: 'hidden',
    boxSizing: 'border-box',
    background: '#020108',
    display: 'grid',
    placeItems: 'center'
  });

  Object.assign(screen.style, {
    display: 'block',
    width: 'max-content',
    maxWidth: '100%',
    margin: '0',
    padding: '0',
    overflow: 'hidden',
    color: '#aaa',
    background: 'transparent',
    fontFamily: 'Consolas, "Cascadia Mono", "Courier New", monospace',
    fontSize: 'clamp(4px, 0.82vw, 10px)',
    lineHeight: '1',
    fontWeight: '400',
    whiteSpace: 'pre',
    userSelect: 'none',
    pointerEvents: 'none'
  });

  root.replaceChildren(screen);

  let scene = null;
  let raf = 0;
  let stopped = false;
  let lastW = 0;
  let lastH = 0;
  let lastFrameAt = 0;

  const startedAt = performance.now();

  function resizeScene() {
    const width = Math.max(280, root.clientWidth || window.innerWidth);
    const height = Math.max(220, root.clientHeight || window.innerHeight);

    const fontSize = Math.max(
      4,
      Math.min(10, width * 0.0082, height * 0.018)
    );

    screen.style.fontSize = `${fontSize}px`;

    const charWidth = fontSize * 0.602;
    const cellHeight = fontSize;

    const cols = Math.max(48, Math.min(112, Math.floor(width / charWidth)));
    const rows = Math.max(22, Math.min(44, Math.floor(height / cellHeight)));

    if (cols !== lastW || rows !== lastH) {
      lastW = cols;
      lastH = rows;
      scene = new Scene(cols, rows);
    }
  }

  function draw(now) {
    if (stopped) return;

    if (now - lastFrameAt >= 50) {
      lastFrameAt = now;

      resizeScene();

      const t = (now - startedAt) / 1000;

      scene.frame(t);
      screen.innerHTML = sceneToHTML(scene);
    }

    raf = requestAnimationFrame(draw);
  }

  function onResize() {
    lastW = 0;
    lastH = 0;
    resizeScene();
  }

  window.addEventListener('resize', onResize, { passive: true });

  resizeScene();
  raf = requestAnimationFrame(draw);

  return function cleanupSkullRoses() {
    if (stopped) return;

    stopped = true;

    cancelAnimationFrame(raf);
    window.removeEventListener('resize', onResize);

    root.replaceChildren();
  };
}

window.registerSiteAnimation('skull_roses', (root) => {
  return startSkullRoses(root);
});