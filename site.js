// Shared by the landing, pricing, sign-in, register and profile pages.

// Email links from Supabase open the site's main address. Hand them to the planner, which signs the person in.
const fromEmail = /access_token|refresh_token|error_description|type=recovery/.test(location.hash) || new URLSearchParams(location.search).has('code');
if (fromEmail && !location.pathname.endsWith('/app.html')) location.replace('app.html' + location.search + location.hash);

// Supabase keeps the session under sb-<project>-auth-token. Reading the key name is enough to pick the right buttons.
export const signedIn = () => { try { return Object.keys(localStorage).some(k => /^sb-.+-auth-token$/.test(k)); } catch { return false; } };
for (const e of document.querySelectorAll('[data-when]')) e.hidden = (e.dataset.when === 'in') !== signedIn();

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
  for (let i = 0; i < 7 * 26; i++) { s = (s * 9301 + 49297) % 233280; const r = s / 233280, l = r < .25 ? 0 : Math.min(4, Math.ceil((r - .25) * 5.4 + i / 70)); html += `<i class="l${l}"></i>`; }
  e.innerHTML = html;
}

export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
let toastTimer;
export function toast(m) {
  const t = document.getElementById('toast'); if (!t) return;
  t.textContent = m; t.className = 'on'; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.className = ''; }, 4000);
}
