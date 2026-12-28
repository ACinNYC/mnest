import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { KINDS, lengthOf, settle } from './public/physics.js';
import { newNest, step, publicNest, gust, ny } from './life.js';
import { checkWords } from './words.js';

const PORT = +process.env.PORT || 3000, DATA = process.env.DATA || './data', PUB = path.join(import.meta.dirname, 'public');
const LIVE = process.env.NODE_ENV === 'production', PER_ADDRESS = 3, FULL = 1500;
// Against floods: TRIES to place something per connection per minute, and RUSH new pieces from everyone together in ten minutes.
const TRIES = 10, RUSH = 30;
fs.mkdirSync(DATA, { recursive: true });
const db = new DatabaseSync(path.join(DATA, 'nest.db'));
db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS nests(n INTEGER PRIMARY KEY, body TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS pieces(id INTEGER PRIMARY KEY AUTOINCREMENT, nest INTEGER NOT NULL, kind TEXT NOT NULL, x REAL, y REAL, rot REAL, len REAL, seed INTEGER, hue INTEGER, text TEXT, placed INTEGER, gone INTEGER, why TEXT);
CREATE INDEX IF NOT EXISTS by_nest ON pieces(nest, gone);
CREATE TABLE IF NOT EXISTS visits(day TEXT, who TEXT, PRIMARY KEY(day, who));
CREATE TABLE IF NOT EXISTS addresses(day TEXT, addr TEXT, used INTEGER, PRIMARY KEY(day, addr));
CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY, v TEXT);`);
// owner: a hash of the visitor's cookie, kept only until they have heard what became of the piece. mph, held: the gust that took it and how firmly it sat.
const cols = db.prepare('PRAGMA table_info(pieces)').all().map(c => c.name);
for (const [c, t] of [['owner', 'TEXT'], ['mph', 'REAL'], ['held', 'REAL']]) if (!cols.includes(c)) db.exec(`ALTER TABLE pieces ADD COLUMN ${c} ${t}`);
db.exec('CREATE INDEX IF NOT EXISTS by_owner ON pieces(owner) WHERE owner IS NOT NULL');
const q = Object.fromEntries(Object.entries({
  saveNest: 'INSERT INTO nests VALUES(?,?) ON CONFLICT(n) DO UPDATE SET body=excluded.body', nests: 'SELECT body FROM nests ORDER BY n', 
  pieces: 'SELECT id,kind,x,y,rot,len,seed,hue,text,placed FROM pieces WHERE nest=? AND gone IS NULL ORDER BY id',
  add: 'INSERT INTO pieces(nest,kind,x,y,rot,len,seed,hue,text,placed,owner) VALUES(?,?,?,?,?,?,?,?,?,?,?)', gone: 'UPDATE pieces SET gone=?, why=?, mph=?, held=? WHERE id=?', move: 'UPDATE pieces SET x=?,y=?,rot=? WHERE id=?',
  lost: "SELECT kind,len,seed,hue,text,placed,gone,why,mph,held FROM pieces WHERE owner=? AND why IN ('wind','fell') ORDER BY gone DESC, id DESC", told: 'UPDATE pieces SET owner=NULL WHERE owner=? AND gone<=?', forget: 'UPDATE pieces SET owner=NULL WHERE nest=? AND gone IS NULL',
  emptied: "SELECT MAX(gone) AS at FROM pieces WHERE nest=? AND why IN ('wind','fell')",
  drop: "UPDATE pieces SET why='removed', owner=NULL WHERE id=? AND gone IS NOT NULL",
  visited: 'SELECT 1 FROM visits WHERE day=? AND who=?', visit: 'INSERT INTO visits VALUES(?,?)', addr: 'SELECT used FROM addresses WHERE day=? AND addr=?',
  addrUp: 'INSERT INTO addresses VALUES(?,?,1) ON CONFLICT(day,addr) DO UPDATE SET used=used+1', getKv: 'SELECT v FROM kv WHERE k=?', setKv: 'INSERT INTO kv VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v',
}).map(([k, s]) => [k, db.prepare(s)]));
const tx = f => { db.exec('BEGIN IMMEDIATE'); try { const r = f(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } };

let nests = q.nests.all().map(r => JSON.parse(r.body)), nest = nests.at(-1), pieces;
const saveNest = () => q.saveNest.run(nest.n, JSON.stringify(nest));
if (!nest) { nest = newNest(1, Date.now()); nests.push(nest); saveNest(); firstTwigs(); }
pieces = q.pieces.all(nest.n);
// Only the very first nest starts with something on the branch: twelve twigs, so the first visitor has something to weave into.
function firstTwigs() {
  const laid = [];
  for (const [i, [x, y, rot]] of [[-20, 78, .06], [40, 66, -.3], [-70, 50, .5], [5, 58, .16], [90, 40, -.55], [-115, 10, .95], [-30, 62, -.18], [140, 6, -.8], [60, 74, .02], [-150, -32, 1.05], [-60, 70, .28], [175, -28, -.9]].entries()) {
    const seed = 7001 + i * 37, { ok, held, ...p } = settle({ id: -1 - i, kind: 'twig', x, y, rot, seed, len: lengthOf('twig', seed) }, laid);
    if (ok) { laid.push(p); q.add.run(1, 'twig', p.x, p.y, p.rot, p.len, seed, 0, null, Date.now(), null); }
  }
}

// Weather in New York, every ten minutes. If it can't be read, the last reading stands.
let wx = JSON.parse(q.getKv.get('wx')?.v ?? 'null') || { temp: 45, rain: 0, snow: 0, cloud: 40, wind: 5, gust: 8, dir: 270, at: 0 };
async function readWeather() {
  try {
    const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=40.71&longitude=-74.01&current=temperature_2m,rain,showers,snowfall,cloud_cover,wind_speed_10m,wind_gusts_10m,wind_direction_10m&wind_speed_unit=mph&temperature_unit=fahrenheit', { signal: AbortSignal.timeout(15000) });
    const c = (await r.json()).current;
    if (!Number.isFinite(c?.temperature_2m)) throw new Error('no reading');
    wx = { temp: c.temperature_2m, rain: (c.rain || 0) + (c.showers || 0), snow: c.snowfall || 0, cloud: c.cloud_cover, wind: c.wind_speed_10m, gust: c.wind_gusts_10m, dir: c.wind_direction_10m, at: Date.now() };
    q.setKv.run('wx', JSON.stringify(wx)); send('weather', wx);
    const g = gust(pieces, wx.gust); if (g) lose(g, 'wind');
  } catch (e) { console.error('weather:', e.message); }
}
function lose({ gone, moved, held = {} }, why) {
  const now = Date.now(), wind = why === 'wind';
  tx(() => { for (const id of gone) q.gone.run(now, wind && !(id in held) ? 'fell' : why, wind ? wx.gust : null, held[id] ?? null, id); for (const m of moved) q.move.run(m.x, m.y, m.rot, m.id); });
  pieces = q.pieces.all(nest.n); send('blow', { gone, moved, why });
}
function minute() {
  const now = Date.now();
  if (step(nest, pieces, now, wx)) {
    if (nest.stage === 'done') {
      nest.ended = now; nest.wx = wx; saveNest(); q.forget.run(nest.n);
      nest = newNest(nest.n + 1, now); nests.push(nest); pieces = [];
    }
    saveNest(); send('nest', publicNest(nest, now));
  }
  const old = ny(now - 2 * 864e5).date; db.prepare('DELETE FROM visits WHERE day<?').run(old); db.prepare('DELETE FROM addresses WHERE day<?').run(old);
}

// The log at /log: every piece added and every piece the wind took, newest first. Pieces taken out with admin.js are left out altogether.
// One gust gives several pieces the same time, so a page ends at a time, an id and a type (0 added, 1 gone), not just a time.
const PAGE = 100, STARTERS = 12, FIELDS = 'id,nest,kind,len,seed,hue,text,placed';
const EVENTS = { added: `SELECT placed AS at,0 AS e,${FIELDS},NULL AS why,NULL AS mph,NULL AS held FROM pieces WHERE why IS NOT 'removed'`, gone: `SELECT gone AS at,1 AS e,${FIELDS},why,mph,held FROM pieces WHERE why IN ('wind','fell')` };
EVENTS.all = `${EVENTS.added} UNION ALL ${EVENTS.gone}`;
const logPage = Object.fromEntries(Object.entries(EVENTS).map(([k, s]) => [k, db.prepare(`SELECT * FROM (${s}) WHERE (at,id,e)<(?,?,?) ORDER BY at DESC,id DESC,e DESC LIMIT ${PAGE + 1}`)]));
const logTotals = db.prepare(`SELECT COUNT(CASE WHEN nest>1 OR id>${STARTERS} THEN 1 END) AS added, COUNT(gone) AS gone, COUNT(CASE WHEN nest=? AND gone IS NULL THEN 1 END) AS here FROM pieces WHERE why IS NOT 'removed'`);
function log(res, params) {
  const show = params.get('show') ?? 'all', from = params.get('before') ?? '9007199254740991-0-0';
  if (!Object.hasOwn(logPage, show) || !/^\d{1,16}-\d{1,15}-[01]$/.test(from)) return json(res, 400, { error: 'That did not make sense.' });
  const rows = logPage[show].all(...from.split('-').map(Number)), more = rows.length > PAGE; if (more) rows.pop();
  const last = rows.at(-1), events = rows.map(({ e, ...p }) => ({ ...p, what: e ? 'gone' : 'added', starter: p.nest === 1 && p.id <= STARTERS }));
  json(res, 200, { totals: logTotals.get(nest.n), nests: nests.length, events, next: more ? `${last.at}-${last.id}-${last.e}` : null });
}

const watchers = new Map(); // response -> address
const send = (type, data) => { const m = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`; for (const r of watchers.keys()) r.write(m); };
let hereTimer; const hereSoon = () => { hereTimer ??= setTimeout(() => { hereTimer = null; send('here', watchers.size); }, 800); };

