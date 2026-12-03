-- NumPy · 0008 · Hinglish playful & flirtatious notification templates
-- Replaces the initial English templates with natural Hinglish lines while preserving
-- {name}, {partner}, {left}, and {goal} placeholders. Rule: tease the habit, never the body.

truncate table public.notification_templates;

insert into public.notification_templates (category, tone, body)
values
  -- water · roast
  ('water','roast',$$Oye {name}, paani peene mein itna nakhra kyun? Bottle bura maan gayi hai. {left} baaki hai abhi.$$),
  ('water','roast',$$Sirf chai aur coffee se pyaar chalega, paani se nahi? {name}, {left} aur pee lo chup-chaap.$$),
  ('water','roast',$$Hydration check {name}: desert banne ka irada hai kya aaj? {left} bacha hai, jaldi niptao.$$),
  ('water','roast',$$Tumhari water bottle ne mujhe DM kiya hai {name}—bol rahi hai tum use bilkul bhav nahi dete. {left} to go!$$),
  ('water','roast',$$Itna dry toh mere ex ke replies bhi nahi the {name}. Paani pee lo, {left} left today.$$),
  ('water','roast',$$Aaj paani peena bhool gaye ya jaan-boojh ke ignore kar rahe ho {name}? {left} pending hai boss.$$),

  -- water · gentle
  ('water','gentle',$$Ek glass paani pee lo {name}, thoda fresh feel hoga. Bas {left} aur bacha hai aaj ke liye.$$),
  ('water','gentle',$$Hey {name}, chhota sa water break le lo na? Tumhara goal bas {left} door hai.$$),
  ('water','gentle',$$Apna khayal rakha karo {name}—thoda paani pee lo, {left} left hai aaj.$$),
  ('water','gentle',$$Sip by sip ho jayega {name}. Bottle paas rakho, bas {left} aur complete karna hai.$$),
  ('water','gentle',$$Kaam mein itna mat kho jao {name} ki paani hi bhool jao. {left} to go, take a quick sip!$$),
  ('water','gentle',$$Glow chahiye toh paani toh peena padega na {name}? {left} bacha hai aaj ka.$$),

  -- steps · roast
  ('steps','roast',$$Kya {name}, aaj bed se chipak ke rehne ka plan hai kya? {left} baaki hain abhi!$$),
  ('steps','roast',$$Tumhare shoes pooch rahe hain {name}—"Hum showpiece hain ya walk pe bhi chalna hai?" {left} to go.$$),
  ('steps','roast',$$Lift lena cardio mein count nahi hota {name}. Thoda chal lo, {left} left today.$$),
  ('steps','roast',$$Phone bhi bore ho gaya hai ek hi jagah baithe-baithe {name}. Utho aur {left} poore karo!$$),
  ('steps','roast',$$Reels scroll karne se steps nahi badhte {name}, thoda IRL bhi chal lo. {left} bacha hai.$$),
  ('steps','roast',$$Aaj steps ka goal tumhe taana maar raha hai {name}. Jao dikha do, bas {left} aur!$$),

  -- steps · gentle
  ('steps','gentle',$$Thodi fresh air aur ek pyaari si walk ho jaye {name}? Bas {left} aur baaki hain.$$),
  ('steps','gentle',$$Evening walk ka time ho gaya hai {name}. Thoda tehel lo, {left} to reach your goal.$$),
  ('steps','gentle',$$Dinner ke baad 10 minute ki walk bhi bohot fark laati hai {name}. {left} left aaj ke liye.$$),
  ('steps','gentle',$$Thoda stretch kar lo {name}, din bhar baith ke thak gaye hoge. {left} aur chalna hai bas.$$),
  ('steps','gentle',$$Headphones lagao, apna favourite gaana chalao aur {left} poore kar lo {name}.$$),
  ('steps','gentle',$$Dheere-dheere hi sahi, tum kar loge {name}. Bas {left} door hai aaj ka target.$$),

  -- weight · roast
  ('weight','roast',$$Good morning {name}! Weighing scale tumhara intezaar kar rahi hai, bhaago mat, log kar do.$$),
  ('weight','roast',$$10 second ka kaam hai {name}—itni der mein toh tum reel bhi skip nahi karte. Weigh-in kar lo!$$),
  ('weight','roast',$$Scale kaatne nahi wali {name}, sirf ek number dikhayegi. Chalo jaldi log karo aaj ka.$$),
  ('weight','roast',$$Subah-subah scale ko ignore karna achhi baat nahi {name}. Attendance lagao fatfat.$$),
  ('weight','roast',$$Aaj ka weigh-in pending hai {name}. Consistency dikhao, baaki sab set hai.$$),
  ('weight','roast',$$Scale subah se tumhe yaad kar rahi hai {name}. Ek tap mein log karke free ho jao.$$),

  -- weight · gentle
  ('weight','gentle',$$Good morning {name}! Ek quick weigh-in kar lo, trend clear rehta hai bina kisi tension ke.$$),
  ('weight','gentle',$$Subah ka check-in time {name}—bas ek number log karna hai, no pressure at all.$$),
  ('weight','gentle',$$Aaj ka weigh-in bas ek dot hai tumhare chart pe {name}. Jab free ho tab log kar dena.$$),
  ('weight','gentle',$$Hey {name}, din shuru karne se pehle ek chhota sa weigh-in check-in ho jaye?$$),
  ('weight','gentle',$$Regular logging se progress dekhne mein maza aata hai {name}. Aaj ka number add kar do.$$),
  ('weight','gentle',$$Morning {name}! Ek minute nikaal ke aaj ka weight log kar lo, phir aaram se din enjoy karo.$$),

  -- food · roast
  ('food','roast',$$Oye {name}, hawa aur chai pe zinda rehne ka plan hai kya? Khaana khaao aur log karo!$$),
  ('food','roast',$$Lunch ka time nikal gaya {name} aur tumhara food log abhi tak khaali hai. Kya scene hai?$$),
  ('food','roast',$$Pet mein chuhe daud rahe honge {name}, pehle kuch kha lo phir NumPy ko bhi bata dena.$$),
  ('food','roast',$$Khaana skip kiya hai ya log karna bhool gaye {name}? Jo bhi ho, sach-sach entry daal do.$$),
  ('food','roast',$$Kaam toh chalta rahega {name}, par bhookhe pet dimaag nahi chalega. Meal log karo jaldi!$$),
  ('food','roast',$$Tumhara food log itna sunsaan kyun pada hai {name}? Kuch achha khaao aur update karo.$$),

  -- food · gentle
  ('food','gentle',$$Khaana khaaya {name}? Ek proper break lo, aaram se khaao aur log kar dena.$$),
  ('food','gentle',$$Time se khaana zaroori hai {name}. Kuch achha sa khaa lo aur yahan add kar do.$$),
  ('food','gentle',$$Hey {name}, aaj kya khaaya abhi tak? Ek quick meal log kar lo jab time mile.$$),
  ('food','gentle',$$Apna khayal rakho {name}—meal skip mat karna. Khaane ke baad bas ek tap mein log kar do.$$),
  ('food','gentle',$$Thoda break le lo {name}, achhe se khaana khaao taaki baaki din energy bani rahe.$$),
  ('food','gentle',$$Lunch ya snacks jo bhi liya ho {name}, ek chhoti si entry daal do aaj ke log mein.$$),

  -- mood · roast
  ('mood','roast',$$Poore din ke emotions andar hi rakhoge kya {name}? Ek tap mein batao aaj ka mood kaisa hai.$$),
  ('mood','roast',$$"Sab theek hai" wala drama yahan nahi chalega {name}. Sahi wala mood face pick karo!$$),
  ('mood','roast',$$Paani, steps sab ho gaya par dil ka haal abhi tak blank hai {name}. Mood log karo jaldi.$$),
  ('mood','roast',$$Aaj ka vibe kya tha {name}—chill, dramatic ya full-on sleepy? Jaldi check-in karo.$$),
  ('mood','roast',$$Tumhara mood log mysterious bana baitha hai {name}. Ek second lagta hai, update kar do.$$),
  ('mood','roast',$$Sone se pehle aaj ka review toh de do {name}. Kaisa raha din?$$),

  -- mood · gentle
  ('mood','gentle',$$Aaj kaisa feel kar rahe ho {name}? Bas ek tap mein apna mood check-in kar lo.$$),
  ('mood','gentle',$$Din khatam hone se pehle ek pal khud ke liye {name}—aaj ka din kaisa guzra?$$),
  ('mood','gentle',$$Tumhari feelings bhi equally important hain {name}. Aaj ka mood log kar do jab free ho.$$),
  ('mood','gentle',$$Hey {name}, sab badhiya chal raha hai na? Ek chhota sa mood check-in kar lo.$$),
  ('mood','gentle',$$Aaj ka din thakane wala tha ya pyaara {name}? Ek face pick karke bata do.$$),
  ('mood','gentle',$$Good evening {name}, thoda relax karo aur aaj ka mood note kar lo.$$),

  -- period · roast
  ('period','roast',$$Quick check {name}: period khatam ho gaya ho toh end date daal do, calendar wait kar raha hai!$$),
  ('period','roast',$$Period log abhi bhi "ongoing" dikha raha hai {name}. Agar over ho gaya hai toh update kar do boss.$$),
  ('period','roast',$$Oye {name}, period entry abhi tak open hai—khatam ho gaya ho toh close kar do taaki dates sahi rahein.$$),
  ('period','roast',$$Calendar pooch raha hai {name}—"End date kab add hogi?" Jab free ho update kar dena.$$),
  ('period','roast',$$Log ko closure chahiye {name}! Agar period end ho gaya hai toh bas date mark kar do.$$),
  ('period','roast',$$Open period entry dikh rahi hai {name}. Khatam ho gaya ho toh ek tap mein close kar do.$$),

  -- period · gentle
  ('period','gentle',$$Hey {name}, agar period khatam ho gaya hai toh end date add kar dena. Aur agar chal raha hai toh aaram karo.$$),
  ('period','gentle',$$Apna khayal rakhna {name}. Jab period end ho jaye tab aaram se log update kar dena.$$),
  ('period','gentle',$$Ek pyaara sa reminder {name}—period log abhi ongoing hai, khatam hone pe end date daal dena.$$),
  ('period','gentle',$$Take it easy today {name}. Bas jab period over ho jaye toh calendar update kar dena.$$),
  ('period','gentle',$$Comfort aur rest pe dhyaan do {name}. End date add karna bhool gaye ho toh abhi kar sakte ho.$$),
  ('period','gentle',$$Checking in on you {name}—kaisa feel kar rahe ho? Period end ho gaya ho toh log close kar dena.$$),

  -- goals · roast
  ('goals','roast',$$Kya baat hai {name}, {goal} goal poora kar diya! Aaj suraj kis side se nikla hai?$$),
  ('goals','roast',$$Oho {name}, {goal} goal done! Thoda flex toh banta hai aaj, zabardast!$$),
  ('goals','roast',$$Lagta hai {name} aaj full form mein hain—{goal} goal complete! Nazar na lage.$$),
  ('goals','roast',$$Dekh rahe ho {name} ka dedication? {goal} goal seedha knock-out!$$),
  ('goals','roast',$$Bina bahaane ke {goal} goal khatam! Proud moment hai {name}, keep it up.$$),

  -- goals · gentle
  ('goals','gentle',$$Waah {name}, tumne aaj ka {goal} goal poora kar liya! Sach mein proud feel ho raha hai.$$),
  ('goals','gentle',$$So proud of you {name}! {goal} goal complete—chhoti-chhoti jeet hi sabse khaas hoti hai.$$),
  ('goals','gentle',$$Yay {name}! Aaj ka {goal} goal check off ho gaya. Enjoy this win!$$),
  ('goals','gentle',$$Dekha, tumne kar dikhaya {name}! {goal} goal reached, well done.$$),
  ('goals','gentle',$$Bahut badhiya {name}, aaj ka {goal} goal complete ho gaya. Keep shining!$$),

  -- partner · roast
  ('partner','roast',$$Oye {name}, {partner} ne apna {goal} goal poora kar liya hai! Ab tumhari baari hai, peeche mat rehna.$$),
  ('partner','roast',$$Breaking news {name}: {partner} aaj {goal} mein aage nikal gaye hain. Competition on hai!$$),
  ('partner','roast',$$Dekho {name}, {partner} ne {goal} goal hit kar diya. Tum kab match kar rahe ho unki energy?$$),
  ('partner','roast',$$No pressure {name}, par {partner} ka {goal} goal done ho chuka hai. Jaldi apna bhi niptao!$$),

  -- partner · gentle
  ('partner','gentle',$$Good news {name}! {partner} ne abhi apna {goal} goal poora kiya—ek pyaara sa cheer bhej do unhe.$$),
  ('partner','gentle',$$Hey {name}, {partner} reached their {goal} goal today! Dono saath mein kamaal kar rahe ho.$$),
  ('partner','gentle',$$Cute update {name}: {partner} ne aaj ka {goal} goal complete kar liya. Say well done!$$),
  ('partner','gentle',$$Look at {partner} go! Unka {goal} goal done ho gaya {name}, ab tum bhi apna poora kar lo.$$);