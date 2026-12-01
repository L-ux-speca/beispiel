/*
  animations/sun_year.js — «Путь Солнца за год» для сайта (браузерная версия)

  Регистрация:   window.registerSiteAnimation("sun_year", (root) => { ...; return cleanup; })
  ID:            sun_year
  Ключевые слова для TRIGGERS: см. сообщение с инструкцией (солнце, путь солнца, солнце за год, sun year …)

  Зависимости:   нет (чистый JavaScript + <canvas>), Node.js и терминал не нужны.
  Управление:    Пробел или клик — пауза; ↑/↓ или колесо мыши — скорость; ←/→ или перетаскивание — дата;
                 M — «год» ⇄ «одни сутки»; L — место (Москва, Тромсё, Сидней, Экватор); 1–4 — равноденствия и солнцестояния.
  Свой город:    <div data-lat="48.85"> на root или window.SUN_YEAR_LAT = 48.85 до запуска анимации.
*/
(function () {
  'use strict';

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MLEN = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const MLET = ['Я', 'Ф', 'М', 'А', 'М', 'И', 'И', 'А', 'С', 'О', 'Н', 'Д'];

// ───────────────────────── утилиты ─────────────────────────
const cl = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const mix = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const mul3 = (a, m) => [a[0] * m[0], a[1] * m[1], a[2] * m[2]];
function hash(a, b, c) {
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h & 0x7fffffff) / 2147483647;
}
function vn2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, 3), b = hash(xi + 1, yi, 3), c = hash(xi, yi + 1, 3), d = hash(xi + 1, yi + 1, 3);
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
}
const fbm = (x, y) => 0.55 * vn2(x, y) + 0.30 * vn2(x * 2.1 + 7.3, y * 2.1 + 1.9) + 0.15 * vn2(x * 4.3 + 3.1, y * 4.3 + 9.4);
function pack(c) {
  const r = Math.floor(cl(c[0], 0, 1) * 255) & 0xF8, g = Math.floor(cl(c[1], 0, 1) * 255) & 0xF8, b = Math.floor(cl(c[2], 0, 1) * 255) & 0xF8;
  return (r << 16) | (g << 8) | b;
}
const unpack = (p) => [((p >> 16) & 255) / 255, ((p >> 8) & 255) / 255, (p & 255) / 255];
function dateStr(N) {
  let d = Math.floor(N), m = 0;
  while (m < 11 && d >= MLEN[m]) { d -= MLEN[m]; m++; }
  return (d + 1) + ' ' + MONTHS[m];
}
function hm(h) {
  h = ((h % 24) + 24) % 24;
  let H = Math.floor(h), M = Math.round((h - H) * 60);
  if (M === 60) { H = (H + 1) % 24; M = 0; }
  return String(H).padStart(2, '0') + ':' + String(M).padStart(2, '0');
}

// ───────────────────────── астрономия ─────────────────────────
// n — номер дня в году (1 января = 1, дробная часть — доля суток)
function sunEq(n) {
  const L = 360 / 365.2422 * (n - 79.5) - 1.86;           // средняя долгота Солнца
  const M = TAU * (n - 3) / 365.2422;                     // средняя аномалия
  const lam = (L + 1.915 * Math.sin(M) + 0.02 * Math.sin(2 * M)) * DEG;
  const eps = 23.44 * DEG;
  const dec = Math.asin(Math.sin(eps) * Math.sin(lam));
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam));
  let e = L * DEG - ra; e = Math.atan2(Math.sin(e), Math.cos(e));
  return { lam, dec, eotDeg: e / DEG };                   // уравнение времени в градусах часового угла
}
// высота и азимут (азимут от севера по часовой стрелке), всё в радианах
function altAz(lat, dec, H) {
  const sinAlt = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H);
  const alt = Math.asin(cl(sinAlt, -1, 1));
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(lat) - Math.tan(dec) * Math.cos(lat)) + Math.PI;
  return { alt, az: ((az % TAU) + TAU) % TAU };
}
function dayInfo(lat, n) {
  const s = sunEq(n);
  const a = (Math.sin(-0.833 * DEG) - Math.sin(lat) * Math.sin(s.dec)) / (Math.cos(lat) * Math.cos(s.dec));
  let kind = 0, H0;
  if (a >= 1) { H0 = 0; kind = -1; }            // полярная ночь
  else if (a <= -1) { H0 = Math.PI; kind = 1; } // полярный день
  else H0 = Math.acos(a);
  const rise = 12 + (-H0 / DEG - s.eotDeg) / 15, set = 12 + (H0 / DEG - s.eotDeg) / 15;
  return { dec: s.dec, eot: s.eotDeg, len: 2 * H0 / DEG / 15, rise, set, kind, lam: s.lam };
}

// ───────────────────────── сцена ─────────────────────────
class Scene {
  constructor(W, H, lat, place) {
    this.W = W; this.H = H;
    this.place = place || '';
    this.latDeg = lat; this.lat = lat * DEG;
    this.panel = 8;
    this.groundRows = Math.max(4, Math.round(H * 0.12));
    this.hr = H - this.panel - this.groundRows;                 // строка горизонта
    this.P = this.hr + this.groundRows;                         // начало нижней панели
    const maxAlt = 90 - Math.abs(this.latDeg - (this.latDeg >= 0 ? 23.44 : -23.44));
    this.altMax = cl(maxAlt + 9, 35, 90);
    this.center = this.latDeg >= 0 ? 180 : 0;                   // в центре панорамы — сторона Солнца в полдень
    this.ch = new Array(W * H).fill(' ');
    this.fg = new Int32Array(W * H).fill(-1);
    this.bg = new Int32Array(W * H).fill(0);

    // таблицы направлений
    this.azOf = new Float64Array(W); this.cAz = new Float64Array(W); this.sAz = new Float64Array(W);
    for (let c = 0; c < W; c++) {
      const az = ((this.center + ((c + 0.5) / W - 0.5) * 360) % 360 + 360) % 360;
      this.azOf[c] = az; this.cAz[c] = Math.cos(az * DEG); this.sAz[c] = Math.sin(az * DEG);
    }
    this.altOf = new Float64Array(this.hr); this.sinAlt = new Float64Array(this.hr); this.cosAlt = new Float64Array(this.hr);
    for (let r = 0; r < this.hr; r++) {
      const a = (this.hr - (r + 0.5)) / this.hr * this.altMax;
      this.altOf[r] = a; this.sinAlt[r] = Math.sin(a * DEG); this.cosAlt[r] = Math.cos(a * DEG);
    }
    this.heat = new Float32Array(W * this.hr);                  // след Солнца
    this.prevSun = null;
    this.buildArcs();
    this.dayLenCols = null;

    // состояние времени
    this.day = 354.0;            // 0 = 1 января
    this.hour = 5.0;
    this.paused = false;
    this.mode = 'year';
    this.yearSec = 150;
    this.daySec = 7;
    this.speedMul = 1;
    this.t = 0;

    // частицы
    this.NP = 150;
    this.parts = Array.from({ length: this.NP }, (_, i) => ({ x: hash(i, 1, 5) * W, y: hash(i, 2, 5) * this.P, v: hash(i, 3, 5), p: hash(i, 4, 5) }));
    this.birds = Array.from({ length: 6 }, (_, i) => ({ y: 0.12 + 0.35 * hash(i, 1, 6), ph: hash(i, 2, 6), sp: 0.4 + 0.5 * hash(i, 3, 6) }));
    this.stars = [];
    for (let r = 0; r < this.hr; r++) for (let c = 0; c < W; c++) { const h = hash(c, r, 21); if (h < 0.018) this.stars.push([c, r, hash(c, r, 22)]); }
  }

