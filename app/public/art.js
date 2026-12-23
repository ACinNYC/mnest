// Everything drawn: sky, city, branch, pieces, bird. Ink lines over soft washes. Light comes from the upper left.
import { rng, BRANCH, CUP, coverage } from './physics.js';
const TAU = Math.PI * 2, lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => Math.round(lerp(v, B[i], clamp(t))).toString(16).padStart(2, '0')).join(''); };
export const INK = '#2c2733';
const RIBBON = ['#d6453d', '#2f7fb8', '#e9a72f', '#c9588f', '#3f8f6b', '#7a5bb0'], FOIL = ['#c9d2da', '#e2bd62', '#d08a6a', '#b9cbd8', '#cfd6cf', '#e6c98a'], FEATHER = ['#7d8ca3', '#a87b57', '#e8e4dc', '#5a5f73', '#c98a4a', '#8fa8b8'];

// Sun height over New York, in degrees.
export function sun(ts) {
  const d = ts / 864e5 - 10957.5, g = (357.529 + .98560028 * d) * TAU / 360, L = 280.459 + .98564736 * d, l = (L + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * TAU / 360, e = .40909;
  const dec = Math.asin(Math.sin(e) * Math.sin(l)), ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), ha = ((280.46062 + 360.98564737 * d - 74.006) * TAU / 360) - ra, lat = 40.7128 * TAU / 360;
  return { alt: Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(ha)) * 360 / TAU, ha: Math.atan2(Math.sin(ha), Math.cos(ha)), moon: ((ts / 864e5 - 10962.76) / 29.530588) % 1 };
}
const SKY = [[-16, '#141a38', '#2a3560'], [-8, '#24305e', '#7a5f8c'], [-3, '#4a5a94', '#e58f7c'], [2, '#7fa3cf', '#fbc18a'], [10, '#7db8dd', '#f6e3bd'], [30, '#62aede', '#d3ecef']];
export function light(ts, wx) {
  const s = sun(ts); let i = 0; while (i < SKY.length - 2 && s.alt > SKY[i + 1][0]) i++;
  const t = clamp((s.alt - SKY[i][0]) / (SKY[i + 1][0] - SKY[i][0])), day = clamp((s.alt + 9) / 14), grey = clamp((wx.cloud - 35) / 65) * .8 + (wx.rain > 0 ? .15 : 0);
  const g1 = mix('#1b2036', '#8fa0ae', day), g2 = mix('#333a55', '#ced6d6', day);
  return { ...s, day, grey, wet: wx.rain > 0, top: mix(mix(SKY[i][1], SKY[i + 1][1], t), g1, grey), low: mix(mix(SKY[i][2], SKY[i + 1][2], t), g2, grey * .85), dusk: clamp(1 - Math.abs(s.alt - 0) / 9) * (1 - grey) };
}
export const dark = L => L.day < .55;

// One ink stroke that swells and thins like a pen.
function ink(c, pts, w, r, col = INK) {
  c.strokeStyle = col; c.lineCap = 'round'; c.lineJoin = 'round';
  for (let i = 1; i < pts.length; i++) { c.lineWidth = w * (.65 + r() * .7); c.beginPath(); c.moveTo(...pts[i - 1]); c.lineTo(...pts[i]); c.stroke(); }
}
const poly = (c, p) => { c.beginPath(); p.forEach((q, i) => i ? c.lineTo(...q) : c.moveTo(...q)); c.closePath(); };
const smooth = (c, p) => { c.moveTo(...p[0]); for (let i = 1; i < p.length - 1; i++) c.quadraticCurveTo(...p[i], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2); c.lineTo(...p.at(-1)); };

