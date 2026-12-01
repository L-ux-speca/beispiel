/*
  animations/comet_rain.js — «Кометный дождь» для сайта (браузерная версия)

  Регистрация:   window.registerSiteAnimation("comet_rain", (root) => { ...; return cleanup; })
  ID:            comet_rain
  Ключевые слова для TRIGGERS: см. ответ (кометы, кометный дождь, comet rain …)

  Зависимости:   нет (чистый JavaScript + <canvas>), Node.js и терминал не нужны.

  Что внутри:    кометы с раскалённым ядром, комой и двумя хвостами (ионный и изогнутый пылевой),
                 искры у крупных «болидов», изгиб ночной планеты со светящейся атмосферой и огнями городов,
                 вспышки при сгорании в атмосфере. Яркость накапливается в HDR-буфере и переводится в цвет и
                 символы из набора  ! " ; : ? * ( ) _ + @ # $ % ^ & | } { < > / \ 𒈞 ░ 𖦹 ⬟ ❎ :
                 слабое свечение — лёгкие знаки, чем ярче место — тем более «заполненные» (@ ░ 𖦹 ⬟ 𒈞),
                 хвосты рисуются штрихами / \ | _ по направлению полёта, вспышки сгорания — знаком ❎.
*/
(function () {
  'use strict';

const { abs, sqrt, min, max, sin, cos, floor, ceil, PI, exp, pow, tan, random } = Math;

function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function mix(a, b, t) { return a + (b - a) * t; }
function hash1(n) { const s = sin(n * 127.1 + 311.7) * 43758.5453; return s - floor(s); }

/* ---------------- палитры комет: [ион, пыль] ---------------- */
const VARIANTS = [
  { w: 0.55, ion: [[0.70, 0.95, 1.00], [0.20, 0.65, 1.00], [0.35, 0.20, 0.90]], dust: [[1.00, 0.92, 0.65], [1.00, 0.55, 0.15], [0.55, 0.12, 0.06]], tint: [0.45, 0.70, 1.00] },
  { w: 0.22, ion: [[0.75, 1.00, 0.85], [0.15, 0.95, 0.55], [0.05, 0.45, 0.70]], dust: [[1.00, 1.00, 0.70], [0.95, 0.75, 0.20], [0.40, 0.25, 0.05]], tint: [0.30, 1.00, 0.65] },
  { w: 0.23, ion: [[1.00, 0.80, 0.95], [1.00, 0.30, 0.75], [0.55, 0.15, 0.85]], dust: [[1.00, 0.85, 0.75], [1.00, 0.45, 0.30], [0.50, 0.10, 0.20]], tint: [1.00, 0.45, 0.85] },
];
function pickVariant() {
  let r = random();
  for (const v of VARIANTS) { if ((r -= v.w) < 0) return v; }
  return VARIANTS[0];
}
function grad3(g, u, out) {       // u: 0..1 по трём опорным цветам
  const a = u < 0.5 ? g[0] : g[1], b = u < 0.5 ? g[1] : g[2];
  const t = u < 0.5 ? u * 2 : (u - 0.5) * 2;
  out[0] = mix(a[0], b[0], t); out[1] = mix(a[1], b[1], t); out[2] = mix(a[2], b[2], t);
}

/* ========================================================================
 *  Рендерер
 * ===================================================================== */
const SSX = 2, SSY = 4;
/* ---------------- палитра символов ----------------
   Используется весь набор:  ! " ; : ? * ( ) _ + @ # $ % ^ & | } { < > / \ 𒈞 ░ 𖦹 ⬟ ❎
   второе число — примерная «плотность чернил» символа: по ней подбирается яркость цвета.        */
const GLYPHS = [
  ['"', 0.10], [':', 0.12], [';', 0.14], ['^', 0.10], ['_', 0.10],
  ['!', 0.16], ['(', 0.20], [')', 0.20], ['|', 0.16], ['{', 0.22], ['}', 0.22], ['<', 0.20], ['>', 0.20],
  ['/', 0.17], ['\\', 0.17], ['+', 0.20], ['*', 0.25], ['?', 0.24],
  ['%', 0.35], ['&', 0.38], ['$', 0.40], ['#', 0.42], ['@', 0.48],
  ['░', 0.30], ['𖦹', 0.42], ['⬟', 0.75], ['𒈞', 0.60], ['❎\uFE0E', 0.70],
];
const GI = {};
GLYPHS.forEach((g, i) => { GI[g[0]] = i; });
const grp = (list) => list.map((c) => GI[c]);
// группы по яркости: чем ярче место, тем более «заполненные» символы
const G1 = grp(['"', ':', ';', '^', '_']);           // слабое свечение
const G2 = grp(['!', '(', ')', ':', ';']);
const G3 = grp(['{', '}', '<', '>', '+']);
const G4 = grp(['*', '?', '%', '+']);
const G5 = grp(['&', '$', '#', '%']);
const G6 = grp(['@', '░', '𖦹', '#']);
const G7 = grp(['⬟', '𒈞']);                          // раскалённые ядра
// символы-штрихи: рисуют направление хвоста, дуги атмосферы
const GU = GI['_'], GB = GI['\\'], GV = GI['|'], GS = GI['/'];
const GX = GI['❎\uFE0E'];                            // вспышка сгорания в атмосфере
const FLASH_X = 2.2;

function ih(a, b) {      // быстрый целочисленный хэш -> [0,1)
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function pickBlob(L, i, tn) {
  let G, stable = false;
  if (L < 0.085) G = G1; else if (L < 0.14) G = G2; else if (L < 0.21) G = G3; else if (L < 0.32) G = G4;
  else if (L < 0.50) { G = G5; stable = true; } else if (L < 0.72) { G = G6; stable = true; } else { G = G7; stable = true; }
  return G[(ih(i, stable ? 7 : tn) * G.length) | 0];     // слабые группы чуть «мерцают»
}

class Rain {
  constructor() { this.comets = []; this.parts = []; this.flashes = []; this.lastT = null; this.acc = 0; this.W = 0; this.H = 0; this.ng = 0; }

  resize(W, H, t) {
    this.W = W; this.H = H;
    const PW = this.PW = W * SSX, PH = this.PH = H * SSY;
    const n = PW * PH;
    this.hr = new Float32Array(n); this.hg = new Float32Array(n); this.hb = new Float32Array(n);
    this.hf = new Float32Array(n);                        // энергия вспышек (для символа ❎)
    const nc = W * H;
    this.Lc = new Float32Array(nc); this.Cr = new Float32Array(nc); this.Cg = new Float32Array(nc); this.Cb = new Float32Array(nc);
    this.Fl = new Float32Array(nc); this.Gx = new Float32Array(nc); this.Gy = new Float32Array(nc);
    this.gIdx = new Int32Array(nc); this.gCh = new Uint8Array(nc); this.gFg = new Int32Array(nc); this.ng = 0;

    // изгиб планеты (большая окружность)
    const Rp = PW * 0.95, limbTop = PH * 0.87, cx0 = PW * 0.5, cy0 = limbTop + Rp;
    this.limb = new Float32Array(PW);
    for (let x = 0; x < PW; x++) { const dx = x - cx0; this.limb[x] = cy0 - sqrt(max(0, Rp * Rp - dx * dx)); }

    // статический слой: свечение атмосферы
    this.sr = new Float32Array(n); this.sg = new Float32Array(n); this.sb = new Float32Array(n);
    for (let x = 0; x < PW; x++) {
      const side = 0.62 + 0.38 * cos((x / PW - 0.30) * 2.4);
      const yl = this.limb[x];
      for (let y = 0; y < PH; y++) {
        const d = yl - y;
        if (d < 0) continue;
        const rim = exp(-d / (0.006 * PH)) * 1.05;
        const glow = exp(-d / (0.035 * PH)) * 0.60;
        const haze = exp(-d / (0.13 * PH)) * 0.10;
        const i = y * PW + x;
        this.sr[i] = (rim * 0.85 + glow * 0.12 + haze * 0.45) * side;
        this.sg[i] = (rim * 1.00 + glow * 0.62 + haze * 0.18) * side;
        this.sb[i] = (rim * 1.20 + glow * 1.00 + haze * 0.95) * side;
      }
    }
    // звёзды
    this.stars = [];
    const ns = clamp(floor(W * H / 34), 40, 260);
    for (let i = 0; i < ns; i++) {
      const x = floor(hash1(i * 3.17) * PW), y = floor(hash1(i * 5.71) * PH * 0.9);
      if (y >= this.limb[x] - 2) continue;
      const b = pow(hash1(i * 9.3), 2.2);
      this.stars.push({ x, y, b: 0.8 + 4 * b, ph: 6.28 * hash1(i * 1.9), tw: 0.5 + 2.5 * hash1(i * 4.3), c: hash1(i * 6.6) });
    }
    // огни городов
    this.lights = [];
    const nl = clamp(floor(W * H / 20), 40, 300);
    for (let i = 0; i < nl; i++) {
      const x = floor(hash1(i * 7.13) * PW);
      const y = this.limb[x] + 2 + pow(hash1(i * 2.9), 1.6) * (PH - this.limb[x] - 3);
      if (y >= PH - 1) continue;
      this.lights.push({ x, y: floor(y), ph: 6.28 * hash1(i * 8.8), warm: hash1(i * 3.3) });
    }
    this.rate = clamp(3.2 * (PW * PH) / (240 * 160), 1.8, 6.0);
    this.comets.length = 0; this.parts.length = 0; this.flashes.length = 0;
    const tt = t || 0;
    for (let i = 0; i < this.rate * 4.5; i++) this.spawn(tt, random() * 4.5);
  }

  spawn(t, preAge) {
    const PW = this.PW, PH = this.PH;
    const hero = random() < 0.10;
    const size = hero ? 2.3 + random() * 0.9 : 0.65 + random() * 1.0;
    const near = clamp(size / 2.6, 0, 1);
    const a = 0.58 + (random() - 0.5) * 0.24;
    const dx = -sin(a), dy = cos(a);
    const speed = PH * (0.26 + 0.55 * near) * (0.85 + 0.30 * random());
    const L = PH * (0.34 + 0.42 * near) * (0.8 + 0.4 * random());
    const x0 = random() * (PW + PH * tan(a) * 1.05);
    const v = pickVariant();
    this.comets.push({
      t0: t - preAge, x0, y0: -size * 5, vx: dx * speed, vy: dy * speed, dx, dy, size, L, v,
      bright: (hero ? 1.5 : 0.65 + 0.5 * random()) * (0.6 + 0.4 * near + 0.2),
      hero, ph: random() * 6.28, curve: 0.25 + 0.2 * random(), sparkAcc: 0, dead: false,
    });
  }

  splat(cx, cy, sx, sy, r, g, b) {
    const PW = this.PW, PH = this.PH;
    const x0 = max(0, floor(cx - 3 * sx)), x1 = min(PW - 1, ceil(cx + 3 * sx));
    const y0 = max(0, floor(cy - 3 * sy)), y1 = min(PH - 1, ceil(cy + 3 * sy));
    const ix = 1 / (2 * sx * sx), iy = 1 / (2 * sy * sy);
    const hr = this.hr, hg = this.hg, hb = this.hb;
    for (let y = y0; y <= y1; y++) {
      const dyy = (y + 0.5 - cy), ey = dyy * dyy * iy;
      for (let x = x0; x <= x1; x++) {
        const dxx = (x + 0.5 - cx);
        const w = exp(-(dxx * dxx * ix + ey));
        const i = y * PW + x;
        hr[i] += r * w; hg[i] += g * w; hb[i] += b * w;
      }
    }
  }

  splatF(cx, cy, sx, sy, v) {            // то же, но в буфер вспышек
    const PW = this.PW, PH = this.PH;
    const x0 = max(0, floor(cx - 3 * sx)), x1 = min(PW - 1, ceil(cx + 3 * sx));
    const y0 = max(0, floor(cy - 3 * sy)), y1 = min(PH - 1, ceil(cy + 3 * sy));
    const ix = 1 / (2 * sx * sx), iy = 1 / (2 * sy * sy), hf = this.hf;
    for (let y = y0; y <= y1; y++) {
      const dyy = (y + 0.5 - cy), ey = dyy * dyy * iy;
      for (let x = x0; x <= x1; x++) { const dxx = (x + 0.5 - cx); hf[y * PW + x] += v * exp(-(dxx * dxx * ix + ey)); }
    }
  }

  tail(c, hx, hy, t, kind) {
    const ion = kind === 0;
    const grad = ion ? c.v.ion : c.v.dust;
    const L = c.L * (ion ? 1.0 : 0.58);
    const sq = sqrt(c.size);
    const col = [0, 0, 0];
    let s = 0;
    while (s < L) {
      const u = s / L;
      const sg = (ion ? 0.75 + 2.0 * u : 1.0 + 4.4 * u) * sq;
      const step = max(0.9, sg * 0.75);
      let I;
      if (ion) I = c.bright * 2.6 * exp(-2.4 * u) * (1 + 0.22 * sin(s * 0.5 - t * 26 + c.ph));
      else I = c.bright * 1.7 * exp(-2.0 * u) * (1 + 0.10 * sin(s * 0.2 - t * 9 + c.ph));
      // пылевой хвост изгибается
      const off = ion ? 0 : c.curve * L * u * u;
      const px = hx - c.dx * s + (-c.dy) * off * -1, py = hy - c.dy * s + c.dx * off * -1;
      grad3(grad, u, col);
      const A = I * step / (2.507 * sg);
      if (A > 0.004) this.splat(px, py, sg, sg, col[0] * A, col[1] * A, col[2] * A);
      s += step;
    }
  }

  step(t) {
    const PW = this.PW, PH = this.PH;
    const dt = this.lastT === null ? 0.033 : clamp(t - this.lastT, 0, 0.1);
    this.lastT = t;
    this.acc += this.rate * dt;
    while (this.acc >= 1) { this.acc -= 1; this.spawn(t, 0); }

    const hr = this.hr, hg = this.hg, hb = this.hb;
    hr.fill(0); hg.fill(0); hb.fill(0); this.hf.fill(0);

    for (const c of this.comets) {
      const age = t - c.t0;
      const hx = c.x0 + c.vx * age, hy = c.y0 + c.vy * age;
      const ix = clamp(floor(hx), 0, PW - 1);
      if (hy > this.limb[ix] && hx > -5 && hx < PW + 5) {          // сгорела в атмосфере
        this.flashes.push({ x: hx, y: this.limb[ix], t0: t, size: c.size * c.bright });
        c.dead = true; continue;
      }
      if (hx < -c.L - 10 || hy > PH + 10) { c.dead = true; continue; }
      if (hy < -c.L * 1.3 - 20 && c.vy < 0) { c.dead = true; continue; }

      this.tail(c, hx, hy, t, 0);
      this.tail(c, hx, hy, t, 1);
      const s = c.size, b = c.bright, tn = c.v.tint;
      this.splat(hx, hy, 9 * s, 9 * s, 0.14 * b * tn[0], 0.14 * b * tn[1], 0.14 * b * tn[2]);       // гало
      this.splat(hx, hy, 2.8 * s, 2.8 * s, 1.7 * b * (0.5 + 0.5 * tn[0]), 1.7 * b * (0.6 + 0.4 * tn[1]), 1.7 * b);   // кома
      this.splat(hx, hy, 0.95 * pow(s, 0.8), 0.95 * pow(s, 0.8), 14 * b, 13.5 * b, 13 * b);          // раскалённое ядро
      // искры у крупных
      if (c.hero || s > 1.5) {
        c.sparkAcc += dt * (c.hero ? 26 : 8);
        while (c.sparkAcc >= 1) {
          c.sparkAcc -= 1;
          const sp = 18 + 50 * random(), jx = (random() - 0.5) * 55, jy = (random() - 0.5) * 55;
          this.parts.push({ x: hx, y: hy, vx: -c.dx * sp + jx, vy: -c.dy * sp + jy + 10, t0: t, life: 0.5 + 0.8 * random(), w: random() });
        }
      }
    }
    this.comets = this.comets.filter(c => !c.dead);

    for (const p of this.parts) {
      const a = t - p.t0;
      if (a > p.life) { p.dead = true; continue; }
      const px = p.x + p.vx * a, py = p.y + p.vy * a + 14 * a * a;
      const k = pow(1 - a / p.life, 1.6) * 2.6;
      this.splat(px, py, 0.9, 0.9, k * 1.0, k * (0.55 + 0.35 * p.w), k * 0.22);
    }
    this.parts = this.parts.filter(p => !p.dead);

    for (const f of this.flashes) {
      const a = t - f.t0;
      if (a > 1.1) { f.dead = true; continue; }
      const amp = 3.6 * f.size * exp(-a * 4.8);
      const sig = 2 + 7 * pow(f.size, 0.5) * pow(a, 0.6);
      this.splat(f.x, f.y - 1, sig * 1.5, sig * 0.8, amp, amp * (0.85 - 0.35 * min(a, 1)), amp * (0.60 - 0.45 * min(a, 1)));
      this.splatF(f.x, f.y - 1, sig * 1.5, sig * 0.8, amp);
    }
    this.flashes = this.flashes.filter(f => !f.dead);

    // планета закрывает всё, что ниже горизонта
    for (let x = 0; x < PW; x++) {
      const y0 = max(0, ceil(this.limb[x]));
      for (let y = y0; y < PH; y++) { const i = y * PW + x; hr[i] = 0; hg[i] = 0; hb[i] = 0; }
    }
    // атмосфера
    const sr = this.sr, sg = this.sg, sb = this.sb;
    for (let i = 0; i < hr.length; i++) { hr[i] += sr[i]; hg[i] += sg[i]; hb[i] += sb[i]; }
    // звёзды и огни городов
    for (const s of this.stars) {
      const k = s.b * (0.72 + 0.28 * sin(t * s.tw + s.ph));
      const i = s.y * PW + s.x;
      const tr = s.c < 0.2 ? 0.8 : (s.c > 0.8 ? 1.0 : 0.95), tb = s.c < 0.2 ? 1.0 : (s.c > 0.8 ? 0.8 : 1.0);
      hr[i] += k * tr; hg[i] += k * 0.95; hb[i] += k * tb;
    }
    for (const l of this.lights) {
      const k = 2.4 * (0.65 + 0.35 * sin(t * 0.9 + l.ph));
      const i = l.y * PW + l.x;
      hr[i] += k; hg[i] += k * (0.55 + 0.3 * l.warm); hb[i] += k * (0.18 + 0.25 * (1 - l.warm));
    }
  }

  // считает кадр и заполняет список символов: gIdx (ячейка), gCh (номер в GLYPHS), gFg (цвет), ng (сколько)
  render(t) {
    this.step(t);
    const W = this.W, H = this.H, PW = this.PW;
    const hr = this.hr, hg = this.hg, hb = this.hb, hf = this.hf;
    const Lc = this.Lc, Cr = this.Cr, Cg = this.Cg, Cb = this.Cb, Fl = this.Fl, Gx = this.Gx, Gy = this.Gy;
    const inv = 1 / (SSX * SSY);
    // 1) среднее по подпикселям + тональная компрессия (сильные источники уходят в белый)
    for (let cy = 0; cy < H; cy++) {
      for (let cx = 0; cx < W; cx++) {
        let r = 0, g = 0, b = 0, f = 0;
        for (let sy = 0; sy < SSY; sy++) {
          const row = ((cy * SSY + sy) * PW) + cx * SSX;
          for (let sx = 0; sx < SSX; sx++) { r += hr[row + sx]; g += hg[row + sx]; b += hb[row + sx]; f += hf[row + sx]; }
        }
        r = 1 - exp(-1.2 * r * inv); g = 1 - exp(-1.2 * g * inv); b = 1 - exp(-1.2 * b * inv);
        const i = cy * W + cx;
        Cr[i] = pow(r, 0.9); Cg[i] = pow(g, 0.9); Cb[i] = pow(b, 0.9);
        Lc[i] = 0.30 * Cr[i] + 0.55 * Cg[i] + 0.15 * Cb[i];
        Fl[i] = f * inv;
      }
    }
    // 2) градиент яркости в единицах ячеек
    for (let cy = 0; cy < H; cy++) {
      const ym = cy > 0 ? cy - 1 : cy, yp = cy < H - 1 ? cy + 1 : cy;
      for (let cx = 0; cx < W; cx++) {
        const xm = cx > 0 ? cx - 1 : cx, xp = cx < W - 1 ? cx + 1 : cx, i = cy * W + cx;
        Gx[i] = (Lc[cy * W + xp] - Lc[cy * W + xm]) / max(1, xp - xm);
        Gy[i] = (Lc[yp * W + cx] - Lc[ym * W + cx]) / max(1, yp - ym);
      }
    }
    // 3) выбор символа: штрихи по направлению линии, иначе — по яркости
    const tn = floor(t * 3);
    const gIdx = this.gIdx, gCh = this.gCh, gFg = this.gFg;
    let ng = 0;
    for (let cy = 0; cy < H; cy++) {
      for (let cx = 0; cx < W; cx++) {
        const i = cy * W + cx, L = Lc[i];
        if (L < 0.045 && Fl[i] < 0.3) continue;
        let gi;
        if (Fl[i] > FLASH_X) gi = GX;
        else {
          let jxx = 0, jyy = 0, jxy = 0;                       // структурный тензор 3x3
          for (let dy = -1; dy <= 1; dy++) {
            const yy = cy + dy; if (yy < 0 || yy >= H) continue;
            for (let dx = -1; dx <= 1; dx++) {
              const xx = cx + dx; if (xx < 0 || xx >= W) continue;
              const j = yy * W + xx, gx = Gx[j], gy = Gy[j];
              jxx += gx * gx; jyy += gy * gy; jxy += gx * gy;
            }
          }
          const en = jxx + jyy;
          let oriented = false, deg = 0;
          if (en > 2e-4 && L < 0.5 && L > 0.06) {
            // «линейность» считаем в ячейках: одиночная точка (звезда) даёт ~0 и остаётся обычным знаком
            const dif = jxx - jyy, coh = sqrt(dif * dif + 4 * jxy * jxy) / en;
            if (coh > 0.55) {
              // угол — уже в реальных пропорциях: строка вдвое выше колонки
              const dS = jxx - jyy * 0.25, xS = jxy * 0.5;
              oriented = true; deg = ((0.5 * Math.atan2(2 * xS, dS) + Math.PI / 2) * 180 / Math.PI + 180) % 180;
            }
          }
          if (oriented) gi = (deg < 22.5 || deg >= 165) ? GU : deg < 67.5 ? GB : deg < 105 ? GV : GS;   // _ \ | /
          else gi = pickBlob(L, i, tn);
        }
        // цвет: компенсируем «пустоту» символа, не выходя за белый
        const d = GLYPHS[gi][1];
        const r = Cr[i], g = Cg[i], b = Cb[i];
        const k = min(1 / d, 1 / max(r, g, b, 1e-4));
        gIdx[ng] = i; gCh[ng] = gi;
        gFg[ng] = ((floor(min(1, r * k) * 255) & 0xF8) << 16) | ((floor(min(1, g * k) * 255) & 0xF8) << 8) | (floor(min(1, b * k) * 255) & 0xF8);
        ng++;
      }
    }
    this.ng = ng;
  }
}


  /* ========================================================================
   *  Браузерная часть: canvas, размер окна, главный цикл, очистка
   * ===================================================================== */
  const FONT = 'ui-monospace, "Cascadia Mono", "Cascadia Code", Consolas, "DejaVu Sans Mono", Menlo, "Liberation Mono", monospace, ' +
    '"Segoe UI Symbol", "Segoe UI Historic", "Noto Sans Symbols 2", "Noto Sans Symbols", "Noto Sans Cuneiform", "Noto Sans Bamum", "Apple Symbols"';

  function start(root) {
    // свой контейнер внутри root: лаунчер уже создал окно, ничего поверх сайта не рисуем
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:relative;width:100%;height:100%;min-height:240px;overflow:hidden;background:#02030a;';
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'display:block;width:100%;height:100%;';
    wrap.appendChild(canvas);
    root.appendChild(wrap);
    const ctx = canvas.getContext('2d', { alpha: false });
    const bgCanvas = document.createElement('canvas');           // статичный фон: градиент, туманности, планета
    const bgCtx = bgCanvas.getContext('2d');

    const rain = new Rain();
    let cellW = 8, cellH = 16, dpr = 1, fonts = [];
    let simT = 0, lastTs = 0, raf = 0, stopped = false, needLayout = true;
    const cssCache = new Map();
    const css = (c) => {
      let s = cssCache.get(c);
      if (!s) { if (cssCache.size > 30000) cssCache.clear(); s = 'rgb(' + ((c >> 16) & 255) + ',' + ((c >> 8) & 255) + ',' + (c & 255) + ')'; cssCache.set(c, s); }
      return s;
    };

    function nebula(g, cx, cy, rx, ry, c) {     // гауссово пятно, складывается со световым фоном
      g.save(); g.translate(cx, cy); g.scale(rx, ry);
      const rg = g.createRadialGradient(0, 0, 0, 0, 0, 2);
      [[0, 1], [0.25, 0.78], [0.5, 0.37], [0.75, 0.105], [1, 0]].forEach(([p, a]) => rg.addColorStop(p, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'));
      g.fillStyle = rg; g.fillRect(-2, -2, 4, 4);
      g.restore();
    }
    function paintBackground(wPx, hPx) {
      bgCanvas.width = wPx; bgCanvas.height = hPx;
      const g = bgCtx;
      const lg = g.createLinearGradient(0, 0, 0, hPx);
      lg.addColorStop(0, 'rgb(3,4,14)'); lg.addColorStop(0.5, 'rgb(5,5,18)'); lg.addColorStop(1, 'rgb(11,7,30)');
      g.fillStyle = lg; g.fillRect(0, 0, wPx, hPx);
      g.globalCompositeOperation = 'lighter';
      nebula(g, 0.25 * wPx, 0.30 * hPx, 0.34 * wPx, 0.40 * hPx, [20, 5, 34]);
      nebula(g, 0.78 * wPx, 0.50 * hPx, 0.30 * wPx, 0.35 * hPx, [2, 20, 26]);
      g.globalCompositeOperation = 'source-over';
      // ночная сторона планеты с мягким ореолом атмосферы
      g.beginPath(); g.moveTo(0, hPx);
      const PW = rain.PW, PH = rain.PH;
      for (let x = 0; x < PW; x += 2) g.lineTo(x / PW * wPx, rain.limb[x] / PH * hPx);
      g.lineTo(wPx, rain.limb[PW - 1] / PH * hPx); g.lineTo(wPx, hPx); g.closePath();
      g.shadowColor = 'rgba(70,140,255,0.55)'; g.shadowBlur = 26 * dpr;
      g.fillStyle = 'rgb(1,2,6)'; g.fill();
      g.shadowBlur = 0; g.shadowColor = 'rgba(0,0,0,0)';
    }

    // сетка символов под размер окна: ~140 колонок, ячейка вдвое выше, чем шире (как в терминале)
    function layout() {
      needLayout = false;
      const rect = wrap.getBoundingClientRect();
      const cssW = Math.max(160, Math.floor(rect.width) || 800);
      const cssH = Math.max(120, Math.floor(rect.height) || Math.floor(window.innerHeight * 0.8) || 500);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const wPx = Math.floor(cssW * dpr), hPx = Math.floor(cssH * dpr);
      canvas.width = wPx; canvas.height = hPx;
      const cw0 = Math.max(3, wPx / 140);
      const W = clamp(Math.round(wPx / cw0), 40, 180), H = clamp(Math.round(hPx / (2 * cw0)), 16, 64);
      cellW = wPx / W; cellH = hPx / H;
      rain.resize(W, H, simT);
      paintBackground(wPx, hPx);
      // шрифт: широкие экзотические символы (𒈞 𖦹 ⬟ ❎) уменьшаем так, чтобы помещались в ячейку
      const basePx = Math.max(6, cellW / 0.6);
      ctx.font = basePx + 'px ' + FONT;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      fonts = GLYPHS.map((gl) => {
        const m = ctx.measureText(gl[0]);
        let fit = 1;
        if (m.width > cellW * 1.08) fit = cellW * 1.08 / m.width;
        if (m.actualBoundingBoxAscent !== undefined) {
          const hh = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
          if (hh > cellH * 1.05) fit = Math.min(fit, cellH * 1.05 / hh);
        }
        return (basePx * fit) + 'px ' + FONT;
      });
    }

    function draw() {
      ctx.drawImage(bgCanvas, 0, 0);
      const W = rain.W, ng = rain.ng, gi = rain.gIdx, gc = rain.gCh, gf = rain.gFg;
      let cur = '';
      for (let n = 0; n < ng; n++) {
        const i = gi[n], c = i % W, r = (i / W) | 0, p = gc[n];
        if (fonts[p] !== cur) { cur = fonts[p]; ctx.font = cur; }
        ctx.fillStyle = css(gf[n]);
        ctx.fillText(GLYPHS[p][0], (c + 0.5) * cellW, (r + 0.5) * cellH + 1);
      }
    }

    // изменение размера окна
    const markLayout = () => { needLayout = true; };
    let ro = null;
    if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(markLayout); ro.observe(wrap); }
    else window.addEventListener('resize', markLayout);

    // главный цикл (~30 кадров в секунду)
    function loop(ts) {
      if (stopped) return;
      raf = requestAnimationFrame(loop);
      if (needLayout) { layout(); lastTs = ts; }
      if (!lastTs) lastTs = ts;
      const el = ts - lastTs;
      if (el < 30) return;
      lastTs = ts;
      simT += Math.min(0.1, el / 1000);       // время симуляции не «перепрыгивает» после паузы вкладки
      rain.render(simT);
      draw();
    }
    layout();
    raf = requestAnimationFrame(loop);

    // очистка при закрытии окна
    return function cleanup() {
      if (stopped) return;
      stopped = true;
      cancelAnimationFrame(raf);
      if (ro) ro.disconnect(); else window.removeEventListener('resize', markLayout);
      cssCache.clear();
      rain.comets.length = 0; rain.parts.length = 0; rain.flashes.length = 0;
      if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
    };
  }

  if (typeof window.registerSiteAnimation === 'function') window.registerSiteAnimation('comet_rain', start);
  else console.warn('comet_rain: window.registerSiteAnimation не найден — анимация не зарегистрирована');
})();
