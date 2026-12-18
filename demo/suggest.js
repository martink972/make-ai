// Goal suggestions from the watch data. Every rule has a named source (shown in the DevCard).
// Returns { amount, weeks, days, note } for the chosen goal type.

export const GOAL_SOURCES = {
  rate: { name: 'NHS / CDC: trygt vekttap er 0,5–1 kg i uken', url: 'https://www.cdc.gov/healthy-weight-growth/losing-weight/index.html' },
  bmi: { name: 'WHO: normalvekt er BMI 18,5–24,9', url: 'https://www.who.int/data/gho/data/themes/topics/topic-details/GHO/body-mass-index' },
  c25k: { name: 'NHS Couch to 5K: fra null til 5 km på 9 uker, 3 turer i uken', url: 'https://www.nhs.uk/better-health/get-active/get-running-with-couch-to-5k/couch-to-5k-running-plan' },
  prog: { name: 'Frandsen m.fl., BJSM 2025 (Garmin-RUNSAFE): én tur over 10 % lengre enn den lengste siste 30 dager gir mer skade', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12421110' },
  who: { name: 'WHO (2020): 150–300 min aktivitet i uken + styrke minst 2 dager; fra 65 år også balansetrening', url: 'https://www.who.int/news/item/25-11-2020-every-move-counts-towards-better-health-says-who' },
};

const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const nf = (n, d = 0) => Number(n).toLocaleString('nb-NO', { maximumFractionDigits: d });

// training minutes per week over the last 4 weeks (same rule as FormStatus)
function minutesPerWeek(store, doneDates) {
  const from = new Date(); from.setDate(from.getDate() - 27);
  const f = iso(from);
  const acts = (store?.activities || []).filter((a) => a.date >= f);
  const actDays = new Set(acts.map((a) => a.date));
  const plan = [...new Set(doneDates || [])].filter((x) => x >= f && !actDays.has(x)).length * 30;
  return (acts.reduce((s, a) => s + (a.durationMin || 30), 0) + plan) / 4;
}

// ---- realistic time for the amount the user typed (0.2.9) ----
// longest run (km) on the watch the last 90 days
export function runStart(store) {
  const since = new Date(); since.setDate(since.getDate() - 90);
  return (store?.activities || []).filter((a) => a.date >= iso(since) && /run|løp|jog/i.test(a.type || '') && a.distanceKm > 0)
    .reduce((m, a) => Math.max(m, a.distanceKm), 0);
}
// same ladder as run_ladder() in plan_local.py: Couch to 5K (11 plan weeks) when no runs over 2 km, the long run
// grows under 10 % a week with every 4th week light, then 1–3 taper weeks; returns the fewest weeks that work
const C25K_WEEKS = 11;
// 0.2.111: 21.1 is a half and 42.2 a marathon (limits 21.5 / 42.5, as HALF_KM / FULL_KM in plan_local.py); the peak is
// never longer than the goal, an ultra's never under 32 km; the first week is capped at the peak; the rounded km grows
// at most 10 % (under 10 km: 1 km) over the longest so far
const runPeak = (t) => (t <= 10 ? t : t <= 21.5 ? Math.min(t, 19) : t <= 42.5 ? Math.min(t, 32) : Math.min(Math.max(32, Math.round(t * 0.6)), 50));
const runTaper = (t) => (t <= 21.5 ? 1 : t <= 42.5 ? 2 : 3);
export function runWeeks(target, startKm) {
  const c25k = startKm < 2 ? C25K_WEEKS : 0;
  if (c25k && target <= 5) return c25k;
  const peak = runPeak(target);
  let km = Math.min(peak, c25k ? 5 : Math.max(3, startKm)), n = 0, weeks = 0, top = 0;
  do {
    n++; weeks++;
    if (n % 4) {
      if (weeks > 1) km = Math.min(peak, km * 1.1);
      let lt = Math.round(km);
      const lim = Math.max(Math.floor(top * 1.1), top + 1);
      if (top && lt > lim) { lt = lim; km = lt; }
      top = Math.max(top, lt);
    }
  } while (top < Math.round(peak) && weeks < 520);
  return c25k + weeks + runTaper(target);
}
// what a typed amount means: realistic weeks, the fewest safe weeks and a short note
export function goalAdvice(type, amount, store, profile = {}) {
  const a = Number(amount);
  if (!(a > 0)) return null;
  if (type === 'run') {
    const s = runStart(store), weeks = runWeeks(a, s);
    const from = s < 2 ? 'Du begynner med å gå og løpe litt om hverandre.' : `Din lengste tur nå er ${nf(s, 1)} km.`;
    const ultra = a > 42.5 ?` ${nf(a)} km er lenger enn et maraton (42 km). Det passer best for deg som har løpt i flere år.` : '';
    return { weeks, minWeeks: weeks, warn: a > 42.5,
      note: `${from} Hver uke løper du litt lenger, og hver 4. uke er lettere. ${nf(a)} km tar minst ${weeks} uker.${ultra}` };
  }
  if (type === 'weight') {
    const w = Number(profile.weight), h = Number(profile.height) / 100;
    const weeks = Math.ceil(a / 0.5), minWeeks = Math.ceil(a / 1);
    if (w > 0 && h > 0) {
      const maxKg = Math.max(0, Math.floor(w - 18.5 * h * h)), bmi = w / (h * h);
      if (a > maxKg) return { weeks: Math.ceil(Math.max(1, maxKg) / 0.5), minWeeks, warn: true, maxKg, keepDate: true,
        note: `${nf(a)} kg ned gir undervekt (BMI under 18,5). Høyst ${nf(maxKg)} kg er trygt for deg.` };
      if (bmi < 25) return { weeks, minWeeks, warn: true, maxKg,
        note: `Du har normalvekt (BMI ${nf(bmi, 1)}). Vi anbefaler ikke å gå ned – velg heller «Bli sterkere» eller «Bedre helse». Vil du likevel: ${nf(a)} kg tar ${weeks} uker.` };
    }
    return { weeks, minWeeks, warn: false,
      note: `Trygt tempo er 0,5 kg i uken: ${nf(a)} kg tar ${weeks} uker. Raskere enn 1 kg i uken anbefales ikke.` };
  }
  return null;
}

export function suggestGoal(type, store, profile = {}, doneDates = []) {
  const r = suggestCore(type, store, profile, doneDates);
  // WHO 2020: from 65, add balance training (fall prevention)
  if (Number(profile.age) >= 65) r.note += ' Fra 65 år anbefaler WHO også balansetrening.';
  return r;
}

function suggestCore(type, store, profile, doneDates) {
  const mpw = minutesPerWeek(store, doneDates);
  // sessions per week: start where you are and build towards WHO's 150 minutes (3 × 50 min or 5 × 30 min)
  const days = mpw < 75 ? 3 : mpw < 150 ? 4 : 5;
  const level = mpw < 75 ? 'Du trener lite nå' : `Du trener ${nf(mpw)} minutter i uken nå`;

  if (type === 'weight') {
    const w = Number(profile.weight), h = Number(profile.height) / 100;
    if (!(w > 0 && h > 0)) return { amount: 4, weeks: 8, days, note: `Fyll inn vekt og høyde, så regner vi ut et forslag. 4 kg på 8 uker = 0,5 kg i uken, ${days} økter i uken.`, src: ['rate'] };
    const bmi = w / (h * h);
    if (bmi < 25) {
      return { amount: null, weeks: 12, days, src: ['bmi'], warn: true,
        note: `Du har normalvekt (BMI ${nf(bmi, 1)}). Vi anbefaler ikke å gå ned – velg heller «Bli sterkere» eller «Bedre helse». ${days} økter i uken.` };
    }
    const toNormal = w - 24.9 * h * h;
    const amount = Math.max(1, Math.round(Math.min(toNormal, w * 0.1))); // first step: at most 10 % of your weight
    const weeks = Math.ceil(amount / 0.5);
    return { amount, weeks, days, src: ['bmi', 'rate'],
      note: `BMI ${nf(bmi, 1)}. Forslag: ${amount} kg på ${weeks} uker (0,5 kg i uken${toNormal > amount ? ', første steg mot normalvekt' : ''}), ${days} økter i uken.` };
  }

  if (type === 'run') {
    const since = new Date(); since.setDate(since.getDate() - 90);
    const runs = (store?.activities || []).filter((a) => a.date >= iso(since) && /run|løp|jog/i.test(a.type || '') && a.distanceKm > 0);
    const longest = runs.reduce((m, a) => Math.max(m, a.distanceKm), 0);
    if (longest < 2) {
      return { amount: 5, weeks: 9, days: 3, src: ['c25k'],
        note: 'Klokken viser ingen løpeturer over 2 km de siste 3 månedene. Forslag: 5 km, 3 turer i uken.' };
    }
    const amount = longest < 5 ? 5 : longest < 10 ? 10 : longest < 21 ? 21 : 42;
    const weeks = Math.max(4, Math.ceil(Math.log(amount / longest) / Math.log(1.1)) + 1); // under 10 % more each week
    return { amount, weeks, days: Math.max(3, days), src: ['prog'],
      note: `Lengste tur siste 3 måneder: ${nf(longest, 1)} km. Forslag: ${amount} km på ${weeks} uker (under 10 % lengre hver uke), ${Math.max(3, days)} turer i uken.` };
  }

  // strength and general health: 12-week block, sessions per week from today's activity level
  return { amount: null, weeks: 12, days: type === 'strength' ? Math.max(3, days - 1) : days, src: ['who'],
    note: `${level}, så vi starter med ${type === 'strength' ? Math.max(3, days - 1) : days} økter i uken${type === 'strength' ? ' (minst 2 med styrke)' : ''}.` };
}
