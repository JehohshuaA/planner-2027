// Builds private/topics.json from private/topics.txt, videos.json (chosen video ids) and reads.txt (chosen articles).
// Every article is opened and every video confirmed through YouTube's public oEmbed endpoint. Only links
// and titles are kept. Results are cached, so rerun it until it reports 0 unchecked.
import fs from 'node:fs';
import { topics, load, save, get, pool, dec } from './lib.mjs';
const vids = JSON.parse(fs.readFileSync('private/videos.json')), found = load('reads.json'), pages = load('pages.json'), meta = load('oembed.json');
const fix = JSON.parse(fs.readFileSync('private/overrides.json')); // {"url": "better title"} or {"url": null} to ban one
const prefix = {
  sp: x => `https://www.simplypsychology.org/${x}.html`, sep: x => `https://plato.stanford.edu/entries/${x}/`, iep: x => `https://iep.utm.edu/${x}/`,
  owid: x => `https://ourworldindata.org/${x}`, ibm: x => `https://www.ibm.com/think/topics/${x}`, hist: x => `https://www.history.com/topics/${x}`,
  natgeo: x => `https://education.nationalgeographic.org/resource/${x}/`, toah: x => `https://www.metmuseum.org/toah/hd/${x}/hd_${x}.htm`, cfr: x => `https://www.cfr.org/backgrounder/${x}`,
  'cfr-track': x => `https://www.cfr.org/global-conflict-tracker/conflict/${x}`, imf: x => `https://www.imf.org/en/Publications/fandd/issues/Series/Back-to-Basics/${x}`,
};
const expand = u => { const m = u.match(/^([a-z-]+):(?!\/\/)(.+)$/); return m ? prefix[m[1]](m[2]) : u; };
const host = u => new URL(u).hostname.replace(/^www\./, ''), norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const names = { 'simplypsychology.org': 'Simply Psychology', 'plato.stanford.edu': 'Stanford Encyclopedia of Philosophy', 'iep.utm.edu': 'Internet Encyclopedia of Philosophy', 'ourworldindata.org': 'Our World in Data', 'ibm.com': 'IBM', 'history.com': 'History.com', 'education.nationalgeographic.org': 'National Geographic', 'metmuseum.org': 'The Met', 'cfr.org': 'Council on Foreign Relations', 'imf.org': 'IMF', 'fs.blog': 'Farnam Street', 'nesslabs.com': 'Ness Labs', 'effectiviology.com': 'Effectiviology', 'daily.jstor.org': 'JSTOR Daily', 'bbc.co.uk': 'BBC', 'pbs.org': 'PBS', 'science.nasa.gov': 'NASA', 'paulgraham.com': 'Paul Graham', 'apa.org': 'American Psychological Association', 'economicshelp.org': 'Economics Help', 'practicalpie.com': 'Practical Psychology', 'helpfulprofessor.com': 'Helpful Professor', 'worldhistoryedu.com': 'World History Edu', 'historyguild.org': 'History Guild', 'historyhit.com': 'History Hit', 'about-history.com': 'About History', 'warontherocks.com': 'War on the Rocks', 'geopoliticalfutures.com': 'Geopolitical Futures', 'geographyrealm.com': 'Geography Realm', 'literariness.org': 'Literariness', 'interestingliterature.com': 'Interesting Literature', 'biblicalarchaeology.org': 'Biblical Archaeology Society', 'feedough.com': 'Feedough', 'steveblank.com': 'Steve Blank', 'earthsky.org': 'EarthSky', '1000wordphilosophy.com': '1000-Word Philosophy', 'themarginalian.org': 'The Marginalian', 'languagemagazine.com': 'Language Magazine', 'collabfund.com': 'Collaborative Fund', 'slatestarcodex.com': 'Slate Star Codex', 'oneusefulthing.org': 'One Useful Thing', 'anthropic.com': 'Anthropic', 'blackpast.org': 'BlackPast' };
const chosen = {};
for (const l of fs.readFileSync('private/reads.txt', 'utf8').split(/\r?\n/)) { if (!l || l[0] === '#') continue; const i = l.indexOf(' | '); (chosen[l.slice(0, i)] ??= []).push(...l.slice(i + 3).split(' ; ').map(u => expand(u.trim()))); }
const ts = topics(), unknown = Object.keys(chosen).filter(t => !ts.some(x => x.title === t)); if (unknown.length) throw Error('reads.txt has unknown topics: ' + unknown);
// Backup blog posts, each approved by hand.
const approved = 'nesslabs.com/neuroplasticity cognitive-debiasing-how-to-debias murder-of-kitty-genovese ingroup-outgroup cognitive-dissonance-and-change-blindness what-type-of-decision-maker classical-vs-operant dark-side-of-emotional productive-cognitive-load mental-model-supply-and-demand greek-gods-and-game different-meanings-of-monopoly new-old-antitrust the-tragedy-of-the-commons how-aztecs-reacted benin-bronzes-and rational-calendar death-of-the-russian-revolution eth-ec-s avoid-the-thucydides what-we-talk-about-when-we-talk-about-authoritarianism east-india-company-invented negative-political-campaigning john-calvin-religious dead-sea-scrolls-still how-far-does-the-periodic ever-evolving-periodic how-america-got-its-time-zones champollion-deciphers tales-history-cryptography ibm-competitive-advantage'.split(' ');
const backup = t => Object.entries(found).filter(([k]) => k.slice(k.indexOf('|') + 1) === t.title).flatMap(([, v]) => v).map(r => r.url).filter(u => approved.some(x => u.includes(x)));
const list = Object.fromEntries(ts.map(t => [t.title, [...new Set([...(chosen[t.title] || []), ...backup(t)])].filter(u => fix[u] !== null)]));

