# NumPy

A health tracker for two, built as an installable PWA. React + Vite + TypeScript on Vercel, Supabase as the only backend.

**Status: Phase 5 (polish), the last planned phase.** Everything from Phases 0 to 4, plus offline logging with sync, period predictions, dark mode, data export, account deletion and an accessibility pass.

> Nothing here has been run yet. It was written in a sandbox with no package installs and no Postgres, so expect to fix a few small things on first run. See "First run" below.

## Setup

You need Node 20 or newer and a free Supabase project.

1. **Install**
   ```bash
   npm install
   ```

2. **Create the database.** In Supabase, open SQL Editor and run these seven files in order. If you already ran earlier phases, run only the new ones (`0007` for Phase 5). Before `0006`, open Database → Extensions and check that `pg_cron` and `pg_net` can be enabled; the file turns them on, and Vault is on by default.
   - `supabase/migrations/0001_schema.sql`
   - `supabase/migrations/0002_rls.sql`
   - `supabase/migrations/0003_partner_rpc.sql`
   - `supabase/migrations/0004_wellness_extra.sql`
   - `supabase/migrations/0005_partner_sharing.sql`
   - `supabase/migrations/0006_notifications.sql`
   - `supabase/migrations/0007_phase5.sql`

3. **Make emails send a code, not just a link.** In Supabase go to Authentication → Email Templates. Edit both **Confirm signup** and **Magic Link** so the body contains the code:
   ```html
   <h2>Your NumPy code</h2>
   <p>Enter this code in the app: <strong>{{ .Token }}</strong></p>
   ```
   Codes beat links here because on iPhone a link opens Safari, not the installed app, and the two don't share a sign-in.

4. **Auth settings.** Authentication → Providers → Email: keep it enabled. Under Authentication → URL Configuration set Site URL to your Vercel URL (use `http://localhost:5173` while developing). Supabase's built-in email sender is rate-limited; before launch, connect your own SMTP provider.

5. **Add your keys.** Copy `.env.example` to `.env.local` and fill in the project URL and anon key from Project Settings → API. Never use the `service_role` key in this app.

6. **Run it**
   ```bash
   npm run dev
   ```

## Deploy to Vercel

Import the repo, keep the Vite preset, add the same two environment variables, deploy. `vercel.json` already sets the single-page-app rewrite and the security headers (CSP, no framing, strict referrer).

## What's in Phase 0

| Area | Where |
|---|---|
| Landing page, install button, playable heart hero | `src/features/landing` |
| Email-code sign-in (no password, stays signed in until sign out) | `src/features/auth` |
| 4-step onboarding with goal suggestions and 18+ check | `src/features/onboarding` |
| Heart rings component | `src/components/TripleHeart.tsx` |
| Tables, limits, no-future-dates, calendar view | `supabase/migrations/0001_schema.sql` |
| Row Level Security, partner read-only access | `supabase/migrations/0002_rls.sql` |
| Create, revoke and redeem partner codes; unlink; delete account | `supabase/migrations/0003_partner_rpc.sql` |

## What's in Phase 1

| Area | Where |
|---|---|
| Today screen: three heart rings, day switcher (back up to 90 days), streaks, heart confetti when a goal is reached | `src/features/home/Today.tsx` |
| Water (quick +250 / +500 ml, custom, undo), steps, weight, meals (ate / skipped / snacks), mood with tags and note | `src/features/tracking` |
| Period card: start, end, flow, symptoms; overlap and 15-day rules | `src/features/tracking/PeriodCard.tsx` |
| More about your day: sleep, workouts, energy, stress, aches, waist/hips/chest, tea or coffee, alcohol, screen time, medicines or supplements check-in, heart rate, blood pressure | `src/features/tracking/MoreMetricsCard.tsx` |
| Trends: 7 or 30 days of water, steps, weight and mood | `src/features/trends` |
| Settings: name, goals, reminder style, period tracking, sign out | `src/features/settings` |
| Reads and writes for all of the above | `src/features/tracking/api.ts` |

Things to know:
- **Weight ring** shows progress from your starting weight toward your target, using your latest logged weight. It works for gaining and losing.
- **Steps and weight** save one value per day, and saving again replaces it. **Water** adds up through the day.
- **Medicines or supplements** is a yes/no check-in only. No names or doses are stored.
- Every read filters by your own user id. Once partners link in Phase 2, row security would otherwise also return your partner's rows.
- Period predictions, data export, account deletion and offline logging arrived in Phase 5.