const salt = () => { const day = ny(Date.now()).date, s = JSON.parse(q.getKv.get('salt')?.v ?? '{}'); if (s.day === day) return s.v; const v = crypto.randomBytes(16).toString('hex'); q.setKv.run('salt', JSON.stringify({ day, v })); return v; };
const hash = s => crypto.createHash('sha256').update(salt() + s).digest('hex').slice(0, 24);
// One home can have 256 IPv6 networks (a /56), so those count as one connection.
const network = a => { if (!a.includes(':') || a.includes('.')) return a; const [h, t] = a.split('::').map(s => s.split(':').filter(Boolean)), g = t ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t] : h; return g.slice(0, 4).map(x => x.toLowerCase().padStart(4, '0')).join('').slice(0, 14); };
const address = req => hash(network(String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',').at(-1).trim()));
const tries = new Map(); setInterval(() => tries.clear(), 6e4); // address -> tries this minute
const visitor = req => /(?:^|;\s*)nest=([0-9a-f-]{36})/.exec(req.headers.cookie || '')?.[1];
const owner = who => crypto.createHash('sha256').update(who).digest('hex').slice(0, 32);
const json = (res, code, o, h = {}) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store', ...h }); res.end(JSON.stringify(o)); };
const body = req => new Promise((ok, no) => { let s = ''; req.on('data', c => { s += c; if (s.length > 2000) { no(new Error('too big')); req.destroy(); } }); req.on('end', () => { try { ok(JSON.parse(s)); } catch (e) { no(e); } }); req.on('error', no); });

