// Starts a Paystack checkout for the signed-in person, or opens Paystack's page to manage or cancel a subscription.
// Secrets (Supabase > Edge Functions > Secrets): PAYSTACK_SECRET_KEY, PAYSTACK_PLAN_MONTHLY, PAYSTACK_PLAN_YEARLY, SITE_URL
import { createClient } from 'jsr:@supabase/supabase-js@2';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const env = (k: string) => Deno.env.get(k) ?? '';
// Prices in kobo. Paystack charges what the plan says; these are checked again in the webhook.
const PLANS: Record<string, { code: string; amount: number }> = {
  monthly: { code: env('PAYSTACK_PLAN_MONTHLY'), amount: 120000 },
  yearly: { code: env('PAYSTACK_PLAN_YEARLY'), amount: 1000000 },
};
const paystack = async (path: string, init: RequestInit = {}) => {
  const r = await fetch('https://api.paystack.co' + path, { ...init, headers: { Authorization: `Bearer ${env('PAYSTACK_SECRET_KEY')}`, 'Content-Type': 'application/json' } });
  const j = await r.json();
  if (!r.ok || !j.status) throw Error(j.message || 'Paystack request failed');
  return j.data;
};

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const sb = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
    const { data: { user } } = await sb.auth.getUser();
    if (!user?.email) return json({ error: 'Sign in first.' }, 401);
    const { action, plan } = await req.json();
    const { data: sub } = await sb.from('subscriptions').select('paid_until,subscription_code').maybeSingle();

    if (action === 'checkout') {
      const p = PLANS[plan];
      if (!p?.code) return json({ error: 'Unknown plan.' }, 400);
      if (sub && Date.parse(sub.paid_until) > Date.now()) return json({ error: 'You already have an active plan.' }, 409);
      const t = await paystack('/transaction/initialize', { method: 'POST', body: JSON.stringify({ email: user.email, amount: p.amount, plan: p.code, callback_url: env('SITE_URL') + 'app.html?paid=1', metadata: { user_id: user.id, plan } }) });
      return json({ url: t.authorization_url });
    }
    if (action === 'manage') {
      if (!sub?.subscription_code) return json({ error: 'No subscription to manage yet.' }, 404);
      const m = await paystack(`/subscription/${encodeURIComponent(sub.subscription_code)}/manage/link`);
      return json({ url: m.link });
    }
    return json({ error: 'Unknown action.' }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: "Couldn't reach Paystack. Please try again." }, 502);
  }
});
