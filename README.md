# 2027 Planner

One topic a day, the Bible twice, and your own to-dos, with a recap of the year.

- **Today**: the day's chapters, topic, to-dos and anything overdue
- **Topics**: 365 topics in 18 categories, in order or shuffled
- **Bible**: Genesis to Revelation by July 2, then a second reading in a recommended order by December 31
- **To-dos**: one-off, daily or weekly
- **Recap**: streaks, totals and a calendar of the year

It works without an account and saves to the browser. Accounts add sync between devices.

## Put it online for free

**1. GitHub Pages.** In the repository: Settings > Pages > Deploy from a branch > `main`, `/ (root)`. Free for public repositories.

**2. Accounts and sync (optional).** On [Supabase](https://supabase.com), choose the Free plan. It doesn't need a card.

1. Create a project. Pick the region nearest the people who will use it.
2. SQL Editor: paste all of `supabase/schema.sql` and run it.
3. Authentication > URL Configuration: set the Site URL to your GitHub Pages address.
4. Copy the Project URL and the **publishable (anon)** key into `config.js`. Never use the secret or `service_role` key.

Free-plan limits: a project can pause after about a week without use (restart it from the dashboard), and the built-in email sender only allows a few messages an hour, so invite friends gradually. Stay on the Free plan and don't add a card, and there is nothing to bill.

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
