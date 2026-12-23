// Paystack calls this after payments and subscription changes. It records who has paid, and until when.
// Deploy with JWT verification off (Paystack can't sign in). Every request is checked against Paystack's signature instead.
// Secrets: PAYSTACK_SECRET_KEY, PAYSTACK_PLAN_MONTHLY, PAYSTACK_PLAN_YEARLY
import { createClient } from 'jsr:@supabase/supabase-js@2';

const env = (k: string) => Deno.env.get(k) ?? '';
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));
const PLANS: Record<string, { plan: string; amount: number; months: number }> = {
  [env('PAYSTACK_PLAN_MONTHLY')]: { plan: 'monthly', amount: 120000, months: 1 },
  [env('PAYSTACK_PLAN_YEARLY')]: { plan: 'yearly', amount: 1000000, months: 12 },
};

async function signed(body: string, signature: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env('PAYSTACK_SECRET_KEY')), { name: 'HMAC', hash: 'SHA-512' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body)));
  const hex = [...mac].map(b => b.toString(16).padStart(2, '0')).join('');
  if (hex.length !== signature.length) return false;
  let diff = 0; for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ signature.charCodeAt(i);
  return diff === 0;
}
const addMonths = (d: Date, n: number) => { const x = new Date(d); x.setUTCMonth(x.getUTCMonth() + n); return x; };
const metaOf = (m: unknown) => { if (typeof m === 'string') { try { return JSON.parse(m); } catch { return {}; } } return (m ?? {}) as Record<string, string>; };

Deno.serve(async req => {
  if (req.method !== 'POST') return new Response('ok');
  const body = await req.text();
  if (!(await signed(body, req.headers.get('x-paystack-signature') ?? ''))) return new Response('bad signature', { status: 401 });
  const { event, data } = JSON.parse(body);
  const customer = data?.customer?.customer_code ?? null;
  // A renewal carries no metadata, so find the person by their Paystack customer code.
  const findUser = async () => metaOf(data?.metadata).user_id
    ?? (await db.from('subscriptions').select('user_id').eq('customer_code', customer).maybeSingle()).data?.user_id;

  try {
    if (event === 'charge.success') {
      const code = data?.plan?.plan_code, p = code ? PLANS[code] : undefined;
      const userId = await findUser();
      if (!p || !userId || data.currency !== 'NGN' || data.amount < p.amount) { console.warn('ignored charge', data?.reference); return new Response('ok'); }
      const { data: old } = await db.from('subscriptions').select('paid_until').eq('user_id', userId).maybeSingle();
      // Paying early adds to the time already paid for.
      const from = new Date(Math.max(Date.parse(data.paid_at ?? data.paidAt ?? new Date().toISOString()), old ? Date.parse(old.paid_until) : 0));
      const { error } = await db.from('subscriptions').upsert({ user_id: userId, plan: p.plan, status: 'active', paid_until: addMonths(from, p.months).toISOString(), customer_code: customer, updated_at: new Date().toISOString() });
      if (error) throw error;
    } else if (event === 'subscription.create') {
      await db.from('subscriptions').update({ subscription_code: data.subscription_code, status: 'active', updated_at: new Date().toISOString() }).eq('customer_code', customer);
    } else if (event === 'subscription.not_renew' || event === 'subscription.disable') {
      // They keep what they've paid for; it just won't renew.
      await db.from('subscriptions').update({ status: event === 'subscription.disable' ? 'cancelled' : 'not renewing', updated_at: new Date().toISOString() }).eq('subscription_code', data.subscription_code);
    } else if (event === 'invoice.payment_failed') {
      await db.from('subscriptions').update({ status: 'payment failed', updated_at: new Date().toISOString() }).eq('customer_code', customer);
    }
  } catch (e) {
    console.error(event, e);
    return new Response('error', { status: 500 }); // Paystack retries later
  }
  return new Response('ok');
});
