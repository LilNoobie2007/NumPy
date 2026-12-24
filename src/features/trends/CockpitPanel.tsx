import { useState } from 'react'
import { motion } from 'framer-motion'
import { useQuery } from '@tanstack/react-query'
import { SpeedometerGauge } from '@/components/SpeedometerGauge'
import { RING_COLORS } from '@/components/TripleHeart'
import { hapticTap } from '@/lib/haptics'
import { supabase } from '@/lib/supabase'
import { useUserId } from '@/features/tracking/api'

interface CockpitTelemetry {
  window_days: number
  water_goal: number
  steps_goal: number
  today_water: number
  today_steps: number
  avg_water: number
  avg_steps: number
  water_pct: number
  steps_pct: number
  latest_weight: number | null
  avg_sleep: number | null
  avg_mood: number | null
  active_days: number
  consistency_pct: number
  habit_count: number
  habit_pct: number
  has_partner: boolean
  duo_streak: number
  pokes_7d: number
  pool_size: number
  pool_used_15d: number
  pool_fresh_pct: number
  generated_at: string
}

const fmt = (n: number) => Math.round(n).toLocaleString('en-IN')

export function CockpitPanel() {
  const uid = useUserId()
  const [days, setDays] = useState<7 | 30>(30)

  const query = useQuery({
    queryKey: ['cockpitTelemetry', uid, days],
    enabled: Boolean(uid),
    staleTime: 30_000,
    queryFn: async (): Promise<CockpitTelemetry> => {
      const { data, error } = await supabase.rpc('get_cockpit_telemetry', { p_days: days })
      if (error) throw error
      return data as CockpitTelemetry
    },
  })

  if (query.isLoading) {
    return (
      <section
        aria-busy="true"
        aria-label="Loading cockpit telemetry"
        className="rounded-[28px] bg-[#0B0D14] p-4 ring-1 ring-white/10"
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="h-4 w-32 animate-pulse rounded-full bg-white/10" />
          <div className="h-8 w-24 animate-pulse rounded-full bg-white/10" />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="col-span-2 aspect-[5/4] animate-pulse rounded-[26px] bg-white/5 sm:col-span-1 sm:aspect-square" />
          <div className="aspect-square animate-pulse rounded-[26px] bg-white/5" />
          <div className="aspect-square animate-pulse rounded-[26px] bg-white/5" />
        </div>
      </section>
    )
  }

  if (query.isError || !query.data) {
    return (
      <section role="alert" className="rounded-[28px] bg-[#0B0D14] p-5 text-center text-slate-200 ring-1 ring-white/10">
        <p className="text-sm font-bold">Cockpit offline</p>
        <p className="mt-1 text-xs text-slate-400">Couldn&apos;t read telemetry. Check your connection.</p>
        <button
          type="button"
          onClick={() => void query.refetch()}
          className="mt-3 rounded-full bg-white/10 px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
        >
          Retry
        </button>
      </section>
    )
  }

  const d = query.data

  const lcdStats = [
    { label: 'Today Water', val: `${fmt(d.today_water)} ml` },
    { label: 'Today Steps', val: fmt(d.today_steps) },
    { label: 'Latest Wt', val: d.latest_weight !== null ? `${d.latest_weight.toFixed(1)} kg` : '—' },
    { label: 'Avg Sleep', val: d.avg_sleep !== null ? `${d.avg_sleep.toFixed(1)} h` : '—' },
    { label: 'Duo Streak', val: d.has_partner ? `${d.duo_streak}d` : 'Solo' },
    { label: 'Pokes 7d', val: String(d.pokes_7d) },
  ]

  return (
    <section
      aria-label="NumPy cockpit telemetry dashboard"
      className="overflow-hidden rounded-[28px] bg-[#0B0D14] p-3.5 text-slate-100 shadow-[0_18px_40px_rgba(0,0,0,0.4)] ring-1 ring-white/[0.11] sm:p-4"
    >
      {/* Top Instrument Bezel Header */}
      <div className="mb-3.5 flex items-center justify-between gap-2 px-1">
        <div className="flex min-w-0 items-center gap-2">
          <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
          </span>
          <span className="truncate text-[11px] font-bold uppercase tracking-[0.14em] text-slate-300">
            Cockpit Telemetry
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <div role="group" aria-label="Cockpit window" className="inline-flex rounded-full bg-white/[0.06] p-0.5 ring-1 ring-white/10">
            {([7, 30] as const).map((r) => {
              const active = days === r
              return (
                <button
                  key={r}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    if (!active) hapticTap()
                    setDays(r)
                  }}
                  className={`relative rounded-full px-2.5 py-1 text-[10px] font-bold transition-colors ${
                    active ? 'text-[#0B0D14]' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="cockpit-window-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-slate-100"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">{r}D</span>
                </button>
              )
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              hapticTap()
              void query.refetch()
            }}
            aria-label="Refresh telemetry"
            className="grid h-7 w-7 place-items-center rounded-full bg-white/[0.06] text-slate-300 ring-1 ring-white/10 transition hover:bg-white/15 active:scale-95"
          >
            <svg
              viewBox="0 0 24 24"
              width="13"
              height="13"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={query.isFetching ? 'animate-spin' : ''}
              aria-hidden="true"
            >
              <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
            </svg>
          </button>
        </div>
      </div>

      {/* Primary 3-Dial Sports Cluster */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:items-center">
        {/* Hydration — centered Hero Dial on mobile & desktop */}
        <div className="col-span-2 sm:col-span-1 sm:order-2">
          <SpeedometerGauge
            label="Hydration"
            value={d.water_pct}
            max={120}
            redlineFrom={100}
            displayValue={`${Math.round(d.water_pct)}`}
            unit="%"
            subtitle={`Avg ${fmt(d.avg_water)} / ${fmt(d.water_goal)} ml`}
            accentColor={RING_COLORS.water}
            size="hero"
            tickLabels={['0', '60', '120']}
          />
        </div>

        <div className="sm:order-1">
          <SpeedometerGauge
            label="Steps"
            value={d.steps_pct}
            max={120}
            redlineFrom={100}
            displayValue={`${Math.round(d.steps_pct)}`}
            unit="%"
            subtitle={`Avg ${fmt(d.avg_steps)}`}
            accentColor={RING_COLORS.steps}
            size="compact"
          />
        </div>

        <div className="sm:order-3">
          <SpeedometerGauge
            label="Habits"
            value={d.habit_pct}
            max={100}
            redlineFrom={80}
            displayValue={`${Math.round(d.habit_pct)}`}
            unit="%"
            subtitle={d.habit_count > 0 ? `${d.habit_count} active` : 'No habits yet'}
            accentColor="#A78BFA"
            size="compact"
          />
        </div>
      </div>

      {/* Secondary Mini Diagnostic Gauges */}
      <div className="mt-2.5 grid grid-cols-3 gap-2">
        <SpeedometerGauge
          label="Mood"
          value={d.avg_mood ?? 0}
          min={1}
          max={5}
          displayValue={d.avg_mood !== null ? d.avg_mood.toFixed(1) : '—'}
          unit="/5"
          accentColor="#F43F5E"
          redlineFrom={4}
          size="compact"
        />
        <SpeedometerGauge
          label="Uptime"
          value={d.consistency_pct}
          max={100}
          displayValue={`${Math.round(d.consistency_pct)}`}
          unit="%"
          subtitle={`${d.active_days}/${d.window_days}d`}
          accentColor="#38BDF8"
          redlineFrom={80}
          size="compact"
        />
        <SpeedometerGauge
          label="Msg Pool"
          value={d.pool_fresh_pct}
          max={100}
          displayValue={`${Math.round(d.pool_fresh_pct)}`}
          unit="%"
          subtitle={`${d.pool_used_15d}/${d.pool_size} 15d`}
          accentColor="#F59E0B"
          redlineFrom={75}
          redlineColor="#34D399"
          size="compact"
        />
      </div>

      {/* Bottom Digital LCD Telemetry Strip */}
      <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-2xl bg-[#07080D] p-2.5 ring-1 ring-white/[0.07] sm:grid-cols-6">
        {lcdStats.map((s) => (
          <div key={s.label} className="min-w-0 px-1 text-center">
            <p className="truncate text-[8.5px] font-bold uppercase tracking-[0.09em] text-slate-500">
              {s.label}
            </p>
            <p className="num mt-0.5 truncate text-xs font-bold text-slate-100">{s.val}</p>
          </div>
        ))}
      </div>

      {/* Engraved Cluster Attribution */}
      <div className="mt-2.5 flex items-center justify-between px-1 text-[9px] font-medium tracking-[0.06em] text-slate-500">
        <span>NUMPY INSTRUMENT CLUSTER</span>
        <span>© {new Date().getFullYear()} KEVIN MAKWANA</span>
      </div>
    </section>
  )
}
