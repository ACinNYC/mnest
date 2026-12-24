// What happens to a nest over time: wind, the bird, eggs, chicks, leaving. No I/O here, so it can be tested fast.
import { contacts, hold, coverage, resettle } from './public/physics.js';
export const DAY = 864e5;
const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export function ny(ts) { const o = Object.fromEntries(fmt.formatToParts(ts).map(p => [p.type, p.value])); return { date: `${o.year}-${o.month}-${o.day}`, hour: +o.hour + o.minute / 60 }; }
export const morning = (ts, days, hour) => { const t = ts + days * DAY; return t + (hour - ny(t).hour) * 36e5; };

export const newNest = (n, now, rand = Math.random) => ({ n, started: now, ended: null, eggs: 0, stage: 'building', bird: Math.floor(rand() * 4), need: .66 + rand() * .12, plan: null });
export function sturdiness(pieces) {
  if (pieces.length < 30) return 0;
  return coverage(pieces) * .7 + .3 * pieces.reduce((s, p) => s + hold(p, pieces), 0) / pieces.length;
}
// Called every minute. Returns true if the nest changed.
export function step(nest, pieces, now, wx, rand = Math.random) {
  const h = ny(now).hour;
  if (nest.stage === 'building') {
    if (now - nest.started < 2 * DAY || h < 7.5 || h > 16 || wx.rain > .5 || wx.gust > 30 || rand() > 1 / 150 || sturdiness(pieces) < nest.need) return false;
    const eggs = [], n = 3 + Math.floor(rand() * 2), first = 2 + Math.floor(rand() * 3);
    for (let i = 0; i < n; i++) eggs.push(morning(now, first + i, 7 + rand() * 3));
    const hatch = morning(eggs[n - 1], 11 + Math.floor(rand() * 3), 6.5 + rand() * 2);
    nest.plan = { bird: now, eggs, hatch, leave: morning(hatch, 13 + Math.floor(rand() * 3), 8 + rand() * 2) };
    nest.stage = 'bird'; return true;
  }
  const p = nest.plan, was = nest.stage + nest.eggs;
  nest.eggs = p.eggs.filter(t => t <= now).length;
  nest.stage = now >= p.leave ? 'done' : now >= p.hatch ? 'chicks' : nest.eggs ? 'eggs' : 'bird';
  return was !== nest.stage + nest.eggs;
}
// What visitors may know. Nothing about when things will happen.
export const publicNest = (nest, now) => ({ n: nest.n, started: nest.started, ended: nest.ended, stage: nest.stage, species: nest.stage === 'building' ? null : nest.bird, eggs: nest.plan ? nest.plan.eggs.filter(t => t <= now).length : 0,
  age: nest.plan && now >= nest.plan.hatch ? Math.min(1, (now - nest.plan.hatch) / (nest.plan.leave - nest.plan.hatch)) : 0 });

// A gust takes up to three of the loosest pieces; anything they held up falls to a new rest, or is lost too.
// held: how firmly each piece the wind took had been sitting. Pieces in gone but not in held fell because their support went.
export function gust(pieces, mph, rand = Math.random) {
  const grip = (mph - 14) / 45; if (mph < 18) return null;
  const gone = pieces.map(p => [hold(p, pieces) * (p.kind === 'twig' || p.kind === 'foil' ? 1.15 : 1), p]).filter(([h]) => h < grip && rand() < .22).sort((a, b) => a[0] - b[0]).slice(0, 3).map(x => x[1].id), held = Object.fromEntries(pieces.filter(p => gone.includes(p.id)).map(p => [p.id, hold(p, pieces)]));
  if (!gone.length) return null;
  const { moved, lost } = resettle(pieces.filter(p => !gone.includes(p.id)));
  return { gone: [...gone, ...lost], moved, held };
}
export { contacts };
