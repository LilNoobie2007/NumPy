# NumPy — Personal Health & Wellness PWA for Two

**Live App:** [numpy-health.vercel.app](https://numpy-health.vercel.app)

NumPy is an offline-first, mobile-focused Progressive Web App built for everyday health tracking and low-friction partner accountability. Engineered on a **zero-cost serverless architecture**, it pairs on-device Web Worker NLP and statistical insights with Supabase Row Level Security, biometric WebAuthn Passkeys, Web Push reminders, and client-side vector PDF reporting.

---

## Key Features

### Daily Tracking & On-Device Hinglish Voice Logger
- **TripleHeart Goal Rings:** Tactile concentric progress rings for Steps, Water, and Weight with Rest Day protection and analog hydration pacing gauges.
- **Magic Logger (Web Worker):** Pure-TypeScript natural-language parser running off the main thread (`magicParser.worker.ts`) supporting English, Romanized Hinglish, and Devanagari script—including Indian fractions (`aadha`, `dedh`, `dhai`, `saade`, `paune`), phonetic ASR drift normalization, and one-tap multi-metric logging (`"2 glass paani, lunch dal chawal, 30m walk"`).
- **Daily Micro-Habits:** Horizontal one-tap habit strip with custom emoji/title management, haptic feedback, and celebratory micro-confetti when every habit for the day is cleared.
- **Cycle & Wellness Tracking:** Optional period logging with on-device cycle/ovulation estimates, plus sleep, workout minutes, caffeine, mood, and quick snack chips.

### Duo Co-op & Real-Time Partner Sync
- **Consent-First Linking:** Single-use 2-hour invite codes with granular per-metric sharing controls (explicit consent recorded in Postgres before period data can ever be shared).
- **Duo Streak & Co-op Challenges:** Shared streak tracking and 5-day / 7-day co-op pacts (Hydration, Walk Squad, Micro-Habit Sprint) with animated combined progress bars.
- **Quick Pokes & Emoji Cheers:** One-tap nudges and reactions with client + server rate-limiting (1-hour poke cooldown) and instant Web Push delivery via Supabase Edge Functions.

### Private Analytics & Clinical Exports
- **Pattern Insights (Web Worker):** On-device statistical correlation engine (`correlation.worker.ts`) surfacing personal links between hydration, steps, sleep, and mood without sending analytics to third-party APIs.
- **Interactive Trends & 90-Day Rhythm:** Tap-to-inspect bar/line charts with 7-day rolling weight averages and a collapsible 90-day consistency heatmap.
- **Doctor-Ready PDF Dossier:** Dynamically imported `pdf-lib` generator producing a clean, English-only 2-page clinical summary (Executive KPI snapshot + zebra-striped daily vitals and 180-day cycle log) with native mobile Share Sheet support (`navigator.share`).

### Authentication, Sync & Polish
- **Biometric Passkeys (WebAuthn):** Native Face ID / Fingerprint login via Supabase Auth Passkeys alongside 6-digit Email OTP fallback.
- **Health App Sync Webhook:** Per-user hashed sync tokens connecting Android Health Connect (`HC Webhook` / Samsung Health / Apex Wear) and Apple Shortcuts directly to the `health-sync` Edge Function.
- **Offline-First & Motion Craft:** Workbox precaching, offline mutation queue with sync status indicator, `layoutId` spring-gliding controls, Dynamic Island floating toasts, and `prefers-reduced-motion` support.

---

## Tech Stack & Architecture

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 18, TypeScript 5.6, Vite 5, Tailwind CSS, Framer Motion |
| **State & Forms** | TanStack Query v5, React Hook Form, Zod |
| **On-Device Compute** | Dedicated Web Workers (`magicParser.worker.ts`, `correlation.worker.ts`), lazy-loaded `pdf-lib` |
| **Backend & Auth** | Supabase (PostgreSQL, Row Level Security, Auth Email OTP + WebAuthn Passkeys, Realtime) |
| **Serverless & Push** | Supabase Edge Functions (Deno + `web-push` VAPID), Postgres scheduled dispatch |
| **PWA & Hosting** | `vite-plugin-pwa` (Workbox), Vercel CDN with strict `Permissions-Policy` headers |

---

## Security & Privacy Architecture

- **Strict Row Level Security (RLS):** Every table (`daily_summaries`, `water_logs`, `step_logs`, `weight_logs`, `food_logs`, `mood_logs`, `period_logs`, `wellness_logs`, `habits`, `habit_logs`, `coop_challenges`, `partner_nudges`) enforces user ownership at the database layer.
- **Scoped Partner Access:** Cross-user reads/writes are gated by `SECURITY DEFINER` helpers (`get_partner_profile`, `get_my_partnership_id`, `is_my_partner`) and explicit `share_settings` checks.
- **Zero Paid AI / Third-Party Trackers:** Voice parsing, habit correlations, cycle predictions, and PDF rendering execute 100% client-side.
- **Data Portability & Deletion:** Full JSON export, spreadsheet-ready CSV export, clinical PDF export, and one-step irreversible account deletion (`delete_my_account` RPC).

---

## Project Structure

```text
src/
├── app/                   # AuthProvider, router shell, profile hooks
├── components/            # TripleHeart, Toast, Sheet, CollapsibleCard, AnimatedNumber, charts, WhatsNewSheet
├── features/
│   ├── auth/              # Email OTP + WebAuthn Passkey Login
│   ├── home/              # Today view
│   ├── partner/           # PartnerDay, DuoCoopCard, PartnerNudgeBar, SharingSection
│   ├── settings/          # Settings hub, PasskeysSection, AppSyncSection, DataSection
│   ├── tracking/          # MagicLogger, MicroHabitsStrip, Water/Steps/Weight/Meals/Period cards
│   └── trends/            # Trends charts, Pattern Insights, 90-day HabitHeatmap
├── lib/                   # supabase, magicParser, correlations, doctorPdf, passkeys, haptics, offline sync
└── workers/               # Dedicated Web Workers for NLP & correlations
supabase/
├── migrations/            # Ordered SQL schema & RLS migrations (0001–0014)
└── functions/
    ├── notify/            # Web Push dispatcher (cron, test & partner pokes)
    └── health-sync/       # Authenticated webhook for Health Connect & Apple Shortcuts
```

---

## Local Development

### Prerequisites
- Node.js 20+
- Supabase CLI (`npx supabase`)

### Setup
```bash
git clone [https://github.com/LilNoobie2007/NumPy.git](https://github.com/LilNoobie2007/NumPy.git)
cd NumPy
npm install
```

Create a `.env.local` file in the project root:
```env
VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<your-anon-key>
VITE_VAPID_PUBLIC_KEY=<your-vapid-public-key>
```

Run locally:
```bash
npm run dev
```

Verify types and production PWA build:
```bash
npm run typecheck
npm run build
```

---

## Deployment

### Database Migrations & Edge Functions (Supabase)
```bash
npx supabase db push --remote
npx supabase functions deploy notify --no-verify-jwt
```

Configure these secrets in Supabase Edge Functions:
- `NOTIFY_SECRET`
- `VAPID_PUBLIC_KEY`
- `VAPID_PRIVATE_KEY`
- `VAPID_SUBJECT`

For Passkeys, enable **Authentication → Passkeys** in the Supabase Dashboard with your production domain as the Relying Party ID and Allowed Origin.

### Frontend (Vercel)
Push to `main` to trigger an automatic Vercel production build (`tsc --noEmit && vite build`) with Workbox PWA generation.

---

## License & Attribution

Built and engineered by **Kevin Makwana**.  
© 2026 Kevin Makwana · NumPy Health Tracking. All rights reserved.