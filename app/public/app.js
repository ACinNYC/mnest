import { KINDS, lengthOf, settle, contacts, hold, seg, CUP, rng } from './physics.js';
import * as A from './art.js';
const $ = id => document.getElementById(id), view = $('view'), c = view.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)');
const LABEL = { twig: 'Twig', ribbon: 'Ribbon', foil: 'Foil', feather: 'Feather', scrap: 'Scrap' };
const old = /^\/nest\/(\d+)/.exec(location.pathname)?.[1];
const local = ['localhost', '127.0.0.1'].includes(location.hostname) ? new URLSearchParams(location.search) : new URLSearchParams(); // try out hours and stages while developing
const clock = () => old ? S.nest.ended + 36e5 * 3 : local.get('at') ? Date.parse(local.get('at')) : Date.now();

let S = null, held = null, W, H, D, K, OX, OY, L, dirty = true, seq = 0; const moving = new Map(), flying = [];
const layer = () => { const el = document.createElement('canvas'); return el.getContext('2d'); }, sky = layer(), city = layer(), back = layer(), front = layer();

function size() {
  W = innerWidth; H = innerHeight; D = Math.min(devicePixelRatio || 1, 2); view.width = W * D; view.height = H * D;
  K = Math.min(W / 620, H / 860, 1.25); OX = W / 2; OY = H * (W < 620 ? .5 : .52) ; dirty = true;
  $('bare').style.top = OY - (H < 520 ? 80 : 45) * K + 'px'; $('bare').style.width = Math.max(215, 400 * K) + 'px'; // in the fork, where the nest would be
  for (const l of [sky, city, back, front]) { l.canvas.width = W * D; l.canvas.height = H * D; }
}
const world = (x, y) => [(x - OX) / K, (y - OY) / K], set = l => l.setTransform(K * D, 0, 0, K * D, OX * D, OY * D);
function paint() {
  dirty = false; const now = clock(); L = A.light(now, S.wx); const month = +new Date(now).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'numeric' }) - 1, snow = S.wx.snow > 0;
  document.documentElement.classList.toggle('night', A.dark(L));
  sky.setTransform(D, 0, 0, D, 0, 0); A.drawSky(sky, W, H, L, now);
  city.setTransform(1, 0, 0, 1, 0, 0); city.clearRect(0, 0, W * D, H * D); city.setTransform(D, 0, 0, D, 0, 0); A.drawCity(city, W, H, L, now);
  const P = S.pieces.filter(p => !moving.has(p.id));
  for (const l of [back, front]) { l.setTransform(1, 0, 0, 1, 0, 0); l.clearRect(0, 0, W * D, H * D); set(l); }
  A.drawBranch(back, month, snow); A.drawBack(back, P); A.tint(back, L); A.drawFront(front, P, snow); A.tint(front, L);
}

// ---- the bird's comings and goings, the same for everyone because they follow the clock
function birdNow(now) {
  const n = S.nest; if (n.species == null) return null;
  const block = 9e5, i = Math.floor(now / block), into = now % block, r = rng(i ^ 0x9e37)(), night = L.alt < -2;
  const trip = n.stage === 'chicks' ? .5 : n.stage === 'eggs' ? .22 : .4, start = 12e4 + r * 3e5, gone = (n.stage === 'chicks' ? 11e4 : 2e5) + r * 1e5, ends = start + gone;
  if (night) return { pose: 'sleep', x: -4, y: -46 };
  if (rng(i ^ 0x51ab)() > trip) return { pose: 'sit', x: -4, y: -46 };
  const T = 2600, face = i % 2 ? -1 : 1, path = u => ({ pose: 'fly', face: u.f, x: -4 + face * u.k * (W / K * .5 + 200), y: -46 - Math.sin(u.k * 1.6) * 330 });
  if (into < start || into > ends + T) return { pose: 'sit', x: -4, y: -46, fed: into > ends + T && into < ends + T + 14000 };
  if (into < start + T) return path({ k: ((into - start) / T) ** 1.7, f: face }); if (into > ends) return path({ k: (1 - (into - ends) / T) ** 1.7, f: -face });
  return null;
}

