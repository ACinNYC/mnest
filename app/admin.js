// node admin.js scraps        list the scraps in the nest now
// node admin.js remove <id>   take one piece out of the nest (visitors see it go right away)
const [cmd, id] = process.argv.slice(2), base = 'http://127.0.0.1:' + (process.env.PORT || 3000);
if (cmd === 'scraps') for (const p of (await (await fetch(base + '/api/state')).json()).pieces.filter(p => p.text)) console.log(p.id, new Date(p.placed).toLocaleString('en-US', { timeZone: 'America/New_York' }), p.text);
else if (cmd === 'remove') console.log(await (await fetch(base + '/admin/remove', { method: 'POST', body: JSON.stringify({ id: +id }) })).json());
else console.log('scraps | remove <id>');
