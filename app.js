import * as S from './store.js';
import * as P from './plan.js';

const $ = s => document.querySelector(s), view = $('#view');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const plural = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`;
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
const fmt = (iso, o = { weekday: 'long', month: 'long', day: 'numeric' }) => new Date(iso + 'T12:00').toLocaleDateString('en', o);
const short = i => fmt(P.isoOf(i), { month: 'short', day: 'numeric' });
const monthName = m => fmt(`2027-${String(m + 1).padStart(2, '0')}-01`, { month: 'long' });
const WPM = 220, open = new Set();
let bible, seq, topics, cats, byId, canonical, shown = null, signup = false, sent = null, search = '', lastToday = P.localIso();

/* ---------- what the saved data means ---------- */
const today = () => P.localIso();
const isDone = k => !!S.get(k);
const chapterName = c => `${bible.books[c.book].name === 'Psalms' ? 'Psalm' : bible.books[c.book].name} ${c.ch}`;
const order = () => P.repairOrder(S.get('set:order')?.ids, canonical);
const mode = () => S.get('set:order')?.mode || 'ordered';
let planKey, planCache;
const plan = () => {
  const r = S.get('set:rebase'), k = JSON.stringify(r);
  if (k !== planKey) { planKey = k; planCache = P.biblePlan(seq, r); }
  return planCache;
};
const items = t => [
  ...t.videos.map((x, i) => ({ ...x, kind: 'Video', slot: 'v' + i })),
  ...t.reads.map((x, i) => ({ ...x, kind: 'Read', slot: 'r' + i })),
].map(x => ({ ...x, key: `r:${t.id}:${x.slot}`, ...(S.get(`link:${t.id}:${x.slot}`) || {}) }));
const topicCount = t => items(t).filter(x => isDone(x.key)).length;
const finished = t => topicCount(t) === items(t).length;
const todos = () => S.entries('todo:').map(([k, v]) => ({ id: k.slice(5), ...v })).sort((a, b) => (a.date || '9').localeCompare(b.date || '9') || a.at - b.at);
const occurs = (t, iso) => !!t.date && (
  t.repeat === 'daily' ? iso >= t.date
    : t.repeat === 'weekly' ? iso >= t.date && (P.dayIndex(iso) - P.dayIndex(t.date)) % 7 === 0
      : t.date === iso);
const todoKey = (t, iso) => t.repeat ? `td:${t.id}:${iso}` : `td:${t.id}`;

/* ---------- pieces ---------- */
const bar = (a, b, label) => `<div class="bar" role="progressbar" aria-label="${esc(label)}" aria-valuenow="${pct(a, b)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${b ? a / b * 100 : 0}%"></i></div>`;
const tick = (key, label) => `<input type="checkbox" data-tick="${esc(key)}" aria-label="${esc(label)}"${isDone(key) ? ' checked' : ''}>`;
const chapters = cs => `<div class="chips">${cs.map(c => `<label class="chip">${tick('b:' + c.id, chapterName(c))}<span>${chapterName(c)}</span></label>`).join('')}</div>`;
const details = (k, summary, body, cls = '', sumCls = '') => `<details class="${cls}" data-open="${k}"${open.has(k) ? ' open' : ''}><summary class="${sumCls}">${summary}</summary>${open.has(k) ? body() : ''}</details>`;
function readLink(cs) {
  const runs = [];
  for (const c of cs) {
    const r = runs.at(-1);
    if (r && r.b === c.book && r.to === c.ch - 1) r.to = c.ch; else runs.push({ b: c.book, from: c.ch, to: c.ch });
  }
  return 'https://www.biblegateway.com/passage/?search=' + encodeURIComponent(runs.map(r => `${bible.books[r.b].name} ${r.from}${r.to > r.from ? '-' + r.to : ''}`).join('; '));
}
const resources = t => `<ul class="list">${items(t).map(x => `<li class="${isDone(x.key) ? 'done' : ''}">${tick(x.key, x.title)}<div class="grow"><a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.title)}</a><div class="muted small">${[x.kind, esc(x.by || ''), x.min ? x.min + ' min' : ''].filter(Boolean).join(' · ')}</div></div><button class="link" data-act="swap" data-topic="${t.id}" data-slot="${x.slot}" aria-label="Change link: ${esc(x.title)}">Change</button></li>`).join('')}</ul>${t.videos.length < 3 ? `<p class="small"><a href="https://www.youtube.com/results?search_query=${encodeURIComponent(t.title + ' explained')}" target="_blank" rel="noopener noreferrer">Find videos on YouTube</a></p>` : ''}`;
const delBtn = t => `<button class="link" data-act="del" data-id="${esc(t.id)}" aria-label="Delete: ${esc(t.title)}">Delete</button>`;
const todoRow = (t, iso) => {
  const k = todoKey(t, iso);
  return `<li class="${isDone(k) ? 'done' : ''}">${tick(k, t.title)}<div class="grow"><span class="t">${esc(t.title)}</span><div class="muted small">${t.repeat ? `Repeats ${esc(t.repeat)}` : t.date ? fmt(t.date, { month: 'short', day: 'numeric' }) : 'No date'}</div></div>${delBtn(t)}</li>`;
};
const todoForm = date => `<form class="form" data-form="todo"><input class="wide" name="title" required maxlength="300" placeholder="Add a to-do" aria-label="New to-do"><input type="date" name="date" value="${date}" aria-label="Date (optional)"><select name="repeat" aria-label="Repeat"><option value="">Once</option><option value="daily">Daily</option><option value="weekly">Weekly</option></select><button class="main">Add</button></form>`;

/* ---------- tabs ---------- */
const views = {
  today() {
    const now = today(), iso = shown || now, i = P.dayIndex(iso), inYear = i >= 0 && i < P.DAYS, isNow = iso === now;
    const cs = inYear ? plan()[i] : [], t = inYear ? byId.get(order()[i]) : null, td = todos().filter(x => occurs(x, iso));
    const keys = [...cs.map(c => 'b:' + c.id), ...(t ? items(t).map(x => x.key) : []), ...td.map(x => todoKey(x, iso))];
    const done = keys.filter(isDone).length, mins = Math.round(cs.reduce((s, c) => s + c.words, 0) / WPM);
    let h = `<div class="row between"><div><h1>${isNow ? 'Today' : fmt(iso, { weekday: 'long' })}</h1><p class="muted">${fmt(iso, { weekday: isNow ? 'long' : undefined, month: 'long', day: 'numeric', year: 'numeric' })}${inYear ? ` · Day ${i + 1} of ${P.DAYS}` : ''}</p></div><div class="row"><button data-act="day" data-by="-1" aria-label="Previous day">‹</button>${isNow ? '' : '<button data-act="now">Today</button>'}<button data-act="day" data-by="1" aria-label="Next day">›</button></div></div>`;
    if (keys.length) h += `<p>${done === keys.length ? '<strong>Everything is done.</strong>' : `${done} of ${keys.length} done`}</p>${bar(done, keys.length, 'Done this day')}`;
    if (i < 0) h += `<section class="card"><h2>${plural(-i, 'day')} until the plan starts</h2><p class="muted">Bible reading and topics begin January 1, 2027. You can add to-dos now, or look ahead.</p><button data-act="goto" data-iso="2027-01-01">See January 1</button></section>`;
    if (i >= P.DAYS) h += `<section class="card"><h2>The 2027 plan is over</h2><a class="btn" href="#recap">See your Recap</a></section>`;
    if (isNow) h += overdue(Math.max(0, Math.min(i, P.DAYS)), now);
    if (inYear) h += `<section class="card"><div class="row between"><h2>Bible</h2><span class="muted small">${cs.length ? `${plural(cs.length, 'chapter')} · about ${mins} min` : ''}</span></div>${cs.length ? chapters(cs) + `<div class="row" style="margin-top:12px"><a href="${esc(readLink(cs))}" target="_blank" rel="noopener noreferrer" class="btn">Read on Bible Gateway</a>${cs.every(c => isDone('b:' + c.id)) ? '' : `<button data-act="alldone" data-day="${i}">Mark all read</button>`}</div>` : '<p class="muted">No reading left on this day.</p>'}</section>`;
    if (t) h += `<section class="card hero"><div class="row between"><h2>${esc(t.title)}</h2><span class="muted small">${esc(cats.get(t.cat))}</span></div>${resources(t)}</section>`;
    return h + `<section class="card"><h2>To-dos</h2>${td.length ? `<ul class="list">${td.map(x => todoRow(x, iso)).join('')}</ul>` : '<p class="muted">Nothing planned for this day.</p>'}${todoForm(iso)}</section>`;
  },

  topics() {
    const n = P.dayIndex(today()), q = search.trim().toLowerCase(), done = topics.filter(t => finished(t)).length;
    const list = order().map((id, i) => ({ t: byId.get(id), i })).filter(({ t }) => !q || (t.title + ' ' + cats.get(t.cat)).toLowerCase().includes(q));
    const byCat = [...cats].map(([id, name]) => {
      const a = topics.filter(t => t.cat === id), d = a.filter(t => finished(t)).length;
      return `<div class="hbar"><span>${esc(name)}</span><div class="bar"><i style="width:${d / a.length * 100}%"></i></div><output>${d}/${a.length}</output></div>`;
    }).join('');
    const rows = list.map(({ t, i }) => details('topic:' + t.id, `<span class="grow"><span class="t">${esc(t.title)}</span> <span class="muted small">${esc(cats.get(t.cat))}</span></span><span class="when">${topicCount(t)}/${items(t).length} · ${short(i)}</span>`, () => resources(t), '', i === n ? 'cur' : '')).join('');
    return `<h1>Topics</h1><p class="muted">${done} of ${topics.length} finished. A topic is finished when all 3 videos and 2 reads are ticked.</p>${bar(done, topics.length, 'Topics finished')}
    <div class="row" style="margin-top:16px"><div class="seg" role="group" aria-label="Topic order"><button data-act="order" data-mode="ordered" aria-pressed="${mode() === 'ordered'}">Ordered</button><button data-act="order" data-mode="shuffled" aria-pressed="${mode() === 'shuffled'}">Shuffled</button></div>${mode() === 'shuffled' ? '<button data-act="order" data-mode="shuffled">Shuffle again</button>' : ''}<span class="muted small">Past days and topics you've started stay put.</span></div>
    <section class="card"><h2>By category</h2>${byCat}</section>
    <section class="card"><input type="search" id="q" style="width:100%" placeholder="Search topics or categories" aria-label="Search topics" value="${esc(search)}">${rows || '<p class="muted">No topics match.</p>'}</section>`;
  },

  bible() {
    const p = plan(), n = P.dayIndex(today()), count = x => seq.filter(c => c.pass === x && isDone('b:' + c.id)).length, a = count(1), b = count(2);
    const months = Array.from({ length: 12 }, (_, m) => {
      const days = p.map((cs, i) => ({ cs, i })).filter(({ i }) => +P.isoOf(i).slice(5, 7) === m + 1), all = days.flatMap(d => d.cs);
      return details('month:' + m, `<h2>${monthName(m)}</h2><span class="when">${all.filter(c => isDone('b:' + c.id)).length}/${all.length}</span>`,
        () => days.map(({ cs, i }) => `<h3${i === n ? ' style="color:var(--acc)"' : ''}>${fmt(P.isoOf(i), { weekday: 'short', month: 'short', day: 'numeric' })}</h3>${cs.length ? chapters(cs) : '<p class="muted small">Moved to later days</p>'}`).join(''), 'card');
    }).join('');
    return `<h1>Bible</h1><p class="muted">All 1,189 chapters, twice, with each day balanced by length.</p>
    <section class="card"><div class="row between"><h2>First reading</h2><span class="muted small">${a} of 1,189</span></div><p class="muted small">Genesis to Revelation, January 1 to July 2</p>${bar(a, 1189, 'First reading')}
    <div class="row between" style="margin-top:18px"><h2>Second reading</h2><span class="muted small">${b} of 1,189</span></div><p class="muted small">July 3 to December 31. Starts with John, then follows Israel's story with each prophet beside the kings of the time, then the other Gospels, Acts, the letters and Revelation. Psalms are spread through the half-year.</p>${bar(b, 1189, 'Second reading')}</section>${months}`;
  },

  todos() {
    const now = today(), all = todos(), rep = all.filter(t => t.repeat), once = all.filter(t => !t.repeat), rest = rep.filter(t => !occurs(t, now));
    const sec = (name, xs) => xs.length ? `<section class="card"><h2>${name}</h2><ul class="list">${xs.map(t => todoRow(t, now)).join('')}</ul></section>` : '';
    return `<h1>To-dos</h1><section class="card"><h2>Add a to-do</h2>${todoForm(now)}<p class="muted small">Clear the date to keep it as an undated to-do.</p></section>${all.length ? '' : '<p class="muted">You have no to-dos yet.</p>'}
    ${sec('To do', once.filter(t => !isDone(todoKey(t))))}${sec('Repeats, due today', rep.filter(t => occurs(t, now)))}
    ${rest.length ? `<section class="card"><h2>Repeats, not due today</h2><ul class="list">${rest.map(t => `<li><div class="grow">${esc(t.title)}<div class="muted small">Repeats ${esc(t.repeat)}, from ${fmt(t.date, { month: 'short', day: 'numeric' })}</div></div>${delBtn(t)}</li>`).join('')}</ul></section>` : ''}
    ${sec('Done', once.filter(t => isDone(todoKey(t))))}`;
  },

  recap() {
    const w = stats();
    if (!w.total) return `<h1>2027 Recap</h1><section class="card"><h2>Nothing to show yet</h2><p class="muted">Your numbers build up here as you tick things off, all year long.</p><a class="btn" href="#today">Go to Today</a></section>`;
    const max = Math.max(1, ...w.perDay), level = n => n ? Math.max(1, Math.ceil(n / max * 4)) : 0, lead = new Date(Date.UTC(2027, 0, 1)).getUTCDay();
    let heat = '';
    for (let c = 0; c < 53; c++) {
      const week = Array.from({ length: 7 }, (_, r) => c * 7 + r - lead), first = week.find(i => i >= 0 && i < 365 && P.isoOf(i).endsWith('-01'));
      heat += `<span>${first === undefined ? '' : fmt(P.isoOf(first), { month: 'short' })}</span>` + week.map(i => i < 0 || i >= 365 ? '<i style="visibility:hidden"></i>' : `<i class="l${level(w.perDay[i])}" data-tip="${short(i)}: ${w.perDay[i]} done"></i>`).join('');
    }
    const top = w.cats.filter(c => c.n);
    const tiles = [[w.chapters, 'of 2,378 chapters'], [w.topics, 'of 365 topics finished'], [w.videos, 'videos watched'], [w.reads, 'articles read'], [w.todos, 'to-dos done'], [w.best, 'day best streak'], [w.current, 'day current streak'], [w.active, 'active days']];
    return `<div class="row between"><div><h1>2027 Recap</h1><p class="muted">${P.dayIndex(today()) >= P.DAYS ? 'Your year, complete.' : 'Your year so far.'}</p></div><div class="row"><button class="main" data-act="story">Play it</button><button data-act="share">Share</button></div></div>
    <div class="tiles">${tiles.map(([n, l]) => `<div class="tile"><b>${n.toLocaleString()}</b><span>${l}</span></div>`).join('')}</div>
    <section class="card"><h2>Every day of the year</h2><p class="muted small">Things ticked off per day</p><div class="heatwrap" tabindex="0" role="group" aria-label="Activity calendar. Monthly totals are in the table below."><div class="heat" aria-hidden="true">${heat}</div></div><div class="legend">Less ${[0, 1, 2, 3, 4].map(l => `<i style="background:var(--h${l})"></i>`).join('')} More</div>
    ${details('months', 'Show totals by month', () => `<table><tr><th>Month</th><th>Done</th></tr>${w.months.map((n, m) => `<tr><td>${monthName(m)}</td><td>${n}</td></tr>`).join('')}</table>`)}</section>
    ${top.length ? `<section class="card"><h2>What you explored most</h2><p class="muted small">Videos and reads finished, by category</p>${top.map(c => `<div class="hbar"><span>${esc(c.name)}</span><div class="track"><i style="width:${c.n / top[0].n * 100}%"></i></div><output>${c.n}</output></div>`).join('')}</section>` : ''}`;
  },

  account() {
    const u = S.currentUser(), g = S.guestCount();
    const backup = `<section class="card"><h2>Backup</h2><p class="muted">Download everything as a file, or bring a file back in.</p><div class="row"><button data-act="export">Download backup</button><button data-act="import">Restore backup</button><input type="file" id="file" accept=".json,application/json" hidden></div></section>`;
    if (!S.syncAvailable) return `<h1>Account</h1><section class="card"><h2>Saved on this device only</h2><p class="muted">Accounts aren't switched on for this copy yet. The README explains the free setup.</p></section>${backup}`;
    if (u) return `<h1>Account</h1><section class="card"><h2>${esc(u.email)}</h2><p class="muted">${syncText()}</p><div class="row"><button data-act="sync">Sync now</button><button data-act="signout">Sign out</button></div><p class="muted small">Signing out also clears your data from this browser.</p></section>${g ? `<section class="card"><h2>Progress from before you signed in</h2><p class="muted">This browser has ${plural(g, 'saved item')} not linked to an account. Add this only if it's yours.</p><button data-act="adopt">Add to my account</button></section>` : ''}${backup}<section class="card"><h2>Delete my account</h2><p class="muted">Permanently deletes your account and everything in it. Download a backup first if you want to keep it.</p><button class="danger" data-act="askdelete">Delete my account</button></section>`;
    if (sent) return `<h1>Check your email</h1><section class="card" role="status"><p>We sent a confirmation link to <b>${esc(sent.email)}</b>. Open it to finish creating your account.</p><p class="muted">Can't find it? Give it a few minutes and check your spam folder. If you already had an account with this email, just sign in.</p><div class="row"><button id="resend" data-act="resend" ${resendWait() ? 'disabled' : ''}>${resendText()}</button><button class="link" data-act="tosignin">Go to sign in</button></div></section>${backup}`;
    return `<h1>${signup ? 'Create an account' : 'Sign in'}</h1><section class="card"><p class="muted">Sign in to keep your progress on all your devices. Other users can't see it.</p><form class="stack" data-form="auth"><label>Email<input type="email" name="email" autocomplete="email" required></label><label>Password<input type="password" name="password" minlength="8" autocomplete="${signup ? 'new' : 'current'}-password" required></label>${signup ? '<label class="check"><input type="checkbox" name="consent" required><span>I\'m 16 or older, and I agree to my email, to-dos and progress being stored, including Bible reading, which may show my religious beliefs. I\'ve read the <a href="privacy.html" target="_blank">privacy page</a>.</span></label>' : ''}<button class="main">${signup ? 'Create account' : 'Sign in'}</button></form><div class="row"><button class="link" data-act="toggleauth">${signup ? 'I already have an account' : 'Create an account'}</button>${signup ? '' : '<button class="link" data-act="forgot">Forgot password</button>'}</div></section>${backup}`;
  },
};

