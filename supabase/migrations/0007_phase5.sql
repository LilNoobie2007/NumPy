-- NumPy · 0007 · Phase 5
-- Period predictions are optional per person. On by default, only used when periods are tracked.
alter table public.profiles
  add column period_predictions boolean not null default true;