  // ─── координаты на экране ───
  colOfAz(azDeg) {
    let d = ((azDeg - this.center + 540) % 360) - 180;
    return (d / 360 + 0.5) * this.W;
  }
  rowOfAlt(a) { return this.hr - a / this.altMax * this.hr; }

  buildArcs() {
    // справочные дуги: солнцестояния и равноденствие
    const dates = [[171, '21 июня'], [79, '21 марта · 23 сентября'], [354, '22 декабря']];
    this.arcs = dates.map(([n, label]) => {
      const s = sunEq(n + 1), cells = new Set();
      let top = 0, topCol = 0;
      for (let h = 0; h < 24; h += 0.04) {
        const { alt, az } = altAz(this.lat, s.dec, (h - 12) * 15 * DEG + s.eotDeg * DEG);
        const a = alt / DEG;
        if (a < 0.5) continue;
        const c = Math.floor(this.colOfAz(az / DEG)), r = Math.floor(this.rowOfAlt(a) - 0.5);
        if (r >= 0 && r < this.hr && c >= 0 && c < this.W) { cells.add(r * this.W + c); if (a > top) { top = a; topCol = c; } }
      }
      return { cells, label, top, topCol };
    });
  }

  // ─── буфер ───
  set(c, r, k, fg, bg) {
    if (c < 0 || c >= this.W || r < 0 || r >= this.H) return;
    const i = r * this.W + c;
    if (k !== null) this.ch[i] = k;
    if (fg !== null) this.fg[i] = pack(fg);
    if (bg !== null) this.bg[i] = pack(bg);
  }
  text(c, r, s, fg, bg = null) {
    for (let i = 0; i < s.length; i++) this.set(c + i, r, s[i], fg, bg);
  }

  // ─── сезоны ───
  seasons(N) {
    // N — день года 0..365; для южного полушария сдвигаем на полгода
    const Ns = this.latDeg >= 0 ? N : N + 182.6;
    const cold = clampSnowLat(this.latDeg);
    const wint = (Math.cos(TAU * (Ns - 15) / 365.25) + 0.15) * 1.0;               // пик — середина января
    const snow = cl((wint - 0.25) * 1.9, 0, 1) * cold;
    const leafy = mix(1, cl((Math.cos(TAU * (Ns - 200) / 365.25) + 0.30) * 1.35, 0, 1), cold);
    const autumn = Math.exp(-(((Ns - 285 + 365) % 365 - 0) ** 2) / (2 * 28 * 28)) * cold * leafy;
    const blossom = Math.exp(-((Ns - 122) ** 2) / (2 * 14 * 14)) * cold;
    let name;
    const s = ((Ns % 365.25) + 365.25) % 365.25;
    if (s < 59 || s >= 335) name = 'Зима'; else if (s < 151) name = 'Весна'; else if (s < 243) name = 'Лето'; else name = 'Осень';
    return { snow, leafy, autumn, blossom, name, cold };
  }

  // ─── небо ───
  skyColor(c, r, S, t) {
    const sa = this.sinAlt[r], ca = this.cosAlt[r], a = this.altOf[r];
    const cosd = sa * S.sinE + ca * S.cosE * (this.cAz[c] * S.cosA + this.sAz[c] * S.sinA);
    const d = Math.acos(cl(cosd, -1, 1)) / DEG;
    const dAz = S.dAzCol[c];
    const e = S.eDeg;
    const fDay = sstep(-7, 9, e);
    const tw = sstep(-15, -1.5, e) * (1 - sstep(1, 12, e));            // сумерки и «золотой час»
    // зенит и горизонт
    let Z = mix3([0.012, 0.020, 0.075], [0.09, 0.30, 0.74], fDay);
    Z = mix3(Z, [0.16, 0.12, 0.36], tw * 0.55 * (1 - fDay * 0.6));
    let Hc = mix3([0.045, 0.065, 0.15], [0.60, 0.77, 0.95], fDay);
    const glowAz = Math.exp(-((dAz / 55) ** 2));
    const warm = tw * mix(0.35, 1, glowAz) * (1 - 0.5 * fDay) + 0.18 * Math.exp(-(((e - 10) / 8) ** 2)) * glowAz;
    Hc = mix3(Hc, [1.0, 0.44, 0.14], cl(warm * 1.15, 0, 0.97));
    Hc = mix3(Hc, [1.0, 0.62, 0.50], cl(tw * 0.25 * (1 - glowAz), 0, 0.3));
    const k = Math.pow(cl(a / 90, 0, 1), 0.42);
    let col = mix3(Hc, Z, k);
    // ореол вокруг Солнца
    const vis = sstep(-9, -0.5, e);
    const halo = Math.exp(-((d / 20) ** 2)) * 0.20 * vis + Math.exp(-((d / 4.5) ** 2)) * 0.70 * vis;
    const sc = mix3([1.0, 0.45, 0.12], [1.0, 0.95, 0.8], sstep(0, 28, e));
    col = [col[0] + sc[0] * halo, col[1] + sc[1] * halo, col[2] + sc[2] * halo];
    // Млечный Путь ночью
    const night = 1 - fDay;
    if (night > 0.05) {
      const band = S.milk(c, r);
      col = [col[0] + 0.05 * band * night, col[1] + 0.06 * band * night, col[2] + 0.11 * band * night];
    }
    // облака
    const cov = S.cloudCov;
    if (cov > 0.02) {
      // облака лежат на плоскости: перспективная проекция направления
      const kp = 1 / (sa + 0.14);
      const nx = ca * this.sAz[c] * kp * 1.5 + t * 0.02 * (0.6 + S.wind), ny = ca * this.cAz[c] * kp * 1.5;
      const n = fbm(nx, ny);
      let al = sstep(1 - cov - 0.08, 1 - cov + 0.25, n) * sstep(0.3, 6, a) * 0.9;
      if (al > 0.01) {
        const under = fbm(nx + 0.35, ny + 0.2);
        const shade = cl(0.62 + (n - under) * 1.8, 0.4, 1.1);
        let cc = mix3([0.06, 0.07, 0.14], [0.97, 0.97, 1.0], fDay);
        cc = mul3(cc, [shade, shade, shade * 1.02]);
        const lit = (tw * (0.5 + 0.5 * glowAz) + 0.25 * Math.exp(-((d / 30) ** 2)) * vis) * (1 - 0.4 * fDay);
        cc = mix3(cc, [1.0, 0.52, 0.30], cl(lit * 0.85, 0, 0.85));
        cc = mix3(cc, mix3([0.40, 0.42, 0.50], [0.55, 0.57, 0.62], fDay), S.overcast * 0.55);
        col = mix3(col, cc, al);
      }
    }
    return col;
  }