function overdue(i, now) {
  const cs = plan().slice(0, i).flat().filter(c => !isDone('b:' + c.id));
  const ts = order().slice(0, i).map((id, d) => ({ t: byId.get(id), d })).filter(({ t }) => !finished(t));
  const td = todos().filter(t => !t.repeat && t.date && t.date < now && !isDone(todoKey(t)));
  const parts = [cs.length && plural(cs.length, 'chapter'), ts.length && plural(ts.length, 'topic'), td.length && plural(td.length, 'to-do')].filter(Boolean);
  if (!parts.length) return '';
  return `<section class="card warn">${details('overdue', `<h2>Overdue: ${parts.join(', ')}</h2><span class="when">${open.has('overdue') ? 'Hide' : 'Show'}</span>`, () =>
    (td.length ? `<ul class="list">${td.map(t => todoRow(t, now)).join('')}</ul>` : '')
    + (cs.length ? `<h3>Bible</h3>${chapters(cs.slice(0, 60))}${cs.length > 60 ? `<p class="small">and ${cs.length - 60} more</p>` : ''}${i < P.DAYS ? '<p><button data-act="respread">Spread over the remaining days</button></p>' : ''}` : '')
    + (ts.length ? `<h3>Topics</h3><ul class="list">${ts.map(({ t, d }) => `<li><div class="grow">${esc(t.title)} <span class="small muted">${topicCount(t)}/${items(t).length}</span></div><button class="link" data-act="goto" data-iso="${P.isoOf(d)}">Open ${short(d)}</button></li>`).join('')}</ul>` : ''))}</section>`;
}