## What's in Phase 2

| Area | Where |
|---|---|
| Partner tab: make a code, send it (share sheet or copy), cancel or replace it, enter your partner's code | `src/features/partner/LinkCards.tsx` |
| Read-only view of your partner's day, with back and forward through past days and live updates | `src/features/partner/PartnerDay.tsx` |
| Sharing switches per metric (weight, water, steps, mood, meals, more details, periods), with an explicit yes before periods are shared | `src/features/partner/SharingSection.tsx` |
| Unlink, with a confirmation | `src/features/partner/Partner.tsx` |
| Partner queries, actions and realtime | `src/features/partner/api.ts` |
| Which of a partner's metrics are shared with you (so "not shared" and "nothing logged" look different) | `supabase/migrations/0005_partner_sharing.sql` |

Things to know:
- **One partner at a time.** Codes are 6 characters (letters and digits, no I, O, 0 or 1), work once, and expire after 2 hours. Wrong guesses are limited to 5 per person per 15 minutes.
- **Linking is rate-limited globally too:** more than 200 wrong guesses across all users in 10 minutes pauses linking for everyone for a while. That is the price of stopping a brute-force attack, and it is easy to loosen in `0003_partner_rpc.sql`.
- **Everything except periods is shared by default** once linked, and the Partner tab says so before you link. Periods stay private until the owner turns them on and confirms.
- **Mood sharing includes your daily note,** and meal sharing includes what you write about a meal. The switch descriptions say so. If you want notes private even when mood is shared, that needs a small database change, so ask.
- **Partners can only look.** They have no way to add, change or delete your logs. Your partner sees your name, never your birth date or height.
- **Live updates** use Supabase Realtime. Deletes and changes to what is shared show up within a minute through polling. If live updates never arrive, check that Database, Replication, `supabase_realtime` includes the log tables.
- **After unlinking,** each person keeps their own data, and everything cached about the partner is cleared from the screen.

## What's in Phase 3

| Area | Where |
|---|---|
| Calendar tab: month grid, You / Partner toggle, back to this month, monthly summary | `src/features/calendar/Calendar.tsx` |
| Tap a day to see both people's hearts, percentages and logged details | `src/features/calendar/DaySheet.tsx` |
| Month data (daily summaries, starting weight, periods) | `src/features/calendar/api.ts` |
| Ring maths, month layout, period spans | `src/lib/calendar.ts` |
| Small heart rings for each day | `src/components/MiniHearts.tsx` |

Things to know:
- **No new migration.** The database is unchanged: still `0001` to `0005`.
- **Rings per day:** outer steps, middle water, inner weight. A day with no weigh-in carries forward your latest weight, so the weight ring doesn't empty on days you skipped.
- **Weeks start on Sunday.** Change `WEEK_START` in `src/lib/calendar.ts`.
- **History is capped at 24 months back,** and there are no future months.
- **Periods** show as a tinted day with a dot, only for you or for a partner who has chosen to share them. A period with no end date is shown for at most 15 days.
- **Partner view** respects the sharing switches. Metrics your partner hasn't shared show no ring, and a note says which.
- Period predictions on the calendar arrived in Phase 5.

## What's in Phase 4