export function drawSky(c, W, H, L, ts) {
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, L.top); g.addColorStop(.82, L.low); g.addColorStop(1, L.low); c.fillStyle = g; c.fillRect(0, 0, W, H);
  const r = rng(77), M = Math.max(W, H);
  // stars, sun, moon
  if (L.day < .4) { c.fillStyle = '#fff'; for (let i = 0; i < 170; i++) { c.globalAlpha = (1 - L.day / .4) * (1 - L.grey) * (.25 + r() * .7); c.beginPath(); c.arc(r() * W, r() * H * .75, .5 + r() * 1.3, 0, TAU); c.fill(); } c.globalAlpha = 1; }
  const night = L.alt < -4, prog = night ? ((L.ha / TAU + 1) % 1 - .25) / .5 : clamp(.5 + L.ha / 3.6), ox = W * lerp(.1, .9, clamp(prog)), oy = night ? H * (.13 + .5 * (2 * prog - 1) ** 2 * .5) : H * (.72 - clamp(L.alt / 62) * .66), R = Math.max(24, M * .032);
  c.globalAlpha = 1 - L.grey;
  if (!night) { const h = c.createRadialGradient(ox, oy, 0, ox, oy, R * 9); h.addColorStop(0, L.dusk > .3 ? '#ffe0a6cc' : '#fff6d2bb'); h.addColorStop(1, '#fff0c000'); c.fillStyle = h; c.fillRect(0, 0, W, H); c.fillStyle = L.dusk > .3 ? '#ffd08a' : '#fff7dc'; c.beginPath(); c.arc(ox, oy, R, 0, TAU); c.fill(); }
  else { const m = (L.moon + 1) % 1, k = Math.cos(m * TAU), wax = m < .5 ? 1 : -1; const h = c.createRadialGradient(ox, oy, 0, ox, oy, R * 6); h.addColorStop(0, '#cfd9ff44'); h.addColorStop(1, '#cfd9ff00'); c.fillStyle = h; c.fillRect(0, 0, W, H);
    c.fillStyle = '#f3efdc'; c.beginPath(); c.arc(ox, oy, R * .8, -TAU / 4, TAU / 4, wax < 0); c.ellipse(ox, oy, R * .8 * Math.abs(k), R * .8, 0, TAU / 4, -TAU / 4, (k > 0) === (wax > 0)); c.fill(); }
  c.globalAlpha = 1;
  // washes: big soft blooms of water and pigment
  for (let i = 0; i < 26; i++) { const x = r() * W, y = r() * H, q = M * (.07 + r() * .2), a = c.createRadialGradient(x, y, q * .1, x, y, q), k = r() < .5 ? '255,255,255' : '40,60,110'; a.addColorStop(0, `rgba(${k},0)`); a.addColorStop(.86, `rgba(${k},${.022 + r() * .03})`); a.addColorStop(1, `rgba(${k},0)`); c.fillStyle = a; c.fillRect(x - q, y - q, 2 * q, 2 * q); }
}
export function drawClouds(c, W, H, L, wx, t) {
  const n = Math.round(clamp(wx.cloud / 100) * 7), r = rng(12), col = mix(mix('#39425f', '#ffffff', L.day), L.low, .25), under = mix(mix('#252c47', '#a9b7c6', L.day), L.low, .2);
  for (let i = 0; i < n; i++) {
    const s = H * (.05 + r() * .06), sp = (.4 + r()) * (wx.wind + 2) * .35, y = H * (.07 + r() * .36), x = ((r() * (W + 12 * s) + t * sp) % (W + 12 * s)) - 6 * s, b = Array.from({ length: 6 }, (_, k) => [(k - 2.5) * s * .95, -r() * s * .7, s * (.65 + r() * .5) * (1 - Math.abs(k - 2.5) * .16)]);
    c.globalAlpha = .5 + L.grey * .2; for (const [f, d] of [[under, s * .22], [col, 0]]) { c.fillStyle = f; c.beginPath(); for (const [a, e, q] of b) { c.moveTo(x + a + q, y + e + d); c.arc(x + a, y + e + d, q, 0, TAU); } c.fill(); }
  } c.globalAlpha = 1;
}
export function drawCity(c, W, H, L, ts) {
  const hour = +new Date(ts).toLocaleString('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }), lit = dark(L) ? (hour > 0 && hour < 6 ? .1 : .38) : 0, u = Math.max(.62, Math.min(1.15, W / 1300));
  for (const [seed, base, tall, k] of [[5, .3, .2, .3], [9, .17, .16, .62]]) {
    const r = rng(seed), tone = mix(L.low, mix('#1a2040', '#6d86a6', L.day), k); let x = -30;
    while (x < W + 40) {
      const w = (38 + r() * 74) * u, h = H * (base * .55 + r() * tall), y = H - h; c.fillStyle = tone; c.fillRect(x, y, w + 1, h);
      const kind = r();
      if (kind < .3) { const q = 11 * u, X = x + w * (.25 + r() * .4); c.fillRect(X - q * .8, y - q * 1.1, 2, q * 1.2); c.fillRect(X + q * .7, y - q * 1.1, 2, q * 1.2); c.fillRect(X - q, y - q * 2.8, q * 2, q * 1.8); c.beginPath(); c.moveTo(X - q * 1.15, y - q * 2.75); c.lineTo(X, y - q * 3.7); c.lineTo(X + q * 1.15, y - q * 2.75); c.fill(); }
      else if (kind < .5) { c.fillRect(x + w * .2, y - 12 * u, w * .6, 13 * u); c.fillRect(x + w * .48, y - 40 * u, 2, 30 * u); }
      else if (kind < .65) c.fillRect(x + w * .1, y - 9 * u, w * .28, 10 * u);
      c.fillStyle = mix(tone, L.day > .5 ? '#ffffff' : '#000000', .1); c.fillRect(x + w * .72, y, w * .28 + 1, h);
      for (let yy = y + 9 * u; yy < H; yy += 15 * u) for (let xx = x + 7 * u; xx < x + w - 8 * u; xx += 12 * u) { const v = r(); if (v < lit) { c.fillStyle = v < lit * .8 ? '#ffd88a' : '#cfe3ff'; c.globalAlpha = .35 + k * .6; c.fillRect(xx, yy, 4.5 * u, 7 * u); c.globalAlpha = 1; } else if (L.day > .5 && v > .55) { c.fillStyle = mix(tone, '#2c3e60', .16); c.fillRect(xx, yy, 4.5 * u, 7 * u); } }
      x += w + (r() < .2 ? 10 * u : 0);
    }
  }
  const f = c.createLinearGradient(0, H * .6, 0, H); f.addColorStop(0, L.low + '00'); f.addColorStop(1, L.low + 'cc'); c.fillStyle = f; c.fillRect(0, H * .6, W, H * .4);
}

function limb(c, pts, w0, w1, seed, wash) {
  const r = rng(seed), P = []; for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < 9; k++) { const q = j => pts[clamp(j, 0, pts.length - 1)], t = k / 9, [a, b, d, e] = [q(i - 1), q(i), q(i + 1), q(i + 2)], f = n => .5 * (2 * b[n] + (d[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * d[n] - e[n]) * t * t + (3 * b[n] - a[n] - 3 * d[n] + e[n]) * t ** 3); P.push([f(0), f(1)]); } P.push(pts.at(-1));
  const up = [], dn = [], mid = [];
  P.forEach((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = lerp(w0, w1, i / (P.length - 1)) + (r() - .5) * 5, nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l, s = ny < 0 ? 1 : -1; up.push([p[0], p[1]]); dn.push([p[0] - nx * s * w, p[1] - ny * s * w]); mid.push([p[0] - nx * s * w * .55, p[1] - ny * s * w * .55]); });
  poly(c, [...up, ...dn.slice().reverse()]); c.fillStyle = wash; c.fill();
  poly(c, [...mid, ...dn.slice().reverse()]); c.fillStyle = '#2b1f3a55'; c.fill();
  c.globalAlpha = .5; c.strokeStyle = '#ffe9c9'; c.lineWidth = Math.max(1.5, w1 * .1); c.beginPath(); smooth(c, up.map((p, i) => [lerp(p[0], dn[i][0], .16), lerp(p[1], dn[i][1], .16)])); c.stroke(); c.globalAlpha = 1;
  for (let i = 2; i < P.length - 2; i++) if (r() < .75) { const f = .25 + r() * .6, g = [0, 1, 2].map(k => { const j = Math.min(P.length - 1, i + k); return [lerp(up[j][0], dn[j][0], f + r() * .06), lerp(up[j][1], dn[j][1], f + r() * .06)]; }); c.globalAlpha = .55; ink(c, g, 1.5, r); c.globalAlpha = 1; }
  ink(c, up, 2.6, r); ink(c, dn, 4, r); return up;
}
// month 0-11 decides buds, leaves and their colour.
function leaves(c, pts, seed, month, every) {
  const r = rng(seed), full = [0, 0, .25, .7, 1, 1, 1, 1, 1, .8, .25, 0][month], col = month === 9 || month === 10 ? ['#d9772b', '#c24a2c', '#e3ad3b'] : month < 4 ? ['#a9c25a', '#c3cf72'] : ['#5f9a4c', '#7fb257', '#4b8450'];
  for (let i = 2; i < pts.length; i += every) {
    const [x, y] = pts[i], a = -Math.PI / 2 + (r() - .5) * 1.7, stem = 14 + r() * 16, X = x + Math.cos(a) * stem, Y = y + Math.sin(a) * stem; ink(c, [[x, y], [lerp(x, X, .5) + r() * 3, lerp(y, Y, .5)], [X, Y]], 2.6, r);
    if (r() < full) { const s = 22 + r() * 20, C = col[Math.floor(r() * col.length)]; c.save(); c.translate(X, Y); c.rotate(a + (r() - .5)); c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(s * .3, -s * .5, s * .8, -s * .35, s * 1.25, 0); c.bezierCurveTo(s * .8, s * .35, s * .3, s * .5, 0, 0); c.fillStyle = C; c.fill(); c.save(); c.clip(); c.fillStyle = '#1f305033'; c.fillRect(0, 0, s * 1.3, s); c.restore(); c.strokeStyle = INK; c.lineWidth = 1.5; c.stroke(); c.beginPath(); c.moveTo(0, 0); c.lineTo(s, 0); c.stroke(); c.restore(); }
    else { c.fillStyle = '#a4574a'; c.beginPath(); c.ellipse(X, Y - 3, 3.6, 6.5, a + Math.PI / 2, 0, TAU); c.fill(); c.strokeStyle = INK; c.lineWidth = 1.3; c.stroke(); }
  }
}
export function drawBranch(c, month, snow) {
  const wood = '#8a6a5c', far = '#9a8078';
  leaves(c, limb(c, [[250, -40], [330, -190], [350, -330], [430, -520], [450, -760]], 20, 9, 31, far), 8, month, 5);
  leaves(c, limb(c, [[-405, -212], [-520, -150], [-700, -140], [-1100, -60]], 24, 9, 47, far), 18, month, 6);
  const L = BRANCH.slice(0, 5), R = BRANCH.slice(4), a = limb(c, [[-15, 116], ...L.slice(0, -1).reverse(), [-900, -322], [-1300, -330]], 46, 24, 3, wood), b = limb(c, [[-10, 108], ...R, [1050, -400], [1500, -480]], 52, 20, 4, wood);
  limb(c, [[-52, 122], [-66, 190], [-120, 330], [-240, 560], [-480, 1000]], 96, 150, 6, wood);
  c.fillStyle = wood; c.beginPath(); c.ellipse(-4, 136, 50, 30, .05, 0, TAU); c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.ellipse(-2, 150, 17, 9, .2, .4, TAU * .9); c.stroke(); c.beginPath(); c.ellipse(-2, 150, 8, 4, .2, 0, TAU * .8); c.stroke();
  leaves(c, a.slice(22), 28, month, 6); leaves(c, b.slice(30), 38, month, 6);
  if (snow) for (const p of [a, b]) { const r = rng(2); c.fillStyle = '#f7fbff'; c.strokeStyle = '#8fa3c4'; c.lineWidth = 1.5; for (let i = 1; i < p.length - 3; i++) if (r() < .75) { c.beginPath(); c.ellipse(...p[i], 22 + r() * 16, 5 + r() * 5, Math.atan2(p[i + 1][1] - p[i][1], p[i + 1][0] - p[i][0]), 0, TAU); c.fill(); } }
}

export function drawPiece(c, p, o = {}) {
  const r = rng(p.seed ^ 0x5bd1e995), h = p.len / 2; c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.lineJoin = c.lineCap = 'round';
  if (o.lift) { c.save(); c.rotate(-p.rot); c.translate(10, 22); c.rotate(p.rot); c.globalAlpha = .16; c.fillStyle = '#1c1830'; c.beginPath(); c.ellipse(0, 0, h, p.kind === 'twig' ? 6 : 12, 0, 0, TAU); c.fill(); c.restore(); }
  if (p.kind === 'twig') {
    const bend = (r() - .5) * 26, w = 7 + r() * 4, col = ['#8d6a4f', '#a5825f', '#7b5a4b', '#b39a7c', '#94705c', '#6f5548'][Math.floor(r() * 6)], n = 9, up = [], dn = [];
    for (let i = 0; i <= n; i++) { const t = i / n, x = lerp(-h, h, t), y = Math.sin(t * Math.PI) * bend + (r() - .5) * 2.4 - bend * .5, q = lerp(w, w * .38, t) / 2 * (.85 + r() * .3); up.push([x, y - q]); dn.push([x, y + q]); }
    const side = r() < .6 ? Math.floor(3 + r() * 4) : 0; if (side) { const s = r() < .5 ? -1 : 1, [x, y] = up[side], l = 16 + r() * 26, tip = [x + l * .8, y + s * l * .6]; c.strokeStyle = col; c.lineWidth = w * .5; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y + w * .3); c.lineTo(...tip); c.stroke(); ink(c, [[x, y + w * .3 + 2], [lerp(x, tip[0], .5), lerp(y, tip[1], .5) + 2], [tip[0], tip[1] + 1.6]], 1.4, r); }
    poly(c, [...up, ...dn.slice().reverse()]); c.fillStyle = col; c.fill(); c.strokeStyle = '#ffeccd'; c.globalAlpha = .4; c.lineWidth = w * .2; c.beginPath(); smooth(c, up.map(([x, y]) => [x, y + w * .2])); c.stroke(); c.globalAlpha = 1;
    ink(c, up, 1.2, r); ink(c, dn, 2.3, r); c.beginPath(); c.ellipse(-h, (up[0][1] + dn[0][1]) / 2, w * .22, w * .5, 0, 0, TAU); c.fillStyle = '#e6cfa8'; c.fill(); c.lineWidth = 1.3; c.strokeStyle = INK; c.stroke();
  } else if (p.kind === 'ribbon') {
    const col = RIBBON[p.hue], w = 11, k = 2 + r() * 1.4, amp = 8 + r() * 7, ph = r() * TAU, n = 26, U = [], D = []; for (let i = 0; i <= n; i++) { const t = i / n, x = lerp(-h, h, t), y = Math.sin(t * k * TAU + ph) * amp * (.5 + .5 * t), z = w * (.55 + .45 * Math.abs(Math.cos(t * k * Math.PI + ph))); U.push([x, y - z / 2]); D.push([x + 3, y + z / 2]); }
    U[n][0] += 5; D[n][0] -= 6; poly(c, [...U, ...D.slice().reverse()]); c.fillStyle = col; c.fill();
    for (let i = 0; i < n; i++) { const s = Math.cos(i / n * k * TAU + ph); c.fillStyle = s > 0 ? `rgba(30,20,60,${s * .3})` : `rgba(255,255,255,${-s * .32})`; poly(c, [U[i], U[i + 1], D[i + 1], D[i]]); c.fill(); }
    ink(c, U, 1.2, r); ink(c, D, 1.7, r); ink(c, [U[0], D[0]], 1.4, r); ink(c, [U[n], [h - 6, (U[n][1] + D[n][1]) / 2], D[n]], 1.4, r);
  } else if (p.kind === 'foil') {
    const col = FOIL[p.hue], P = Array.from({ length: 9 }, (_, i) => { const a = i / 9 * TAU, q = h * (.72 + r() * .4); return [Math.cos(a) * q, Math.sin(a) * q * .72]; }), m = [(r() - .5) * 8, (r() - .5) * 6];
    P.forEach((a, i) => { const b = P[(i + 1) % 9], v = -(a[0] + b[0]) * .6 - (a[1] + b[1]) + (r() - .5) * 26; poly(c, [a, b, m]); c.fillStyle = v > 0 ? mix(col, '#ffffff', clamp(v / 34)) : mix(col, '#4a4668', clamp(-v / 50)); c.fill(); c.strokeStyle = '#2c273366'; c.lineWidth = .8; c.stroke(); });
    ink(c, [...P, P[0]], 1.8, r); c.fillStyle = '#fff'; const [x, y] = [m[0] - h * .3, m[1] - h * .25], s = 6; c.beginPath(); c.moveTo(x, y - s); c.quadraticCurveTo(x, y, x + s, y); c.quadraticCurveTo(x, y, x, y + s); c.quadraticCurveTo(x, y, x - s, y); c.quadraticCurveTo(x, y, x, y - s); c.fill();
  } else if (p.kind === 'feather') {
    const col = FEATHER[p.hue], w = h * .27, b = (r() - .5) * 14, q0 = -h * .55, vane = () => { c.beginPath(); c.moveTo(q0, 0); c.bezierCurveTo(-h * .3, -w * 1.5 + b, h * .6, -w * 1.2 + b, h, b); c.bezierCurveTo(h * .7, w * .9 + b, -h * .2, w * 1.3 + b, q0, 0); }; vane(); c.fillStyle = col; c.fill(); c.save(); c.clip(); c.fillStyle = '#ffffff44'; c.fillRect(-h, -w * 2 + b, p.len, w * 2); c.fillStyle = '#2b1f3a30'; for (let i = 0; i < 3; i++) c.fillRect(h * (.1 + i * .3), -40, h * .11, 80); c.strokeStyle = '#2c273377'; c.lineWidth = 1; for (let i = 0; i < 15; i++) { const x = lerp(q0, h, i / 15); c.beginPath(); c.moveTo(x, b * i / 15); c.lineTo(x + 13, b * i / 15 - w * 1.3); c.moveTo(x, b * i / 15); c.lineTo(x + 13, b * i / 15 + w * 1.3); c.stroke(); } c.restore(); vane(); c.strokeStyle = INK; c.lineWidth = 1.5; c.stroke();
    ink(c, [[-h, 2], [q0, 0], [0, b * .5], [h * .9, b]], 2.1, r);
  } else {
    const H = 22, j = () => (r() - .5) * 3.4, P = [[-h + j(), -H + j()], [-h * .3, -H + j()], [h * .4, -H + j()], [h + j(), -H + j()], [h + j(), 0], [h - 9, H + j()], [h * .2, H + j()], [-h * .4, H + j()], [-h + j(), H + j()], [-h + j(), 2]];
    poly(c, P); c.fillStyle = ['#fffdf4', '#fdf0c4', '#e9f2f5', '#fbe3dc', '#fffdf4', '#eef3dc'][p.hue]; c.fill(); c.fillStyle = '#2b1f3a1c'; poly(c, [P[4], P[5], P[6], [h * .4, 4]]); c.fill(); poly(c, [[h, H - 12], [h - 9, H], [h - 11, H - 11]]); c.fillStyle = '#d9d2c4'; c.fill(); ink(c, [...P, P[0]], 1.4, r);
    if (p.text) { c.fillStyle = '#2a3566'; c.textAlign = 'center'; c.textBaseline = 'middle'; const f = s => c.font = `${s}px "Reenie Beanie", cursive`; let s = 19, L; const wrap = () => { const L = ['']; for (const w of p.text.split(' ')) { const t = (L.at(-1) + ' ' + w).trim(); if (c.measureText(t).width > p.len - 8 && L.at(-1)) L.push(w); else L[L.length - 1] = t; } return L; }; for (; s > 6; s--) { f(s); L = wrap(); if (L.length * s * .82 < H * 2 - 4 && L.every(t => c.measureText(t).width <= p.len - 6)) break; } L.forEach((t, i) => c.fillText(t, 0, (i - (L.length - 1) / 2) * s * .82)); }
  }
  c.restore();
}
export const inFront = p => p.y > CUP.y + 6;
export function drawBack(c, pieces) {
  for (const p of pieces) if (!inFront(p)) drawPiece(c, p);
  // the hollow, once there is enough wall to have an inside
  const k = clamp((coverage(pieces) - .6) * 3); if (k <= 0) return;
  c.save(); c.globalAlpha = k; c.beginPath(); c.moveTo(-172, -78); c.bezierCurveTo(-110, -112, 110, -112, 172, -78); c.bezierCurveTo(150, 10, 80, 52, 0, 54); c.bezierCurveTo(-80, 52, -150, 10, -172, -78); c.closePath();
  const g = c.createLinearGradient(0, -100, 0, 50); g.addColorStop(0, '#7a5a4a'); g.addColorStop(.45, '#4c3538'); g.addColorStop(1, '#2a1c2c'); c.fillStyle = g; c.fill(); c.clip(); const r = rng(55); c.lineCap = 'round';
  for (let i = 0; i < 90; i++) { const v = r(), x = (r() - .5) * 330, w = 40 + r() * 80, y = -98 + v * 130 + (x / 172) ** 2 * -4; c.globalAlpha = k * (.75 - v * .4); c.strokeStyle = ['#b08c62', '#8d6a4f', '#c7a878', '#2c2733', '#5d4540'][Math.floor(r() * 5)]; c.lineWidth = 1.5 + r() * 2.5; c.beginPath(); c.moveTo(x - w / 2, y - Math.abs(x) * .05 + (r() - .5) * 16); c.quadraticCurveTo(x, y + 12, x + w / 2, y + (r() - .5) * 16); c.stroke(); } c.restore();
}
export function drawFront(c, pieces, snow) {
  const F = pieces.filter(inFront); F.forEach((p, i) => { if (i && i % 14 === 0) { c.save(); c.globalCompositeOperation = 'source-atop'; c.fillStyle = '#2b1f3a16'; c.fillRect(-700, -400, 1400, 900); c.restore(); } drawPiece(c, p); });
  if (snow) { c.fillStyle = '#f7fbff'; for (const p of pieces) { const r = rng(p.seed); if (p.y < 0 && r() < .5) { c.beginPath(); c.ellipse(p.x + (r() - .5) * p.len * .6 * Math.cos(p.rot), p.y - 4 + (r() - .5) * p.len * .6 * Math.sin(p.rot), 9 + r() * 9, 3 + r() * 2.5, p.rot, 0, TAU); c.fill(); } } }
}
// Night and weather settle onto whatever has been drawn on this layer.
export function tint(c, L) { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-atop'; c.fillStyle = `rgba(24,28,74,${(1 - L.day) * .43 + L.grey * .1})`; c.fillRect(0, 0, c.canvas.width, c.canvas.height); if (L.dusk > 0) { c.fillStyle = `rgba(255,140,80,${L.dusk * .13})`; c.fillRect(0, 0, c.canvas.width, c.canvas.height); } c.restore(); }

export const BIRDS = [
  { name: 'robin', back: '#6d6660', wing: '#57504f', belly: '#d8652f', head: '#3f3b40', beak: '#edb23a', egg: '#7cc4c4', spot: 0 },
  { name: 'bluebird', back: '#3f7cc0', wing: '#2f62a3', belly: '#d98650', head: '#3f7cc0', beak: '#3a3540', egg: '#a9d3e6', spot: 0 },
  { name: 'cardinal', back: '#a9674e', wing: '#94523f', belly: '#dba77b', head: '#b56a4e', beak: '#e9683c', egg: '#e6e4d8', spot: 1, crest: 1 },
  { name: 'house finch', back: '#94826f', wing: '#75665a', belly: '#e4d5bd', head: '#c4554f', beak: '#8f8577', egg: '#cfe4e0', spot: 1 }];
export function drawEggs(c, n, sp) {
  const B = BIRDS[sp], at = [[-40, -14], [32, -12], [-5, -4], [72, -26]];
  for (let i = 0; i < n; i++) { const r = rng(90 + i), [x, y] = at[i]; c.save(); c.translate(x, y); c.rotate((r() - .5) * .9); c.beginPath(); c.ellipse(0, 0, 21, 28, 0, 0, TAU); c.fillStyle = B.egg; c.fill(); c.save(); c.clip(); c.fillStyle = '#26305a40'; c.beginPath(); c.ellipse(13, 13, 25, 29, 0, 0, TAU); c.ellipse(-5, -5, 23, 29, 0, 0, TAU, true); c.fill('evenodd'); if (B.spot) { c.fillStyle = '#80584699'; for (let k = 0; k < 24; k++) { c.beginPath(); c.arc((r() - .5) * 40, (r() - .7) * 46, .8 + r() * 1.8, 0, TAU); c.fill(); } } c.fillStyle = '#ffffffaa'; c.beginPath(); c.ellipse(-8, -11, 4, 7, .4, 0, TAU); c.fill(); c.restore(); c.strokeStyle = INK; c.lineWidth = 1.8; c.stroke(); c.restore(); }
}
export function drawChicks(c, n, sp, age, t, hungry, asleep) {
  const B = BIRDS[sp];
  for (let i = n - 1; i >= 0; i--) { const s = .55 + age * .5, x = [-62, 0, 58, 104][i] * (n > 3 ? .8 : 1) - (n > 3 ? 18 : 0), bob = asleep ? 0 : Math.sin(t * 2.1 + i * 1.9) * 3, up = (hungry ? 30 + Math.sin(t * 9 + i * 2) * 6 : bob) * (asleep ? 0 : 1), y = -34 - up * s + (asleep ? 12 : 0);
    c.save(); c.translate(x, y); c.scale(s, s); c.fillStyle = mix('#d99a8c', B.back, age * 1.3); c.beginPath(); c.moveTo(-15, 70); c.quadraticCurveTo(-17, 10, -16, -4); c.lineTo(16, -4); c.quadraticCurveTo(17, 10, 15, 70); c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke();
    c.beginPath(); c.arc(0, -10, 24, 0, TAU); c.fillStyle = mix('#dfa496', B.head, age * 1.2); c.fill(); c.stroke();
    c.strokeStyle = mix('#efe6dc', B.back, age); for (let k = 0; k < 7; k++) { const a = -2.6 + k * .35; c.beginPath(); c.moveTo(Math.cos(a) * 23, -10 + Math.sin(a) * 23); c.lineTo(Math.cos(a + .1) * 32, -10 + Math.sin(a + .1) * 32); c.stroke(); } c.strokeStyle = INK;
    if (hungry) { c.fillStyle = '#f3bb3c'; c.beginPath(); c.moveTo(-19, -16); c.lineTo(-13, -46); c.lineTo(0, -31); c.lineTo(13, -46); c.lineTo(19, -16); c.quadraticCurveTo(0, 0, -19, -16); c.fill(); c.stroke(); c.fillStyle = '#e2574c'; c.beginPath(); c.moveTo(-12, -18); c.lineTo(-9, -36); c.lineTo(0, -25); c.lineTo(9, -36); c.lineTo(12, -18); c.quadraticCurveTo(0, -8, -12, -18); c.fill(); }
    else { c.fillStyle = '#f0b640'; c.beginPath(); c.moveTo(-9, -8); c.lineTo(0, 5); c.lineTo(9, -8); c.quadraticCurveTo(0, -14, -9, -8); c.fill(); c.stroke(); }
    c.fillStyle = INK; for (const e of [-13, 13]) { c.beginPath(); if (asleep || age < .2 || (t + i) % 4 < .14) { c.arc(e, -14, 4, .2, 2.9); c.stroke(); } else { c.arc(e, -14, 3.6, 0, TAU); c.fill(); } }
    c.restore(); }
}
// The grown bird. pose: 'sit', 'sleep' or 'fly' (wings beat with t).
export function drawBird(c, x, y, sp, t, pose, face = -1, scale = 1.25) {
  const B = BIRDS[sp], fly = pose === 'fly', br = fly ? 0 : Math.sin(t * 1.9) * 1.1, tip = pose === 'sleep' ? 9 : Math.sin(Math.floor(t / 2.7) * 7.3) * 4; c.save(); c.translate(x, y); c.scale(-face * scale, scale); c.strokeStyle = INK; c.lineWidth = 1.9; c.lineJoin = 'round';
  const wing = back => { const a = Math.sin(t * 22 + (back ? .3 : 0)), f = 62 * a; c.fillStyle = back ? mix(B.wing, '#1c1830', .3) : B.wing; c.beginPath(); c.moveTo(14, -10); c.quadraticCurveTo(4, -20 - f, -34, -24 - f * 1.2); c.quadraticCurveTo(-46, -6 - f * .5, -20, 4); c.closePath(); c.fill(); c.stroke(); };
  if (fly) wing(true);
  c.fillStyle = B.wing; c.beginPath(); c.moveTo(-42, -6); c.lineTo(-100, -26); c.lineTo(-104, -14); c.lineTo(-46, 10); c.closePath(); c.fill(); c.stroke(); // tail
  c.beginPath(); c.moveTo(-54, 2); c.bezierCurveTo(-50, -34, 4, -46 - br, 32, -34); c.bezierCurveTo(60, -20, 62, 14, 34, 28); c.bezierCurveTo(4, 42, -42, 32, -54, 2); c.fillStyle = B.back; c.fill(); c.save(); c.clip(); c.fillStyle = B.belly; c.beginPath(); c.ellipse(42, 14, 50, 36 + br, .5, 0, TAU); c.fill(); c.fillStyle = '#2b1f3a38'; c.beginPath(); c.ellipse(-4, 40, 74, 22, .06, 0, TAU); c.fill(); c.strokeStyle = '#ffffff55'; for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(18 + (i % 3) * 13, -4 + Math.floor(i / 3) * 11, 5, .3, 2); c.stroke(); } c.restore(); c.stroke();
  if (fly) wing(false); else { c.fillStyle = B.wing; c.beginPath(); c.moveTo(12, -22); c.bezierCurveTo(26, 0, 0, 19, -34, 13); c.lineTo(-74, 2); c.bezierCurveTo(-46, -12, -18, -30, 12, -22); c.fill(); c.stroke(); c.lineWidth = 1.3; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-58 + i * 8, 3 + i * 2.4); c.quadraticCurveTo(-26 + i * 7, -2 + i * 2.6, 0 + i * 3, -12 + i * 5); c.stroke(); } c.lineWidth = 1.9; }
  c.translate(38, -38 + tip * .6 - br); c.rotate(tip * .02); // head
  if (B.crest) { c.fillStyle = B.head; c.beginPath(); c.moveTo(-20, -10); c.lineTo(-24, -44); c.lineTo(12, -20); c.fill(); c.stroke(); }
  c.fillStyle = B.beak; c.beginPath(); c.moveTo(20, -8); c.lineTo(45, 0); c.lineTo(20, 8); c.closePath(); c.fill(); c.stroke(); c.beginPath(); c.moveTo(20, 1); c.lineTo(43, 0); c.stroke();
  c.beginPath(); c.arc(0, 0, 25, 0, TAU); c.fillStyle = B.head; c.fill(); c.save(); c.clip(); c.fillStyle = B.belly; c.beginPath(); c.arc(9, 26, 17, 0, TAU); c.fill(); c.restore(); c.beginPath(); c.arc(0, 0, 25, -3.6, 1.1); c.stroke();
  if (pose === 'sleep' || t % 5.3 < .15) { c.strokeStyle = '#f6efe2'; c.beginPath(); c.arc(9, -5, 5, .2, 2.9); c.stroke(); } else { c.fillStyle = '#f6efe2'; c.beginPath(); c.arc(9, -5, 6.4, 0, TAU); c.fill(); c.fillStyle = '#17131d'; c.beginPath(); c.arc(9.6, -5, 4.7, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(8, -7, 1.6, 0, TAU); c.fill(); }
  c.restore();
}
