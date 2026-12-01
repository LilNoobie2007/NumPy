# NumPy

**A privacy-first health tracker for two, built as an installable Progressive Web App (PWA).**

Live app: **[numpy-health.vercel.app](https://numpy-health.vercel.app)**

NumPy helps two partners track daily health metrics side by side—weight, water, steps, meals, mood, periods, and extra wellness habits—with offline-first logging, smart Web Push reminders, on-device period predictions, and granular per-metric privacy controls.

---

## Core Features

### Daily Tracking & Heart Rings (`src/features/home`, `src/features/tracking`)
* **TripleHeart Progress Rings (`src/components/TripleHeart.tsx`):** Concentric animated rings for **Steps** (outer), **Water** (middle), and **Weight** (inner), complete with goal-completion confetti and a 90-day history switcher.
* **Core Logs:** Quick-add water (`+250 ml`, `+500 ml`, custom, and instant undo), daily step count, weight tracking (supports both weight-loss and weight-gain targets, carrying forward your latest weigh-in across skipped days), meals (`ate` / `skipped` / `snacks` with notes), and mood check-ins with tags.
* **Extended Wellness Metrics (`MoreMetricsCard.tsx`):** Track sleep, workouts, energy, stress, aches, body measurements (waist/hips/chest), caffeine, alcohol, screen time, heart rate, blood pressure, and a yes/no medicine/supplement check-in (no drug names or doses stored).
* **Trends (`src/features/trends`):** 7-day and 30-day visual breakdowns for water, steps, weight, and mood.

### Partner Linking & Granular Sharing (`src/features/partner`)
* **One-to-One Pairing (`LinkCards.tsx`):** Generate a 6-character invite code (excluding ambiguous `I`, `O`, `0`, `1`) valid for 2 hours, protected by per-user rate limits (5 wrong guesses per 15 minutes) and a global brute-force circuit breaker.
* **Live Read-Only Sync (`PartnerDay.tsx`):** View your partner's daily rings and logs with real-time updates powered by Supabase Realtime. Partners can never add, edit, or delete your entries, and birth dates and heights are never exposed.
* **Per-Metric Privacy Switches (`SharingSection.tsx`):** Toggle visibility independently for weight, water, steps, mood (includes daily notes), meals (includes meal notes), extra wellness details, and periods. Periods stay private by default until explicitly enabled with recorded consent.

### Calendar & Period Predictions (`src/features/calendar`, `src/lib/periodPrediction.ts`)
* **24-Month History (`Calendar.tsx`, `DaySheet.tsx`):** Monthly grid with a You / Partner toggle, daily summary sheets, and active period indicators (capped at 15 days if an end date is left open).
* **On-Device Cycle Predictions:** Once 3 periods are logged (filtering out gaps under 18 or over 60 days), NumPy computes a weighted moving average of cycle lengths and displays a variance window (e.g., *around 26 Mar, ±2 days*) for the next 3 cycles on Today and as dashed outlines on your private calendar. Predictions are never shared with partners and can be toggled off in Settings.

### Smart Web Push Notifications (`supabase/functions/notify`, `src/features/notifications`)
* **Scheduled Reminders (`ReminderSettings.tsx`):** A 5-minute `pg_cron` job (`numpy-notify` → `tick_notifications()`) checks incomplete daily goals and sends one reminder per category per day within a 2-hour window, respecting user timezones (`Asia/Kolkata` default) and quiet hours (`22:00–07:00` default):
  * Weight (`07:30`) · Water (`11:00`) · Meals (`13:30`) · Steps (`18:00`) · Open Period (`20:00`) · Mood (`21:00`)
* **Roast & Gentle Modes:** 90 curated notification templates across both tones—habit-focused, never body-shaming.
* **Goal Cheers & Partner Alerts:** Completing a daily goal logs an in-app celebration and sends a push alert to your partner if that metric is shared and partner alerts are enabled. Notification history auto-prunes after 30 days.

### Offline-First PWA, Themes & Data Portability (`src/lib/offline`, `src/features/settings`)
* **Offline Queue & Cache (`src/lib/offline/`):** Reopen cached days, goals, and calendar views without a connection. Daily logs written offline are queued in IndexedDB/localStorage and flushed in chronological order when connectivity returns, on app reopen, and every 30 seconds.
* **Appearance & Accessibility (`AppearanceSection.tsx`):** System, Light, and Dark themes verified for WCAG AA contrast; skip links, semantic `main` landmarks, 44px minimum touch targets, non-color status indicators, and `prefers-reduced-motion` support.
* **Export & Account Deletion (`DataSection.tsx`):** Download your complete history as **JSON** or a daily summary spreadsheet as **CSV**, or permanently erase your profile and logs via `delete_my_account()`.

---

## Tech Stack & Project Structure

* **Frontend:** React, TypeScript, Vite, Tailwind CSS, Framer Motion, TanStack Query, React Hook Form, Zod
* **Backend:** Supabase (PostgreSQL, Row Level Security, Realtime, Edge Functions, Vault, `pg_cron`, `pg_net`)
* **PWA, Push & Hosting:** Vite PWA (Workbox), Web Push (`web-push` VAPID), Vercel

```text
├── public/
│   ├── push-sw.js               # Service worker push & notificationclick handlers
│   └── theme-init.js            # Pre-paint light/dark theme loader
├── src/
│   ├── app/                     # AuthProvider, useProfile, routing & AppShell
│   ├── components/              # TripleHeart, MiniHearts, OfflineBanner, Switch, Toast
│   ├── features/
│   │   ├── auth/                # 6-digit email OTP sign-in (Login.tsx)
│   │   ├── calendar/            # Monthly calendar grid & DaySheet
│   │   ├── home/                # Today dashboard & goal celebrations
│   │   ├── landing/             # Public landing page & interactive heart demo
│   │   ├── notifications/       # Notification feed & ReminderSettings
│   │   ├── onboarding/          # 4-step setup & 18+ age verification
│   │   ├── partner/             # Invite codes, PartnerDay & SharingSection
│   │   ├── settings/            # Profile, goals, theme, export & account deletion
│   │   ├── tracking/            # Water, steps, weight, meals, mood, period & extra logs
│   │   └── trends/              # 7-day & 30-day progress charts
│   └── lib/
│       ├── offline/             # fetch.ts, drain.ts, store.ts, sync.ts, persist.ts
│       ├── calendar.ts          # Ring math, month grid layout & period spans
│       ├── exportData.ts        # JSON & CSV data export builders
│       ├── periodPrediction.ts  # Weighted cycle forecasting math
│       ├── push.ts              # VAPID key conversion, subscription & test push client
│       └── supabase.ts          # Supabase client (OTP-only, detectSessionInUrl: false)
├── supabase/
│   ├── functions/
│   │   └── notify/index.ts      # Deno Edge Function for Web Push delivery
│   └── migrations/
│       ├── 0001_schema.sql      # Core tables, constraints & daily_summaries view
│       ├── 0002_rls.sql         # Row Level Security & read-only partner policies
│       ├── 0003_partner_rpc.sql # Partner code generation, redemption, unlink & account delete
│       ├── 0004_wellness_extra.sql
│       ├── 0005_partner_sharing.sql
│       ├── 0006_notifications.sql
│       └── 0007_phase5.sql
├── vercel.json                  # SPA rewrites & strict security headers (CSP, X-Frame-Options)
└── vite.config.ts               # Vite & VitePWA Workbox configuration
```

---

## Local Setup

### Prerequisites
* Node.js 20+
* A Supabase project with `pg_cron` and `pg_net` extensions enabled

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Create a `.env` file in the project root:
```env
VITE_SUPABASE_URL=[https://YOUR-PROJECT-REF.supabase.co](https://YOUR-PROJECT-REF.supabase.co)
VITE_SUPABASE_ANON_KEY=YOUR-SUPABASE-ANON-KEY
VITE_VAPID_PUBLIC_KEY=YOUR-VAPID-PUBLIC-KEY
```
*(Never expose `SUPABASE_SERVICE_ROLE_KEY` in client environment variables.)*

### 3. Run Database Migrations
In your Supabase **SQL Editor**, run the seven migration files in order:
1. `supabase/migrations/0001_schema.sql`
2. `supabase/migrations/0002_rls.sql`
3. `supabase/migrations/0003_partner_rpc.sql`
4. `supabase/migrations/0004_wellness_extra.sql`
5. `supabase/migrations/0005_partner_sharing.sql`
6. `supabase/migrations/0006_notifications.sql`
7. `supabase/migrations/0007_phase5.sql`

### 4. Configure OTP-Only Authentication
1. In Supabase **Authentication → Sign In / Providers → Email**, keep Email enabled with a **6-digit OTP length** and connect a custom SMTP provider for reliable production delivery.
2. In **Authentication → Emails**, update **Confirm signup**, **Magic Link**, **Change Email Address**, and **Reauthentication** to render `{{ .Token }}` without `{{ .ConfirmationURL }}` links (codes keep sign-ins inside installed iOS/Android PWAs instead of jumping out to Safari).
3. In **Authentication → URL Configuration**, set **Site URL** to `https://numpy-health.vercel.app` (or `http://localhost:5173` while developing) and add matching wildcard entries under **Redirect URLs**.

### 5. Deploy Web Push & Scheduler
1. Generate a VAPID key pair and a 32-byte webhook secret:
   ```bash
   npx web-push generate-vapid-keys
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
2. Set the backend secrets on a single line and deploy the `notify` Edge Function with `--no-verify-jwt` (the function validates `x-notify-secret` for cron jobs and user JWTs for test pushes):
   ```bash
   npx supabase login
   npx supabase link --project-ref YOUR-PROJECT-REF
   npx supabase secrets set VAPID_PUBLIC_KEY="..." VAPID_PRIVATE_KEY="..." VAPID_SUBJECT="mailto:you@example.com" NOTIFY_SECRET="..."
   npx supabase functions deploy notify --no-verify-jwt
   ```
3. Store the Edge Function URL and secret in **Supabase Vault** (SQL Editor) so the 5-minute `pg_cron` job (`numpy-notify`) can invoke it:
   ```sql
   select vault.create_secret('[https://YOUR-PROJECT-REF.supabase.co/functions/v1/notify](https://YOUR-PROJECT-REF.supabase.co/functions/v1/notify)', 'notify_function_url');
   select vault.create_secret('YOUR-NOTIFY-SECRET', 'notify_secret');
   ```

### 6. Run & Build Locally
```bash
npm run dev        # Start local dev server
npm run typecheck  # Run TypeScript checks
npm run build      # Create production bundle
```

---

## Deployment (Vercel)

1. Import this repository into Vercel using the **Vite** framework preset.
2. Add `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_VAPID_PUBLIC_KEY` under **Project Settings → Environment Variables**.
3. Deploy—`vercel.json` automatically configures SPA routing, service worker cache headers, and CSP/framing security headers.

---

## Architecture & Security Decisions

* **Database-Enforced Integrity:** Client-side validation is strictly for UX; all limits, future-date blocks, single-partner constraints, rate limits, and 18+ age checks are enforced via PostgreSQL constraints, triggers, and `SECURITY DEFINER` RPCs.
* **Minimal Data Collection:** Biological sex is never collected; only birth date, height, weight, and user-defined goals are stored.
* **Plain-Stat Predictions:** Cycle forecasting uses deterministic weighted statistics on-device rather than external ML dependencies, keeping bundle size small and data completely private.

---

© 2026 Kevin Makwana · NumPy. All rights reserved.