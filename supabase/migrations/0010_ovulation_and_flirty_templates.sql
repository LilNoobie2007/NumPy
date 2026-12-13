-- NumPy · 0010 · Add optional ovulation_date to period_logs + warmer, flirtatious, non-nerdy Hinglish templates

alter table public.period_logs
  add column if not exists ovulation_date date;

alter table public.period_logs
  drop constraint if exists period_logs_ovulation_sane;

alter table public.period_logs
  add constraint period_logs_ovulation_sane
  check (ovulation_date is null or (ovulation_date >= start_date and ovulation_date - start_date <= 45));

truncate table public.notification_templates;

insert into public.notification_templates (category, tone, body)
values
  -- water · roast (playful & flirty, never about bodies)
  ('water','roast',$$Oye {name}, itna glow free mein nahi milta—bottle uthao aur paani piyo, {left} baaki hai abhi 😉$$),
  ('water','roast',$$Chai pe itna pyaar aur paani ko seen-zone? Galat baat hai {name}, {left} aur pee lo chup-chaap 💧$$),
  ('water','roast',$$Tumhari bottle mujhse zyada ignored feel kar rahi hai {name}—ek sip le lo, {left} left today!$$),
  ('water','roast',$$Itna dry mat bano {name}, thoda paani pee lo warna main khud pilane aa jaunga 👀 {left} to go.$$),
  ('water','roast',$$Cutie, coffee paani mein count nahi hoti. Jao jaldi sip lo {name}, {left} bacha hai abhi.$$),
  ('water','roast',$$Bottle paas rakh ke bhi pyaase rehna talent hai {name}. Chalo {left} aur niptao jaldi!$$),

  -- water · gentle (warm, sweet & subtly flirty)
  ('water','gentle',$$Paani piya {name}? Glow sirf filter se nahi aata, ek pyaara sa sip le lo—bas {left} aur 💧✨$$),
  ('water','gentle',$$Hey {name}, kaam thoda ruk sakta hai par tumhara khayal nahi. Ek glass paani pee lo, {left} left ❤️$$),
  ('water','gentle',$$Chhota sa water break mere kehne pe {name}? Bas {left} door ho aaj ke goal se.$$),
  ('water','gentle',$$Apna dhyaan rakha karo {name}—thoda fresh ho jao ek glass paani ke saath, {left} baaki hai.$$),
  ('water','gentle',$$Sip by sip ho jayega {name}. Tum shine karte raho, bas {left} aur pee lena aaj ✨$$),
  ('water','gentle',$$Yaad dilaane aaya hoon {name}—paani pee lo, aaj ke liye bas {left} aur bacha hai 💧$$),

  -- steps · roast
  ('steps','roast',$$Kya {name}, aaj bed ko hi apna soulmate bana liya kya? Utho, {left} aur chalna hai abhi!$$),
  ('steps','roast',$$Tumhare shoes tumhe miss kar rahe hain {name}. Thoda tehel aao, bas {left} aur 👟😉$$),
  ('steps','roast',$$Reels scroll karne se cardio nahi hota {name}! Chalo thoda bahar chalo, {left} baaki hain.$$),
  ('steps','roast',$$Lift lena cheating hai {name}. Seedhiyan ya walk—choice tumhari, {left} left today!$$),
  ('steps','roast',$$Aaj couch ko thoda break do {name}, duniya bhi tumhe dekhna chahti hai. {left} to go ✨$$),
  ('steps','roast',$$Phone bhi bore ho gaya ek hi jagah baithe-baithe {name}. Chalo {left} poore karke aao!$$),

  -- steps · gentle
  ('steps','gentle',$$Thodi taazi hawa aur ek pyaari si walk ho jaye {name}? Bas {left} aur baaki hain 🌙$$),
  ('steps','gentle',$$Favourite gaana lagao aur thoda tehel lo {name}—mood bhi ban jayega aur {left} bhi poore!$$),
  ('steps','gentle',$$Shaam ka mausam aur thodi si walk {name}? Bas {left} door ho aaj ke target se ✨$$),
  ('steps','gentle',$$Din bhar baith ke thak gaye hoge {name}, thoda stretch karke walk le lo—{left} left ❤️$$),
  ('steps','gentle',$$Dinner ke baad 10 minute ki pyaari si walk {name}? Bas {left} aur reh gaye hain.$$),
  ('steps','gentle',$$Aaram se hi sahi, tum kar loge {name}. Chalo thoda chal lo, {left} aur baaki hain.$$),

  -- weight · roast
  ('weight','roast',$$Good morning {name}! Subah-subah scale ko ghost mat karo, bas 5 second lagenge 😉$$),
  ('weight','roast',$$Itni der mein toh tum mirror mein pose maar lete ho {name}—aaj ka quick check-in kar lo!$$),
  ('weight','roast',$$Scale kaatne nahi wali {name}, bas hello bolke aao subah-subah. 5 second ka kaam hai!$$),
  ('weight','roast',$$Morning cutie! Aaj ki subah scale pe ek chhoti si haziri laga ke shuru karo {name} ✨$$),
  ('weight','roast',$$Bhaago mat {name}, aaj ka number save karke din mast shuru karo—baaki sab set hai!$$),
  ('weight','roast',$$Subah ho gayi {name}, scale tumhara intezaar kar rahi hai. Chalo jaldi tap karke free ho jao.$$),

  -- weight · gentle
  ('weight','gentle',$$Good morning {name} ☀️ Ek quick check-in kar lo, phir aaram se apna pyaara sa din enjoy karo.$$),
  ('weight','gentle',$$Subah ki pyaari si shuruat {name}—bina kisi tension ke bas aaj ka weight note kar lo.$$),
  ('weight','gentle',$$Hey {name}, ek chhota sa morning check-in ho jaye? No pressure, bas jab free ho tab ❤️$$),
  ('weight','gentle',$$Morning {name}! Ek second lagega aaj ka check-in karne mein, phir poora din tumhara ✨$$),
  ('weight','gentle',$$Aaram se utho {name}, aur jab ready ho tab aaj ka weight save kar dena.$$),
  ('weight','gentle',$$Subah-subah khud ka khayal {name}—ek quick check-in aur din shuru!$$),

  -- food · roast
  ('food','roast',$$Khaana khaaya {name}, ya aaj sirf mera dimaag khaane ka plan hai? 🍽️😉$$),
  ('food','roast',$$Hawa aur chai pe zinda rehne ka iraada hai kya {name}? Kuch achha khaao aur batao mujhe!$$),
  ('food','roast',$$Lunch ka time nikal gaya {name}—bhookhe rahoge toh gussa mujhpe nikaaloge, kuch khaa lo jaldi!$$),
  ('food','roast',$$Pet mein chuhe party kar rahe honge {name}. Pehle kuch khaao, phir yahan update kar dena 🍕$$),
  ('food','roast',$$Khaana skip kiya ya mujhe batana bhool gaye {name}? Sach-sach bata do, main judge nahi karunga.$$),
  ('food','roast',$$Kaam hota rahega {name}, par khaali pet charm kam ho jata hai. Kuch mast khaa lo jaldi!$$),

  -- food · gentle
  ('food','gentle',$$Khaana khaaya {name}? Ek proper break lo, aaram se khaao aur mujhe bhi bata dena ❤️$$),
  ('food','gentle',$$Time se khaana zaroori hai {name}—aaj kya khaaya abhi tak? Ek tap mein bata do 🍽️$$),
  ('food','gentle',$$Apna khayal rakho {name}, meal skip mat karna. Kuch achha khaa lo aur yahan note kar dena.$$),
  ('food','gentle',$$Hey {name}, lunch ya snacks jo bhi liya ho, thoda sa time nikaal ke update kar do ✨$$),
  ('food','gentle',$$Thoda sa break le lo {name}, aaram se khaana khaao taaki baaki din energy bani rahe.$$),
  ('food','gentle',$$Kuch tasty khaaya aaj {name}? Jab free ho tab bas ek tap mein bata dena 😊$$),

  -- mood · roast
  ('mood','roast',$$"Main theek hoon" wala drama yahan nahi chalega {name}—asli mood batao ek tap mein 👀$$),
  ('mood','roast',$$Poore din ke feelings chhupa ke kya karoge {name}? Dil ka haal batao jaldi!$$),
  ('mood','roast',$$Aaj ka vibe kya tha {name}—cute, dramatic ya full-on sleepy? Chalo batao abhi ✨$$),
  ('mood','roast',$$Itna mysterious mat bano {name}, ek emoji choose karne mein 2 second lagte hain 😉$$),
  ('mood','roast',$$Sone se pehle aaj ke din ka review toh de do {name}. Kaisa tha din?$$),
  ('mood','roast',$$Sab kar liya par dil ki baat abhi tak nahi batayi {name}—jaldi mood tap karo!$$),

  -- mood · gentle
  ('mood','gentle',$$Aaj kaisa feel kar rahe ho {name}? Bas ek tap mein dil ka haal bata do ✨$$),
  ('mood','gentle',$$Din khatam hone se pehle ek pal khud ke liye {name}—kaisa guzra aaj ka din? ❤️$$),
  ('mood','gentle',$$Tumhari smile aur feelings dono zaroori hain {name}. Aaj ka mood share kar do jab free ho.$$),
  ('mood','gentle',$$Hey {name}, sab theek chal raha hai na? Ek chhota sa check-in kar lo mere liye.$$),
  ('mood','gentle',$$Aaj ka din pyaara tha ya thakane wala {name}? Ek face pick karke bata do 🌙$$),
  ('mood','gentle',$$Good evening {name}, thoda relax karo aur batao aaj ka din kaisa feel hua.$$),

  -- period · roast
  ('period','roast',$$Hey {name}, agar period khatam ho gaya ho toh end date daal do—warna main abhi bhi pamper mode mein hoon ❤️$$),
  ('period','roast',$$Quick check {name}: period over ho gaya kya? Bata do taaki dates bilkul perfect rahein ✨$$),
  ('period','roast',$$Oye {name}, period abhi chal raha hai ya khatam? Free hote hi ek tap mein update kar dena.$$),
  ('period','roast',$$Agar cramps chali gayi hain aur period over hai {name}, toh end date mark kar do jaldi!$$),
  ('period','roast',$$Calendar wait kar raha hai {name}—period khatam ho gaya ho toh bata do, warna aaram karo ❤️$$),
  ('period','roast',$$Bas ek chhota sa check-in {name}: period abhi bhi chal raha hai ya close kar dein?$$),

  -- period · gentle
  ('period','gentle',$$Apna extra khayal rakhna {name} ❤️ Agar period chal raha hai toh aaram karo, khatam ho jaye toh update kar dena.$$),
  ('period','gentle',$$Sending warm hugs {name} 🤗 Comfort pe dhyaan do, aur jab period over ho jaye tab end date daal dena.$$),
  ('period','gentle',$$Hey {name}, kaisa feel kar rahe ho aaj? Rest karo—aur agar period khatam ho gaya ho toh bas mark kar dena.$$),
  ('period','gentle',$$Aaj extra pampering aur rest mandatory hai {name} ❤️ Jab period end ho jaye tab aaram se update kar dena.$$),
  ('period','gentle',$$Take it slow today {name}. Garam chai, rest, aur jab period over ho toh end date save kar dena ☕$$),
  ('period','gentle',$$Checking in on you {name}—sab theek hai na? Period khatam ho gaya ho toh bas ek tap mein close kar do ❤️$$),

  -- goals · roast
  ('goals','roast',$$Oho {name}, {goal} goal poora kar diya! Aaj toh extra tareef banti hai 🔥😉$$),
  ('goals','roast',$$Kya baat hai {name}, {goal} goal seedha complete! Nazar na lage aaj toh ✨$$),
  ('goals','roast',$$Lagta hai {name} aaj full charm aur dedication mein hain—{goal} goal done!$$),
  ('goals','roast',$$Dekho toh sahi, bina kisi bahaane ke {goal} goal khatam! Impress kar diya {name} 🔥$$),
  ('goals','roast',$$Waah {name}, {goal} goal done! Aaj thoda flex karna banta hai boss.$$),

  -- goals · gentle
  ('goals','gentle',$$So proud of you {name}! Aaj ka {goal} goal poora kar liya—keep glowing ✨❤️$$),
  ('goals','gentle',$$Waah {name}, {goal} goal complete! Chhoti-chhoti jeet hi sabse pyaari hoti hai.$$),
  ('goals','gentle',$$Yay {name}! Aaj ka {goal} goal done—tum sach mein kamaal kar rahe ho ❤️$$),
  ('goals','gentle',$$Dekha, tumne kar dikhaya {name}! {goal} goal poora ho gaya, well done ✨$$),
  ('goals','gentle',$$Bahut pyaara {name}, aaj ka {goal} goal complete! Enjoy this win.$$),

  -- partner · roast
  ('partner','roast',$$Oye {name}, {partner} ne apna {goal} goal poora kar liya! Ab tumhari baari, impress karo unhe 😉$$),
  ('partner','roast',$$Breaking news {name}: {partner} aaj {goal} mein aage nikal gaye! Pyaar apni jagah, competition on hai 🔥$$),
  ('partner','roast',$$Dekho {name}, {partner} ne {goal} goal hit kar diya—ab tum kab match kar rahe ho unki vibe?$$),
  ('partner','roast',$$No pressure {name}, par {partner} ka {goal} goal done hai. Ek cute sa cheer bhejo aur apna bhi niptao!$$),

  -- partner · gentle
  ('partner','gentle',$$Cute update {name} 💌 {partner} ne apna {goal} goal poora kar liya—ek pyaara sa cheer bhej do unhe!$$),
  ('partner','gentle',$$Hey {name}, {partner} ne aaj ka {goal} goal complete kar liya! Dono saath mein kamaal lagte ho ❤️$$),
  ('partner','gentle',$$Good news {name}! {partner} ka {goal} goal done—ek sweet sa message bhej ke smile laa do unke face pe ✨$$),
  ('partner','gentle',$$Look at {partner} go! Unka {goal} goal poora ho gaya {name}, ab tumhari turn ❤️$$);