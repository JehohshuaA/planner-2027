// Saves to this browser first, then syncs to Supabase when signed in. Newest change to each key wins.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
export const syncAvailable = !!(SUPABASE_URL && SUPABASE_KEY);
let sb = null, user = null, data = {}, cursor = '', busy = false, again = false, timer, notify = () => {};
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
    user = u; load(); status = u ? 'syncing' : 'local'; notify('user'); if (u) setTimeout(sync);
  };
  sb.auth.onAuthStateChange((event, session) => { use(session?.user || null); if (event === 'PASSWORD_RECOVERY') notify('recovery'); });
  use((await sb.auth.getSession()).data.session?.user || null);
  addEventListener('focus', sync); addEventListener('online', sync); setInterval(() => document.hidden || sync(), 60000);
}
// Email links go to the main address, which Supabase allows. The landing page passes them on to the planner.
const here = () => new URL('./', location.href).href;
const check = ({ data, error }) => { if (error) throw error; return data; };
export const signIn = async (email, password) => check(await sb.auth.signInWithPassword({ email, password }));
export const signUp = async (email, password) => check(await sb.auth.signUp({ email, password, options: { emailRedirectTo: here(), data: { consent: '2026-12-18', consented_at: new Date().toISOString() } } }));
export const resend = async email => check(await sb.auth.resend({ type: 'signup', email, options: { emailRedirectTo: here() } }));
export const forgot = async email => check(await sb.auth.resetPasswordForEmail(email, { redirectTo: here() }));
export const newPassword = async password => check(await sb.auth.updateUser({ password }));
// Leave nothing behind on a shared device, but never throw away changes that haven't synced.
export async function signOut() {
  const unsynced = () => Object.values(data).some(e => e.dirty);
  if (unsynced()) await sync();
  if (unsynced()) throw Error("Some changes haven't synced yet. Try again when you're online.");
  const key = slot(); check(await sb.auth.signOut({ scope: 'local' })); localStorage.removeItem(key);
}
export async function deleteAccount() {
  const key = slot(); check(await sb.rpc('delete_my_account'));
  await sb.auth.signOut({ scope: 'local' }); localStorage.removeItem(key);
}
