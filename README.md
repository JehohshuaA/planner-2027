# 2027 Planner

One topic a day, the Bible twice, and your own to-dos, with a recap of the year.

- **Today**: the day's chapters, topic, to-dos and anything overdue
- **Topics**: 365 topics in 18 categories, in order or shuffled
- **Bible**: Genesis to Revelation by July 2, then a second reading in a recommended order by December 31
- **To-dos**: one-off, daily or weekly
- **Recap**: streaks, totals and a calendar of the year

The Bible plan is free and works without an account. Everything else needs a plan: ₦1,200 a month or ₦10,000 a year, paid through Paystack. A plan also syncs your progress between devices.

## Put it online

**1. GitHub Pages.** In the repository: Settings > Pages > Deploy from a branch > `main`, `/ (root)`. Free for public repositories.

**2. Accounts and sync.** On [Supabase](https://supabase.com), choose the Free plan. It doesn't need a card.

1. Create a project. Pick the region nearest the people who will use it.
2. SQL Editor: paste and run `supabase/schema.sql`, then `supabase/billing.sql`, then `private/topics.sql` (see Change things).
3. Authentication > URL Configuration: set the Site URL to your GitHub Pages address.
4. Copy the Project URL and the **publishable (anon)** key into `config.js`. Never use the secret or `service_role` key.

Free-plan limits: a project can pause after about a week without use (restart it from the dashboard), and the built-in email sender only allows a few messages an hour, so people may need to wait for their confirmation email. Supabase is free as long as you stay on the Free plan and don't add a card.

**Google sign-in.** Free on both sides.

1. In [Google Cloud](https://console.cloud.google.com), create a project, then APIs & Services > OAuth consent screen: add the app name, a support email and your site's address, keep the scopes to email, profile and openid, and publish the app.
2. APIs & Services > Credentials > Create credentials > OAuth client ID > Web application. Under Authorized redirect URIs add `https://<your project>.supabase.co/auth/v1/callback`.
3. In Supabase, Authentication > Sign In / Providers > Google: switch it on and paste the client ID and client secret.

Until this is done, the Continue with Google buttons show an error.

**3. Payments.** On [Paystack](https://paystack.com):

1. Finish verifying your business so you can take live payments.
2. Products > Plans: create a monthly plan for ₦1,200 and an annually plan for ₦10,000. Note each plan code (it starts with `PLN_`).
3. Deploy the two server functions with the [Supabase CLI](https://supabase.com/docs/guides/cli):
   ```
   supabase login
   supabase link --project-ref <your project ref>
   supabase functions deploy billing
   supabase functions deploy paystack-webhook --no-verify-jwt
   ```
   The webhook has to accept calls without a Supabase login. It checks Paystack's signature instead.
4. Set the secrets, with the secret key from Paystack Settings > API Keys & Webhooks:
   ```
   supabase secrets set PAYSTACK_SECRET_KEY=sk_... PAYSTACK_PLAN_MONTHLY=PLN_... PAYSTACK_PLAN_YEARLY=PLN_... SITE_URL=https://<you>.github.io/<repo>/
   ```
   The secret key only ever goes here, never in `config.js` or anywhere in the repo.
5. In Paystack Settings > API Keys & Webhooks, set the webhook URL to `https://<your project>.supabase.co/functions/v1/paystack-webhook`.
6. Try it all with Paystack's test keys and test plans first. Then switch the secrets to the live key and live plan codes.

Before taking money, put your name or business and a contact email on `privacy.html`, and check the terms there suit you.

## Privacy and rights

- Database rules let each person read and change only their own rows. People can download or delete their data from their profile page.
- Read `privacy.html` before inviting anyone. If you run this for other people, you are responsible for their data. This isn't legal advice.
- No ads, analytics, tracking or third-party scripts.
- The site links to videos and articles and doesn't copy them. They belong to their owners. Open an issue to have a link removed.
- Code and content: all rights reserved, see `LICENSE`. You may read it here, but not copy or reuse it without permission. `vendor/supabase.js` is MIT, see `vendor/supabase.LICENSE.txt`.
- Fonts: DM Sans and DM Mono, stored in `fonts/` under the SIL Open Font License (`fonts/OFL-*.txt`). They load from this site, not from Google.

## Change things

Run it: `npx serve .` Test it: `node --test tests.mjs`

The topic list is what people pay for, so it isn't in this public repo. It lives in `private/` (ignored by git) on the computer that builds it: topics in `private/topics.txt`, articles in `private/reads.txt` and video ids in `private/videos.json`. After a change, run `node tools/pick.mjs` until it says 0 unchecked, then `node tools/topics-sql.mjs` and paste `private/topics.sql` into the Supabase SQL Editor. Keep a backup of `private/` somewhere safe, such as a private cloud folder.