function frame(ms) {
  requestAnimationFrame(frame); if (!S || document.hidden) return;
  const calm = still.matches; if (!held && !moving.size && !flying.length && ms - (frame.last || 0) < (calm ? 900 : 30)) return;
  const dt = Math.min(.05, (ms - (frame.last || ms)) / 1000); frame.last = ms; const now = clock(), t = local.get('at') ? ms / 1000 + 1e3 : now / 1000 % 1e5;
  if (dirty || ms - (paint.at || -1e9) > 6e4) { paint(); paint.at = ms; }
  c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(sky.canvas, 0, 0); c.setTransform(D, 0, 0, D, 0, 0); A.drawClouds(c, W, H, L, S.wx, calm ? 0 : t);
  c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(city.canvas, 0, 0);
  const wind = calm ? 0 : Math.min(S.wx.gust, 45) / 45, sway = (Math.sin(t * .9) * .6 + Math.sin(t * 2.3) * .4) * wind * .011;
  const rock = f => { c.save(); c.setTransform(D, 0, 0, D, 0, 0); c.translate(OX, H); c.rotate(sway); c.translate(-OX, -H); f(); c.restore(); };
  const stage = S.nest.stage, bird = birdNow(now), night = L.alt < -2, inW = f => { c.save(); c.translate(OX, OY); c.scale(K, K); f(); c.restore(); };
  // the nest's tenants get the evening's colour through a filterless overlay: draw, then tint their own small layer
  rock(() => {
    c.drawImage(back.canvas, 0, 0, W, H);
    if (stage !== 'building') tenants(() => { if (stage === 'eggs') A.drawEggs(tl, S.nest.eggs, S.nest.species); if (stage === 'chicks') A.drawChicks(tl, S.nest.eggs, S.nest.species, S.nest.age, calm ? 1 : t, !night && !!bird && (bird.fed || bird.pose === 'fly'), night);
      if (bird && bird.pose !== 'fly') { const kids = stage === 'chicks'; A.drawBird(tl, kids && !night ? 205 : bird.x, kids && !night ? -150 : bird.y, S.nest.species, calm ? 1 : t, bird.pose, -1, kids ? 1.05 : 1.25); } });
    c.drawImage(front.canvas, 0, 0, W, H);
    if (bird?.pose === 'fly') tenants(() => A.drawBird(tl, bird.x, bird.y, S.nest.species, t, 'fly', -bird.face, 1.15));
    inW(() => {
      for (const [id, m] of moving) { const p = S.pieces.find(p => p.id === id), u = Math.min(1, (ms - (m.t0 ??= ms)) / m.ms); if (!p || u >= 1) { moving.delete(id); dirty = true; if (p && m.sound) tick(.5); if (p) A.drawPiece(c, p); continue; } const e = 1 - (1 - u) ** 3; A.drawPiece(c, { ...p, x: m.from.x + (p.x - m.from.x) * e, y: m.from.y + (p.y - m.from.y) * e, rot: m.from.rot + (p.rot - m.from.rot) * e }, { lift: true }); }
      for (let i = flying.length; i--;) { const f = flying[i], u = (ms - (f.t0 ??= ms + i * 220)) / 3000; if (u >= 1) { flying.splice(i, 1); continue; } if (u < 0) { A.drawPiece(c, f.p); continue; } A.drawPiece(c, { ...f.p, x: f.p.x + f.dir * (u * 300 + u * u * 1500), y: f.p.y - Math.sin(u * 4) * 130 + u * u * 260, rot: f.p.rot + f.dir * u * 9 }); }
      if (held) hand(dt, ms);
    });
  });
  weather(t, calm);
}
let tl = layer();
function tenants(f) { if (tl.canvas.width !== view.width || tl.canvas.height !== view.height) { tl.canvas.width = view.width; tl.canvas.height = view.height; } tl.setTransform(1, 0, 0, 1, 0, 0); tl.clearRect(0, 0, view.width, view.height); set(tl); f(); A.tint(tl, L); c.drawImage(tl.canvas, 0, 0, W, H); }
function weather(t, calm) {
  const { rain, snow, wind, dir } = S.wx; if (!(rain > 0 || snow > 0)) return; c.setTransform(D, 0, 0, D, 0, 0); const r = rng(3), way = Math.sin(dir * Math.PI / 180) > 0 ? -1 : 1, lean = way * wind * .012;
  if (snow > 0) { c.fillStyle = '#fff'; for (let i = 0; i < 150; i++) { const v = 34 + r() * 40, y = ((r() * H + (calm ? 0 : t * v)) % (H + 20)) - 10, x = (((r() * W + y * lean * 2 + Math.sin(t * .8 + i) * 14) % W) + W) % W; c.globalAlpha = .5 + r() * .45; c.beginPath(); c.arc(x, y, 1.3 + r() * 2.6, 0, 7); c.fill(); } }
  else { c.strokeStyle = L.day > .5 ? '#40587d' : '#b5c6ee'; c.lineWidth = 1.2; const n = Math.min(260, 70 + rain * 80); for (let i = 0; i < n; i++) { const v = 620 + r() * 420, l = 13 + r() * 15, y = ((r() * H + (calm ? 0 : t * v)) % (H + 40)) - 20, x = (((r() * W + y * lean) % W) + W) % W; c.globalAlpha = .16 + r() * .3; c.beginPath(); c.moveTo(x, y); c.lineTo(x - lean * l, y - l); c.stroke(); } } c.globalAlpha = 1;
}