const end = Date.now() + 50e3, byHost = {};
for (const u of new Set(Object.values(list).flat())) if (!pages[u]) (byHost[host(u)] ??= []).push(u);
const checkPages = pool(Object.values(byHost).sort((a, b) => b.length - a.length), 25, us => pool(us, us.length > 12 ? 2 : 1, async u => {
  if (Date.now() > end) return;
  const r = await get(u, 12000), title = dec((r.t.match(/<meta[^>]+property=["']og:title["'][^>]+content="([^"]+)"/i) || r.t.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').replace(/\s+/g, ' ');
  const bad = r.s !== 200 || r.t.length < 2500 || !title || /not found|\b404\b|just a moment|access denied|domain for sale|^error/i.test(title);
  pages[u] = bad ? { bad: r.s || 'no answer' } : { title, url: r.url };
}));
const checkVideos = pool([...new Set(Object.values(vids).flat())].filter(i => !meta[i]), 4, async i => {
  if (Date.now() > end) return;
  const r = await get('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + i), 10000);
  if (r.s === 200) { const j = JSON.parse(r.t); meta[i] = { title: j.title, ch: j.author_name }; } else if ([400, 401, 403, 404].includes(r.s)) meta[i] = { bad: r.s };
});
await Promise.all([checkPages, checkVideos]); save('pages.json', pages); save('oembed.json', meta);

const entity = { mdash: '—', ndash: '–', bull: '•', rsquo: '’', lsquo: '‘', hellip: '…', laquo: '«', raquo: '»', middot: '·' };
const clean = s => s.replace(/\s+[:«]\s+\S+\.com$/, '').replace(/^(Language Log »|Think Classical:|John Graham-Cumming's blog:|Eclectica:) /, '').replace(/ [-|·] (1000-Word Philosophy|Matheus Po).*$/, '').replace(/\s+[|–—-]\s+(?=[^|–—-]{2,60}$)(?!.*\?).*$/, '').replace(/\s*\((Stanford|Internet) Encyclopedia.*\)$/, '').replace(/ \| Internet Encyclopedia.*$/, '').trim() || s;
// Some sites give every page the same title, so use the topic's name there.
const titleOf = (raw, t) => { const s = clean(raw.replace(/&(\w+);/g, (m, n) => entity[n] || m).replace(/\s*\| ?HISTORY$/, '')); return /^(bbc|lsa|gps|about)$/i.test(s) ? t.title : s; };
const out = ts.map(t => {
  const videos = (vids[t.title] || []).filter(i => meta[i]?.title).slice(0, 3).map(i => ({ title: meta[i].title, by: meta[i].ch, url: 'https://www.youtube.com/watch?v=' + i }));
  const reads = [], seen = new Set();
  for (const u of list[t.title]) { const p = pages[u]; if (reads.length < 2 && p?.title && !seen.has(p.url)) { seen.add(p.url); reads.push({ title: fix[u] || titleOf(p.title, t), by: names[host(u)] || host(u), url: u }); } }
  return { id: t.title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), title: t.title, cat: t.cat.id, videos, reads };
});
const categories = [...new Map(ts.map(t => [t.cat.id, { id: t.cat.id, name: t.cat.name }])).values()];
fs.writeFileSync('private/topics.json', JSON.stringify({ categories, topics: out }, null, 1));
const R = out.flatMap(t => t.reads), unchecked = Object.values(list).flat().filter(u => !pages[u]).length + Object.values(vids).flat().filter(i => !meta[i]).length;
console.log(`unchecked ${unchecked} | reads ${R.length}, Wikipedia ${R.filter(r => r.url.includes('wikipedia.org')).length} | topics with 3 videos ${out.filter(t => t.videos.length === 3).length}/365`);
console.log('reads missing:', out.filter(t => t.reads.length < 2).map(t => t.title).join('; ') || 'none');
if (process.argv[2] === 'bad') console.log(Object.entries(pages).filter(([, p]) => p.bad).map(([u, p]) => p.bad + ' ' + u).join('\n'));
