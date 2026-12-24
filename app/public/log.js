// The log at /log: what was added and what the wind took. It never opens /events, so reading it doesn't count as being at the nest.
import * as A from './art.js';
const $ = id => document.getElementById(id), LABEL = { twig: 'Twig', ribbon: 'Ribbon', foil: 'Foil', feather: 'Feather', scrap: 'Scrap' };
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
const ny = o => { const f = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', ...o }); return t => f.format(t); };
const day = ny({ weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }), hour = ny({ hour: 'numeric', minute: '2-digit' });
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, key = e => `${e.at}-${e.id}-${e.what}`;
let show = 'all', events = [], next = null, nests = 1, seq = 0;

const night = () => document.documentElement.classList.toggle('night', A.dark(A.light(Date.now(), { cloud: 0, rain: 0 })));
function portrait(p) { const v = document.createElement('canvas'), g = v.getContext('2d'), k = Math.min(1.7, 150 / p.len); v.width = 168; v.height = 104; v.setAttribute('aria-hidden', 'true'); g.translate(84, 52); g.scale(k, k); A.drawPiece(g, { ...p, x: 0, y: 0, rot: p.kind === 'foil' ? 0 : -.22 }); return v; }
function because({ why, held, mph }) {
  if (mph == null) return 'The wind took it.'; const g = Math.round(mph);
  if (why === 'fell') return `Gusts reached ${g} mph and took what it was resting on, so it fell.`; if (held == null) return `The wind took it, with gusts to ${g} mph.`;
  return `${held < .28 ? 'It was loose, and' : held < .5 ? 'It was only resting there, and' : held < .75 ? 'It was tucked in, but' : 'It was woven in tight, but'} gusts reached ${g} mph.`;
}
function lasted(ms) {
  const m = Math.round(ms / 6e4), h = Math.floor(m / 60), d = Math.floor(h / 24); if (m < 1) return 'less than a minute';
  const [a, b] = d ? [plural(d, 'day'), h % 24 && plural(h % 24, 'hour')] : h ? [plural(h, 'hour'), m % 60 && plural(m % 60, 'minute')] : [plural(m, 'minute')];
  return b ? `${a}, ${b}` : a;
}
function entry(e) {
  const li = el('li', null, e.what), d = el('div'), time = el('time', hour(e.at) + (nests > 1 ? `, Nest ${e.nest}` : '')); time.dateTime = new Date(e.at).toISOString();
  d.append(e.text ? el('b', e.text, 'words') : el('b', e.starter ? 'Starter Twig' : LABEL[e.kind]),
    el('p', e.what === 'added' ? (e.starter ? 'On the branch from the start.' : e.text ? 'Scrap added.' : 'Added.') : `${e.text ? 'Scrap blew away.' : 'Blew away.'} ${because(e)} It lasted ${lasted(e.at - e.placed)}.`), time);
  li.append(portrait(e), d); return li;
}
function draw() {
  const box = document.createDocumentFragment(); let was, ul;
  for (const e of events) { const d = day(e.at); if (d !== was) { was = d; ul = el('ul'); box.append(el('h2', d), ul); } ul.append(entry(e)); }
  $('log').replaceChildren(box); $('older').hidden = !next;
  $('word').textContent = events.length ? '' : show === 'gone' ? 'The wind hasn’t taken anything yet.' : 'Nobody has added anything yet.';
}
// how: 'fresh' starts over, 'older' adds the next page, 'newer' puts anything new on top
async function load(how) {
  const my = ++seq; $('older').disabled = true;
  try {
    const r = await fetch(`/api/log?show=${show}${how === 'older' && next ? '&before=' + next : ''}`); if (!r.ok) throw new Error(r.status);
    const s = await r.json(); if (my !== seq) return;
    nests = s.nests; for (const k of ['added', 'gone', 'here']) $(k).textContent = s.totals[k].toLocaleString('en-US'); $('totals').hidden = false;
    if (how === 'older') { events.push(...s.events); next = s.next; }
    else { const top = events.length ? s.events.findIndex(e => key(e) === key(events[0])) : -1; if (how === 'newer' && top >= 0) events.unshift(...s.events.slice(0, top)); else { events = s.events; next = s.next; } }
    draw();
  } catch { if (my === seq) $('word').textContent = how === 'newer' ? $('word').textContent : 'Could not reach the log. Try again in a moment.'; }
  finally { if (my === seq) $('older').disabled = false; }
}
for (const b of document.querySelectorAll('#show button')) b.onclick = () => { show = b.dataset.show; for (const o of document.querySelectorAll('#show button')) o.setAttribute('aria-pressed', o === b); events = []; next = null; load('fresh'); };
$('older').onclick = () => load('older');
document.addEventListener('visibilitychange', () => { if (!document.hidden) { night(); load('newer'); } });
night(); await Promise.race([Promise.all(['17px Averia', '20px "Reenie Beanie"'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 2500))]).catch(() => {}); load('fresh');