// ---- the piece in your hand
// at: where it is drawn; to: where the hand wants it. mode: 'drag' follows the pointer, 'hover' waits in the air, 'fall' drops, 'rest' has landed.
function take(kind, text, x, y, mode) {
  const seed = Math.floor(Math.random() * 2 ** 32), p = { kind, seed, len: lengthOf(kind, seed), hue: chosen[kind] ?? 0, text, x, y, rot: kind === 'twig' ? -.25 + Math.random() * .5 : 0 };
  held = { p, to: { x, y }, vx: 0, vy: 0, swing: 0, spin: 0, mode, n: -1 }; panel('fit'); grip(); sounds();
}
function hand(dt, ms) {
  const h = held, p = h.p;
  if (h.mode === 'fall') {
    h.v = (h.v || 60) + 2600 * dt; const g = h.goal, dy = g.y - p.y, far = Math.hypot(g.x - p.x, dy), k = Math.min(1, h.v * dt / (far || 1)); p.x += (g.x - p.x) * k; p.y += dy * k; p.rot += (g.rot - p.rot) * k;
    if (k >= 1) { h.mode = 'rest'; h.jolt = 1; tick(.9); grip(); }
  } else if (h.mode !== 'rest') {
    const s = h.mode === 'drag' ? 420 : 90, d = h.mode === 'drag' ? 30 : 12; h.vx += ((h.to.x - p.x) * s - h.vx * d) * dt; h.vy += ((h.to.y - p.y) * s - h.vy * d) * dt; p.x += h.vx * dt; p.y += h.vy * dt;
    h.spin += ((Math.max(-.5, Math.min(.5, h.vx * .0007)) - h.swing) * 130 - h.spin * 11) * dt; h.swing += h.spin * dt;
    const n = contacts(p, S.pieces).length; if (n !== h.n) { if (n > h.n && h.n >= 0) tick(.25); h.n = n; grip(); }
  }
  if (h.mode !== 'rest') { c.strokeStyle = A.dark(L) ? '#f4f1ff66' : '#2c273355'; c.lineWidth = 2; c.setLineDash([3, 9]); c.lineCap = 'round'; c.beginPath(); c.ellipse(CUP.x, CUP.y, CUP.rx, CUP.ry, 0, 0, Math.PI); c.stroke(); c.beginPath(); c.ellipse(CUP.x, CUP.y, CUP.rx, 44, 0, 0, 7); c.stroke(); c.setLineDash([]); }
  if (h.jolt > .02) h.jolt *= Math.exp(-dt * 9); const j = h.jolt > .02 ? Math.sin(ms * .06) * h.jolt * .05 : 0;
  A.drawPiece(c, { ...p, rot: p.rot + (h.mode === 'rest' ? j : h.swing) }, { lift: h.mode !== 'rest' });
  const s = seg(p); for (const q of contacts(p, S.pieces)) { c.fillStyle = A.dark(L) ? '#ffd36b' : '#b8322b'; c.beginPath(); c.arc(s[0] + (s[2] - s[0]) * q.t, s[1] + (s[3] - s[1]) * q.t, 4.5, 0, 7); c.fill(); }
}
function grip() {
  if (!held) return; const h = held, rest = h.mode === 'rest', g = hold(h.p, S.pieces); $('leave').disabled = !rest;
  $('grip').textContent = !rest ? (h.n > 0 ? `Touching in ${h.n} ${h.n === 1 ? 'place' : 'places'}. Let go to see if it holds.` : S.pieces.length ? 'Tuck it through the others so it holds.' : 'Rest it in the fork of the branch.') : g < .28 ? 'Loose. The next good gust will take it.' : g < .5 ? 'Resting. It should hold in a light wind.' : g < .75 ? 'Tucked in. It would take a real storm.' : 'Woven in tight.';
}
function drop() {
  const h = held; if (!h) return; h.p.rot += h.swing; h.swing = h.spin = h.vx = h.vy = 0; const g = settle(h.p, S.pieces);
  if (!g.ok) { say('It would fall past the branch. Try nearer the middle.'); h.to = { x: Math.max(-200, Math.min(200, h.p.x)), y: -250 }; h.mode = 'hover'; return; }
  h.goal = g; h.v = 0; h.mode = 'fall';
}
function turn(a) { const h = held; if (!h) return; if (h.mode === 'rest' || h.mode === 'fall') { h.mode = 'hover'; h.to = { x: h.p.x, y: h.p.y }; h.vx = h.vy = 0; } h.p.rot += a; if (h.mode === 'hover') { clearTimeout(turn.t); turn.t = setTimeout(() => held?.mode === 'hover' && drop(), 650); } }