  // ─── кадр ───
  render(day, hour, t, dt) {
    const { W, H, hr, P } = this;
    this.ch.fill(' '); this.fg.fill(-1);
    const n = day + 1 + hour / 24;
    const info = dayInfo(this.lat, day + 1.5);
    const sq = sunEq(n);
    const Hs = (hour - 12) * 15 * DEG + sq.eotDeg * DEG;
    const sun = altAz(this.lat, sq.dec, Hs);
    const eDeg = sun.alt / DEG, aDeg = sun.az / DEG;
    // Луна
    const elong = (((day + 1 - 18.8) % 29.530588) + 29.530588) % 29.530588 / 29.530588 * 360 + (hour / 24) * 12.2;
    const lamM = sq.lam + elong * DEG;
    const decM = Math.asin(Math.sin(23.44 * DEG) * Math.sin(lamM));
    const moon = altAz(this.lat, decM, Hs - elong * DEG);
    const ssn = this.seasons(day);

    const S = {
      eDeg, sinE: Math.sin(sun.alt), cosE: Math.cos(sun.alt), cosA: Math.cos(sun.az), sinA: Math.sin(sun.az),
      cloudCov: cl(0.30 + 0.22 * ssn.snow + 0.10 * ssn.autumn + 0.08 * Math.sin(t * 0.05), 0, 0.8),
      overcast: ssn.snow * 0.4 + ssn.autumn * 0.3,
      wind: 0.5 + 0.5 * Math.sin(t * 0.13),
      dAzCol: new Float64Array(W),
      milk: null,
    };
    for (let c = 0; c < W; c++) S.dAzCol[c] = Math.acos(cl(this.cAz[c] * S.cosA + this.sAz[c] * S.sinA, -1, 1)) / DEG;
    S.milk = (c, r) => {
      const x = this.azOf[c] / 360 * 6.0, y = this.altOf[r] / 90;
      const bd = (y - 0.5 - 0.35 * Math.sin(x * TAU / 6 * 1.0 + 1.0));
      return Math.exp(-bd * bd * 14) * (0.4 + 0.6 * vn2(x * 6, y * 14));
    };
    const fDay = sstep(-7, 9, eDeg);
    const Lsun = sstep(-4, 12, eDeg);
    const sunCol = mix3([1.0, 0.42, 0.10], [1.0, 0.97, 0.86], sstep(0, 26, eDeg));
    const moonUp = moon.alt > 0 ? sstep(0, 6, moon.alt / DEG) : 0;
    const moonLight = 0.10 * moonUp * (0.5 - 0.5 * Math.cos(elong * DEG)) * (1 - Lsun);
    const lightCol = mix3([1.0, 0.62, 0.38], [1.0, 0.97, 0.90], sstep(0, 18, eDeg));   // цвет света на земле
    const LM = [
      mix(0.06 + moonLight, lightCol[0] * 1.05, Lsun), mix(0.085 + moonLight, lightCol[1] * 1.02, Lsun), mix(0.17 + moonLight * 1.3, lightCol[2] * 1.0, Lsun)];
    this.LM = LM; this.Lsun = Lsun;

    // небо
    const horizonCols = new Array(W);
    for (let r = 0; r < hr; r++) {
      for (let c = 0; c < W; c++) {
        const col = this.skyColor(c, r, S, t);
        this.bg[r * W + c] = pack(col);
        if (r === hr - 1) horizonCols[c] = col;
      }
    }
    // звёзды
    const nightF = 1 - fDay;
    if (nightF > 0.08) {
      for (const [c, r, h] of this.stars) {
        const i = r * W + c;
        const b = nightF * (0.35 + 0.65 * h) * (0.75 + 0.25 * Math.sin(t * 2.2 + h * 50)) * (1 - 0.8 * Math.min(1, this.altOf[r] < 6 ? (6 - this.altOf[r]) / 6 : 0));
        if (b < 0.12) continue;
        const bgc = unpack(this.bg[i]);
        if (bgc[0] + bgc[1] + bgc[2] > 0.75) continue;
        this.ch[i] = b > 0.65 ? '+' : (b > 0.4 ? '·' : '.');
        this.fg[i] = pack([0.7 * b + 0.2, 0.8 * b + 0.2, 1.0 * b + 0.15]);
      }
    }
    // справочные дуги
    for (const arc of this.arcs) {
      for (const i of arc.cells) {
        if (this.ch[i] !== ' ') continue;
        this.ch[i] = '·';
        const b = unpack(this.bg[i]);
        this.fg[i] = pack([b[0] * 0.7 + 0.14, b[1] * 0.7 + 0.17, b[2] * 0.7 + 0.24]);
      }
    }
    // следы Солнца
    const decay = Math.exp(-dt / 18);
    for (let i = 0; i < this.heat.length; i++) this.heat[i] *= decay;
    const sx = this.colOfAz(aDeg), sy = this.rowOfAlt(eDeg) - 0.5;
    if (eDeg > -0.5) {
      const prev = this.prevSun;
      if (prev && Math.abs(prev[0] - sx) < W * 0.4) {
        const steps = Math.ceil(Math.max(Math.abs(sx - prev[0]), Math.abs(sy - prev[1])) * 1.5) + 1;
        for (let s = 0; s <= steps; s++) {
          const u = s / steps, cx = Math.floor(mix(prev[0], sx, u)), cy = Math.floor(mix(prev[1], sy, u));
          if (cx >= 0 && cx < W && cy >= 0 && cy < hr) this.heat[cy * W + cx] = 1;
        }
      }
      this.prevSun = [sx, sy];
    } else this.prevSun = null;
    for (let r = 0; r < hr; r++) for (let c = 0; c < W; c++) {
      const h = this.heat[r * W + c];
      if (h < 0.07) continue;
      const i = r * W + c;
      const b = unpack(this.bg[i]);
      const tc = mix3([1.0, 0.55, 0.18], [1.0, 0.92, 0.55], h);
      this.ch[i] = h > 0.6 ? '•' : '·';
      this.fg[i] = pack([mix(b[0], tc[0], 0.35 + 0.65 * h), mix(b[1], tc[1], 0.35 + 0.65 * h), mix(b[2], tc[2], 0.35 + 0.65 * h)]);
    }
    // подписи дуг
    for (const arc of this.arcs) {
      if (arc.top < 1) continue;
      const row = Math.floor(this.rowOfAlt(arc.top)) + 1;
      const col = arc.topCol - Math.floor(arc.label.length / 2);
      if (row >= 0) for (let i = 0; i < arc.label.length; i++) {
        const idx = row * W + col + i;
        if (col + i < 0 || col + i >= W) continue;
        const b = unpack(this.bg[idx]);
        this.set(col + i, row, arc.label[i], [b[0] * 0.5 + 0.42, b[1] * 0.5 + 0.46, b[2] * 0.5 + 0.52], null);
      }
    }
    // Луна
    if (moonUp > 0) this.drawMoon(moon, elong, fDay);
    // Солнце
    if (eDeg > -2) this.drawSun(sx, sy, eDeg, sunCol);
    // птицы
    if (fDay > 0.6 && ssn.cold >= 0 && (Math.cos(TAU * ((this.latDeg >= 0 ? day : day + 182) - 200) / 365) > -0.2)) this.drawBirds(t, fDay);

    this.drawLandscape(S, ssn, horizonCols, t);
    this.drawParticles(ssn, t, dt, fDay, Lsun);
    this.drawPanel(day, hour, info, sun, ssn, t);
    this.prevT = t;
  }

