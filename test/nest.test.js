import test from 'node:test'; import assert from 'node:assert/strict';
import { settle, contacts, lengthOf, rng, CUP, coverage, resettle } from '../app/public/physics.js';
import { newNest, step, gust, sturdiness, DAY, ny } from '../app/life.js';
import { checkWords } from '../app/words.js';
import { spawn } from 'node:child_process'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import path from 'node:path'; import { DatabaseSync } from 'node:sqlite';
function build(n, seed, careful = true) {
  const r = rng(seed), P = [];
  while (P.length < n) { const a = Math.PI * r(), f = .2 + r() * .7, s = Math.floor(r() * 1e9), rx = CUP.ix + (CUP.rx - CUP.ix) * f, ry = CUP.iy + (CUP.ry - CUP.iy) * f, kind = r() < .7 ? 'twig' : 'ribbon';
    const g = careful ? { x: Math.cos(a) * rx, y: CUP.y + Math.sin(a) * ry, rot: Math.atan2(Math.cos(a) * ry, -Math.sin(a) * rx) + (r() - .5) * .7 } : { x: (r() - .5) * 500, y: -300, rot: r() * 3 };
    const { ok, held, ...p } = settle({ kind, seed: s, len: lengthOf(kind, s), ...g, id: undefined }, P); if (ok) P.push({ ...p, id: P.length + 1 }); }
  return P;
}
test('settling: falls to rest, is repeatable, misses the branch when off to the side', () => {
  const p = { kind: 'twig', seed: 5, len: 180, x: 0, y: -300, rot: 0 }, a = settle(p, []);
  assert.ok(a.ok && a.y > 0 && contacts(a, []).length); assert.deepEqual(a, settle(p, []));
  assert.equal(settle({ ...p, kind: 'foil', len: 36, x: 900 }, []).ok, false);
});
test('sturdiness grows with care', () => {
  for (const n of [20, 30, 45, 60]) console.log(n, 'careful', [1, 2, 3].map(s => sturdiness(build(n, s)).toFixed(2)).join(' '), 'careless', [1, 2, 3].map(s => sturdiness(build(n, s, false)).toFixed(2)).join(' '));
  assert.ok(sturdiness(build(60, 1)) > .78); assert.ok(sturdiness(build(20, 1)) < .66);
});
test('wind takes loose pieces only, and leaves nothing floating', () => {
  const P = build(40, 4); P.push({ id: 99, ...settle({ kind: 'feather', seed: 3, len: 90, x: 330, y: -300, rot: 0 }, P) });
  assert.equal(gust(P, 10), null); let took = 0;
  for (let i = 0; i < 30; i++) { const g = gust(P, 35); if (g?.gone.includes(99)) took++; }
  assert.ok(took > 0);
  const half = P.filter((_, i) => i % 2), r = resettle(half), after = half.filter(p => !r.lost.includes(p.id)).map(p => r.moved.find(m => m.id === p.id) || p);
  assert.deepEqual(resettle(after).lost, []); assert.equal(resettle(after).moved.length, 0);
});
test('a whole life: bird, eggs, chicks, gone', () => {
  const P = build(70, 2), r = rng(9), t0 = Date.parse('2027-01-05T12:00Z'), n = newNest(1, t0, r), seen = [], wx = { rain: 0, gust: 5 };
  for (let t = t0; t < t0 + 80 * DAY && n.stage !== 'done'; t += 6e4) if (step(n, P, t, wx, r)) seen.push([n.stage, n.eggs || 0, ((t - t0) / DAY).toFixed(1), ny(t).hour.toFixed(1)]);
  console.log(seen.map(s => s.join(' ')).join(' | ')); assert.deepEqual([...new Set(seen.map(s => s[0]))], ['bird', 'eggs', 'chicks', 'done']);
});
test('words', () => {
  for (const ok of ['hello from the 7 train', 'I miss my dog', 'saltwater taffy', 'torpedo', 'grape jelly', 'for Dad', 'peacock season']) assert.ok(checkWords(ok).text, ok);
  for (const no of ['', 'one two three four five six seven', 'visit foo.com', 'call 212 555 0100', 'f u c k', 'kill yourself']) assert.ok(checkWords(no).error, no);
});
test('a gust says how firmly each piece it took had been sitting', () => {
  const P = build(40, 4, false); let g; for (let i = 0; i < 200 && !g; i++) g = gust(P, 45);
  const took = Object.keys(g.held).map(Number); assert.ok(took.length >= 1 && took.length <= 3);
  for (const id of took) { assert.ok(g.gone.includes(id)); assert.ok(g.held[id] >= 0 && g.held[id] <= 1); }
});
test('coming back: you hear what the wind took from you, once, and nobody else does', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'nest-')), port = 20000 + Math.floor(Math.random() * 30000), base = `http://127.0.0.1:${port}`;
  const s = spawn(process.execPath, [path.join(import.meta.dirname, '../app/server.js')], { env: { ...process.env, PORT: port, DATA: dir, NO_WEATHER: '1' }, stdio: 'ignore' });
  try {
    for (let i = 0; ; i++) { try { await fetch(base + '/healthz'); break; } catch (e) { if (i > 80) throw e; await new Promise(r => setTimeout(r, 100)); } }
    const cookie = async () => (await fetch(base + '/api/state')).headers.get('set-cookie').split(';')[0], me = await cookie(), other = await cookie();
    const state = async c => (await fetch(base + '/api/state', { headers: { cookie: c } })).json(), post = (p, c, b) => fetch(base + p, { method: 'POST', headers: { cookie: c, 'content-type': 'application/json' }, body: JSON.stringify(b) });
    const { piece } = await (await post('/api/place', me, { nest: 1, kind: 'ribbon', x: 0, y: -200, rot: 0, seed: 5, hue: 2 })).json(); assert.ok(piece.id);
    assert.deepEqual((await state(me)).lost, []);
    const db = new DatabaseSync(path.join(dir, 'nest.db')), at = Date.now(), row = () => db.prepare('SELECT owner FROM pieces WHERE id=?').get(piece.id).owner;
    assert.ok(row() && !me.includes(row())); // the cookie itself is never stored
    db.prepare("UPDATE pieces SET gone=?, why='removed' WHERE id=?").run(at, piece.id); assert.deepEqual((await state(me)).lost, []);
    db.prepare("UPDATE pieces SET why='wind', mph=41, held=.25 WHERE id=?").run(piece.id);
    const [l] = (await state(me)).lost; assert.deepEqual([l.kind, l.gone, l.why, l.mph, l.held], ['ribbon', at, 'wind', 41, .25]);
    const seen = await state(other); assert.deepEqual(seen.lost, []); assert.ok(!JSON.stringify(seen).includes(row()));
    await post('/api/told', other, { upto: at }); assert.equal((await state(me)).lost.length, 1);
    await post('/api/told', me, { upto: at }); assert.deepEqual((await state(me)).lost, []); assert.equal(row(), null); db.close();
  } finally { const over = new Promise(r => s.once('exit', r)); s.kill(); await over; rmSync(dir, { recursive: true, force: true }); }
});
test('the log: everything added and blown away, nothing taken out by hand, nothing private', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'nest-')), port = 20000 + Math.floor(Math.random() * 30000), base = `http://127.0.0.1:${port}`;
  const s = spawn(process.execPath, [path.join(import.meta.dirname, '../app/server.js')], { env: { ...process.env, PORT: port, DATA: dir, NO_WEATHER: '1' }, stdio: 'ignore' });
  try {
    for (let i = 0; ; i++) { try { await fetch(base + '/healthz'); break; } catch (e) { if (i > 80) throw e; await new Promise(r => setTimeout(r, 100)); } }
    const get = async (qs = '') => (await fetch(base + '/api/log' + qs)).json(), remove = id => fetch(base + '/admin/remove', { method: 'POST', body: JSON.stringify({ id }) });
    const first = await get(); assert.deepEqual(first.totals, { added: 0, gone: 0, here: 12 }); assert.equal(first.events.length, 12); assert.ok(first.events.every(e => e.starter && e.what === 'added'));
    const db = new DatabaseSync(path.join(dir, 'nest.db')), t = Date.now() + 1000, add = db.prepare("INSERT INTO pieces(nest,kind,x,y,rot,len,seed,hue,text,placed,gone,why,mph,held,owner) VALUES(1,'scrap',0,0,0,70,1,0,?,?,?,?,?,?,'secret-owner')");
    for (let i = 0; i < 130; i++) add.run('note ' + i, t + Math.floor(i / 7), t + 5000 + Math.floor(i / 3), i % 3 ? 'wind' : 'fell', 50, i % 3 ? .4 : null); // many share a time
    for (const show of ['all', 'added', 'gone']) {
      const seen = []; let next = ''; do { const p = await get(`?show=${show}${next && '&before=' + next}`); assert.ok(p.events.length <= 100); seen.push(...p.events); next = p.next; } while (next);
      assert.equal(seen.length, { all: 272, added: 142, gone: 130 }[show]); assert.equal(new Set(seen.map(e => e.id + e.what)).size, seen.length);
      assert.ok(seen.every((e, i) => !i || seen[i - 1].at >= e.at)); assert.ok(show === 'all' || seen.every(e => e.what === show));
    }
    const raw = await (await fetch(base + '/api/log')).text(); for (const no of ['secret-owner', '"owner"', '"need"', '"plan"', '"x"']) assert.ok(!raw.includes(no), no);
    const last = (await get('?show=gone')).events[0]; assert.equal((await remove(last.id)).status, 200); // blown away, then taken off the log
    assert.equal((await remove(1)).status, 200); // still in the nest
    assert.equal((await remove(99999)).status, 404);
    const all = []; for (let next = ''; next != null;) { const p = await get(`?show=all${next && '&before=' + next}`); all.push(...p.events); next = p.next; if (next == null) assert.deepEqual([p.totals.added, p.totals.gone], [129, 129]); }
    assert.ok(!all.some(e => e.id === last.id || e.id === 1));
    for (const bad of ['?show=owner', '?show=constructor', '?before=1', "?before=1-1-1'"]) assert.equal((await fetch(base + '/api/log' + bad)).status, 400, bad);
    const page = await fetch(base + '/log'); assert.equal(page.status, 200); assert.match(await page.text(), /The Nest Log/); assert.equal((await fetch(base + '/api/log')).headers.get('set-cookie'), null); db.close();
  } finally { const over = new Promise(r => s.once('exit', r)); s.kill(); await over; rmSync(dir, { recursive: true, force: true }); }
});
test('floods: three a day per connection, ten tries a minute, thirty pieces in ten minutes', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'nest-')), port = 20000 + Math.floor(Math.random() * 30000), base = `http://127.0.0.1:${port}`;
  const s = spawn(process.execPath, [path.join(import.meta.dirname, '../app/server.js')], { env: { ...process.env, PORT: port, DATA: dir, NO_WEATHER: '1' }, stdio: 'ignore' });
  try {
    for (let i = 0; ; i++) { try { await fetch(base + '/healthz'); break; } catch (e) { if (i > 80) throw e; await new Promise(r => setTimeout(r, 100)); } }
    let made = 0, seed = 1; const place = async (from, x = 0) => { const r = await fetch(base + '/api/place', { method: 'POST', headers: { cookie: 'nest=' + String(++made).padStart(36, '0'), 'x-forwarded-for': from, 'content-type': 'application/json' }, body: JSON.stringify({ nest: 1, kind: 'ribbon', x, y: -200, rot: 0, seed: seed++, hue: 2 }) }); return [r.status, (await r.json()).done]; };
    for (const from of ['2001:db8:1:aa01::1', '2001:db8:1:aa02:0:0:0:9', '2001:DB8:1:aaff::']) assert.equal((await place(from))[0], 200, from);
    assert.deepEqual(await place('2001:db8:1:aa03::1'), [429, true]); // the same home
    assert.equal((await place('2001:db8:1:ab00::1'))[0], 200); assert.equal((await place('2001:db8::1'))[0], 200); // two others
    for (let i = 0; i < 10; i++) assert.equal((await place('198.51.100.7', 700))[0], 422);
    assert.deepEqual(await place('198.51.100.7'), [429, undefined]); // told to wait, not that the day is over
    for (let i = 5; i < 30; i++) assert.equal((await place('203.0.113.' + i))[0], 200);
    assert.deepEqual(await place('203.0.113.99'), [429, undefined]);
  } finally { const over = new Promise(r => s.once('exit', r)); s.kill(); await over; rmSync(dir, { recursive: true, force: true }); }
});
test('too far out to land: the shortcut agrees with the full fall', () => {
  const P = build(60, 3), r = rng(12);
  for (let i = 0; i < 800; i++) { const kind = ['twig', 'ribbon', 'foil', 'feather', 'scrap'][i % 5], seed = Math.floor(r() * 1e9), len = lengthOf(kind, seed), x = (380 + len / 2 + r() * 300) * (i % 2 ? 1 : -1); assert.equal(settle({ kind, seed, len, x, y: -500 + r() * 700, rot: r() * 7 }, P).ok, false); }
});
test('an empty branch says when the wind emptied it', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'nest-')), port = 20000 + Math.floor(Math.random() * 30000), base = `http://127.0.0.1:${port}`;
  const start = async () => { const s = spawn(process.execPath, [path.join(import.meta.dirname, '../app/server.js')], { env: { ...process.env, PORT: port, DATA: dir, NO_WEATHER: '1' }, stdio: 'ignore' }); for (let i = 0; ; i++) { try { await fetch(base + '/healthz'); return s; } catch (e) { if (i > 80) throw e; await new Promise(r => setTimeout(r, 100)); } } };
  const stop = async s => { const over = new Promise(r => s.once('exit', r)); s.kill(); await over; }; let s = await start();
  try {
    const emptied = async () => (await (await fetch(base + '/api/state')).json()).emptied; assert.equal(await emptied(), null); await stop(s);
    const db = new DatabaseSync(path.join(dir, 'nest.db')); db.exec("UPDATE pieces SET gone=1000+id, why='wind'"); db.close(); s = await start(); assert.equal(await emptied(), 1012);
  } finally { await stop(s); rmSync(dir, { recursive: true, force: true }); }
});
