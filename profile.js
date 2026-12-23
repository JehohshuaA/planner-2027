import * as S from './store.js';
import * as P from './plan.js';
import { authError, esc, toast } from './site.js';

const $ = s => document.querySelector(s), view = $('#view'), GOAL = 300;
let sub = null;
const day = iso => new Date(iso).toLocaleDateString('en', { day: 'numeric', month: 'long', year: 'numeric' });
const price = { monthly: 'Monthly, &#8358;1,200', yearly: 'Yearly, &#8358;10,000' };
const plural = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`;
const syncText = () => ({ local: 'Saved on this device', syncing: 'Syncing…', synced: 'Synced', offline: 'Offline, saved here', error: "Couldn't sync, saved here", full: 'Browser storage is full' })[S.status];

// The same counts the Recap uses, worked out from the saved ticks.
function stats() {
  const b = S.entries('b:'), r = S.entries('r:'), t = S.entries('td:'), per = {};
  for (const [k] of r) { const id = k.split(':')[1]; per[id] = (per[id] || 0) + 1; }
  const dates = [...b, ...r, ...t].map(([, v]) => v?.d).filter(Boolean);
  return {
    topics: Object.values(per).filter(n => n >= 5).length, chapters: b.length, todos: t.length,
    videos: r.filter(([k]) => /:v\d$/.test(k)).length, reads: r.filter(([k]) => /:r\d$/.test(k)).length,
    ...P.streaks(dates, P.localIso()),
  };
}

function progress() {
  const w = stats(), left = Math.max(0, GOAL - w.topics);
  const tiles = [[w.chapters, 'of 2,378 Bible chapters'], [w.videos, 'videos watched'], [w.reads, 'articles read'], [w.todos, 'to-dos done'], [w.best, 'day best streak'], [w.current, 'day current streak']];
  return `<div class="goal"><b>${w.topics}</b><div><p style="color:#fff;font-size:1.15rem;margin-bottom:4px"><strong>of ${GOAL} topics finished</strong></p>
    <p>${left ? `${plural(left, 'topic')} to go. A topic counts once all 3 videos and both articles are ticked.` : `You've passed ${GOAL}. Everything from here is extra.`}</p>
    <div class="bar" role="progressbar" aria-label="Progress toward ${GOAL} topics" aria-valuenow="${Math.min(100, Math.round(w.topics / GOAL * 100))}" aria-valuemin="0" aria-valuemax="100"><i style="width:${Math.min(100, w.topics / GOAL * 100)}%"></i></div></div></div>
    <div class="tiles">${tiles.map(([n, l]) => `<div class="tile"><b>${n.toLocaleString()}</b><span>${l}</span></div>`).join('')}</div>`;
}

function render() {
  const u = S.currentUser(), g = u ? S.guestCount() : 0;
  const head = u
    ? `<div class="who"><span class="avatar" aria-hidden="true">${esc((S.firstName() || u.email || '?')[0].toUpperCase())}</span><div style="min-width:0"><p class="eyebrow">Your profile</p><h1 class="big" style="margin-top:6px;font-size:clamp(1.8rem,4vw,2.8rem);overflow-wrap:anywhere">Hi ${esc(S.firstName() || 'there')}</h1><p class="muted" style="overflow-wrap:anywhere">${esc(u.email)}</p><p class="muted" id="syncstate">${syncText()}</p></div></div>`
    : `<div class="who"><span class="avatar" aria-hidden="true">?</span><div><p class="eyebrow">Your profile</p><h1 class="big" style="margin-top:6px">You're not signed in</h1><p class="muted">Your progress is saved in this browser only.</p></div>${S.syncAvailable ? '<div class="row" style="margin-left:auto"><a class="pill" href="login.html">Sign in</a><a class="pill dark" href="register.html">Create account</a></div>' : ''}</div>`;
  const active = S.isActive(sub);
  const plan = !u ? '' : active
    ? `<section class="panel" style="border:3px solid var(--ink);border-bottom:12px solid #e0ff00"><p class="eyebrow">Your plan</p><h2 style="margin-top:10px">${price[sub.plan]}</h2><p class="muted">Paid until ${day(sub.paid_until)}. ${sub.status === 'active' ? 'It renews on its own.' : "It won't renew, so you keep access until then."}</p><button data-act="manage" style="margin-top:12px">Manage or cancel</button></section>`
    : `<section class="panel" style="border:3px solid #ff9cff"><p class="eyebrow">Your plan</p><h2 style="margin-top:10px">${sub ? 'Your plan has ended' : 'No plan yet'}</h2><p class="muted">The Bible plan is free. Subscribe to unlock the 365 topics, your to-dos, the Recap and sync.</p><div class="row" style="margin-top:12px"><button class="main" data-act="checkout" data-plan="monthly">&#8358;1,200 a month</button><button data-act="checkout" data-plan="yearly">&#8358;10,000 a year</button></div></section>`;
  const syncBody = active
    ? '<p class="muted">Your progress syncs to every device where you sign in. It also syncs on its own every minute while the planner is open.</p><div class="row" style="margin-top:14px"><button data-act="sync">Sync now</button><button data-act="signout">Sign out</button></div><p class="small muted" style="margin-top:10px">Signing out also clears your data from this browser. It stays safe in your account.</p>'
    : '<p class="muted">Without a plan, your progress stays on this device and doesn\'t sync.</p><div class="row" style="margin-top:14px"><button data-act="signout">Sign out</button></div><p class="small muted" style="margin-top:10px">Signing out keeps your progress in this browser, ready to add back when you sign in again.</p>';
  const account = u ? `
    <section class="panel"><h2>Your name</h2><p class="muted">${S.firstName() ? 'This is what the planner calls you.' : 'What should the planner call you?'}</p><form class="stack" id="name" style="margin-top:10px"><label>First name<input name="name" autocomplete="given-name" maxlength="40" required value="${esc(S.firstName())}"></label><button class="main">Save name</button></form></section>
    <section class="panel"><h2>Sync</h2>${syncBody}</section>
    <section class="panel"><h2>Change password</h2><form class="stack" id="password"><label>New password<input type="password" name="password" minlength="8" autocomplete="new-password" required></label><button class="main">Save password</button></form></section>` : '';
  const adopt = g ? `<section class="panel" style="border:3px solid #ff9cff"><h2>Progress from before you signed in</h2><p class="muted">This browser has ${plural(g, 'saved item')} that aren't linked to an account. Add them only if they're yours.</p><button data-act="adopt" style="margin-top:12px">Add to my account</button></section>` : '';
  const backup = `<section class="panel"><h2>Backup</h2><p class="muted">Download everything as a file, or bring a backup file back in.</p><div class="row" style="margin-top:14px"><button data-act="export">Download backup</button><button data-act="import">Restore backup</button></div></section>`;
  const remove = u ? `<section class="panel danger-zone"><h2>Delete my account</h2><p class="muted">This permanently deletes your account and everything in it. Download a backup first if you want to keep your progress.</p><button class="danger" data-act="askdelete" style="margin-top:12px">Delete my account</button></section>` : '';
  view.innerHTML = `<section class="panel">${head}<div id="progress">${progress()}</div></section>${plan}${adopt}<div class="pgrid" style="margin-top:14px">${account}${backup}${remove}</div>`;
}