const placed = []; // when each piece of the last ten minutes was added; a restart starts it over
const recent = () => { while (placed[0] < Date.now() - 6e5) placed.shift(); return placed.length; };
function place(req, res, b) {
  const who = visitor(req), addr = address(req), day = ny(Date.now()).date;
  if (!who) return json(res, 400, { error: 'Your browser is not keeping cookies, so the nest cannot tell who you are.' });
  const n = (tries.get(addr) || 0) + 1; tries.set(addr, n); if (n > TRIES) return json(res, 429, { error: 'That was a lot of tries. Wait a minute, then try again.' });
  if (q.visited.get(day, who)) return json(res, 429, { error: 'You already added something today. Come back tomorrow.', done: true });
  if ((q.addr.get(day, addr)?.used || 0) >= PER_ADDRESS) return json(res, 429, { error: 'Your connection has added plenty today. Come back tomorrow.', done: true });
  if (b.nest !== nest.n) return json(res, 409, { error: 'That nest just finished. Here is the new branch.', reload: true });
  if (pieces.length >= FULL) return json(res, 409, { error: 'This nest is full. The next branch will need you.' });
  if (recent() >= RUSH) return json(res, 429, { error: 'A lot of people are building right now. Try again in a few minutes.' });
  const { kind, x, y, rot, seed } = b;
  if (!KINDS.includes(kind) || ![x, y, rot].every(Number.isFinite) || Math.abs(x) > 800 || Math.abs(y) > 900 || Math.abs(rot) > 100 || !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) return json(res, 400, { error: 'That did not make sense.' });
  let text = null; if (kind === 'scrap') { const w = checkWords(b.text); if (w.error) return json(res, 422, { error: w.error }); text = w.text; }
  const len = lengthOf(kind, seed), p = Math.abs(x) < 380 + len / 2 ? settle({ kind, x, y, rot, seed, len }, pieces) : { ok: false }; // too far out to end up in the nest: don't work out the fall
  if (!p.ok) return json(res, 422, { error: 'It slipped off the branch. Try again.' });
  const hue = Math.abs(b.hue | 0) % 6, now = Date.now();
  const id = tx(() => { q.visit.run(day, who); q.addrUp.run(day, addr); return Number(q.add.run(nest.n, kind, p.x, p.y, p.rot, p.len, seed, hue, text, now, owner(who)).lastInsertRowid); });
  const piece = { id, kind, x: p.x, y: p.y, rot: p.rot, len: p.len, seed, hue, text, placed: now };
  pieces.push(piece); placed.push(now); send('add', piece); json(res, 200, { piece });
}