const fingers = new Map(); let grab = null;
const lift = e => e.pointerType === 'touch' ? 64 : 0;
function pointAt(e) { const [x, y] = world(e.clientX, e.clientY - lift(e)); return { x, y }; }
function down(e) {
  fingers.set(e.pointerId, e); if (grab && held && fingers.size === 2) { grab.twist = null; return; }
  const [x, y] = world(e.clientX, e.clientY);
  if (held) { clearTimeout(turn.t); grab = { id: e.pointerId, dx: held.p.x - x, dy: held.p.y - y }; if (Math.hypot(grab.dx, grab.dy) > held.p.len * .5 + 40) grab.dx = grab.dy = 0; else grab.dy += lift(e) / K; held.mode = 'drag'; held.n = -1; aim(e); try { view.setPointerCapture(e.pointerId); } catch {} return; }
  const hit = [...S.pieces].reverse().find(p => { if (!p.text) return false; const dx = x - p.x, dy = y - p.y, C = Math.cos(-p.rot), s = Math.sin(-p.rot); return Math.abs(dx * C - dy * s) < p.len / 2 + 8 && Math.abs(dx * s + dy * C) < 30; }); if (hit) read(hit);
}
function aim(e) { const p = pointAt(e); held.to = { x: p.x + grab.dx, y: p.y + grab.dy }; }
function move(e) {
  if (fingers.has(e.pointerId)) fingers.set(e.pointerId, e); if (!held || !grab) return;
  if (fingers.size === 2) { const [a, b] = fingers.values(), q = Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX); if (grab.twist != null) held.p.rot += Math.atan2(Math.sin(q - grab.twist), Math.cos(q - grab.twist)); grab.twist = q; return; }
  if (e.pointerId === grab.id) aim(e);
}
function up(e) { fingers.delete(e.pointerId); if (grab) grab.twist = null; if (!grab || e.pointerId !== grab.id) return; const g = grab; grab = null; if (!held) return; if (g.fresh && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < 12) { held.mode = 'hover'; held.to = { x: 0, y: -250 }; say('Drag it into place.'); return; } const box = $('tray').getBoundingClientRect(); if (g.fresh && e.clientY > box.top) return putBack(); drop(); }
view.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
view.addEventListener('wheel', e => { if (held) { e.preventDefault(); turn(Math.sign(e.deltaY || e.deltaX) * .08); } }, { passive: false });
addEventListener('keydown', e => { if (!held || document.querySelector('dialog[open]')) return; const k = e.key, d = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[k];
  if (d) { e.preventDefault(); clearTimeout(turn.t); if (held.mode !== 'hover') { held.to = { x: held.p.x, y: held.p.y }; held.mode = 'hover'; } held.to.x += d[0]; held.to.y += d[1]; }
  else if (/^[qe]$/i.test(k)) turn(k.toLowerCase() === 'q' ? -.1 : .1); else if (k === 'Escape') putBack(); else if (k === ' ' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); drop(); } });
