-- NumPy · 0015 · 15-day non-repeating notification rotation engine (256 templates)
-- Tracks template_id per sent notification, enforces a 15-day cooldown with LRU fallback,
-- expands every (category, tone) bucket to 16 unique Hinglish lines, and allows 'poke'/'reaction' kinds.

-- 1. Track template_id on sent notifications so dynamic placeholders ({left}, {goal}) still dedupe accurately
alter table public.notifications
  add column if not exists template_id uuid references public.notification_templates (id) on delete set null;

create index if not exists notifications_user_template_time
  on public.notifications (user_id, template_id, created_at desc)
  where template_id is not null;

-- 2. Allow 'poke' and 'reaction' in notifications.kind so PartnerNudgeBar pushes persist cleanly
do $$
declare
  c_name text;
begin
  select conname into c_name
  from pg_constraint
  where conrelid = 'public.notifications'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) like '%kind%';
  if c_name is not null then
    execute format('alter table public.notifications drop constraint %I', c_name);
  end if;
end $$;

alter table public.notifications
  add constraint notifications_kind_check
  check (kind in ('reminder', 'congrats', 'partner', 'test', 'poke', 'reaction'));

-- 3. 15-day non-repeating selector with least-recently-used (LRU) fallback
create or replace function public.pick_notification_template(
  p_user     uuid,
  p_category text,
  p_tone     text
)
returns table (id uuid, body text)
language plpgsql
security definer
set search_path = public
as $$
begin
  -- First choice: random active template NOT sent to this user in the last 15 days
  return query
  select t.id, t.body
  from public.notification_templates t
  where t.category = p_category
    and t.tone = p_tone
    and t.active
    and not exists (
      select 1
      from public.notifications n
      where n.user_id = p_user
        and n.template_id = t.id
        and n.created_at >= now() - interval '15 days'
    )
  order by random()
  limit 1;

  if found then
    return;
  end if;

  -- Fallback (if user burned through all 16 lines inside 15 days): pick least-recently-used
  return query
  select t.id, t.body
  from public.notification_templates t
  left join lateral (
    select max(n.created_at) as last_used
    from public.notifications n
    where n.user_id = p_user
      and n.template_id = t.id
  ) u on true
  where t.category = p_category
    and t.tone = p_tone
    and t.active
  order by u.last_used asc nulls first, random()
  limit 1;
end $$;

revoke all on function public.pick_notification_template(uuid, text, text) from public, anon, authenticated;

-- 4. Update generate_reminders() to use 15-day rotation & store template_id
create or replace function public.generate_reminders() returns integer
language plpgsql security definer set search_path = public as $$
declare
  r        record;
  picked   record;
  made     integer := 0;
  cur      numeric;
  goal     numeric;
  left_txt text;
  msg      text;
  nowt     time;
begin
  for r in
    select p.id, p.name, p.tone, p.tracks_periods, p.quiet_start, p.quiet_end,
           (now() at time zone p.timezone)       as local_ts,
           (now() at time zone p.timezone)::date as local_date,
           cat.category,
           coalesce(pr.preferred_time, public.default_reminder_time(cat.category)) as due_time
    from public.profiles p
    cross join (values ('water'), ('steps'), ('weight'), ('food'), ('mood'), ('period')) as cat(category)
    left join public.notification_prefs pr on pr.user_id = p.id and pr.category = cat.category
    where p.onboarding_done
      and coalesce(pr.enabled, true)
      and exists (select 1 from public.push_subscriptions s where s.user_id = p.id)
  loop
    nowt := r.local_ts::time;
    continue when public.in_quiet_hours(nowt, r.quiet_start, r.quiet_end);
    continue when extract(epoch from nowt) < extract(epoch from r.due_time);
    continue when extract(epoch from nowt) >= extract(epoch from r.due_time) + 7200;

    left_txt := '';
    if r.category = 'water' then
      select coalesce(sum(amount_ml), 0) into cur from public.water_logs where user_id = r.id and log_date = r.local_date;
      select target_value into goal from public.goals where user_id = r.id and metric = 'water';
      continue when goal is null or cur >= goal;
      left_txt := (goal - cur)::integer::text || ' ml';
    elsif r.category = 'steps' then
      select coalesce(sum(steps), 0) into cur from public.step_logs where user_id = r.id and log_date = r.local_date;
      select target_value into goal from public.goals where user_id = r.id and metric = 'steps';
      continue when goal is null or cur >= goal;
      left_txt := (goal - cur)::integer::text || ' steps';
    elsif r.category = 'weight' then
      continue when exists (select 1 from public.weight_logs where user_id = r.id and log_date = r.local_date);
    elsif r.category = 'food' then
      continue when exists (select 1 from public.food_logs where user_id = r.id and log_date = r.local_date);
    elsif r.category = 'mood' then
      continue when exists (select 1 from public.mood_logs where user_id = r.id and log_date = r.local_date);
    elsif r.category = 'period' then
      continue when not r.tracks_periods;
      continue when not exists (
        select 1 from public.period_logs
        where user_id = r.id and end_date is null
          and start_date <= r.local_date and start_date >= r.local_date - 14
      );
    end if;

    select id, body into picked from public.pick_notification_template(r.id, r.category, r.tone);
    continue when picked.body is null;

    msg := replace(replace(picked.body, '{name}', r.name), '{left}', left_txt);
    continue when msg like '%{%';

    insert into public.notifications (user_id, category, kind, body, push, dedupe_key, template_id)
    values (r.id, r.category, 'reminder', msg, true, 'r:' || r.category || ':' || r.local_date, picked.id)
    on conflict (user_id, dedupe_key) do nothing;
    if found then made := made + 1; end if;
  end loop;
  return made;
