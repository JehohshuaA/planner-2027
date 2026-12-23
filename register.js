import * as S from './store.js';
import { authError, checkEmail, secondsLeft, toast } from './site.js';

const form = document.getElementById('register'), box = document.getElementById('status');
const toPlanner = () => location.replace('app.html');

let ready = true;
await S.init(what => { if (what === 'user' && S.currentUser()) toPlanner(); })
  .catch(e => { console.error(e); ready = false; toast("Couldn't reach accounts right now. Check your connection and reload."); });
if (!S.syncAvailable) { ready = false; box.innerHTML = '<div class="msg"><p>Accounts aren\'t switched on for this copy of the planner. You can still <a href="app.html">use it on this device</a>.</p></div>'; }

// Google skips the form, so the checkbox still has to be ticked first.
document.getElementById('google').addEventListener('click', async () => {
  const c = form.elements.consent; if (!ready) return;
  if (!c.checked) { c.reportValidity(); toast('Tick the box first: you need to be 16 or older and agree to the privacy and terms.'); return; }
  try { await S.google(); } catch (x) { toast(authError(x)); }
});

const sent = (email, seconds) => { form.hidden = true; checkEmail(box, email, seconds, S.resend); };

form.addEventListener('submit', async e => {
  e.preventDefault(); if (!ready) return;
  const f = new FormData(form), email = f.get('email'), b = form.querySelector('[type=submit]'); b.disabled = true;
  try {
    // With email confirmation on, Supabase returns no session until the link is clicked.
    if ((await S.signUp(email, f.get('password'), f.get('name'))).session) toPlanner(); else sent(email, 60);
  } catch (x) {
    if (secondsLeft(x)) sent(email, secondsLeft(x)); else toast(authError(x));
  } finally { b.disabled = false; }
});
