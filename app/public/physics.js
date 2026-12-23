// How pieces rest on the branch and each other. Shared by the browser (preview) and the server (truth).
// World units: the nest's centre is near (0,0), y grows downward, rot is radians.
export const KINDS = ['twig', 'ribbon', 'foil', 'feather', 'scrap'];
export const LEAN = { twig: 7, ribbon: 8, foil: 12, feather: 8, scrap: 14 }; // how near counts as touching
export const CUP = { x: 0, y: -70, rx: 215, ry: 165, ix: 140, iy: 88 };
// Top line of the forked branch that cradles the nest.
export const BRANCH = [[-640, -292], [-420, -245], [-270, -130], [-125, 40], [0, 100], [130, 48], [300, -80], [520, -190], [760, -290]];

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function lengthOf(kind, seed) {
  const r = rng(seed)();
  return { twig: 140 + r * 100, ribbon: 105 + r * 40, foil: 34 + r * 12, feather: 78 + r * 30, scrap: 70 }[kind];
}
export const seg = p => { const h = p.len / 2, c = Math.cos(p.rot) * h, s = Math.sin(p.rot) * h; return [p.x - c, p.y - s, p.x + c, p.y + s]; };

const near = (px, py, x1, y1, x2, y2) => {
  const dx = x2 - x1, dy = y2 - y1, t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy || 1)));
  return [Math.hypot(px - x1 - t * dx, py - y1 - t * dy), t];
};
// Where along A (0..1) it touches B, or -1.
function touch(A, B, R) {
  const [a, b, c, d] = A, [e, f, g, h] = B;
  if (Math.max(a, c) + R < Math.min(e, g) || Math.max(e, g) + R < Math.min(a, c) || Math.max(b, d) + R < Math.min(f, h) || Math.max(f, h) + R < Math.min(b, d)) return -1;
  const D = (c - a) * (h - f) - (d - b) * (g - e);
  if (Math.abs(D) > 1e-6) {
    const t = ((e - a) * (h - f) - (f - b) * (g - e)) / D, u = ((e - a) * (d - b) - (f - b) * (c - a)) / D;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return t;
  }
  let best = R, at = -1;
  const try_ = ([dist, t]) => { if (dist <= best) { best = dist; at = t; } };
  try_([near(a, b, ...B)[0], 0]); try_([near(c, d, ...B)[0], 1]);
  try_(near(e, f, ...A)); try_(near(g, h, ...A));
  return at;
}
const WOOD = BRANCH.slice(1).map((p, i) => [...BRANCH[i], ...p]);

// Everything p touches: [{t, id}] with id 0 for the branch.
export function contacts(p, others) {
  const A = seg(p), out = [];
  for (const w of WOOD) { const t = touch(A, w, 9); if (t >= 0) out.push({ t, id: 0 }); }
  for (const o of others) {
    if (o.id === p.id && o.id != null) continue;
    const t = touch(A, seg(o), Math.max(LEAN[p.kind], LEAN[o.kind]) / 1.6);
    if (t >= 0) out.push({ t, id: o.id });
  }
  return out;
}
const balanced = cs => cs.some(c => Math.abs(c.t - .5) < .08) || (cs.some(c => c.t < .5) && cs.some(c => c.t > .5));

// 0 = a breath would take it, 1 = woven in for good.
export function hold(p, others, cs = contacts(p, others)) {
  return cs.length ? Math.min(1, (balanced(cs) ? .15 : 0) + .1 * new Set(cs.map(c => c.id)).size) : 0;
}

// Drop p from where it was let go. It stays put if it already touches something; otherwise it falls, then tips.
export function settle(p, others) {
  p = { ...p };
  let cs = contacts(p, others);
  while (!cs.length && p.y < 260) { p.y += 3; cs = contacts(p, others); }
  if (!cs.length) return { ...p, ok: false, held: 0 };
  if (!balanced(cs)) {
    const c = cs.reduce((a, b) => Math.abs(a.t - .5) < Math.abs(b.t - .5) ? a : b), A = seg(p);
    const px = A[0] + (A[2] - A[0]) * c.t, py = A[1] + (A[3] - A[1]) * c.t, q = { ...p };
    const dir = Math.sign(p.x - px) || 1;
    for (let i = 0; i < 80; i++) {
      const vx = q.x - px, vy = q.y - py, d = dir * .02;
      if (Math.sign(vx) !== dir || Math.abs(vx) < .15 * Math.hypot(vx, vy)) break;
      q.x = px + vx * Math.cos(d) - vy * Math.sin(d); q.y = py + vx * Math.sin(d) + vy * Math.cos(d); q.rot += d;
      const k = contacts(q, others);
      if (balanced(k)) { cs = k; break; }
    }
    Object.assign(p, q); cs = contacts(p, others);
  }
  const ok = cs.length > 0 && Math.abs(p.x) < 380 && p.y > -260 && p.y < 170;
  return { ...p, ok, held: hold(p, others, cs) };
}

// After pieces go missing: whatever no longer hangs together with the branch drops to a new rest, or is lost.
export function resettle(pieces) {
  const links = new Map(pieces.map(p => [p.id, contacts(p, pieces)])), safe = new Set(), todo = pieces.filter(p => links.get(p.id).some(c => !c.id));
  todo.forEach(p => safe.add(p.id));
  const by = new Map(pieces.map(p => [p.id, p])), back = new Map();
  for (const [id, cs] of links) for (const c of cs) if (c.id) { if (!back.has(c.id)) back.set(c.id, []); back.get(c.id).push(id); }
  while (todo.length) { const p = todo.pop(); for (const id of [...links.get(p.id).map(c => c.id), ...(back.get(p.id) || [])]) if (id && !safe.has(id)) { safe.add(id); todo.push(by.get(id)); } }
  const rest = pieces.filter(p => safe.has(p.id)), moved = [], lost = [];
  for (const p of pieces.filter(p => !safe.has(p.id)).sort((a, b) => b.y - a.y)) {
    const { ok, held, ...q } = settle(p, rest);
    if (ok) { rest.push(q); moved.push(q); } else lost.push(p.id);
  }
  return { moved, lost };
}
// How much of the cup's wall is filled, 0..1.
export function coverage(pieces) {
  let hit = 0, n = 0; const S = pieces.map(seg);
  for (let i = 0; i < 15; i++) for (const f of [.25, .75]) {
    const a = Math.PI * i / 14, rx = CUP.ix + (CUP.rx - CUP.ix) * f, ry = CUP.iy + (CUP.ry - CUP.iy) * f, x = CUP.x + Math.cos(a) * rx, y = CUP.y + Math.sin(a) * ry;
    let c = 0; for (const s of S) if (near(x, y, ...s)[0] < 22 && ++c === 4) break;
    hit += c / 4; n++;
  }
  return hit / n;
}
