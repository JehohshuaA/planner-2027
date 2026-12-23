// Saves to this browser first, then syncs to Supabase when signed in. Newest change to each key wins.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
export const syncAvailable = !!(SUPABASE_URL && SUPABASE_KEY);
let sb = null, user = null, paid = false, data = {}, cursor = '', busy = false, again = false, timer, notify = () => {};
export let status = 'local';
const slot = () => 'planner27:' + (user ? user.id : 'guest');
const read = k => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } };
function load() { const s = read(slot()); data = s.data || {}; cursor = s.cursor || ''; }
function persist() {
  try { localStorage.setItem(slot(), JSON.stringify({ data, cursor })); }
  catch { status = 'full'; }
}
const setStatus = s => { status = s; notify('status'); };

export const get = key => data[key]?.v ?? null;
export const entries = prefix => Object.entries(data).filter(([k, e]) => k.startsWith(prefix) && e.v !== null).map(([k, e]) => [k, e.v]);
export function set(changes) {
  const now = Date.now();
  for (const [k, v] of Object.entries(changes)) data[k] = { v, ts: Math.max(now, (data[k]?.ts || 0) + 1), dirty: 1 };
  persist(); notify('data');
  if (user) { clearTimeout(timer); timer = setTimeout(sync, 800); }
}
export const currentUser = () => user;
export const guestCount = () => Object.values(read('planner27:guest').data || {}).filter(e => e.v !== null).length;
export function adoptGuest() {
  const guest = read('planner27:guest').data || {};
  for (const [k, e] of Object.entries(guest)) if (!data[k] || e.ts > data[k].ts) data[k] = { ...e, dirty: 1 };
  persist(); localStorage.removeItem('planner27:guest'); notify('data'); sync();
}
export const exportAll = () => JSON.stringify({ app: 'planner-2027', data: Object.fromEntries(Object.entries(data).map(([k, { v, ts }]) => [k, { v, ts }])) });
export function importAll(text) {
  const f = JSON.parse(text);
  if (f.app !== 'planner-2027' || !f.data || typeof f.data !== 'object') throw Error('That file is not a planner backup.');
  let n = 0;
  for (const [k, e] of Object.entries(f.data))
    if (/^(b|r|link|todo|td|set):/.test(k) && Number.isFinite(e?.ts) && (!data[k] || e.ts > data[k].ts)) { data[k] = { v: e.v ?? null, ts: e.ts, dirty: 1 }; n++; }
  persist(); notify('data'); sync(); return n;
}

export async function sync() {
  if (!user) return;
  // Syncing is part of the paid plan; without one, progress stays on this device.
  if (!paid) { if (status !== 'local') setStatus('local'); return; }
  if (busy) { again = true; return; }
  busy = true; setStatus('syncing');
  const who = user.id, mine = () => user?.id === who;
  try {
    const dirty = Object.entries(data).filter(([, e]) => e.dirty);
    for (let i = 0; i < dirty.length; i += 400) {
      const part = dirty.slice(i, i + 400);
      const { error } = await sb.from('entries').upsert(part.map(([key, e]) => ({ user_id: who, key, value: e.v, ts: e.ts })), { onConflict: 'user_id,key' });
      if (error) throw error;
      if (!mine()) return;
      for (const [k, e] of part) if (data[k]?.ts === e.ts) delete data[k].dirty;
    }
    const since = cursor ? new Date(Date.parse(cursor) - 60000).toISOString() : '1970-01-01T00:00:00Z';
    let changed = false, newest = cursor;
    for (let from = 0; ; from += 1000) {
      const { data: rows, error } = await sb.from('entries').select('key,value,ts,synced_at').eq('user_id', who).gt('synced_at', since).order('synced_at').order('key').range(from, from + 999);
      if (error) throw error;
      if (!mine()) return;
      for (const r of rows) {
        newest = r.synced_at;
        if (!data[r.key] || r.ts > data[r.key].ts) { data[r.key] = { v: r.value, ts: r.ts }; changed = true; }
      }
      if (rows.length < 1000) break;
    }
    cursor = newest; persist(); if (changed) notify('data'); setStatus('synced');
  } catch (e) { console.warn('Sync failed', e); if (mine()) setStatus(navigator.onLine ? 'error' : 'offline'); }
  finally { busy = false; if (again) { again = false; sync(); } }
}

export async function init(onChange) {
  notify = onChange; load();
  if (!syncAvailable) return;
  if (!window.supabase) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/supabase.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
  sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  const use = u => {
    if ((u?.id || null) === (user?.id || null)) return;
    user = u; paid = false; load(); status = 'local'; notify('user'); if (u) { setTimeout(sync); noteConsent(u); }
  };
  sb.auth.onAuthStateChange((event, session) => { use(session?.user || null); if (event === 'PASSWORD_RECOVERY') notify('recovery'); });
  use((await sb.auth.getSession()).data.session?.user || null);
  addEventListener('focus', sync); addEventListener('online', sync); setInterval(() => document.hidden || sync(), 60000);
}
// Email links go to the main address, which Supabase allows. The landing page passes them on to the planner.
const here = () => new URL('./', location.href).href;
const check = ({ data, error }) => { if (error) throw error; return data; };

