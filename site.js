// Shared by the landing, pricing, sign-in, register and profile pages.

// Email links from Supabase open the site's main address. Hand them to the planner, which signs the person in.
const fromEmail = /access_token|refresh_token|error_description|type=recovery/.test(location.hash) || new URLSearchParams(location.search).has('code');
if (fromEmail && !location.pathname.endsWith('/app.html')) location.replace('app.html' + location.search + location.hash);

// Supabase keeps the session under sb-<project>-auth-token. Reading the key name is enough to pick the right buttons.
export const signedIn = () => { try { return Object.keys(localStorage).some(k => /^sb-.+-auth-token$/.test(k)); } catch { return false; } };
for (const e of document.querySelectorAll('[data-when]')) e.hidden = (e.dataset.when === 'in') !== signedIn();

// Sign-in and register pages: the email form shows only after someone picks email.
for (const b of document.querySelectorAll('[data-email]')) b.addEventListener('click', () => {
  const on = b.dataset.email === 'on', box = b.closest('.auth'); box.classList.toggle('email', on);
  (on ? box.querySelector('form input:not([type=checkbox])') : box.querySelector('[data-email=on]'))?.focus();
});

const today = () => { const d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };
const dayMs = 864e5, start = Date.UTC(2027, 0, 1);
for (const e of document.querySelectorAll('[data-countdown]')) {
  const n = Math.round((start - today()) / dayMs);
  if (n > 1) e.textContent = `${n} days to go.`;
  else if (n === 1) e.textContent = 'Starts tomorrow.';
  else if (n > -365) e.textContent = `It's day ${1 - n} of 365. There's still plenty of year left.`;
}

// A made-up activity pattern for the Recap card on the landing page. It's a picture, not anyone's data.
for (const e of document.querySelectorAll('[data-heat]')) {
  let s = 7, html = '';
  for (let i = 0; i < 7 * 26; i++) { s = (s * 9301 + 49297) % 233280; const r = s / 233280, l = r < .25 ? 0 : Math.min(4, Math.ceil((r - .25) * 5.4 + i / 70)); html += `<i class="l${l}" style="--c:${i / 7 | 0}"></i>`; }
  e.innerHTML = html;
}

export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
let toastTimer;
export function toast(m) {
  const t = document.getElementById('toast'); if (!t) return;
  t.textContent = m; t.className = 'on'; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.className = ''; }, 4000);
}

// Account messages in plain words.
export const secondsLeft = e => +/after (\d+) second/.exec(e?.message || '')?.[1] || 0;
export const authError = e => secondsLeft(e) ? `An email was just sent. Check your inbox, or try again in ${secondsLeft(e)} seconds.`
  : e.code === 'over_email_send_rate_limit' ? 'Too many emails have gone out. Please try again in an hour.'
  : e.code === 'invalid_credentials' ? "That email and password don't match. Check them, or reset your password."
  : e.message || "Something went wrong. Please try again.";

// "Check your email", with a resend button that waits out Supabase's limit of one email a minute.
export function checkEmail(box, email, seconds, resend) {
  let until = Date.now() + seconds * 1000;
  box.innerHTML = `<div class="msg" role="status"><h2>Check your email</h2><p>We sent a confirmation link to <b>${esc(email)}</b>. Open it to finish setting up your account.</p><p class="muted">Can't find it? Give it a few minutes and look in your spam folder. If you already have an account with this email, sign in instead.</p><div class="row" style="margin-top:14px"><button type="button" class="pill small" id="resend"></button><a href="login.html">Go to sign in</a></div></div>`;
  const b = box.querySelector('#resend');
  const tick = () => { const s = Math.max(0, Math.ceil((until - Date.now()) / 1000)); b.disabled = s > 0; b.textContent = s ? `Send again in ${s}s` : 'Send again'; };
  tick(); const timer = setInterval(() => b.isConnected ? tick() : clearInterval(timer), 1000);
  b.onclick = async () => {
    b.disabled = true;
    try { await resend(email); until = Date.now() + 60000; toast('Sent again'); } catch (e) { until = Date.now() + secondsLeft(e) * 1000; toast(authError(e)); }
    tick();
  };
  box.querySelector('h2').scrollIntoView({ block: 'center', behavior: 'smooth' });
}
