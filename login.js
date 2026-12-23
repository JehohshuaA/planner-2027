import * as S from './store.js';
import { authError, checkEmail, toast } from './site.js';

const form = document.getElementById('signin'), box = document.getElementById('status');
const toPlanner = () => location.replace('app.html');

let ready = true;
await S.init(what => { if (what === 'user' && S.currentUser()) toPlanner(); })
  .catch(e => { console.error(e); ready = false; toast("Couldn't reach accounts right now. Check your connection and reload."); });
if (!S.syncAvailable) { ready = false; box.innerHTML = '<div class="msg"><p>Accounts aren\'t switched on for this copy of the planner. You can still <a href="app.html">use it on this device</a>.</p></div>'; }

form.addEventListener('submit', async e => {
  e.preventDefault(); if (!ready) return;
  const f = new FormData(form), email = f.get('email'), b = form.querySelector('[type=submit]'); b.disabled = true;
  try { await S.signIn(email, f.get('password')); toPlanner(); }
  catch (x) { if (x.code === 'email_not_confirmed') checkEmail(box, email, 0, S.resend); else toast(authError(x)); }
  finally { b.disabled = false; }
});

document.getElementById('google').addEventListener('click', async () => {
  if (!ready) return;
  try { await S.google(); } catch (x) { toast(authError(x)); }
});

document.getElementById('forgot').addEventListener('click', async () => {
  const e = form.elements.email; if (!e.reportValidity() || !ready) return;
  try { await S.forgot(e.value); toast('Check your email for a link to reset your password.'); } catch (x) { toast(authError(x)); }
});