end $$;

-- 5. Update notify_goal_done() to use 15-day rotation & store template_id
create or replace function public.notify_goal_done(p_user uuid, p_metric text, p_key text) returns void
language plpgsql security definer set search_path = public as $$
declare
  me       public.profiles;
  other_id uuid;
  other    public.profiles;
  picked   record;
begin
  select * into me from public.profiles where id = p_user;
  if not found then return; end if;

  select id, body into picked from public.pick_notification_template(p_user, 'goals', me.tone);
  if picked.body is not null then
    insert into public.notifications (user_id, category, kind, body, push, dedupe_key, template_id)
    values (
      p_user,
      'goals',
      'congrats',
      replace(replace(picked.body, '{name}', me.name), '{goal}', p_metric),
      false,
      'c:' || p_key,
      picked.id
    )
    on conflict (user_id, dedupe_key) do nothing;
  end if;

  select m2.user_id into other_id
  from public.partnership_members m1
  join public.partnership_members m2 on m2.partnership_id = m1.partnership_id and m2.user_id <> m1.user_id
  where m1.user_id = p_user;
  if other_id is null then return; end if;

  if not coalesce((select visible_to_partner from public.share_settings where owner_id = p_user and metric = p_metric), true) then return; end if;
  if not coalesce((select enabled from public.notification_prefs where user_id = other_id and category = 'partner'), true) then return; end if;
  if not exists (select 1 from public.push_subscriptions where user_id = other_id) then return; end if;

  select * into other from public.profiles where id = other_id;
  if not found or not other.onboarding_done then return; end if;

  select id, body into picked from public.pick_notification_template(other_id, 'partner', other.tone);
  if picked.body is null then return; end if;

  insert into public.notifications (user_id, category, kind, body, push, dedupe_key, template_id)
  values (
    other_id,
    'partner',
    'partner',
    replace(replace(replace(picked.body, '{name}', other.name), '{partner}', me.name), '{goal}', p_metric),
    true,
    'p:' || p_user::text || ':' || p_key,
    picked.id
  )
  on conflict (user_id, dedupe_key) do nothing;
end $$;

-- 6. Seed 256 fresh templates (16 per category × tone) so daily nudges never repeat inside 15 days
delete from public.notification_templates;