function stats() {
  const b = S.entries('b:'), r = S.entries('r:').filter(([k]) => byId.has(k.split(':')[1])), t = S.entries('td:');
  const dates = [...b, ...r, ...t].map(([, v]) => v.d).filter(Boolean), perDay = Array(365).fill(0), months = Array(12).fill(0), byCat = {};
  for (const d of dates) { const i = P.dayIndex(d); if (i >= 0 && i < 365) { perDay[i]++; months[+d.slice(5, 7) - 1]++; } }
  for (const [k] of r) { const c = byId.get(k.split(':')[1]).cat; byCat[c] = (byCat[c] || 0) + 1; }
  const most = Math.max(...months);
  return {
    total: dates.length, chapters: b.length, todos: t.length, active: new Set(dates).size, perDay, months,
    videos: r.filter(([k]) => /:v\d$/.test(k)).length, reads: r.filter(([k]) => /:r\d$/.test(k)).length,
    topics: topics.filter(x => finished(x)).length, ...P.streaks(dates, today()),
    bestMonth: most ? monthName(months.indexOf(most)) : '', most,
    cats: [...cats].map(([id, name]) => ({ name, n: byCat[id] || 0 })).sort((x, y) => y.n - x.n),
  };
}

let slide = 0;
function story() {
  const w = stats(), s = [
    ['You read', w.chapters, `Bible ${w.chapters === 1 ? 'chapter' : 'chapters'}, ${pct(w.chapters, 2378)}% of two full readings.`],
    ['You finished', w.topics, `${w.topics === 1 ? 'topic' : 'topics'}, with ${plural(w.videos, 'video')} and ${plural(w.reads, 'article')} along the way.`],
  ];
  if (w.cats[0].n) s.push(['You explored this most', w.cats[0].name, `${w.cats[0].n.toLocaleString()} videos and reads finished.`]);
  s.push(['Your longest streak was', w.best, w.best === 1 ? 'day.' : 'days in a row.']);
  if (w.bestMonth) s.push(['Your biggest month was', w.bestMonth, `${plural(w.most, 'thing')} done.`]);
  s.push(['All together', w.total, `${w.total === 1 ? 'thing' : 'things'} ticked off across ${plural(w.active, 'day')}.`]);
  slide = Math.max(0, Math.min(slide, s.length - 1));
  const [before, big, after] = s[slide], d = $('#dialog');
  d.className = 'story'; d.setAttribute('aria-label', '2027 Recap');
  d.innerHTML = `<div class="dots" aria-hidden="true">${s.map((_, i) => `<i class="${i <= slide ? 'on' : ''}"></i>`).join('')}</div><div class="slide" aria-live="polite"><span>${before}</span><b class="${typeof big === 'string' ? 'words' : ''}">${esc(big.toLocaleString())}</b><span>${esc(after)}</span></div><div class="row between"><button data-act="slide" data-by="-1"${slide ? '' : ' disabled'}>Back</button><button data-act="close">Close</button>${slide < s.length - 1 ? '<button data-act="slide" data-by="1" id="next">Next</button>' : ''}</div>`;
  if (!d.open) d.showModal();
  ($('#next') || d.querySelector('[data-act=close]')).focus();
}