  drawSun(sx, sy, e, col) {
    const rx = 2.7 + 1.0 * (1 - sstep(0, 25, e)), ry = rx * 0.5;
    const c0 = Math.floor(sx - rx - 2), c1 = Math.ceil(sx + rx + 2), r0 = Math.floor(sy - ry - 2), r1 = Math.ceil(sy + ry + 2);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      if (r < 0 || r >= this.hr || c < 0 || c >= this.W) continue;
      const dx = (c + 0.5 - sx) / rx, dy = (r + 0.5 - sy) / ry;
      const q = dx * dx + dy * dy;
      const i = r * this.W + c;
      if (q < 0.78) { this.ch[i] = '█'; this.fg[i] = pack(col); this.bg[i] = pack(col); }
      else if (q < 1.25) { this.ch[i] = '▓'; this.fg[i] = pack(col); }
      else if (q < 2.2) {
        const b = unpack(this.bg[i]);
        const g = 0.5 * (1 - (q - 1.25) / 0.95);
        this.bg[i] = pack([b[0] + col[0] * g, b[1] + col[1] * g, b[2] + col[2] * g]);
      }
    }
  }

  drawMoon(moon, elong, fDay) {
    const mx = this.colOfAz(moon.az / DEG), my = this.rowOfAlt(moon.alt / DEG) - 0.5;
    const rx = 2.3, ry = 1.15;
    const k = Math.cos(elong * DEG), waxing = elong < 180;
    const vis = 1 - 0.7 * fDay;
    for (let r = Math.floor(my - ry - 1); r <= Math.ceil(my + ry + 1); r++) for (let c = Math.floor(mx - rx - 1); c <= Math.ceil(mx + rx + 1); c++) {
      if (r < 0 || r >= this.hr || c < 0 || c >= this.W) continue;
      const u = (c + 0.5 - mx) / rx, v = (r + 0.5 - my) / ry;
      if (u * u + v * v > 1) continue;
      const half = Math.sqrt(Math.max(0, 1 - v * v));
      const ut = k * half;
      const lit = waxing ? u > ut : u < -ut;
      const i = r * this.W + c;
      if (lit) { this.ch[i] = '█'; this.fg[i] = pack([0.93 * vis + 0.1, 0.92 * vis + 0.1, 0.82 * vis + 0.1]); this.bg[i] = this.fg[i]; }
      else { const b = unpack(this.bg[i]); this.ch[i] = '░'; this.fg[i] = pack([b[0] + 0.06, b[1] + 0.07, b[2] + 0.11]); }
    }
  }

  drawBirds(t, fDay) {
    for (const b of this.birds) {
      const x = ((t * b.sp * 2.2 + b.ph * this.W) % (this.W + 10)) - 5;
      const y = this.hr * (0.15 + 0.55 * b.y) + 1.5 * Math.sin(t * 0.8 + b.ph * 6);
      const flap = Math.floor(t * 5 + b.ph * 7) % 2;
      const bgc = unpack(this.bg[Math.floor(cl(y, 0, this.hr - 1)) * this.W + Math.floor(cl(x, 0, this.W - 1))]);
      const col = [bgc[0] * 0.25, bgc[1] * 0.25, bgc[2] * 0.3];
      this.set(Math.floor(x), Math.floor(y), flap ? 'v' : '^', col, null);
      this.set(Math.floor(x) + 1, Math.floor(y), flap ? 'v' : '^', col, null);
    }
  }

  // ─── ландшафт ───
  hill(az) {
    const a = az * DEG;
    return 0.55 + 0.45 * Math.sin(a * 2 + 1) + 0.30 * Math.sin(a * 5 + 2) + 0.18 * Math.sin(a * 9 + 0.5) + 0.12 * Math.sin(a * 17);
  }

  drawLandscape(S, ssn, horizonCols, t) {
    const { W, hr, P } = this;
    const LM = this.LM, Lsun = this.Lsun;
    const hillH = hr * 0.12;
    const snow = ssn.snow;
    // цвета сезонов
    const grassSummer = [0.18, 0.46, 0.14], grassSpring = [0.36, 0.64, 0.20], grassAutumn = [0.55, 0.40, 0.14];
    let grass = mix3(grassSummer, grassSpring, cl(ssn.blossom * 1.2 + 0.0, 0, 1));
    grass = mix3(grass, grassAutumn, cl(ssn.autumn * 1.1, 0, 1));
    grass = mix3(grass, [0.80, 0.86, 0.96], snow * 0.92);
    const hillBase = mix3(mix3([0.05, 0.17, 0.12], [0.28, 0.24, 0.10], ssn.autumn), [0.72, 0.78, 0.90], snow * 0.9);
    // холмы
    for (let c = 0; c < W; c++) {
      const h = this.hill(this.azOf[c]) * hillH;
      const top = Math.floor(hr - h);
      const haze = horizonCols[c] || [0.3, 0.3, 0.4];
      for (let r = top; r < hr; r++) {
        if (r < 0) continue;
        const depth = (r - top) / Math.max(1, hr - top);
        let col = mul3(hillBase, LM);
        col = mix3(col, haze, 0.30 - 0.14 * depth);
        this.set(c, r, ' ', null, col);
      }
    }
    // земля
    for (let r = hr; r < this.P; r++) {
      const d = (r - hr) / (this.P - hr);
      for (let c = 0; c < W; c++) {
        const n = fbm(c * 0.16, r * 0.5 + 3);
        let base = mix3(grass, mul3(grass, [0.7, 0.72, 0.66]), n);
        if (snow > 0.3 && n > 0.62) base = mix3(base, [0.62, 0.70, 0.86], 0.3);
        let col = mul3(base, LM);
        const haze = horizonCols[c] || [0.3, 0.3, 0.4];
        col = mix3(col, haze, 0.30 * (1 - d));
        this.set(c, r, ' ', null, col);
        const hc = hash(c, r, 33);
        if (hc < 0.16) {
          let k, fgc;
          if (snow > 0.5) { k = hc < 0.04 ? '*' : '·'; fgc = mix3(col, [1, 1, 1], 0.45); }
          else {
            k = hc < 0.06 ? '"' : (hc < 0.11 ? ',' : '\'');
            fgc = mix3(col, [1, 1, 0.7], 0.15 + 0.15 * Lsun);
            if (ssn.blossom > 0.2 && hc < 0.02) { k = '*'; fgc = mul3([1.0, 0.7, 0.8], LM); }
          }
          this.set(c, r, k, fgc, null);
        }
      }
    }
    // деревья и дом
    const trees = [[18, 1], [44, 3], [70, 0], [112, 2], [136, 1], [250, 2], [286, 0], [312, 3], [340, 1]];
    for (const [az, ty] of trees) this.drawTree(this.colOfAz(az), ty, ssn, t);
    this.drawHouse(this.colOfAz(214), ssn, t, Lsun);
    // подписи сторон света на горизонте
    const labs = this.latDeg >= 0 ? [[0, 'С'], [45, 'СВ'], [90, 'В'], [135, 'ЮВ'], [180, 'Ю'], [225, 'ЮЗ'], [270, 'З'], [315, 'СЗ']]
      : [[0, 'С'], [45, 'СВ'], [90, 'В'], [135, 'ЮВ'], [180, 'Ю'], [225, 'ЮЗ'], [270, 'З'], [315, 'СЗ']];
    for (const [az, s] of labs) {
      const c = Math.floor(this.colOfAz(az)) - Math.floor(s.length / 2);
      this.text(c, this.P - 1, s, [0.95, 0.9, 0.75], null);
    }
  }

  drawTree(cx, kind, ssn, t) {
    const { hr } = this;
    const LM = this.LM;
    const base = hr + 1 + (kind % 3);
    const hgt = Math.round(this.H * (0.10 + 0.045 * (kind % 3)));
    const x0 = Math.round(cx);
    const trunkCol = mul3([0.28, 0.18, 0.10], LM);
    const sway = Math.sin(t * 0.8 + cx) * 0.4 * (this.Lsun + 0.2);
    if (kind === 3) {                                         // ель: всегда зелёная, зимой в снегу
      const green = mix3([0.05, 0.28, 0.14], [0.82, 0.90, 0.98], ssn.snow * 0.55);
      for (let i = 0; i < hgt; i++) {
        const w = Math.floor(i * 0.9) + 1, r = base - hgt + i;
        for (let dx = -w; dx <= w; dx++) {
          const edge = Math.abs(dx) === w;
          const sn = ssn.snow > 0.4 && hash(dx, r, 8) < 0.5 * ssn.snow;
          const col = mul3(sn ? [0.9, 0.95, 1] : green, LM);
          const k = edge ? (dx < 0 ? '/' : '\\') : (hash(dx, r, 9) < 0.5 ? '▓' : '▒');
          this.set(x0 + dx, r, k, col, null);
        }
      }
      this.set(x0, base, '█', trunkCol, null);
      return;
    }
    // лиственное дерево
    const crownR = hgt * 0.50, ccy = base - hgt * 0.72;
    for (let r = base - 2; r >= base - Math.floor(hgt * 0.5); r--) this.set(x0, r, '█', trunkCol, null);
    this.set(x0, base - 1, '█', trunkCol, null);
    const leaf = ssn.leafy;
    if (leaf < 0.25) {                                         // голые ветви
      for (let i = -3; i <= 3; i++) {
        for (let j = 0; j < 4; j++) {
          const rr = base - Math.floor(hgt * 0.5) - j;
          const side = i < 0 ? -1 : 1;
          if (i === 0) continue;
          const x = x0 + i + Math.round(sway), y = rr - Math.abs(i) + 1;
          if (j === 0 && Math.abs(i) <= 3) this.set(x, y, i < 0 ? '\\' : '/', trunkCol, null);
        }
      }
      for (let k = -2; k <= 2; k++) this.set(x0 + k * 2 + Math.round(sway), base - Math.floor(hgt * 0.5) - 3 - (Math.abs(k) === 2 ? 0 : 1), '|', trunkCol, null);
      if (ssn.snow > 0.3) for (let k = -3; k <= 3; k++) this.set(x0 + k, base - Math.floor(hgt * 0.5) - 3 - Math.abs(k) / 2 | 0, '·', mul3([0.95, 0.97, 1], LM), null);
      return;
    }
    const green = mix3([0.10, 0.46, 0.12], [0.34, 0.66, 0.18], ssn.blossom);
    const autumnCols = [[0.85, 0.22, 0.08], [0.95, 0.60, 0.10], [0.80, 0.45, 0.10]];
    for (let r = Math.floor(ccy - crownR * 1.2); r <= Math.ceil(ccy + crownR * 1.2); r++) {
      for (let c = Math.floor(x0 - crownR * 2.1); c <= Math.ceil(x0 + crownR * 2.1); c++) {
        const dx = (c - x0) / (crownR * 2.0), dy = (r - ccy) / (crownR * 1.05);
        const q = dx * dx + dy * dy + 0.25 * (fbm(c * 0.35, r * 0.8) - 0.5);
        if (q > 1) continue;
        const h = hash(c, r, 12);
        if (h > leaf + 0.15) continue;
        let col = green;
        const au = ssn.autumn;
        if (au > 0.05 && h < au * 1.1) col = autumnCols[Math.floor(hash(c, r, 13) * 3)];
        if (ssn.blossom > 0.25 && hash(c, r, 14) < ssn.blossom * 0.6) col = [1.0, 0.72, 0.82];
        const shade = 0.65 + 0.55 * (1 - (dy + 1) / 2) + 0.12 * (hash(c, r, 15) - 0.5);
        col = mul3(mul3(col, [shade, shade, shade]), LM);
        const kk = h < 0.3 ? '█' : (h < 0.55 ? '▓' : (h < 0.8 ? '▒' : '%'));
        this.set(c + Math.round(sway * (1 - dy) * 0.5), r, kk, col, null);
      }
    }
  }

  drawHouse(cx, ssn, t, Lsun) {
    const { hr } = this;
    const LM = this.LM;
    const w = 12, h = 3, x0 = Math.round(cx) - w / 2, base = hr + 3;
    const wall = mul3(mix3([0.55, 0.32, 0.18], [0.75, 0.80, 0.90], ssn.snow * 0.2), LM);
    const roof = mul3(mix3([0.45, 0.14, 0.10], [0.90, 0.94, 1.0], ssn.snow * 0.95), LM);
    for (let r = base - h; r < base; r++) for (let c = 0; c < w; c++) this.set(x0 + c, r, (c + r) % 5 === 0 ? '▒' : '█', wall, null);
    for (let i = 0; i < 3; i++) for (let c = -i; c < w + i; c++) {
      if (c < -1 || c > w) { }
      this.set(x0 + c, base - h - 1 - (2 - i) + (i === 0 ? 0 : 0) , '▄', roof, null);
    }
    for (let c = -2; c <= w + 1; c++) this.set(x0 + c, base - h - 1, '▄', roof, null);
    for (let c = -1; c <= w; c++) this.set(x0 + c, base - h - 2, '▄', roof, null);
    for (let c = 1; c <= w - 2; c++) this.set(x0 + c, base - h - 3, '▄', roof, null);
    const night = 1 - sstep(-2, 10, this.curE);
    const win = mix3(mul3([0.5, 0.6, 0.75], LM), [1.0, 0.82, 0.35], night);
    this.set(x0 + 2, base - 2, '▀', win, null); this.set(x0 + 3, base - 2, '▀', win, null);
    this.set(x0 + 8, base - 2, '▀', win, null); this.set(x0 + 9, base - 2, '▀', win, null);
    this.set(x0 + 5, base - 1, '▌', mul3([0.2, 0.12, 0.07], LM), null); this.set(x0 + 6, base - 1, '▐', mul3([0.2, 0.12, 0.07], LM), null);
    // дымок из трубы
    const chim = x0 + w - 3;
    this.set(chim, base - h - 4, '█', mul3([0.35, 0.30, 0.30], LM), null);
    const smokeAmt = 0.4 + 0.6 * ssn.snow + 0.5 * night;
    for (let i = 0; i < 6; i++) {
      const ph = (t * 0.8 + i * 0.37) % 2.2;
      const yy = base - h - 5 - ph * 1.6, xx = chim + 1 + ph * 1.5 + Math.sin(t + i) * 0.7;
      if (hash(i, Math.floor(t * 2), 4) > smokeAmt) continue;
      const a = 0.7 * (1 - ph / 2.2);
      this.set(Math.floor(xx), Math.floor(yy), ph < 0.8 ? ':' : (ph < 1.5 ? '~' : '.'), mul3([0.7 * a + 0.1, 0.7 * a + 0.1, 0.75 * a + 0.12], [1, 1, 1]), null);
    }
  }

  // ─── частицы: снег, листья, лепестки, светлячки ───
  drawParticles(ssn, t, dt, fDay, Lsun) {
    const { W, P } = this;
    const snowAmt = cl((ssn.snow - 0.35) * 1.8, 0, 1), leafAmt = cl(ssn.autumn * 1.4, 0, 1), petAmt = cl(ssn.blossom * 1.3, 0, 1);
    const night = 1 - fDay;
    const flyAmt = ssn.cold > 0.05 ? cl((0.5 - ssn.snow - ssn.autumn) * night * 1.2, 0, 1) : night * 0.8;
    const wind = Math.sin(t * 0.3) * 0.6;
    for (let i = 0; i < this.NP; i++) {
      const p = this.parts[i];
      const frac = i / this.NP;
      let kind = null;
      if (frac < snowAmt * 0.9) kind = 'snow';
      else if (frac < leafAmt * 0.3) kind = 'leaf';
      else if (frac < petAmt * 0.35) kind = 'petal';
      else if (frac < flyAmt * 0.18) kind = 'fly';
      if (!kind) continue;
      if (kind === 'fly') {
        const x = (p.x + Math.sin(t * 0.5 + p.p * 20) * 6 + W) % W, y = this.hr + 1 + (P - this.hr - 1) * (0.2 + 0.8 * ((Math.sin(t * 0.7 + p.p * 9) + 1) / 2));
        const b = 0.5 + 0.5 * Math.sin(t * 3 + p.p * 30);
        if (b > 0.35) this.set(Math.floor(x), Math.floor(y), b > 0.8 ? '*' : '·', [1.0 * b, 0.95 * b, 0.35 * b], null);
        continue;
      }
      const speed = kind === 'snow' ? 2.6 + 2 * p.v : 1.6 + 1.2 * p.v;
      const y = (p.y + t * speed) % P;
      const x = (p.x + t * wind * 2 + Math.sin(t * 1.3 + p.p * 30) * (kind === 'snow' ? 1.2 : 2.2) + W * 4) % W;
      if (kind === 'snow') this.set(Math.floor(x), Math.floor(y), p.v > 0.6 ? '*' : '·', mul3([0.95, 0.97, 1.0], [0.55 + 0.45 * Lsun, 0.6 + 0.4 * Lsun, 0.8 + 0.2 * Lsun]), null);
      else if (kind === 'leaf') this.set(Math.floor(x), Math.floor(y), (Math.floor(t * 3 + i) % 2) ? '`' : ',', mul3(p.v > 0.5 ? [0.95, 0.5, 0.1] : [0.85, 0.2, 0.08], this.LM), null);
      else this.set(Math.floor(x), Math.floor(y), (Math.floor(t * 2 + i) % 2) ? '~' : '\'', mul3([1.0, 0.72, 0.82], [0.6 + 0.4 * Lsun, 0.6 + 0.4 * Lsun, 0.6 + 0.4 * Lsun]), null);
    }
  }

  // ─── нижняя панель ───
  drawPanel(day, hour, info, sun, ssn, t) {
    const { W, H, P } = this;
    const bg = [0.025, 0.028, 0.05];
    for (let r = P; r < H; r++) for (let c = 0; c < W; c++) this.set(c, r, ' ', null, bg);
    const dim = [0.45, 0.5, 0.62], bright = [0.95, 0.95, 0.9], gold = [1.0, 0.82, 0.35];
    // заголовок
    const title = ' ПУТЬ СОЛНЦА ЗА ГОД · ' + (this.place ? this.place + ' · ' : '') + Math.abs(this.latDeg).toFixed(1) + '° ' + (this.latDeg >= 0 ? 'с.ш.' : 'ю.ш.') + ' ';
    this.text(2, 0, title, [0.85, 0.85, 0.75], [0.0, 0.0, 0.0]);
    for (let c = 0; c < W; c++) this.set(c, P, '─', [0.18, 0.2, 0.3], bg);
    const eDeg = sun.alt / DEG;
    const L = 40;                                          // ширина левой колонки
    const lines = [
      [dateStr(day) + ' · ' + ssn.name + '   ' + hm(hour), bright],
      ['Высота Солнца  ' + (eDeg >= 0 ? '+' : '') + eDeg.toFixed(1) + '°', eDeg > 0 ? gold : dim],
      ['Азимут         ' + Math.round(sun.az / DEG) + '°', dim],
      info.kind === 1 ? ['Полярный день: Солнце не заходит', gold] : info.kind === -1 ? ['Полярная ночь: Солнце не восходит', dim]
        : ['Восход ' + hm(info.rise) + '   Закат ' + hm(info.set), dim],
      ['День  ' + Math.floor(info.len) + ' ч ' + String(Math.round((info.len % 1) * 60)).padStart(2, '0') + ' мин', bright],
      ['Склонение Солнца  ' + (info.dec / DEG >= 0 ? '+' : '') + (info.dec / DEG).toFixed(1) + '°', dim],
    ];
    lines.forEach(([s, col], i) => this.text(2, P + 1 + i, s, col, bg));
    const hint = this.paused ? 'ПАУЗА · ' : '';
    const modeS = this.mode === 'year' ? 'год' : 'сутки';
    this.text(2, H - 1, (hint + 'Пробел/клик пауза · ↑↓/колесо скорость · ←→/перетаскивание дата · M режим (' + modeS + ') · L место · 1-4 даты').slice(0, W - 4), [0.38, 0.42, 0.55], bg);
    // график длины дня
    const x0 = L + 2, wc = W - x0 - 2, rows = 5, top = P + 1;
    if (wc > 20) {
      if (!this.dayLenCols || this.dayLenCols.length !== wc) {
        this.dayLenCols = [];
        for (let i = 0; i < wc; i++) this.dayLenCols.push(dayInfo(this.lat, (i + 0.5) / wc * 365 + 0.5).len);
      }
      const max = 24;
      const cur = Math.floor(((day % 365) / 365) * wc);
      this.text(x0, P, ' длина дня за год, 0–24 ч ', [0.6, 0.62, 0.7], bg);
      const sol = ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'];
      for (let i = 0; i < wc; i++) {
        const v = this.dayLenCols[i] / max * rows * 8;
        const dN = (i + 0.5) / wc * 365;
        const col = seasonColor(dN, this.latDeg);
        for (let r = 0; r < rows; r++) {
          const fromBottom = rows - 1 - r;
          const fill = cl(v - fromBottom * 8, 0, 8);
          const isCur = i === cur;
          const cc = isCur ? [1, 1, 1] : mul3(col, [0.82, 0.82, 0.82]);
          if (fill >= 8) this.set(x0 + i, top + r, '█', cc, bg);
          else if (fill > 0.5) this.set(x0 + i, top + r, sol[Math.min(7, Math.floor(fill) - 1 + (fill % 1 > 0.5 ? 1 : 0))] || '▁', cc, bg);
          else if (isCur) this.set(x0 + i, top + r, '│', [0.9, 0.9, 0.9], bg);
        }
      }
      this.set(x0 + cur, top - 0, '▼', [1, 0.9, 0.4], bg);
      // месяцы
      let acc = 0;
      for (let m = 0; m < 12; m++) {
        const c = x0 + Math.floor((acc + MLEN[m] / 2) / 365 * wc);
        this.set(c, top + rows, MLET[m], [0.55, 0.58, 0.68], bg);
        acc += MLEN[m];
      }
    }
  }

  // ─── управление ───
  update(dt) {
    this.t += dt;
    if (this.paused) return;
    if (this.mode === 'year') {
      this.day = (this.day + dt * 365 / this.yearSec * this.speedMul) % 365;
      this.hour = (this.hour + dt * 24 / this.daySec * this.speedMul) % 24;
    } else {
      this.hour = (this.hour + dt * 24 / 45 * this.speedMul) % 24;
    }
  }
  key(k) {
    if (k === ' ') this.paused = !this.paused;
    else if (k === 'UP') this.speedMul = Math.min(8, this.speedMul * 1.4);
    else if (k === 'DOWN') this.speedMul = Math.max(0.1, this.speedMul / 1.4);
    else if (k === 'LEFT') this.day = (this.day - 3 + 365) % 365;
    else if (k === 'RIGHT') this.day = (this.day + 3) % 365;
    else if (k === 'm' || k === 'M') this.mode = this.mode === 'year' ? 'day' : 'year';
    else if (k === 'y' || k === 'Y') this.mode = 'year';
    else if ('1234'.includes(k) && k.length === 1) { this.day = [79, 171, 265, 354][+k - 1]; this.mode = 'day'; this.hour = 3; this.prevSun = null; }
  }

  frame(dt) {
    this.curE = 0;
    // высоту нужно знать для дома — считаем заранее
    const n = this.day + 1 + this.hour / 24;
    const sq = sunEq(n);
    this.curE = altAz(this.lat, sq.dec, (this.hour - 12) * 15 * DEG + sq.eotDeg * DEG).alt / DEG;
    this.render(this.day, this.hour, this.t, dt);
  }

}