for (const [id, a] of [['left', -.05], ['right', .05]]) { let t; const b = $(id), stop = () => clearInterval(t); b.onpointerdown = e => { e.preventDefault(); turn(a); clearInterval(t); t = setInterval(turn, 50, a); }; b.onpointerup = b.onpointerleave = b.onpointercancel = stop; b.onclick = e => { if (!e.detail) turn(a * 3); }; }
function putBack() { held = null; grab = null; panel(S.done ? 'done' : 'pick'); }
$('back').onclick = putBack;
$('leave').onclick = async () => {
  const h = held; if (h?.mode !== 'rest') return; $('leave').disabled = true;
  try {
    const r = await fetch('/api/place', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nest: S.nest.n, kind: h.p.kind, x: h.p.x, y: h.p.y, rot: h.p.rot, seed: h.p.seed, hue: h.p.hue, text: h.p.text }) }), o = await r.json();
    if (o.piece) { held = null; add(o.piece, true); S.done = true; tick(1); panel('done'); status(); return; }
    say(o.error); if (o.done) { S.done = true; putBack(); } if (o.reload) { held = null; load(); }
  } catch { say('The nest is out of reach. Check your connection and try again.'); }
  grip();
};

// ---- tray
const chosen = Object.fromEntries(KINDS.map(k => [k, Math.floor(Math.random() * 6)]));
function portrait(p) { const v = document.createElement('canvas'), g = v.getContext('2d'), k = Math.min(1.7, 150 / p.len); v.width = 168; v.height = 104; g.translate(84, 52); g.scale(k, k); A.drawPiece(g, { ...p, x: 0, y: 0, rot: p.kind === 'foil' ? 0 : -.22 }); return v; }
function tray() {
  $('items').replaceChildren(...KINDS.map(kind => {
    const b = document.createElement('button'), v = portrait({ kind, seed: 40 + chosen[kind], len: { twig: 120, ribbon: 110, foil: 46, feather: 104, scrap: 70 }[kind], hue: chosen[kind] });
    b.id = 'take-' + kind; b.append(v, LABEL[kind]);
    b.onpointerdown = e => { if (kind === 'scrap') return; e.preventDefault(); const p = pointAt(e); take(kind, null, p.x, p.y, 'drag'); grab = { id: e.pointerId, dx: 0, dy: 0, fresh: true, sx: e.clientX, sy: e.clientY }; fingers.clear(); fingers.set(e.pointerId, e); if (b.hasPointerCapture?.(e.pointerId)) b.releasePointerCapture(e.pointerId); };
    b.onclick = e => { if (kind === 'scrap') { $('words').value = ''; count(); $('write').showModal(); } else if (!e.detail && !held) { take(kind, null, 0, -250, 'hover'); view.focus(); say('Arrow keys move it, Q and E turn it, Space lets go.'); } };
    return b;
  }));
}
function panel(which) { $('tray').hidden = !!old; for (const id of ['pick', 'fit', 'done']) $(id).hidden = id !== which; bare(); }
const count = () => { const n = $('words').value.trim().split(/\s+/).filter(Boolean).length; $('count').textContent = n > 6 ? `${n - 6} too many` : `${6 - n} ${n === 5 ? 'word' : 'words'} left`; $('wrote').disabled = !n || n > 6; }; $('words').oninput = count;
$('write').addEventListener('close', () => { if ($('write').returnValue === 'ok') { take('scrap', $('words').value.trim().replace(/\s+/g, ' '), 0, -250, 'hover'); say('Drag it into place.'); } $('write').returnValue = ''; });
document.querySelectorAll('.close').forEach(b => b.onclick = () => b.closest('dialog').close()); document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));