/* ---------- drawing ---------- */
const syncText = () => ({ local: 'Saved on this device', syncing: 'Syncing…', synced: 'Synced', offline: 'Offline, saved here', error: "Couldn't sync, saved here", full: 'Browser storage is full' })[S.status];
const drawSync = () => {
  const s = $('#sync'), mine = S.currentUser() || !S.syncAvailable;
  s.textContent = mine || S.status === 'full' ? syncText() : 'Sign in'; s.href = mine ? '#account' : 'login.html';
};
const tab = () => { const h = location.hash.slice(1); return Object.hasOwn(views, h) ? h : 'today'; };
function draw(keep = true) {
  const a = document.activeElement, inside = keep && view.contains(a);
  const sel = !inside ? null : a.dataset.tick ? `[data-tick="${CSS.escape(a.dataset.tick)}"]` : a.id ? '#' + a.id : null, pos = sel === '#q' ? a.selectionStart : 0;
  // keep anything half-typed when a sync or tick redraws the page
  const typed = keep ? [...view.querySelectorAll('form [name]')].map(e => [e.form.dataset.form, e.name, e.value, e === a]) : [];
  view.innerHTML = views[tab()]();
  for (const [f, n, v, focused] of typed) {
    const e = view.querySelector(`form[data-form="${f}"] [name="${n}"]`);
    if (e) { e.value = v; if (focused) e.focus({ preventScroll: true }); }
  }
  const el = sel && view.querySelector(sel);
  if (el) { el.focus({ preventScroll: true }); if (el.id === 'q') el.setSelectionRange(pos, pos); }
  for (const l of document.querySelectorAll('.tabs a')) l.hash === '#' + tab() ? l.setAttribute('aria-current', 'page') : l.removeAttribute('aria-current');
  drawSync();
}
let toastTimer;
const toast = m => { const t = $('#toast'); t.textContent = m; t.className = 'on'; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.className = ''; }, 3500); };
function dialogForm(title, body, name) {
  const d = $('#dialog'); d.className = ''; d.setAttribute('aria-label', title);
  d.innerHTML = `<h2>${title}</h2><form class="stack" data-form="${name}">${body}<div class="row"><button class="main">Save</button><button type="button" data-act="close">Cancel</button></div></form>`;
  d.showModal(); return d;
}