insert into public.notification_templates (category, tone, body)
values
  -- ── WATER · ROAST (16) ──
  ('water','roast',$$Oye {name}, itna glow free mein nahi milta—bottle uthao aur paani piyo, {left} baaki hai abhi 😉$$),
  ('water','roast',$$Chai pe itna pyaar aur paani ko seen-zone? Galat baat hai {name}, {left} aur pee lo chup-chaap 💧$$),
  ('water','roast',$$Tumhari bottle mujhse zyada ignored feel kar rahi hai {name}—ek sip le lo, {left} left today!$$),
  ('water','roast',$$Itna dry mat bano {name}, thoda paani pee lo warna main khud pilane aa jaunga 👀 {left} to go.$$),
  ('water','roast',$$Cutie, coffee paani mein count nahi hoti. Jao jaldi sip lo {name}, {left} bacha hai abhi.$$),
  ('water','roast',$$Bottle paas rakh ke bhi pyaase rehna talent hai {name}. Chalo {left} aur niptao jaldi!$$),
  ('water','roast',$$Aaj Sahara desert ka audition chal raha hai kya {name}? Paani piyo, {left} pending hai!$$),
  ('water','roast',$$Paudhon ko bhi time pe paani mil jata hai {name}, khud pe bhi rehem karo—{left} left 💧$$),
  ('water','roast',$$Tumhari water bottle ne mujhe complaint bheji hai {name}: "Use me!" Bas {left} aur bacha hai.$$),
  ('water','roast',$$Hawa se hydrate hone ka naya feature launch hua hai kya {name}? {left} pee lo fatfat 😉$$),
  ('water','roast',$$Ek glass paani peene mein 10 second lagte hain {name}, reels baad mein dekh lena—{left} to go!$$),
  ('water','roast',$$Aaj bottle sirf table decoration ban ke reh gayi hai {name}. Uthao aur {left} complete karo!$$),
  ('water','roast',$$Kidney ka VIP reminder aaya hai {name}: thoda paani bhejo andar, {left} bacha hai abhi 💧$$),
  ('water','roast',$$Pyaas lagne ka wait mat karo {name}, thoda smart bano aur ek sip lo—{left} left today.$$),
  ('water','roast',$$Itna attitude paani ke liye achha nahi {name}! Ek pyaara sa glass khatam karo, {left} baaki hai.$$),
  ('water','roast',$$Hydration meter ro raha hai kone mein {name}. Chalo {left} pee ke usko khush kar do 😉$$),

  -- ── WATER · GENTLE (16) ──
  ('water','gentle',$$Paani piya {name}? Glow sirf filter se nahi aata, ek pyaara sa sip le lo—bas {left} aur 💧✨$$),
  ('water','gentle',$$Hey {name}, kaam thoda ruk sakta hai par tumhara khayal nahi. Ek glass paani pee lo, {left} left ❤️$$),
  ('water','gentle',$$Chhota sa water break mere kehne pe {name}? Bas {left} door ho aaj ke goal se.$$),
  ('water','gentle',$$Apna dhyaan rakha karo {name}—thoda fresh ho jao ek glass paani ke saath, {left} baaki hai.$$),
  ('water','gentle',$$Sip by sip ho jayega {name}. Tum shine karte raho, bas {left} aur pee lena aaj ✨$$),
  ('water','gentle',$$Yaad dilaane aaya hoon {name}—paani pee lo, aaj ke liye bas {left} aur bacha hai 💧$$),
  ('water','gentle',$$Ek thanda glass paani abhi bilkul perfect lagega {name}. Bas {left} aur poora karna hai.$$),
  ('water','gentle',$$Thoda ruk ke saans lo aur paani pee lo {name}. Tumhara target sirf {left} door hai ❤️$$),
  ('water','gentle',$$Bottle bhar ke paas rakh lo {name}, yaad bhi rahega aur {left} aasani se ho jayega 💧$$),
  ('water','gentle',$$Din bhar energy bani rahe iske liye ek sip abhi le lo {name}—{left} left today.$$),
  ('water','gentle',$$Kaam mein kho jaana normal hai {name}, bas paani mat bhoolna. {left} aur baaki hai ✨$$),
  ('water','gentle',$$Chhoti si self-care break {name}: ek glass paani aur ek smile. {left} to go today!$$),
  ('water','gentle',$$Aaj ka hydration goal bilkul paas hai {name}—bas {left} aur, tum kar loge 💧$$),
  ('water','gentle',$$Ek pyaara sa reminder {name}: body ko paani ki zaroorat hai, {left} bacha hai aaj ka.$$),
  ('water','gentle',$$Thoda fresh feel karna hai {name}? Ek glass paani pee lo, bas {left} left hai ❤️$$),
  ('water','gentle',$$Har glass count hota hai {name}. Abhi ek pee lo, phir sirf {left} ke paas pahunch jaoge ✨$$),

  -- ── STEPS · ROAST (16) ──
  ('steps','roast',$$Kya {name}, aaj bed ko hi apna soulmate bana liya kya? Utho, {left} aur chalna hai abhi!$$),
  ('steps','roast',$$Tumhare shoes tumhe miss kar rahe hain {name}. Thoda tehel aao, bas {left} aur 👟😉$$),
  ('steps','roast',$$Reels scroll karne se cardio nahi hota {name}! Chalo thoda bahar chalo, {left} baaki hain.$$),
  ('steps','roast',$$Lift lena cheating hai {name}. Seedhiyan ya walk—choice tumhari, {left} left today!$$),
  ('steps','roast',$$Aaj couch ko thoda break do {name}, duniya bhi tumhe dekhna chahti hai. {left} to go ✨$$),
  ('steps','roast',$$Phone bhi bore ho gaya ek hi jagah baithe-baithe {name}. Chalo {left} poore karke aao!$$),
  ('steps','roast',$$Angoothe ki gym band karo {name}, pairon ko bhi thoda kaam do—{left} bacha hai aaj!$$),
  ('steps','roast',$$Aaj steps work-from-home pe chal rahe hain kya {name}? Utho aur {left} niptao 👟$$),
  ('steps','roast',$$Chair se chipakne ka world record banana hai {name}? Chalo {left} chal ke dikhao 😉$$),
  ('steps','roast',$$Ghar mein fridge tak jaana walk nahi hota {name}! Thoda lamba round maaro, {left} left.$$),
  ('steps','roast',$$Steps ka goal tumhe chidha raha hai {name}. Jao muh band kar do uska—{left} to go!$$),
  ('steps','roast',$$Thodi der bina baithe rehne ka challenge accept karo {name}: sirf {left} aur chalna hai.$$),
  ('steps','roast',$$Tumhare sneakers dust jama kar rahe hain {name}. Unko bahar le chalo, {left} baaki hain 👟$$),
  ('steps','roast',$$Overthinking karte-karte walk hi kar lo {name}, dono kaam ho jayenge—{left} left today!$$),
  ('steps','roast',$$Aaj ka cardio sirf typing raha hai {name}. Chalo 15 minute ghoom aao, {left} bacha hai 😉$$),
  ('steps','roast',$$Step counter pooch raha hai {name}: "Main zinda hoon ya off kar doon?" {left} to go!$$),

  -- ── STEPS · GENTLE (16) ──
  ('steps','gentle',$$Thodi taazi hawa aur ek pyaari si walk ho jaye {name}? Bas {left} aur baaki hain 🌙$$),
  ('steps','gentle',$$Favourite gaana lagao aur thoda tehel lo {name}—mood bhi ban jayega aur {left} bhi poore!$$),
  ('steps','gentle',$$Shaam ka mausam aur thodi si walk {name}? Bas {left} door ho aaj ke target se ✨$$),
  ('steps','gentle',$$Din bhar baith ke thak gaye hoge {name}, thoda stretch karke walk le lo—{left} left ❤️$$),
  ('steps','gentle',$$Dinner ke baad 10 minute ki pyaari si walk {name}? Bas {left} aur reh gaye hain.$$),
  ('steps','gentle',$$Aaram se hi sahi, tum kar loge {name}. Chalo thoda chal lo, {left} aur baaki hain.$$),
  ('steps','gentle',$$Kisi dost ya partner ko call lagao aur chalte-chalte baat karo {name}—{left} pata bhi nahi chalega 👟$$),
  ('steps','gentle',$$Screen se thoda break lo {name}, 10 minute bahar walk karke achha lagega—{left} to go.$$),
  ('steps','gentle',$$Chhote-chhote rounds bhi goal poora kar dete hain {name}. Bas {left} aur aaj ke liye ✨$$),
  ('steps','gentle',$$Shaam ki hawa mein ek chhoti si sair {name}? Mind fresh ho jayega aur {left} bhi cover honge.$$),
  ('steps','gentle',$$Thoda sa move karne se neend bhi mast aati hai {name}. Bas {left} left today ❤️$$),
  ('steps','gentle',$$Apna fav podcast lagao aur ek round maar aao {name}—{left} aaram se ho jayega 🎧$$),
  ('steps','gentle',$$Aaj ke goal ke bilkul kareeb ho {name}. Thoda sa aur chal lo, sirf {left} bacha hai!$$),
  ('steps','gentle',$$Pairon ko thoda stretch aur fresh air dono mil jayenge {name}. {left} to go today 👟$$),
  ('steps','gentle',$$Bina jaldi ke apni pace pe chal lo {name}. Bas {left} aur complete karna hai aaj.$$),
  ('steps','gentle',$$Ek pyaari si evening walk tumhara din aur behtar bana degi {name}—{left} left ✨$$),

  -- ── WEIGHT · ROAST (16) ──
  ('weight','roast',$$Good morning {name}! Subah-subah scale ko ghost mat karo, bas 5 second lagenge 😉$$),
  ('weight','roast',$$Itni der mein toh tum mirror mein pose maar lete ho {name}—aaj ka quick check-in kar lo!$$),
  ('weight','roast',$$Scale kaatne nahi wali {name}, bas hello bolke aao subah-subah. 5 second ka kaam hai!$$),
  ('weight','roast',$$Morning cutie! Aaj ki subah scale pe ek chhoti si haziri laga ke shuru karo {name} ✨$$),
  ('weight','roast',$$Bhaago mat {name}, aaj ka number save karke din mast shuru karo—baaki sab set hai!$$),
  ('weight','roast',$$Subah ho gayi {name}, scale tumhara intezaar kar rahi hai. Chalo jaldi tap karke free ho jao.$$),
  ('weight','roast',$$Chai se pehle ek 5-second weigh-in {name}—consistency ka asli flex yahi hai 😉$$),
  ('weight','roast',$$Scale kone mein baith ke overthink kar rahi hai {name}. Ek baar mil aao usse!$$),
  ('weight','roast',$$Playlist chunne se kam time lagta hai weight log karne mein {name}. Jaldi kar do!$$),
  ('weight','roast',$$Aaj ka morning attendance pending hai {name}. Scale pe step karo aur tap maaro ✨$$),
  ('weight','roast',$$Scale ko koi opinion nahi hota {name}, bas seedha maths hai. Aaj ka number daal do!$$),
  ('weight','roast',$$Good morning {name}! Snooze toh dabaya hoga, ab weigh-in bhi log kar do chup-chaap 😉$$),
  ('weight','roast',$$Chart mein aaj ka dot miss mat karo {name}—streak achhi lagti hai bhari hui!$$),
  ('weight','roast',$$Ek tap mein weigh-in done ho jayega {name}, phir poora din aaram se bindaas ghoomo.$$),
  ('weight','roast',$$Subah ka sabse easy task bacha hai {name}: scale dekho, number daalo, kaam khatam!$$),
  ('weight','roast',$$Oye {name}, morning check-in skip karne ka koi valid excuse nahi hai aaj. Kar do log 😉$$),

  -- ── WEIGHT · GENTLE (16) ──
  ('weight','gentle',$$Good morning {name} ☀️ Ek quick check-in kar lo, phir aaram se apna pyaara sa din enjoy karo.$$),
  ('weight','gentle',$$Subah ki pyaari si shuruat {name}—bina kisi tension ke bas aaj ka weight note kar lo.$$),
  ('weight','gentle',$$Hey {name}, ek chhota sa morning check-in ho jaye? No pressure, bas jab free ho tab ❤️$$),
  ('weight','gentle',$$Morning {name}! Ek second lagega aaj ka check-in karne mein, phir poora din tumhara ✨$$),
  ('weight','gentle',$$Aaram se utho {name}, aur jab ready ho tab aaj ka weight save kar dena.$$),
  ('weight','gentle',$$Subah-subah khud ka khayal {name}—ek quick check-in aur din shuru!$$),
  ('weight','gentle',$$Aaj ka number koi judge nahi kar raha {name}, bas trend saaf rakhne ke liye ek dot hai ☀️$$),
  ('weight','gentle',$$Regular check-in se long-term progress samajh aati hai {name}. Aaj ka entry add kar do.$$),
  ('weight','gentle',$$Good morning {name}! Fresh hoke ek quick weigh-in kar lo, phir mast breakfast enjoy karo ❤️$$),
  ('weight','gentle',$$Naya din, nayi energy {name} ✨ Bas 5 second nikaal ke aaj ka weight note kar lena.$$),
  ('weight','gentle',$$Hey {name}, morning routine complete karne ka bas ek chhota sa step bacha hai—weigh-in!$$),
  ('weight','gentle',$$Steady habits hi sabse bada fark laati hain {name}. Jab convenient ho weight log kar do.$$),
  ('weight','gentle',$$Subah ka pyaara sa nudge {name} ☀️ Aaj ka number save karke chart update kar lo.$$),
  ('weight','gentle',$$No rush {name}—bas jab time mile aaj ka morning weigh-in add kar dena ❤️$$),
  ('weight','gentle',$$Ek chhota sa check-in din ki achhi shuruat karta hai {name}. Log today's weight!$$),
  ('weight','gentle',$$Good morning {name}! Aaj ka check-in done kar lo, baaki sab smooth chalega ✨$$),

  -- ── FOOD · ROAST (16) ──
  ('food','roast',$$Khaana khaaya {name}, ya aaj sirf mera dimaag khaane ka plan hai? 🍽️😉$$),
  ('food','roast',$$Hawa aur chai pe zinda rehne ka iraada hai kya {name}? Kuch achha khaao aur batao mujhe!$$),
  ('food','roast',$$Lunch ka time nikal gaya {name}—bhookhe rahoge toh gussa mujhpe nikaaloge, kuch khaa lo jaldi!$$),
  ('food','roast',$$Pet mein chuhe party kar rahe honge {name}. Pehle kuch khaao, phir yahan update kar dena 🍕$$),
  ('food','roast',$$Khaana skip kiya ya mujhe batana bhool gaye {name}? Sach-sach bata do, main judge nahi karunga.$$),
  ('food','roast',$$Kaam hota rahega {name}, par khaali pet charm kam ho jata hai. Kuch mast khaa lo jaldi!$$),
  ('food','roast',$$Food log itna khaali pada hai {name} ki echo aa raha hai! Meal update karo jaldi 🍽️$$),
  ('food','roast',$$Hangry mode on hone se pehle kuch khaa lo {name}, aur NumPy ko bhi bata dena 😉$$),
  ('food','roast',$$Meetings aur notifications se pet nahi bharta {name}! Proper khaana khaao aur log karo.$$),
  ('food','roast',$$Kya {name}, aaj photosynthesis try kar rahe ho kya? Chalo lunch khaao aur entry daalo!$$),
  ('food','roast',$$Bhookhe reh ke hero banne ki zaroorat nahi {name}. Kuch tasty khaao aur tap karo 🍛$$),
  ('food','roast',$$Aaj ka menu secret rakhna hai kya {name}? Jaldi batao kya khaaya abhi tak!$$),
  ('food','roast',$$Snacks ginna bhool gaye ya khaana hi bhool gaye {name}? Ek second mein update karo 😉$$),
  ('food','roast',$$Tummy ne urgent meeting invite bheja hai {name}. Pehle khaao, phir log karo 🍽️$$),
  ('food','roast',$$Chai-biscuit ko full meal bolna band karo {name}! Sahi khaana khaao aur add karo.$$),
  ('food','roast',$$Oye {name}, aaj ka khaana log karke dikhao ki apna khayal rakh rahe ho 😉$$),

  -- ── FOOD · GENTLE (16) ──
  ('food','gentle',$$Khaana khaaya {name}? Ek proper break lo, aaram se khaao aur mujhe bhi bata dena ❤️$$),
  ('food','gentle',$$Time se khaana zaroori hai {name}—aaj kya khaaya abhi tak? Ek tap mein bata do 🍽️$$),
  ('food','gentle',$$Apna khayal rakho {name}, meal skip mat karna. Kuch achha khaa lo aur yahan note kar dena.$$),
  ('food','gentle',$$Hey {name}, lunch ya snacks jo bhi liya ho, thoda sa time nikaal ke update kar do ✨$$),
  ('food','gentle',$$Thoda sa break le lo {name}, aaram se khaana khaao taaki baaki din energy bani rahe.$$),
  ('food','gentle',$$Kuch tasty khaaya aaj {name}? Jab free ho tab bas ek tap mein bata dena 😊$$),
  ('food','gentle',$$Kaam ke beech mein khaana mat bhoolna {name}. Ek achha meal aur phir quick log ❤️$$),
  ('food','gentle',$$Midday check-in {name} 🍽️ Aaj lunch mein kya tha? Add karke din track rakho.$$),
  ('food','gentle',$$Bina jaldi ke aaram se khaana enjoy karo {name}, baad mein bas ek tap mein log kar dena.$$),
  ('food','gentle',$$Sahi time pe khaana mood aur focus dono achha rakhta hai {name}. Meal log kar lo ✨$$),
  ('food','gentle',$$Hey {name}, kuch light ya heavy jo bhi khaaya ho, aaj ke food log mein jod do.$$),
  ('food','gentle',$$Apni energy ka khayal rakho {name}—ek pyaara sa meal break lo abhi ❤️$$),
  ('food','gentle',$$Khaana skip mat karna {name}. Kuch ghar ka ya pasand ka khaa lo aur note kar dena 🍛$$),
  ('food','gentle',$$Ek chhota sa food check-in {name}: breakfast aur lunch log kar do jab free ho.$$),
  ('food','gentle',$$Aaram se baith ke khaao {name}, screen door rakho—phir bas ek second mein update kar dena.$$),
  ('food','gentle',$$Pyaara sa reminder {name} 🍽️ Time se khaana aur thoda sa rest dono zaroori hain!$$),

  -- ── MOOD · ROAST (16) ──
  ('mood','roast',$$"Main theek hoon" wala drama yahan nahi chalega {name}—asli mood batao ek tap mein 👀$$),
  ('mood','roast',$$Poore din ke feelings chhupa ke kya karoge {name}? Dil ka haal batao jaldi!$$),
  ('mood','roast',$$Aaj ka vibe kya tha {name}—cute, dramatic ya full-on sleepy? Chalo batao abhi ✨$$),
  ('mood','roast',$$Itna mysterious mat bano {name}, ek emoji choose karne mein 2 second lagte hain 😉$$),
  ('mood','roast',$$Sone se pehle aaj ke din ka review toh de do {name}. Kaisa tha din?$$),
  ('mood','roast',$$Sab kar liya par dil ki baat abhi tak nahi batayi {name}—jaldi mood tap karo!$$),
  ('mood','roast',$$Mood log blank chhod ke suspense thriller bana rahe ho kya {name}? Update karo jaldi!$$),
  ('mood','roast',$$Aaj ki rating 5 stars thi ya 2 stars {name}? Ek tap mein review chhodo 😉$$),
  ('mood','roast',$$Doomscroll karne se kam effort lagta hai mood log karne mein {name}. Pick a face!$$),
  ('mood','roast',$$Poore din ke emotions ko VIP entry do {name}—aaj kaisa laga, jaldi tap karo ✨$$),
  ('mood','roast',$$Oye {name}, aaj ka mood guess karoon ya khud bataoge? 2 second ka kaam hai!$$),
  ('mood','roast',$$Chahe din mast gaya ho ya thoda chaotic {name}, honest check-in banta hai 😉$$),
  ('mood','roast',$$Mood tracker intezaar mein baitha hai {name}: aaj ka vibe select karo fatfat!$$),
  ('mood','roast',$$Paani aur steps ke baad ab dil ka status update bhi de do {name} 👀$$),
  ('mood','roast',$$Aaj ka episode hit tha ya filler {name}? Ek emoji tap karke batao!$$),
  ('mood','roast',$$Sone se pehle ek chhota sa confession {name}—aaj sach mein kaisa feel hua?$$),

  -- ── MOOD · GENTLE (16) ──
  ('mood','gentle',$$Aaj kaisa feel kar rahe ho {name}? Bas ek tap mein dil ka haal bata do ✨$$),
  ('mood','gentle',$$Din khatam hone se pehle ek pal khud ke liye {name}—kaisa guzra aaj ka din? ❤️$$),
  ('mood','gentle',$$Tumhari smile aur feelings dono zaroori hain {name}. Aaj ka mood share kar do jab free ho.$$),
  ('mood','gentle',$$Hey {name}, sab theek chal raha hai na? Ek chhota sa check-in kar lo mere liye.$$),
  ('mood','gentle',$$Aaj ka din pyaara tha ya thakane wala {name}? Ek face pick karke bata do 🌙$$),
  ('mood','gentle',$$Good evening {name}, thoda relax karo aur batao aaj ka din kaisa feel hua.$$),
  ('mood','gentle',$$Chahe aaj high energy ho ya slow day {name}, dono valid hain—bas ek tap mein note kar lo ❤️$$),
  ('mood','gentle',$$Sone se pehle man halka kar lo {name}—aaj ka mood check-in add kar do ✨$$),
  ('mood','gentle',$$Ek pyaara sa evening pause {name}: khud se poocho aaj kaisa laga aur save kar lo.$$),
  ('mood','gentle',$$Apne emotions ko bhi thodi jagah do {name}. Ek tap mein aaj ka mood log kar do 🌙$$),
  ('mood','gentle',$$Din bhar ki bhaag-daud ke baad {name}, ek second khud ke liye—kaisa raha din?$$),
  ('mood','gentle',$$Har din perfect hona zaroori nahi {name}, bas honest check-in kaafi hai ❤️$$),
  ('mood','gentle',$$Aaj ki sabse achhi baat kya rahi {name}? Apna mood log karke din wrap up karo ✨$$),
  ('mood','gentle',$$Relax karo {name}, chai ya paani lo, aur aaj ka mood face choose kar lo 😊$$),
  ('mood','gentle',$$Hey {name}, ek chhota sa check-in before bed—aaj kaisa feel kar rahe ho?$$),
  ('mood','gentle',$$Khud ka haal poochna bhi self-care hai {name} ❤️ Ek tap mein aaj ka mood save kar do.$$),

  -- ── PERIOD · ROAST (16) ──
  ('period','roast',$$Hey {name}, agar period khatam ho gaya ho toh end date daal do—warna main abhi bhi pamper mode mein hoon ❤️$$),
  ('period','roast',$$Quick check {name}: period over ho gaya kya? Bata do taaki dates bilkul perfect rahein ✨$$),
  ('period','roast',$$Oye {name}, period abhi chal raha hai ya khatam? Free hote hi ek tap mein update kar dena.$$),
  ('period','roast',$$Agar cramps chali gayi hain aur period over hai {name}, toh end date mark kar do jaldi!$$),
  ('period','roast',$$Calendar wait kar raha hai {name}—period khatam ho gaya ho toh bata do, warna aaram karo ❤️$$),
  ('period','roast',$$Bas ek chhota sa check-in {name}: period abhi bhi chal raha hai ya close kar dein?$$),
  ('period','roast',$$Period entry ko closure chahiye {name}! Agar over ho gaya ho toh end date daal do 😉$$),
  ('period','roast',$$NumPy ka calendar pooch raha hai {name}: "End date kab daaloge?" Jab free ho update kar do!$$),
  ('period','roast',$$Abhi bhi ongoing hai ya all clear {name}? Ek tap mein bata do taaki predictions accurate rahein ✨$$),
  ('period','roast',$$Open period log dikh raha hai {name}—khatam ho gaya ho toh close kar do, warna full rest lo ❤️$$),
  ('period','roast',$$Quick update banta hai {name}: period finish ho gaya kya? Bas 2 second lagenge!$$),
  ('period','roast',$$Agle mahine ka forecast accurate rakhna hai {name}, toh over hote hi end date daal dena ✨$$),
  ('period','roast',$$Hey {name}, period log abhi tak "ongoing" pe atka hai—agar done hai toh tap karke close karo!$$),
  ('period','roast',$$Pamper mode off karne ka time aa gaya ya abhi on rakhein {name}? End date update kar do ❤️$$),
  ('period','roast',$$Chhota sa reminder {name}: agar period khatam ho chuka hai toh calendar ko khushkhabri de do 😉$$),
  ('period','roast',$$Period tracker wait kar raha hai {name}—still going toh rest karo, done hai toh mark kar do!$$),

  -- ── PERIOD · GENTLE (16) ──
  ('period','gentle',$$Apna extra khayal rakhna {name} ❤️ Agar period chal raha hai toh aaram karo, khatam ho jaye toh update kar dena.$$),
  ('period','gentle',$$Sending warm hugs {name} 🤗 Comfort pe dhyaan do, aur jab period over ho jaye tab end date daal dena.$$),
  ('period','gentle',$$Hey {name}, kaisa feel kar rahe ho aaj? Rest karo—aur agar period khatam ho gaya ho toh bas mark kar dena.$$),
  ('period','gentle',$$Aaj extra pampering aur rest mandatory hai {name} ❤️ Jab period end ho jaye tab aaram se update kar dena.$$),
  ('period','gentle',$$Take it slow today {name}. Garam chai, rest, aur jab period over ho toh end date save kar dena ☕$$),
  ('period','gentle',$$Checking in on you {name}—sab theek hai na? Period khatam ho gaya ho toh bas ek tap mein close kar do ❤️$$),
  ('period','gentle',$$Khud pe bilkul gentle raho aaj {name} ✨ Period end ho jaye toh jab mann kare tab update kar dena.$$),
  ('period','gentle',$$Warm water aur proper rest lena {name}. Agar period over ho chuka hai toh end date add kar do ❤️$$),
  ('period','gentle',$$Koi jaldi nahi {name}—bas jab period khatam ho jaye tab calendar update kar dena taaki dates sahi rahein.$$),
  ('period','gentle',$$Thinking of you {name} ❤️ Agar abhi bhi discomfort hai toh aaram karo, warna end date mark kar dena.$$),
  ('period','gentle',$$Aaj sirf comfort aur cozy vibes {name} ☕ Period finish ho gaya ho toh bas ek tap mein note kar lo.$$),
  ('period','gentle',$$Ek pyaara sa check-in {name}: kaisi tabiyat hai aaj? Period over ho toh end date daal dena ❤️$$),
  ('period','gentle',$$Apni pace pe chalo {name}, koi pressure nahi. Bas period khatam hone pe log close kar dena ✨$$),
  ('period','gentle',$$Rest aur hydration dono pe dhyaan dena {name} ❤️ Period done ho gaya ho toh update kar do.$$),
  ('period','gentle',$$Sending lots of warmth {name} 🤗 Jab period complete ho jaye tab end date save kar lena.$$),
  ('period','gentle',$$Soft reminder {name}—period log abhi open hai. Chal raha hai toh take care, khatam ho toh close kar do ❤️$$),

  -- ── GOALS · ROAST (16) ──
  ('goals','roast',$$Oho {name}, {goal} goal poora kar diya! Aaj toh extra tareef banti hai 🔥😉$$),
  ('goals','roast',$$Kya baat hai {name}, {goal} goal seedha complete! Nazar na lage aaj toh ✨$$),
  ('goals','roast',$$Lagta hai {name} aaj full charm aur dedication mein hain—{goal} goal done!$$),
  ('goals','roast',$$Dekho toh sahi, bina kisi bahaane ke {goal} goal khatam! Impress kar diya {name} 🔥$$),
  ('goals','roast',$$Waah {name}, {goal} goal done! Aaj thoda flex karna banta hai boss.$$),
  ('goals','roast',$$Aaj suraj kis side se nikla hai {name}? {goal} goal bilkul time pe knock-out! 🔥$$),
  ('goals','roast',$$Main character energy on full blast {name}—{goal} goal check! ✨$$),
  ('goals','roast',$$Zero excuses, 100% results! {name} ne aaj ka {goal} goal uda diya 😉$$),
  ('goals','roast',$$Itni consistency dekh ke mujhe bhi motivation aa gaya {name}—{goal} goal done! 🔥$$),
  ('goals','roast',$$Shabaash {name}! {goal} goal poora karke aaj ka score zabardast kar diya ✨$$),
  ('goals','roast',$$Kaun bolta tha nahi hoga? {name} ne {goal} goal aaram se complete kar liya!$$),
  ('goals','roast',$$Aaj toh treat banti hai {name}—{goal} goal bina drama ke done ho gaya 🔥$$),
  ('goals','roast',$$Peak discipline unlocked {name}! {goal} goal check off ho gaya 😉$$),
  ('goals','roast',$$Look at you {name}, {goal} goal aise khatam kiya jaise roz ka kaam ho ✨$$),
  ('goals','roast',$$Respect badh gayi aaj {name}—{goal} goal 100% done! Keep rolling 🔥$$),
  ('goals','roast',$$Future you abhi khade hoke taaliyan baja raha hai {name}: {goal} goal complete!$$),

  -- ── GOALS · GENTLE (16) ──
  ('goals','gentle',$$So proud of you {name}! Aaj ka {goal} goal poora kar liya—keep glowing ✨❤️$$),
  ('goals','gentle',$$Waah {name}, {goal} goal complete! Chhoti-chhoti jeet hi sabse pyaari hoti hai.$$),
  ('goals','gentle',$$Yay {name}! Aaj ka {goal} goal done—tum sach mein kamaal kar rahe ho ❤️$$),
  ('goals','gentle',$$Dekha, tumne kar dikhaya {name}! {goal} goal poora ho gaya, well done ✨$$),
  ('goals','gentle',$$Bahut pyaara {name}, aaj ka {goal} goal complete! Enjoy this win.$$),
  ('goals','gentle',$$Ek aur din, ek aur jeet {name} ❤️ {goal} goal reached—be proud of yourself!$$),
  ('goals','gentle',$$Tumhari consistency dekh ke sach mein dil khush ho gaya {name}—{goal} goal done ✨$$),
  ('goals','gentle',$$Well done {name}! Aaj ka {goal} goal aaram se complete ho gaya 🎉$$),
  ('goals','gentle',$$Khud ke liye time nikaalna sabse bada win hai {name}—{goal} goal complete ❤️$$),
  ('goals','gentle',$$Aaj ka {goal} goal checked off {name}! Ab aaram se smile karo ✨$$),
  ('goals','gentle',$$Dheere-dheere sab badhiya ho raha hai {name}—{goal} goal poora ho gaya ❤️$$),
  ('goals','gentle',$$Super happy for you {name}! {goal} goal hit kar diya aaj 🎉$$),
  ('goals','gentle',$$Yeh hui na baat {name} ✨ Aaj ka {goal} goal bilkul pyaar se complete!$$),
  ('goals','gentle',$$Har din ka chhota effort bada result deta hai {name}—{goal} goal done ❤️$$),
  ('goals','gentle',$$You showed up for yourself today {name}! {goal} goal complete ✨$$),
  ('goals','gentle',$$Kamaal kar diya {name} 🎉 Aaj ka {goal} goal done, keep shining!$$),

  -- ── PARTNER · ROAST (16) ──
  ('partner','roast',$$Oye {name}, {partner} ne apna {goal} goal poora kar liya! Ab tumhari baari, impress karo unhe 😉$$),
  ('partner','roast',$$Breaking news {name}: {partner} aaj {goal} mein aage nikal gaye! Pyaar apni jagah, competition on hai 🔥$$),
  ('partner','roast',$$Dekho {name}, {partner} ne {goal} goal hit kar diya—ab tum kab match kar rahe ho unki vibe?$$),
  ('partner','roast',$$No pressure {name}, par {partner} ka {goal} goal done hai. Ek cute sa cheer bhejo aur apna bhi niptao!$$),
  ('partner','roast',$$Scoreboard update {name}: {partner} 1, excuses 0! Unka {goal} goal done ho gaya 🔥$$),
  ('partner','roast',$$Aaj {partner} full superstar mode mein hain {name}—{goal} goal complete! Tum peeche mat rehna 😉$$),
  ('partner','roast',$$Oho {name}, {partner} ne {goal} mein lead le li hai! Jaldi apna goal hit karke barabari karo ✨$$),
  ('partner','roast',$$Flex alert {name}: {partner} ka {goal} goal poora ho gaya! Ab tumhara turn hai boss 🔥$$),
  ('partner','roast',$$Lagta hai {partner} aaj haarne ke mood mein nahi hain {name}—{goal} goal done! 😉$$),
  ('partner','roast',$$Quick heads-up {name}: {partner} ne {goal} goal khatam kar diya. Ek tareef aur ek hustle dono bante hain!$$),
  ('partner','roast',$$Team captain aaj {partner} lag rahe hain {name}—unka {goal} goal 100% complete 🔥$$),
  ('partner','roast',$$Dekh rahe ho {name}? {partner} ne {goal} goal uda diya. Ab tum apna jalwa dikhao 😉$$),
  ('partner','roast',$$Chalo {name}, {partner} ne bar set kar diya hai aaj—unka {goal} goal done! ✨$$),
  ('partner','roast',$$Pyaar mein sab chalta hai {name}, par {partner} ka {goal} goal tumse pehle ho gaya! Catch up 🔥$$),
  ('partner','roast',$$Breaking: {partner} ne aaj ka {goal} goal jeet liya {name}! Ek emoji cheer toh banta hai 😉$$),
  ('partner','roast',$$Energy match karo {name}—{partner} ne abhi {goal} goal poora kiya hai! 🔥$$),

  -- ── PARTNER · GENTLE (16) ──
  ('partner','gentle',$$Cute update {name} 💌 {partner} ne apna {goal} goal poora kar liya—ek pyaara sa cheer bhej do unhe!$$),
  ('partner','gentle',$$Hey {name}, {partner} ne aaj ka {goal} goal complete kar liya! Dono saath mein kamaal lagte ho ❤️$$),
  ('partner','gentle',$$Good news {name}! {partner} ka {goal} goal done—ek sweet sa message bhej ke smile laa do unke face pe ✨$$),
  ('partner','gentle',$$Look at {partner} go! Unka {goal} goal poora ho gaya {name}, ab tumhari turn ❤️$$),
  ('partner','gentle',$$Little celebration moment {name} 🎉 {partner} ne aaj ka {goal} goal hit kar liya!$$),
  ('partner','gentle',$$Sweet news {name}: {partner} just finished their {goal} goal—ek pyaara sa reaction bhej do 💌$$),
  ('partner','gentle',$$Saath mein grow karne ka maza hi alag hai {name}—{partner} ka {goal} goal complete ho gaya ❤️$$),
  ('partner','gentle',$$Hey {name}, {partner} aaj bilkul shine kar rahe hain—{goal} goal done! Say well done ✨$$),
  ('partner','gentle',$$Pyaari si update {name} 💌 {partner} ne apna {goal} goal poora kar liya aaj.$$),
  ('partner','gentle',$$Proud partner moment {name} ❤️ {partner} ka {goal} goal complete—send them a cheer!$$),
  ('partner','gentle',$$Yay! {partner} ne aaj ka {goal} goal check off kar liya {name}—dono ki streak strong chal rahi hai ✨$$),
  ('partner','gentle',$$Smile trigger {name} 😊 {partner} just reached their {goal} goal today!$$),
  ('partner','gentle',$$Teamwork vibes {name} ❤️ {partner} ka {goal} goal done, ab apna bhi aaram se poora kar lo.$$),
  ('partner','gentle',$$Happy update {name} 💌 {partner} completed their {goal} goal—ek heart tap karke cheer karo!$$),
  ('partner','gentle',$$Look how consistent {partner} is being {name}—unka {goal} goal aaj poora ho gaya ✨$$),
  ('partner','gentle',$$Chhoti si khushkhabri {name} ❤️ {partner} ne apna {goal} goal complete kar liya aaj!$$);