const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', svg: 'image/svg+xml', woff2: 'font/woff2', png: 'image/png', txt: 'text/plain' };
const CSP = "default-src 'self'; script-src 'self' https://stats.aaronpaulley.com; connect-src 'self' https://stats.aaronpaulley.com; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'";
function file(res, name) {
  const f = path.join(PUB, path.normalize('/' + name));
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('Nothing on this branch.'); }
    const ext = path.extname(f).slice(1); res.writeHead(200, { 'content-type': TYPES[ext] || 'application/octet-stream', 'cache-control': ['woff2', 'png'].includes(ext) ? 'public, max-age=604800' : 'no-cache' }); res.end(d); });
}
const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://x'), P = u.pathname, now = Date.now();
    res.setHeader('x-content-type-options', 'nosniff'); res.setHeader('referrer-policy', 'strict-origin-when-cross-origin'); res.setHeader('content-security-policy', CSP);
    if (req.method === 'POST') {
      if (P === '/admin/remove' && !req.headers['x-forwarded-for'] && /127\.0\.0\.1$|^::1$/.test(req.socket.remoteAddress)) { // from inside the container only: see admin.js
        const { id } = await body(req); if (!pieces.some(p => p.id === id)) return Number.isInteger(id) && q.drop.run(id).changes ? json(res, 200, { ok: true, was: 'already gone, now off the log too' }) : json(res, 404, { error: 'no such piece in the current nest, or among those that blew away' });
        const { resettle } = await import('./public/physics.js'), r = resettle(pieces.filter(p => p.id !== id)); lose({ gone: [id, ...r.lost], moved: r.moved }, 'removed'); return json(res, 200, { ok: true });
      }
      if (P !== '/api/place' && P !== '/api/told') return json(res, 404, {});
      if (!/^application\/json/.test(req.headers['content-type'] || '') || (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')) return json(res, 403, { error: 'Not from here.' });
      let b; try { b = await body(req); } catch { return json(res, 400, { error: 'That did not make sense.' }); }
      if (P === '/api/told') { const who = visitor(req); if (who && Number.isFinite(b?.upto)) q.told.run(owner(who), b.upto); return json(res, 200, {}); }
      return place(req, res, b && typeof b === 'object' ? b : {});
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, {});
    if (P === '/healthz') { q.nests.all(); return json(res, 200, { status: 'ok', nest: nest.n, pieces: pieces.length, weatherMinutesOld: Math.round((now - wx.at) / 6e4) }); }
    if (P === '/api/state') {
      let who = visitor(req), h = {}; if (!who) { who = crypto.randomUUID(); h['set-cookie'] = `nest=${who}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax${LIVE ? '; Secure' : ''}`; }
      return json(res, 200, { nest: publicNest(nest, now), pieces, wx, here: Math.max(1, watchers.size), done: !!q.visited.get(ny(now).date, who), lost: q.lost.all(owner(who)), past: nests.filter(n => n.ended).length, emptied: pieces.length ? null : q.emptied.get(nest.n).at }, h);
    }
    if (P === '/api/log') return log(res, u.searchParams);
    if (P === '/api/past') return json(res, 200, nests.filter(n => n.ended).map(n => ({ ...publicNest(n, n.ended), pieces: q.pieces.all(n.n) })).reverse().slice(0, 24));
    let m = /^\/api\/nest\/(\d+)$/.exec(P);
    if (m) { const n = nests.find(n => n.n === +m[1] && n.ended); return n ? json(res, 200, { nest: publicNest(n, n.ended), pieces: q.pieces.all(n.n), wx: n.wx }) : json(res, 404, { error: 'No such nest yet.' }); }
    if (P === '/events') {
      const a = address(req); if (watchers.size > 4000 || [...watchers.values()].filter(x => x === a).length >= 20) return json(res, 503, {});
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache, no-transform', 'x-accel-buffering': 'no' }); res.write('retry: 4000\n\n');
      watchers.set(res, a); hereSoon(); req.on('close', () => { watchers.delete(res); hereSoon(); }); return;
    }
    file(res, P === '/' || /^\/nest\/\d+$/.test(P) ? 'index.html' : P === '/log' ? 'log.html' : P);
  } catch (e) { console.error(e); if (!res.headersSent) json(res, 500, { error: 'Something snapped. Try again.' }); }
});
server.listen(PORT, () => console.log('nest', nest.n, 'with', pieces.length, 'pieces on port', PORT));
if (!process.env.NO_WEATHER) setTimeout(() => { readWeather(); setInterval(readWeather, 6e5); }, Math.max(0, wx.at + 6e5 - Date.now())); // a restart must not bring an extra gust
setInterval(minute, 6e4); setInterval(() => { for (const r of watchers.keys()) r.write(': still here\n\n'); }, 25000);
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { for (const r of watchers.keys()) r.end(); server.close(); db.close(); process.exit(0); });