// Look up the plan, then draw. Paying unlocks syncing.
async function refresh() {
  sub = null;
  if (S.currentUser()) try { sub = await S.subscription(); } catch (e) { console.warn(e); }
  S.setPaid(S.isActive(sub)); render();
}
const go = async (b, body) => { b.disabled = true; try { location.href = (await S.billing(body)).url; } catch (e) { toast(e.message); b.disabled = false; } };
const actions = {
  checkout: b => go(b, { action: 'checkout', plan: b.dataset.plan }),
  manage: b => go(b, { action: 'manage' }),
  sync: () => S.sync(),
  signout: async () => { try { await S.signOut(); toast('Signed out'); } catch (e) { toast(e.message); } },
  adopt: () => { S.adoptGuest(); toast('Added to your account'); render(); },
  export: () => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([S.exportAll()], { type: 'application/json' }));
    a.download = `planner-2027-${P.localIso()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
  import: () => $('#file').click(),
  askdelete: () => $('#dialog').showModal(),
  close: () => $('#dialog').close(),
  dodelete: async () => { try { await S.deleteAccount(); $('#dialog').close(); toast('Account deleted'); } catch (e) { toast(e.message); } },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) actions[b.dataset.act](b); });
document.addEventListener('submit', async e => {
  if (e.target.id === 'name') {
    e.preventDefault(); const f = e.target, b = f.querySelector('button'); b.disabled = true;
    try { await S.setFirstName(new FormData(f).get('name')); render(); toast(`Thanks, ${S.firstName()}`); } catch (x) { toast(authError(x)); b.disabled = false; }
    return;
  }
  if (e.target.id !== 'password') return;
  e.preventDefault(); const f = e.target, b = f.querySelector('button'); b.disabled = true;
  try { await S.newPassword(new FormData(f).get('password')); f.reset(); toast('Password changed'); } catch (x) { toast(authError(x)); } finally { b.disabled = false; }
});
$('#file').addEventListener('change', async e => {
  const file = e.target.files[0]; if (!file) return;
  try { toast(`Restored ${plural(S.importAll(await file.text()), 'item')}`); } catch (x) { toast(x instanceof SyntaxError ? 'That file is not a planner backup.' : x.message); }
  e.target.value = '';
});

// A sync or a tick in another tab only changes the numbers, so leave anything half-typed alone.
await S.init(what => {
  if (what === 'user') refresh();
  else if (what === 'data') { const p = $('#progress'); if (p) p.innerHTML = progress(); }
  else if (what === 'status') { const s = $('#syncstate'); if (s) s.textContent = syncText(); }
}).catch(e => { console.error(e); toast("Couldn't reach your account. Showing what's saved here."); });
await refresh();
