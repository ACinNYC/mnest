// Scraps are public and anonymous, so: six words, no links or contact details, no slurs or crude abuse.
const BAD = /n+[i1!]+[gq]{2,}|^f+[a@4]+g+(s|$|g?ot)|^k+[i1]+k+e+s?$|^sp[i1]cs?$|^ch[i1]nks?$|^tr[a@4]nn|r[e3]t[a@4]rd(s|ed|$)|c+u+n+ts?$|f+u+c+k|sh[i1]t|b[i1]tch|^wh[o0]re|^slut|^r[a@4]p([e3](d|s|r)?|[i1](ng|st)s?)$|^p[e3]d[o0]|^n[a@4]z[i1]|h[i1]tl[e3]r|p[o0]rn|^c[o0]ck(s|suck.*)?$|^d[i1]ck(s|head.*)$|^pu[s$]{2}y$|^kys$|^cum$|^dykes?$|wetback|^g[o0][o0]ks?$|^tw[a@]ts?$|^wank|^jizz/i;
export function checkWords(raw) {
  const text = String(raw ?? '').normalize('NFKC').replace(/[\p{C}\p{M}]/gu, '').replace(/\s+/g, ' ').trim();
  const words = text.split(' ').filter(Boolean);
  if (!words.length) return { error: 'Write something first.' };
  if (words.length > 6 || [...text].length > 48) return { error: 'Six words at most, and 48 letters.' };
  if (/https?:|www\.|\.(com|net|org|io|co|live|xyz|ru|gg|me|tv|app)\b|@|(\d[\s().-]*){7}/i.test(text)) return { error: 'No links, handles or phone numbers.' };
  if (words.some(w => BAD.test(w.replace(/[^\p{L}\p{N}@!$]/gu, ''))) || /^(\S )+\S$/.test(text) && BAD.test(text.replace(/ /g, '')) || /kill yourself|hang yourself/i.test(text)) return { error: 'The bird would not want that in the nest.' };
  return { text };
}