// ---- words around the picture
const when = t => new Date(t).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' }), plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
let sayT; function say(m) { $('say').textContent = m; $('say').classList.add('on'); clearTimeout(sayT); sayT = setTimeout(() => $('say').classList.remove('on'), 3800); }
function read(p) { $('noteText').textContent = p.text; $('noteWhen').textContent = 'Left on ' + when(p.placed); $('note').showModal(); }
// an empty branch says why, and asks for the first piece
function bare() {
  const b = !!S && !old && !S.pieces.length, on = S?.emptied && new Date(S.emptied).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'America/New_York' });
  $('bare').hidden = !b || !!held; $('bare').replaceChildren(...[on && `The wind took everything on ${on.replace(' ', '\u00a0')}. `, !S?.done && 'Yours would be the first piece.'].filter(Boolean).map(t => el('span', t)));
  $('doneText').textContent = 'You’ve added your piece for today. ' + (b ? 'Come back tomorrow to start again.' : 'Come back tomorrow and see if it held.');
}
function status() {
  bare();
  const n = S.nest, B = n.species == null ? '' : A.BIRDS[n.species].name, day = Math.floor((clock() - n.started) / 864e5) + 1;
  $('status').textContent = old ? `Nest ${n.n}, ${when(n.started)} to ${when(n.ended)}. ${plural(S.pieces.length, 'piece')}.` : `Nest ${n.n}, day ${day}. ${plural(S.pieces.length, 'piece')}. ${S.here > 1 ? S.here + ' people here now.' : 'Just you here now.'}`;
  const w = S.wx, sky = w.snow > 0 ? 'snow' : w.rain > 0 ? 'rain' : w.cloud > 75 ? 'cloudy' : w.cloud > 35 ? 'some clouds' : 'clear', life = { building: '', bird: `A ${B} has moved in.`, eggs: `The ${B} has laid ${plural(n.eggs, 'egg')}.`, chicks: `The ${B}’s chicks have hatched.` }[n.stage] || '';
  $('sky').textContent = old ? `A ${B} raised ${plural(n.eggs, 'chick')} here.` : `${life ? life + ' ' : ''}New York: ${Math.round(w.temp)}°F, ${sky}, gusts to ${Math.round(w.gust)} mph.`;
}
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
function sheet(title, ...kids) { $('sheetBody').replaceChildren(el('h2', title), ...kids); $('sheet').showModal(); $('sheet').scrollTop = 0; }
// what became of the things you left: shown when you come back, until you close it
const moment = t => new Date(t).toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' });
function because({ why, held, mph }) {
  const g = Math.round(mph); if (why === 'fell') return `Gusts reached ${g} mph and took what it was resting on, so it fell.`; if (held == null) return `The wind took it, with gusts to ${g} mph.`;
  return `${held < .28 ? 'It was loose, and' : held < .5 ? 'It was only resting there, and' : held < .75 ? 'It was tucked in, but' : 'It was woven in tight, but'} gusts reached ${g} mph.`;
}
function news() {
  const G = S.lost; if (old || !G?.length || held || document.querySelector('dialog[open]')) return;
  const ul = el('ul', null, 'lost'); for (const p of G) { const li = el('li'), d = el('div'); d.append(el('b', p.text ? `Your Scrap, “${p.text}”` : `Your ${LABEL[p.kind]}`), el('p', `Blew away ${moment(p.gone)}. ${because(p)}`)); li.append(portrait(p), d); ul.append(li); }
  sheet('Gone With the Wind', el('p', G.length === 1 ? 'Something you left has blown away.' : `${G.length} things you left have blown away.`), ul, el('p', `Times are New York’s. The more pieces something crosses, the better it holds.${S.done ? '' : ' You can leave something new today.'}`));
  $('sheet').addEventListener('close', () => { S.lost = []; fetch('/api/told', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ upto: G[0].gone }) }).catch(() => {}); }, { once: true });
}
$('bScraps').onclick = () => { if (!S) return; const n = S.pieces.filter(p => p.text).reverse(), ul = el('ul', null, 'list'); for (const p of n) { const li = el('li'); li.append(el('b', p.text), el('span', when(p.placed))); ul.append(li); } sheet('Scraps', el('p', n.length ? 'Everything written on the paper in this nest, newest first.' : 'Nobody has left a note in this nest yet.'), ul); };
$('bAbout').onclick = () => { const src = el('p', 'Weather from '), a = el('a', 'Open-Meteo'); a.href = 'https://open-meteo.com/'; src.append(a, '. A cookie remembers what you added, so the nest can tell you if it blew away. There are no accounts.');
  sheet('How It Works', el('p', 'One nest, built by whoever turns up. Everyone can add one thing a day, and it stays where you put it, holding up whatever comes next. The day turns over at midnight in New York.'),
    el('h3', 'Weave It In'), el('p', 'Pieces that cross others hold. On gusty days the loose ones blow away, and if yours does, you’ll hear when and why the next time you come. Turn a piece with the arrow buttons, the scroll wheel, or a second finger.'),
    el('h3', 'The Sky Is Real'), el('p', 'The light, rain, snow and wind are what New York is getting right now.'),
    el('h3', 'The Bird'), el('p', 'If the nest gets sturdy enough, a bird moves in. Nobody knows when. When its chicks have flown, the nest is kept under Past Nests and a bare branch takes its place.'),
    el('p', 'The first nest began with twelve twigs already on the branch. Every one after it starts from nothing.'), src); };