// The version of the privacy and terms people agree to. Email sign-ups send it with the form.
const TERMS = '2026-12-23', CONSENT = 'planner27:consent';
// Google sign-ups skip the form, so the agreement waits here and is added to the account when it arrives.
export async function google() {
  localStorage.setItem(CONSENT, new Date().toISOString());
  check(await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: here() } }));
}
async function noteConsent(u) {
  const at = localStorage.getItem(CONSENT);
  if (u.user_metadata?.consent) { if (at) localStorage.removeItem(CONSENT); return; }
  if (!at) return;
  try { check(await sb.auth.updateUser({ data: { consent: TERMS, consented_at: at } })); localStorage.removeItem(CONSENT); } catch (e) { console.error(e); }
}

/* ---------- paid plan ---------- */
export const isActive = s => !!s?.paid_until && Date.parse(s.paid_until) > Date.now() - 3 * 864e5; // 3 days' grace, as on the server
export const setPaid = v => { paid = !!v; if (paid) sync(); else if (user && status !== 'local') setStatus('local'); };
const subKey = () => 'planner27:sub:' + user?.id, TOPICS = 'planner27:topics';
const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full: work without the copy */ } };
// The last answer is kept so the planner still opens offline.
export async function subscription() {
  if (!user) return null;
  try { const s = check(await sb.from('subscriptions').select('plan,status,paid_until').maybeSingle()); keep(subKey(), s); return s; }
  catch (e) { const c = read(subKey()); if (c.paid_until) return c; throw e; }
}
export const cachedTopics = () => { const c = read(TOPICS); return c.topics ? c : null; };
export const forgetTopics = () => localStorage.removeItem(TOPICS);
export async function topicsContent() {
  try { const r = check(await sb.from('content').select('body').eq('id', 'topics').maybeSingle()); if (r) keep(TOPICS, r.body); return r?.body ?? null; }
  catch (e) { const c = cachedTopics(); if (c) return c; throw e; }
}
export async function billing(body) {
  const { data: d, error } = await sb.functions.invoke('billing', { body });
  if (error) { let m; try { m = (await error.context.json()).error; } catch { /* not JSON */ } throw Error(m || "Couldn't reach the payment service. Please try again."); }
  if (d?.error) throw Error(d.error);
  return d;
}
export const signIn = async (email, password) => check(await sb.auth.signInWithPassword({ email, password }));
export const signUp = async (email, password, name = '') => check(await sb.auth.signUp({ email, password, options: { emailRedirectTo: here(), data: { first_name: cleanName(name), consent: TERMS, consented_at: new Date().toISOString() } } }));

// First name, for greetings. Email sign-ups give it on the form; Google accounts bring a full name.
const cleanName = n => String(n || '').trim().replace(/\s+/g, ' ').slice(0, 40);
export function firstName() {
  const m = user?.user_metadata || {};
  return cleanName(m.first_name || m.given_name || String(m.full_name || m.name || '').trim().split(' ')[0]);
}
export async function setFirstName(name) {
  const d = check(await sb.auth.updateUser({ data: { first_name: cleanName(name) } }));
  if (d?.user) user = d.user;
}
export const resend = async email => check(await sb.auth.resend({ type: 'signup', email, options: { emailRedirectTo: here() } }));
export const forgot = async email => check(await sb.auth.resetPasswordForEmail(email, { redirectTo: here() }));
export const newPassword = async password => check(await sb.auth.updateUser({ password }));
// Without a plan nothing was synced, so keep this device's progress (like Bible ticks) for whoever signs in next to claim.
function keepAsGuest() {
  const guest = read('planner27:guest'), g = guest.data || {};
  for (const [k, e] of Object.entries(data)) if (!g[k] || e.ts > g[k].ts) g[k] = { v: e.v, ts: e.ts };
  keep('planner27:guest', { ...guest, data: g });
}
// Leave nothing behind on a shared device, but never throw away changes that haven't synced.
export async function signOut() {
  const unsynced = () => Object.values(data).some(e => e.dirty);
  if (!paid) { keepAsGuest(); for (const e of Object.values(data)) delete e.dirty; }
  if (unsynced()) await sync();
  if (unsynced()) throw Error("Some changes haven't synced yet. Try again when you're online.");
  const key = slot(), sk = subKey(); check(await sb.auth.signOut({ scope: 'local' })); localStorage.removeItem(key); localStorage.removeItem(sk); forgetTopics();
}
export async function deleteAccount() {
  const key = slot(), sk = subKey(); check(await sb.rpc('delete_my_account'));
  await sb.auth.signOut({ scope: 'local' }); localStorage.removeItem(key); localStorage.removeItem(sk); forgetTopics();
}