function clampSnowLat(lat) { return cl((Math.abs(lat) - 28) / 16, 0, 1); }
function seasonColor(N, lat) {
  const Ns = lat >= 0 ? N : N + 182.6;
  const cols = [[0.45, 0.65, 1.0], [0.45, 0.85, 0.45], [1.0, 0.78, 0.25], [0.95, 0.45, 0.2]];
  const s = (((Ns + 10) % 365.25) / 365.25) * 4;                        // зима → весна → лето → осень → зима
  const i = Math.floor(s) % 4, f = s - Math.floor(s);
  return mix3(cols[i], cols[(i + 1) % 4], sstep(0.2, 0.8, f));
}


  // ───────────────────────── браузерная часть ─────────────────────────
  const PLACES = [['Москва', 55.75], ['Тромсё', 69.65], ['Сидней', -33.9], ['Экватор', 0]];
  const FONT = 'ui-monospace, "Cascadia Mono", "Cascadia Code", Consolas, "DejaVu Sans Mono", Menlo, "Liberation Mono", monospace';

  function start(root) {
    // свой контейнер внутри root: лаунчер уже создал окно, мы ничего поверх не рисуем
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:relative;width:100%;height:100%;min-height:240px;overflow:hidden;background:#000;';
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:pointer;';
    wrap.appendChild(canvas);
    root.appendChild(wrap);
    const ctx = canvas.getContext('2d', { alpha: false });

    const places = PLACES.slice();
    const cfg = parseFloat((root.dataset && root.dataset.lat !== undefined) ? root.dataset.lat : window.SUN_YEAR_LAT);
    if (isFinite(cfg) && cfg >= -89 && cfg <= 89) places.unshift(['', cfg]);
    let placeIdx = 0;

    let scene = null, cw = 8, chh = 16, ox = 0, oy = 0, dpr = 1, cssW = 800;
    let stopped = false, raf = 0, last = 0, needLayout = true, lastWheel = 0, drag = null;
    const cssCache = new Map();
    const css = (c) => {
      let s = cssCache.get(c);
      if (!s) { if (cssCache.size > 30000) cssCache.clear(); s = 'rgb(' + ((c >> 16) & 255) + ',' + ((c >> 8) & 255) + ',' + (c & 255) + ')'; cssCache.set(c, s); }
      return s;
    };
    const blend = (f, b, a) => 'rgb(' + Math.round((((f >> 16) & 255) * a) + (((b >> 16) & 255) * (1 - a))) + ',' +
      Math.round((((f >> 8) & 255) * a) + (((b >> 8) & 255) * (1 - a))) + ',' + Math.round(((f & 255) * a) + ((b & 255) * (1 - a))) + ')';

    function makeScene(W, H) {
      const p = places[placeIdx];
      const s = new Scene(W, H, p[1], p[0]);
      if (scene) { s.day = scene.day; s.hour = scene.hour; s.mode = scene.mode; s.paused = scene.paused; s.speedMul = scene.speedMul; s.t = scene.t; s.yearSec = scene.yearSec; }
      return s;
    }

    // подгоняем сетку символов под размер окна (ячейка в 2 раза выше, чем шире — как в терминале)
    function layout() {
      needLayout = false;
      const rect = wrap.getBoundingClientRect();
      cssW = Math.max(160, Math.floor(rect.width) || 800);
      const cssH = Math.max(120, Math.floor(rect.height) || Math.floor(window.innerHeight * 0.8) || 500);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const wPx = Math.floor(cssW * dpr), hPx = Math.floor(cssH * dpr);
      canvas.width = wPx; canvas.height = hPx;
      let c = Math.floor(wPx / 140);                                   // целимся примерно в 140 колонок
      c = Math.min(c, Math.floor(wPx / 80), Math.floor(hPx / 52));     // но не меньше 80x26
      c = Math.max(c, Math.ceil(wPx / 200), Math.ceil(hPx / 140), 3);  // и не больше 200x70
      cw = c; chh = 2 * c;
      const W = Math.max(40, Math.floor(wPx / cw)), H = Math.max(18, Math.floor(hPx / chh));
      ox = Math.floor((wPx - W * cw) / 2); oy = Math.floor((hPx - H * chh) / 2);
      let fpx = cw / 0.6;
      ctx.font = fpx + 'px ' + FONT;
      const m = ctx.measureText('M').width;
      if (m > 0) fpx = fpx * cw / m;
      ctx.font = fpx + 'px ' + FONT;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      scene = makeScene(W, H);
    }

    function draw() {
      const { W, H, ch, fg, bg } = scene;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.translate(ox, oy);
      // фон: склеиваем соседние ячейки одного цвета
      for (let r = 0; r < H; r++) {
        let c = 0;
        while (c < W) {
          const col = bg[r * W + c];
          let e = c + 1;
          while (e < W && bg[r * W + e] === col) e++;
          ctx.fillStyle = css(col);
          ctx.fillRect(c * cw, r * chh, (e - c) * cw, chh);
          c = e;
        }
      }
      // символы; блочные рисуем прямоугольниками — без щелей между ячейками
      const hw = Math.floor(cw / 2), lw = Math.max(1, Math.round(dpr));
      for (let r = 0; r < H; r++) {
        for (let c = 0; c < W; c++) {
          const i = r * W + c, k = ch[i];
          if (k === ' ' || fg[i] < 0) continue;
          const x = c * cw, y = r * chh, f = fg[i];
          switch (k) {
            case '█': ctx.fillStyle = css(f); ctx.fillRect(x, y, cw, chh); break;
            case '▓': ctx.fillStyle = blend(f, bg[i], 0.75); ctx.fillRect(x, y, cw, chh); break;
            case '▒': ctx.fillStyle = blend(f, bg[i], 0.5); ctx.fillRect(x, y, cw, chh); break;
            case '░': ctx.fillStyle = blend(f, bg[i], 0.25); ctx.fillRect(x, y, cw, chh); break;
            case '▀': ctx.fillStyle = css(f); ctx.fillRect(x, y, cw, chh / 2); break;
            case '▄': ctx.fillStyle = css(f); ctx.fillRect(x, y + chh / 2, cw, chh / 2); break;
            case '▌': ctx.fillStyle = css(f); ctx.fillRect(x, y, hw, chh); break;
            case '▐': ctx.fillStyle = css(f); ctx.fillRect(x + hw, y, cw - hw, chh); break;
            case '▁': case '▂': case '▃': case '▅': case '▆': case '▇': {
              const h8 = k.charCodeAt(0) - 0x2580;
              const hh = Math.round(chh * h8 / 8);
              ctx.fillStyle = css(f); ctx.fillRect(x, y + chh - hh, cw, hh); break;
            }
            case '─': ctx.fillStyle = css(f); ctx.fillRect(x, y + Math.floor(chh / 2), cw, lw); break;
            case '│': ctx.fillStyle = css(f); ctx.fillRect(x + hw, y, lw, chh); break;
            default: ctx.fillStyle = css(f); ctx.fillText(k, x + cw / 2, y + chh / 2 + 1);
          }
        }
      }
    }

    // ─── управление ───
    function onKey(e) {
      if (stopped || !scene) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target, tag = t && t.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
      let k = null;
      switch (e.key) {
        case ' ': k = ' '; break;
        case 'ArrowUp': k = 'UP'; break;
        case 'ArrowDown': k = 'DOWN'; break;
        case 'ArrowLeft': k = 'LEFT'; break;
        case 'ArrowRight': k = 'RIGHT'; break;
        case 'm': case 'M': case 'ь': case 'Ь': k = 'm'; break;
        case 'y': case 'Y': case 'н': case 'Н': k = 'y'; break;
        case 'l': case 'L': case 'д': case 'Д': k = 'l'; break;
        case '1': case '2': case '3': case '4': k = e.key; break;
        default: return;
      }
      e.preventDefault();
      if (k === 'l') { placeIdx = (placeIdx + 1) % places.length; scene = makeScene(scene.W, scene.H); }
      else scene.key(k);
    }
    function onDown(e) {
      drag = { x: e.clientX, moved: false };
      if (canvas.setPointerCapture) { try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ } }
    }
    function onMove(e) {
      if (!drag || !scene) return;
      const dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) < 5) return;
      drag.moved = true; drag.x = e.clientX;
      scene.day = (((scene.day + dx / cssW * 240) % 365) + 365) % 365;
      scene.prevSun = null;
    }
    function onUp() {
      if (drag && !drag.moved && scene) scene.key(' ');
      drag = null;
    }
    function onCancel() { drag = null; }
    function onWheel(e) {
      e.preventDefault();
      const now = Date.now();
      if (now - lastWheel < 120 || !scene) return;
      lastWheel = now;
      scene.key(e.deltaY < 0 ? 'UP' : 'DOWN');
    }
    window.addEventListener('keydown', onKey);
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onCancel);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    // ─── размер окна ───
    const markLayout = () => { needLayout = true; };
    let ro = null;
    if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(markLayout); ro.observe(wrap); }
    else window.addEventListener('resize', markLayout);

    // ─── главный цикл ───
    function loop(ts) {
      if (stopped) return;
      raf = requestAnimationFrame(loop);
      if (needLayout) { layout(); last = ts; }
      if (!last) last = ts;
      const el = ts - last;
      if (el < 30) return;                                  // ~30 кадров в секунду
      const dt = Math.min(0.1, el / 1000);
      last = ts;
      scene.update(dt);
      scene.frame(dt);
      draw();
    }
    layout();
    raf = requestAnimationFrame(loop);

    // ─── очистка при закрытии окна ───
    return function cleanup() {
      if (stopped) return;
      stopped = true;
      cancelAnimationFrame(raf);
      if (ro) ro.disconnect(); else window.removeEventListener('resize', markLayout);
      window.removeEventListener('keydown', onKey);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onCancel);
      canvas.removeEventListener('wheel', onWheel);
      cssCache.clear();
      if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      scene = null; drag = null;
    };
  }

  if (typeof window.registerSiteAnimation === 'function') window.registerSiteAnimation('sun_year', start);
  else console.warn('sun_year: window.registerSiteAnimation не найден — анимация не зарегистрирована');
})();
