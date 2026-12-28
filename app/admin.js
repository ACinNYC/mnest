// node admin.js scraps        list the scraps in the nest now
// node admin.js gone          list the scraps that have blown away, which /log still shows
// node admin.js remove <id> …  take pieces out of the nest (visitors see them go right away), or off the log if they have blown away
const [cmd, ...ids] = process.argv.slice(2), base = 'http://127.0.0.1:' + (process.env.PORT || 3000);
if (cmd === 'scraps') for (const p of (await (await fetch(base + '/api/state')).json()).pieces.filter(p => p.text)) console.log(p.id, new Date(p.placed).toLocaleString('en-US', { timeZone: 'America/New_York' }), p.text);
else if (cmd === 'gone') for (let next = ''; next != null;) { const s = await (await fetch(`${base}/api/log?show=gone${next && '&before=' + next}`)).json(); for (const p of s.events.filter(p => p.text)) console.log(p.id, new Date(p.at).toLocaleString('en-US', { timeZone: 'America/New_York' }), p.text); next = s.next; }
else if (cmd === 'remove') for (const id of ids) console.log(id, await (await fetch(base + '/admin/remove', { method: 'POST', body: JSON.stringify({ id: +id }) })).json());
else console.log('scraps | gone | remove <id> …');