| Area | Where |
|---|---|
| 90 witty messages (roast and gentle) for water, steps, weight, meals, mood, period, goal cheers and partner alerts | seed at the end of `supabase/migrations/0006_notifications.sql` |
| Reminder scheduling every 5 minutes, goal-completion triggers, push subscription saving | `supabase/migrations/0006_notifications.sql` |
| Sends the pushes (the app's only server code) | `supabase/functions/notify/index.ts` |
| Notification feed with a bell on Today | `src/features/notifications/Notifications.tsx` |
| Reminders section in Settings: turn on, test, per-reminder switch and time, quiet hours | `src/features/notifications/ReminderSettings.tsx` |
| Push permission and subscription | `src/lib/push.ts`, `public/push-sw.js` |

### Setting up push (one time)

1. **Make a key pair for Web Push**
   ```bash
   npx web-push generate-vapid-keys
   ```
   Put the **public** key in `.env.local` as `VITE_VAPID_PUBLIC_KEY` and in Vercel's environment variables, then redeploy. Keep the private key secret.

2. **Make a random secret** for the scheduler, for example `openssl rand -hex 32`.

3. **Deploy the function** with the Supabase CLI:
   ```bash
   supabase login
   supabase link --project-ref YOUR-PROJECT-REF
   supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:you@example.com NOTIFY_SECRET=YOUR-RANDOM-SECRET
   supabase functions deploy notify --no-verify-jwt
   ```
   `--no-verify-jwt` is needed because the scheduler authenticates with the secret instead of a login. The function checks the secret itself, and checks the login for test messages.

4. **Tell the database where the function is.** In the SQL editor (use your own project ref and the same secret):
   ```sql
   select vault.create_secret('https://YOUR-PROJECT-REF.supabase.co/functions/v1/notify', 'notify_function_url');
   select vault.create_secret('YOUR-RANDOM-SECRET', 'notify_secret');
   ```

5. **Check the schedule exists:** `select jobname, schedule from cron.job;` should show `numpy-notify` every 5 minutes. Recent runs are in `cron.job_run_details`.

Things to know:
- **Reminders only go to people who turned them on,** and only when the thing isn't already done: water and steps while you're short of the goal, weight, meals and mood until you log them, and the period reminder only while a period has no end date.
- **One reminder per category per day,** from its time until 2 hours later, never inside quiet hours (default 22:00 to 07:00). Default times: weigh-in 07:30, water 11:00, meals 13:30, steps 18:00, period 20:00, mood 21:00. Times are in each person's own timezone from their profile (Asia/Kolkata by default).
- **Goal cheers** appear in the feed and as a toast the moment you finish a goal. Your partner gets a push too if you share that metric and they leave "Partner goal alerts" on. Backfilled days don't trigger anything.
- **Roasts are about habits, never bodies.** The meal and weight lines avoid anything that pushes eating or weight loss. If you want to change a line, edit the `notification_templates` table or the seed.
- **iPhone** only allows push after NumPy is added to the Home Screen. Settings explains this when it detects it.
- **Messages are kept for 30 days,** then deleted by the nightly cleanup.
- **A test message** (Settings, Reminders, Send a test) goes out immediately through the function. If it fails, the function isn't deployed or its secrets are missing. Check Edge Functions, Logs.
- **Limit:** messages can be up to 5 minutes late because the scheduler runs every 5 minutes.

## What's in Phase 5

| Area | Where |
|---|---|
| Offline: writes saved on the device and sent later, in order | `src/lib/offline/fetch.ts`, `drain.ts`, `store.ts`, `sync.ts` |
| Offline: last screens kept for reopening without a connection | `src/lib/offline/persist.ts`, `src/main.tsx` |
| Offline: banner, instant on-screen changes | `src/components/OfflineBanner.tsx`, `src/features/tracking/api.ts` |
| Period predictions (maths) | `src/lib/periodPrediction.ts` |
| Predictions on Today and the calendar; on/off in Settings | `PeriodCard.tsx`, `Calendar.tsx`, `supabase/migrations/0007_phase5.sql` |
| Dark mode: light, dark or match the device | `src/lib/theme.ts`, `public/theme-init.js`, `src/index.css`, `tailwind.config.js` |
| Data export (JSON and CSV) and account deletion | `src/lib/exportData.ts`, `src/features/settings/DataSection.tsx` |
| Accessibility pass | `AppShell.tsx` and the list below |

**Offline, in plain terms**
- Open the app with no signal and you see the days, goals and calendar you last looked at. Log water, steps, weight, meals, mood, periods and extra metrics as normal. A banner says what is waiting.
- Those changes sit on your phone and are sent, oldest first, when the connection returns, when you reopen the app, and every 30 seconds while any are waiting. The screen reloads from the server afterwards.
- **Only daily logs work offline.** Settings, goals, partner linking, reminders, export and account deletion need a connection and say so if you try.
- **If you edit the same day on two phones,** the last change to arrive wins. A change the server refuses (for example a day that hasn't happened yet) is dropped and the banner tells you.
- **Signing out** with unsynced changes asks first, because those changes live only on that phone. Signing out also wipes everything saved on the device for offline use.
- **The saved copy is not encrypted.** It sits in the browser's own storage for this site (IndexedDB and localStorage), like the login does. On a shared or lost phone, sign out. Anyone with the unlocked phone can open the app anyway.
- If the login token expired while you were offline, the app falls back to the saved login so it still opens, and swaps in a fresh one when you reconnect.
- Offline needs the app installed or visited once online, so the service worker has cached it.

**Period predictions**
- Needs 3 logged periods. It averages your recent cycle lengths (newer cycles count more) and uses how much they vary as the margin: "around 26 Mar, give or take 2 days". The margin is never under 2 days until you have 4 cycles. Gaps under 18 or over 60 days are ignored as likely mistakes or missed logs.
- It runs on your device with plain statistics. No machine-learning library, because a weighted average is the honest tool for this little data and keeps the app small. Predictions aren't shared with your partner, only the periods you choose to share.
- Shown on Today (Period card) and as dashed outlines on your own calendar for the next 3 cycles. It's an estimate, not medical advice or contraception. Turn it off in Settings, Tracking.

**Dark mode.** Settings, Appearance: match your device (default), light, or dark. Saved on that device. The colours are CSS variables in `src/index.css`; text and key pairs were checked against WCAG AA contrast in both themes.

**Export and deletion.** Settings, Your data: download everything as JSON, or a daily table as CSV for a spreadsheet. Push keys and old notifications are left out. Deleting your account (type DELETE) removes your profile and every log through `delete_my_account()`; a linked partner stays and the link is removed.

**Accessibility, what was done**
- Skip link, a real `main` landmark, a page title per screen, and focus moved to the new screen when you change tabs.
- Text and control colours checked for contrast in both themes; ring colours are never the only signal (labels, percentages, dots and dashed outlines carry the same information).
- Every input has a label, and field errors are tied to their input.
- Touch targets are at least 44px; the app respects "reduce motion" (animations, confetti and pulsing placeholders).
- Not done: testing with a real screen reader (VoiceOver, TalkBack). Try the main flows with one before you share the app widely.

## Decisions worth knowing

- **Client checks are for UX only.** Every rule is repeated as a database constraint or in a function, because anyone can bypass browser code.
- **Invite codes are stored as plain text**, not hashed. A 6-character code has about 30 bits, so a hash can be reversed in seconds and adds nothing. Protection comes from the 2-hour expiry, single use, row security, and attempt limits (5 wrong guesses per person per 15 minutes, plus a global brake).
- **One partner at a time** is enforced by the table structure, not just app logic.
- **Periods are private until the owner agrees.** A share setting for periods can't be turned on without a recorded consent time.
- **Adults only.** Onboarding and the database both reject under-18 birth dates.
- **Less data collected.** Sex isn't asked, only birth date, height, weight and goals. Partners see a name only, never birth date or height.
- **Calendar rings use your current goals,** so changing a goal re-scores past days.

## First run

1. Run `npm run typecheck`. Fix anything it reports, then `npm run build`.
2. In the SQL editor, run the seven migrations in order (`0001` to `0007`). If one errors, send me the message and the line.
3. Sign in with your email, enter the code, finish onboarding, and check the rows landed in `profiles`, `goals` and `weight_logs`.
4. On Today, add some water, log steps and a meal, and fill all three rings once to see the confetti. Reload the page and check everything is still there, then open Trends.
5. To test linking you need two accounts, for example your own email and a second one, in two browsers or one normal and one private window. On the first, open Partner and make a code. On the second, open Partner and enter it. Both screens should switch to the linked view. Log some water on one and watch it appear on the other. Then turn a sharing switch off and check the other side shows "Not shared" within a minute.
6. Open Calendar. Today should show hearts for what you've logged. Log a period spanning a few days (Today, period card) and check those days are tinted. Tap a day to see the details. With two linked accounts, switch the toggle to your partner and check their days appear, then turn a sharing switch off on their side and check the note under the grid.
7. In Settings, turn on reminders and tap Send a test. A notification should arrive within seconds. Set a reminder time a few minutes ahead (outside quiet hours, with that item not yet logged) and wait for the next 5-minute mark. Then fill your water goal on Today and check Notifications for the cheer. With two linked accounts, the other one should get a push.

8. **Offline:** with the app open on Today, switch the phone to airplane mode. The banner appears. Add a glass of water, log steps, and save a mood. Reload the page: it still opens with your data. Turn airplane mode off: within a few seconds the banner shows syncing and then disappears. Check the rows in Supabase.
9. **Predictions:** log three periods with start dates about four weeks apart (use "Period started" with an earlier date, ending each one). The Period card shows an expected date and the calendar shows dashed days.
10. **Dark mode and data:** in Settings try Appearance, then download both exports and open them. Last, make a throwaway second account and delete it to check the whole deletion flow.

## Where it could go next

Nothing is planned beyond Phase 5. Ideas if you want more: a weekly summary message, a shared goal for the two of you, photo-free progress milestones, a Hindi translation, and a proper end-to-end test suite (Playwright against a test Supabase project), which is the most valuable next step before real users.