$('bPast').onclick = async () => { let list; try { list = await (await fetch('/api/past')).json(); } catch { return say('Could not reach the past nests.'); }
  const box = el('div', null, 'past'); for (const o of list) { const a = el('a'), v = el('canvas'), g = v.getContext('2d'); a.href = '/nest/' + o.n; v.width = 480; v.height = 360; g.fillStyle = '#a9d2e4'; g.fillRect(0, 0, 480, 360); g.translate(240, 190); g.scale(.72, .72); A.drawBranch(g, 5, false); A.drawBack(g, o.pieces); A.drawFront(g, o.pieces); a.append(v, el('b', `Nest ${o.n}`), el('div', `${plural(o.pieces.length, 'piece')}, finished ${when(o.ended)}`)); box.append(a); }
  sheet('Past Nests', el('p', list.length ? 'Each one raised a family, then stood empty.' : 'No nest has been finished yet. This will be the first.'), box); };

// ---- small wooden sounds, only from things you do
let ac; function sounds() { try { ac ??= new AudioContext(); ac.resume(); } catch {} }
function tick(v) { if (!ac || ac.state !== 'running') return; const t = ac.currentTime, b = ac.createBuffer(1, 1200, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < 1200; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / 130); const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'bandpass'; f.frequency.value = 900 + Math.random() * 1500; f.Q.value = 5; g.gain.value = v * .5; s.buffer = b; s.connect(f).connect(g).connect(ac.destination); s.start(t); }

