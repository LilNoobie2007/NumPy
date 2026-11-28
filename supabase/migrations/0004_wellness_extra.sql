-- NumPy · 0004 · one more wellness metric: a yes/no "took my medicines or supplements" check-in.
-- Deliberately stores no names or doses, which keeps sensitive data out of the database.
-- Run after 0003.

alter table public.wellness_logs drop constraint wellness_range;

alter table public.wellness_logs add constraint wellness_range check (
  case
    when metric = 'sleep_hours'       then value between 0 and 24
    when metric = 'workout_minutes'   then value between 0 and 1440
    when metric in ('energy', 'stress', 'pain') then value between 1 and 5
    when metric = 'heart_rate'        then value between 20 and 250
    when metric = 'bp_systolic'       then value between 50 and 260
    when metric = 'bp_diastolic'      then value between 30 and 160
    when metric = 'caffeine_cups'     then value between 0 and 30
    when metric = 'alcohol_units'     then value between 0 and 50
    when metric = 'screen_hours'      then value between 0 and 24
    when metric in ('waist_cm', 'hip_cm', 'chest_cm') then value between 20 and 250
    when metric = 'supplements_taken' then value in (0, 1)
    else false
  end
);
