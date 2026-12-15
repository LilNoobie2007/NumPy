# NumPy · Health Tracking for Two

An installable, offline-first Progressive Web App built for two people to track daily health habits and stay accountable together—without sacrificing personal privacy.

**Live App:** [numpy-health.vercel.app](https://numpy-health.vercel.app)

## Features

- **Daily Habit Logging:** Track water intake, step counts, meals, weight progress, daily mood, and extra wellness details (sleep, workouts, energy, habits, body measurements, vitals) via a clean pill-tabbed sheet.
- **Cycle & Ovulation Tracking:** Log active or past periods up to 12 months back, record or auto-estimate ovulation dates on-device, view color-coded calendar predictions, and surface a gentle **Care Mode** cue for linked partners.
- **Interactive Trends:** Tap or drag across 7-day and 30-day Water, Steps, Weight, and Mood charts to inspect exact daily figures and goal progress.
- **Serverless App Sync:** Generate a personal SHA-256 hashed sync key under **Settings → App sync** to automatically push daily steps, workouts, sleep, and heart rate from **Android Health Connect** (Samsung Health, Apex Wear via webhook bridge) or **iPhone Apple Health** (via Apple Shortcuts)—with zero backend hosting fees.
- **Granular Partner Sharing:** Link accounts via one-time invite codes with per-metric Row Level Security (RLS) controls and a compact segmented Partner view.
- **Offline-First & Native Mobile UX:** Swipe left/right across all 5 tabs, drill-down Settings hub, Light/Dark themes, offline mutation queue, 6-digit email OTP sign-in, and Hinglish Web Push reminders (*Roast me* or *Keep it gentle*) with quiet hours.

## Tech Stack

- **Frontend:** React, TypeScript, Vite, Tailwind CSS, TanStack Query, React Hook Form, Zod, Workbox PWA
- **Backend & Security:** Supabase (PostgreSQL with RLS, Email OTP Auth, Edge Functions: `notify` & `health-sync`, `pg_cron`, Vault)
- **Hosting:** Vercel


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


## Local Setup

1. **Clone and install dependencies:**
   ```bash
   git clone git@github.com:LilNoobie2007/NumPy.git
   cd NumPy
   npm install
   ```

2. **Configure environment variables** in `.env`:
   ```env
   VITE_SUPABASE_URL=your_supabase_project_url
   VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
   VITE_VAPID_PUBLIC_KEY=your_web_push_vapid_public_key
   ```

3. **Start the development server:**
   ```bash
   npm run dev
   ```

## App Sync Webhook

POST JSON to `https://<project-ref>.supabase.co/functions/v1/health-sync` with header `x-sync-token: <your_personal_key>`:

```json
{
  "steps": 8420,
  "workout_minutes": 40,
  "sleep_hours": 7.5,
  "heart_rate": 68,
  "weight_kg": 70.2,
  "source": "android-health-connect"
}
```

---

© 2026 Kevin Makwana · NumPy. All rights reserved.