// ---- the live line
function add(p, mine) { if (S.pieces.some(q => q.id === p.id)) return; S.pieces.push(p); if (!mine) moving.set(p.id, { from: { x: p.x + (p.seed % 200 - 100), y: p.y - 420, rot: p.rot - 1 }, ms: 1500, sound: true }); dirty = true; status(); }
function blow({ gone, moved, why }) { const dir = Math.sin(S.wx.dir * Math.PI / 180) > 0 ? -1 : 1, G = S.pieces.filter(p => gone.includes(p.id)); S.pieces = S.pieces.filter(p => !gone.includes(p.id)); if (why === 'wind' && !S.pieces.length) S.emptied = Date.now(); for (const p of G) if (!document.hidden) flying.push({ p, dir }); for (const m of moved) { const p = S.pieces.find(p => p.id === m.id); if (p) { moving.set(p.id, { from: { x: p.x, y: p.y, rot: p.rot }, ms: 700 }); Object.assign(p, { x: m.x, y: m.y, rot: m.rot }); } } dirty = true; status(); if (why === 'wind') say(G.length === 1 ? 'A gust took something.' : 'A gust took a few things.'); if (held?.mode === 'rest') drop(); }
async function load() {
  const my = ++seq, r = await fetch(old ? `/api/nest/${old}` : '/api/state'); if (!r.ok) { $('status').textContent = 'There is no finished nest with that number yet.'; return; } const s = await r.json(); if (my !== seq) return;
  S = s; if (local.get('stage')) Object.assign(S.nest, { stage: local.get('stage'), species: +local.get('species') || 0, eggs: 3, age: +(local.get('age') || .5) }); if (local.get('wx')) Object.assign(S.wx, JSON.parse(local.get('wx'))); if (local.get('fake')) S.pieces = (await import('/dev-fake.js')).fake(+local.get('fake'));
  if (S.nest.stage === 'done' && old) S.nest.stage = 'left'; moving.clear(); dirty = true; status(); if (!held) panel(S.done ? 'done' : 'pick'); news();
}
async function begin() {
  size(); addEventListener('resize', size); tray(); if (old) $('tray').hidden = true;
  await Promise.race([Promise.all(['17px Averia', '20px "Reenie Beanie"'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 2500))]).catch(() => {});
  try { await load(); } catch { $('status').textContent = 'The nest is out of reach. Trying again…'; return setTimeout(begin2, 4000); } live();
}
async function begin2() { try { await load(); live(); } catch { setTimeout(begin2, 6000); } }
function live() {
  if (old || !S || live.on) return; live.on = true; const es = new EventSource('/events'), on = (t, f) => es.addEventListener(t, e => f(JSON.parse(e.data))); let first = true;
  es.onopen = () => { if (!first) load().catch(() => {}); first = false; }; es.onerror = () => { if (es.readyState === 2) { live.on = false; setTimeout(() => load().then(live, () => live()), 8000); } };
  on('add', p => add(p)); on('blow', blow); on('here', n => { S.here = n; status(); }); on('weather', w => { S.wx = w; dirty = true; status(); });
  on('nest', n => { const was = S.nest; if (n.n !== was.n) { say('The chicks have flown. Here is a new branch.'); held = null; return load(); } S.nest = n; dirty = true; status(); if (was.stage === 'building') say('A bird has moved in.'); else if (n.stage === 'eggs') say('There is a new egg.'); else if (n.stage === 'chicks') say('They’re hatching.'); });
}
// midnight in New York: everyone gets another piece
let today = new Date().toLocaleDateString('en-US', { timeZone: 'America/New_York' }); setInterval(() => { const d = new Date().toLocaleDateString('en-US', { timeZone: 'America/New_York' }); if (d !== today) { today = d; if (S && !old) load().catch(() => {}); } else if (S) status(); }, 3e4);
begin(); requestAnimationFrame(frame);