let swapping;
// Supabase sends one email a minute per address, so the resend button waits it out.
const resendWait = () => Math.max(0, Math.ceil((sent.until - Date.now()) / 1000));
const resendText = () => resendWait() ? `Send again in ${resendWait()}s` : 'Send again';
setInterval(() => { const b = $('#resend'); if (b && sent) { b.disabled = resendWait() > 0; b.textContent = resendText(); } }, 1000);
const showSent = (email, seconds) => { sent = { email, until: Date.now() + seconds * 1000 }; draw(); };
const secondsLeft = e => +/after (\d+) second/.exec(e.message)?.[1] || 0;
const authError = e => secondsLeft(e) ? `An email was just sent. Check your inbox, or try again in ${secondsLeft(e)} seconds.`
  : e.code === 'over_email_send_rate_limit' ? 'Too many emails have been sent. Please try again in an hour.' : e.message;
const actions = {
  day: b => {
    const by = b.dataset.by, next = P.isoOf(P.dayIndex(shown || today()) + +by);
    shown = next === today() ? null : next; draw(false); view.querySelector(`[data-act=day][data-by="${by}"]`)?.focus();
  },
  now: () => { shown = null; draw(false); },
  goto: b => { shown = b.dataset.iso; draw(false); scrollTo(0, 0); },
  alldone: b => S.set(Object.fromEntries(plan()[+b.dataset.day].filter(c => !isDone('b:' + c.id)).map(c => ['b:' + c.id, { d: today() }]))),
  order: b => {
    const n = P.dayIndex(today()), m = b.dataset.mode;
    S.set({ 'set:order': { mode: m, ids: P.reorder(order(), canonical, m, (id, i) => i <= n || topicCount(byId.get(id)) > 0) } });
    toast(m === 'shuffled' ? 'Upcoming topics shuffled' : 'Upcoming topics back in order');
  },
  respread: () => {
    S.set({ 'set:rebase': { from: P.dayIndex(today()), ids: seq.filter(c => !isDone('b:' + c.id)).map(c => c.id) } });
    toast('Unread chapters spread through December 31');
  },
  del: b => { S.set({ ['todo:' + b.dataset.id]: null }); toast('To-do deleted'); },
  swap: b => {
    const t = byId.get(b.dataset.topic), x = items(t).find(i => i.slot === b.dataset.slot);
    swapping = `link:${t.id}:${x.slot}`;
    const d = dialogForm('Change this link', `<label>Title<input name="title" required maxlength="200" value="${esc(x.title)}"></label><label>Link<input type="url" name="url" required maxlength="2000" value="${esc(x.url)}"></label>`, 'swap');
    if (S.get(swapping)) d.querySelector('.row').insertAdjacentHTML('beforeend', '<button type="button" data-act="unswap">Use the original</button>');
  },
  unswap: () => { S.set({ [swapping]: null }); $('#dialog').close(); },
  close: () => $('#dialog').close(),
  story: () => { slide = 0; story(); },
  slide: b => { slide += +b.dataset.by; story(); },
  share: async () => {
    const w = stats(), text = `My 2027 ${P.dayIndex(today()) >= P.DAYS ? 'recap' : 'so far'}: ${plural(w.chapters, 'Bible chapter')}, ${plural(w.topics, 'topic')} finished, ${plural(w.videos, 'video')}, ${plural(w.reads, 'article')} and a best streak of ${plural(w.best, 'day')}.`;
    try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); toast('Summary copied'); } } catch (e) { if (e.name !== 'AbortError') toast("Couldn't share"); }
  },
  export: () => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([S.exportAll()], { type: 'application/json' }));
    a.download = `planner-2027-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
  import: () => $('#file').click(),
  sync: () => S.sync(),
  adopt: () => { S.adoptGuest(); toast('Added to your account'); },
  signout: async () => { try { await S.signOut(); sent = null; } catch (e) { toast(e.message); } },
  askdelete: () => {
    const d = $('#dialog'); d.className = ''; d.setAttribute('aria-label', 'Delete account');
    d.innerHTML = '<h2>Delete your account?</h2><p>Your progress, to-dos and login will be gone for good.</p><div class="row"><button class="danger" data-act="dodelete">Delete account</button><button data-act="close">Keep account</button></div>';
    d.showModal();
  },
  dodelete: async () => { try { await S.deleteAccount(); $('#dialog').close(); toast('Account deleted'); } catch (e) { toast(e.message); } },
  tosignin: () => { sent = null; signup = false; draw(); },
  resend: async b => {
    b.disabled = true;
    const { email } = sent;
    try { await S.resend(email); showSent(email, 60); toast('Sent again'); } catch (e) { showSent(email, secondsLeft(e)); toast(authError(e)); }
  },
  toggleauth: () => { signup = !signup; draw(); },
  forgot: async () => {
    const e = view.querySelector('[name=email]'); if (!e.reportValidity()) return;
    try { await S.forgot(e.value); toast('Check your email for a reset link'); } catch (x) { toast(authError(x)); }
  },
};
const forms = {
  todo: f => {
    const title = f.get('title').trim(), repeat = f.get('repeat'), date = f.get('date') || (repeat ? today() : '');
    if (!title) return;
    view.querySelector('[data-form=todo] [name=title]').value = '';
    S.set({ ['todo:' + crypto.randomUUID()]: { title, date, repeat, at: Date.now() } });
    view.querySelector('[data-form=todo] [name=title]').focus();
  },
  swap: f => {
    if (!/^https?:\/\//i.test(f.get('url'))) return toast('Use a link that starts with https://');
    S.set({ [swapping]: { title: f.get('title').trim(), url: f.get('url'), by: '', min: 0 } }); $('#dialog').close();
  },
  auth: async f => {
    const email = f.get('email'), b = view.querySelector('[data-form=auth] .main'); b.disabled = true;
    try {
      if (!signup) await S.signIn(email, f.get('password'));
      else if (!(await S.signUp(email, f.get('password'))).session) showSent(email, 60);
    } catch (e) {
      if (signup && secondsLeft(e)) showSent(email, secondsLeft(e));
      else if (e.code === 'email_not_confirmed') showSent(email, 0);
      else toast(authError(e));
    } finally { b.disabled = false; }
  },
  recovery: async f => { try { await S.newPassword(f.get('password')); $('#dialog').close(); toast('Password changed'); } catch (e) { toast(e.message); } },
};

document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) actions[b.dataset.act](b); });
document.addEventListener('submit', e => { const f = e.target.dataset.form; if (f) { e.preventDefault(); forms[f](new FormData(e.target)); } });
document.addEventListener('change', async e => {
  if (e.target.dataset.tick) S.set({ [e.target.dataset.tick]: e.target.checked ? { d: today() } : null });
  if (e.target.id === 'file' && e.target.files[0]) {
    try { toast(`Restored ${plural(S.importAll(await e.target.files[0].text()), 'item')}`); } catch (x) { toast(x instanceof SyntaxError ? 'That file is not a planner backup.' : x.message); }
  }
});
document.addEventListener('input', e => { if (e.target.id === 'q') { search = e.target.value; draw(); } });
document.addEventListener('toggle', e => {
  const k = e.target.dataset?.open;
  if (!k || open.has(k) === e.target.open) return;
  e.target.open ? open.add(k) : open.delete(k);
  draw(); view.querySelector(`[data-open="${k}"] summary`)?.focus({ preventScroll: true });
}, true);
document.addEventListener('pointerover', e => {
  const t = e.target.dataset?.tip, p = $('#tip'); p.hidden = !t;
  if (t) { p.textContent = t; p.style.left = Math.min(e.clientX + 10, innerWidth - 130) + 'px'; p.style.top = e.clientY - 38 + 'px'; }
});
addEventListener('hashchange', () => { draw(false); scrollTo(0, 0); view.focus({ preventScroll: true }); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && today() !== lastToday) { lastToday = today(); draw(); } });

try {
  const load = async f => { const r = await fetch(f); if (!r.ok) throw Error(f); return r.json(); };
  const [b, t] = await Promise.all([load('data/bible.json'), load('data/topics.json')]);
  bible = b; seq = P.readingSequence(b); topics = t.topics;
  cats = new Map(t.categories.map(c => [c.id, c.name])); byId = new Map(topics.map(x => [x.id, x])); canonical = topics.map(x => x.id);
  const n = P.dayIndex(today());
  open.add('month:' + (n >= 0 && n < P.DAYS ? +today().slice(5, 7) - 1 : 0));
  let ready = false;
  const onChange = what => {
    if (what === 'recovery') return dialogForm('Choose a new password', '<label>New password<input type="password" name="password" minlength="8" autocomplete="new-password" required></label>', 'recovery');
    if (!ready) return;
    if (what === 'status' && tab() !== 'account') drawSync(); else draw();
  };
  await S.init(onChange).catch(e => { console.error(e); toast("Couldn't reach your account. Showing what's saved here."); });
  ready = true; draw(false);
} catch (e) {
  console.error(e);
  view.innerHTML = '<section class="card"><h2>The planner didn\'t load</h2><p>Check your connection and reload the page.</p></section>';
}
