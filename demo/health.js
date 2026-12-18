// FormStatus: simple traffic-light check of the watch data.
// Every limit comes from a named source (SOURCES below). This is guidance, not a medical diagnosis.

const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function avgRange(days, key, from, to, min = 3) {
  const v = Object.entries(days).filter(([d]) => d >= from && d <= to)
    .map(([, r]) => r[key]).filter((x) => Number.isFinite(x) && x > 0);
  return v.length >= min ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

// round the minutes first (0.2.59): 419.6 min is 7:00, not «6:60»
const hm = (min) => { const r = Math.round(min); return `${Math.floor(r / 60)} t ${r % 60} min`; };
const hmm = (min) => { const r = Math.round(min); return `${Math.floor(r / 60)}:${pad(r % 60)}`; };
const nf = (n) => Math.round(n).toLocaleString('nb-NO');

export const SOURCES = {
  sleep: { name: 'AASM og Sleep Research Society (2015): voksne bør sove 7 timer eller mer',
    url: 'https://aasm.org/aasm-and-srs-publish-new-sleep-duration-consensus-statement/' },
  hr: { name: 'Zhang m.fl., CMAJ 2016: risikoen øker for hver 10 slag/min, tydelig over 80',
    url: 'https://www.cmaj.ca/content/188/3/E53' },
  steps: { name: 'Paluch m.fl., Lancet Public Health 2022: nytten flater ut ved 8 000–10 000 skritt (under 60 år) og 6 000–8 000 (60+)',
    url: 'https://pubmed.ncbi.nlm.nih.gov/35247352/' },
  stress: { name: 'Garmin: stress 0–25 hvile, 26–50 lavt, 51–75 middels, 76–100 høyt',
    url: 'https://www8.garmin.com/manuals/webhelp/venu/EN-US/GUID-9282196F-D969-404D-B678-F48A13D8D0CB.html' },
  energy: { name: 'Garmin: Body Battery 0–25 lav, 26–50 middels, 51–75 høy, 76–100 svært høy',
    url: 'https://www8.garmin.com/manuals/webhelp/garminswim2/EN-GB/GUID-87E1392B-2C55-40B7-A1FF-3AB9252DA0A0.html' },
  training: { name: 'WHO (2020): 150–300 minutter moderat aktivitet i uken + styrke 2 dager',
    url: 'https://www.who.int/news/item/25-11-2020-every-move-counts-towards-better-health-says-who' },
};

// status: 'g' good, 'y' could be better, 'r' needs attention. better: 1 = higher is better, -1 = lower is better
const METRICS = [
  { key: 'sleepMin', name: 'Søvn', better: 1, fmt: hm, num: (v) => hmm(v), unit: 'timer per natt', src: 'sleep', minDiff: 15,
    grade: (v) => (v >= 420 ? 'g' : v >= 360 ? 'y' : 'r'),
    text: { g: () => 'Bra – 7 timer eller mer.', y: () => 'Litt under 7 timer, som er anbefalt.', r: () => 'Under 6 timer – for lite. Anbefalt er 7 timer eller mer.' },
    tip: 'Legg deg 30 minutter tidligere og hold samme leggetid hver dag.',
    tips: ['Legg deg og stå opp til samme tid hver dag – også i helgen.', 'Legg bort mobil og skjerm 30–60 minutter før du legger deg.', 'Ha det mørkt, stille og litt kjølig på soverommet.', 'Unngå kaffe og energidrikk etter kl. 14.', 'Gå ut i dagslys om morgenen – det hjelper deg å sovne om kvelden.'] },
  { key: 'restingHr', name: 'Hvilepuls', better: -1, fmt: (v) => `${nf(v)} slag/min`, unit: 'slag/min', src: 'hr', minDiff: 2,
    grade: (v) => (v <= 70 ? 'g' : v <= 80 ? 'y' : 'r'),
    text: { g: () => 'Lav – et godt tegn.', y: () => 'Normal, men lavere er bedre. Rolig trening senker den.', r: () => 'Over 80 – høyere enn ønskelig. Rolig trening og god søvn hjelper.' },
    tip: 'Rolige turer eller joggeturer 3 ganger i uken senker hvilepulsen over tid.',
    tips: ['Tren rolig utholdenhet 3 ganger i uken – så rolig at du kan prate.', 'Sov 7 timer eller mer.', 'Drikk nok vann og begrens alkohol.', 'Er hvilepulsen over 100 i ro over tid, snakk med lege.'] },
  { key: 'steps', name: 'Skritt', better: 1, fmt: (v) => `${nf(v)} per dag`, unit: 'per dag', src: 'steps', minDiff: 500,
    grade: (v, c) => (v >= c.stepGoal ? 'g' : v >= c.stepGoal * 0.6 ? 'y' : 'r'),
    text: { g: (v, c) => `Bra – over anbefalt ${nf(c.stepGoal)}.`, y: (v, c) => `Litt under – anbefalt er ${nf(c.stepGoal)} om dagen.`, r: (v, c) => `For lite – anbefalt er ${nf(c.stepGoal)} om dagen.` },
    tip: 'Ta en 20 minutters gåtur hver dag, for eksempel etter middag.',
    tips: ['Ta en gåtur på 10–20 minutter etter middag.', 'Ta trappen i stedet for heis.', 'Gå eller sykle korte turer i stedet for å kjøre.', 'Reis deg og gå litt hver time hvis du sitter mye.', 'Øk med rundt 1 000 skritt om dagen hver uke til du når målet.'] },
  { key: 'stress', name: 'Stress', better: -1, fmt: (v) => `${nf(v)} av 100`, unit: 'av 100', src: 'stress', minDiff: 3,
    grade: (v) => (v <= 50 ? 'g' : v <= 75 ? 'y' : 'r'),
    text: { g: (v) => (v <= 25 ? 'Hvile – kroppen får god ro.' : 'Lavt – kroppen får hvile.'), y: () => 'Middels – kroppen får lite hvile.', r: () => 'Høyt – kroppen får nesten ikke hvile.' },
    tip: 'Sett av 10 minutter hver dag til en rolig tur eller pusteøvelser uten mobil.',
    tips: ['Pust rolig i 5 minutter: inn i 4 sekunder, ut i 6 sekunder.', 'Gå en rolig tur ute uten mobil.', 'Ta korte pauser fra skjermen gjennom dagen.', 'Tren jevnlig – det senker stress over tid.', 'God søvn gjør kroppen bedre rustet mot stress.'] },
  { key: 'bodyBattery', name: 'Energi', better: 1, fmt: (v) => `${nf(v)} av 100`, unit: 'av 100', src: 'energy', minDiff: 4,
    grade: (v) => (v >= 76 ? 'g' : v >= 51 ? 'y' : 'r'),
    text: { g: () => 'Du lader godt opp om natten.', y: () => 'Du lader ikke helt opp om natten.', r: () => 'Du lader for lite. Søvn og mindre stress hjelper.' },
    tip: 'Bedre søvn og mindre stress gir mer energi – start med fast leggetid.',
    tips: ['Hold fast leggetid og sov 7 timer eller mer.', 'Unngå alkohol og store måltider sent på kvelden.', 'Ha hviledager mellom harde økter.', 'Ta korte, rolige pauser i løpet av dagen.'] },
];

// profile: { age } – step goal depends on age (Paluch 2022)
export function healthCheck(store, activities = [], doneDates = [], profile = {}) {
  const days = store?.days || {};
  const today = new Date();
  const d = (n) => { const x = new Date(today); x.setDate(x.getDate() - n); return iso(x); };
  // the last 7 whole days, the same average as everywhere else in the app (0.2.54); the arrow compares with the 30 days before
  const now = [d(7), d(1)], before = [d(37), d(8)];
  const age = Number(profile?.age) || 0;
  const ctx = { stepGoal: age >= 60 ? 6000 : 8000 };
  const items = [];
  for (const m of METRICS) {
    const v = avgRange(days, m.key, ...now, 1); // min 1 day, same as the tiles and the graph (0.2.81), so the number is shown everywhere or nowhere
    if (v === null) continue;
    const p = avgRange(days, m.key, ...before);
    let trend = 'same';
    if (p !== null && Math.abs(v - p) >= m.minDiff) trend = (v - p) * m.better > 0 ? 'up' : 'down';
    const status = m.grade(v, ctx);
    // calculated on the phone from Health Connect pulse data (0.2.83), not the watch's own number: say so
    const est = Object.entries(days).some(([x, r]) => x >= now[0] && x <= now[1] && r[m.key + 'Est']);
    items.push({ key: m.key, name: est ? `${m.name} (beregnet)` : m.name,
      ...(est ? { estNote: m.key === 'stress' ? 'Beregnet av appen fra pulsen din når du er i ro – klokka deler ikke sitt eget stresstall med telefonen.'
        : 'Beregnet av appen fra søvnen din og gårsdagens stress – klokka deler ikke sitt eget energitall med telefonen.' } : {}), value: m.fmt(v), num: m.num ? m.num(v) : nf(v), unit: m.unit, status, text: m.text[status](v, ctx), trend,
      trendText: trend === 'up' ? 'Bedre enn måneden før' : trend === 'down' ? 'Dårligere enn måneden før' : p === null ? '' : 'Omtrent som måneden før',
      tip: m.tip, tips: m.tips, source: SOURCES[m.src] });
  }
  // training minutes per week, last 4 weeks (WHO: 150 min). Watch activities count with their real length;
  // a plan session ticked off on a day without a watch activity counts as 30 minutes.
  const from = d(27), to = d(0);
  const acts = (activities || []).filter((a) => a.date >= from && a.date <= to);
  const actDays = new Set(acts.map((a) => a.date));
  const actMin = acts.reduce((s, a) => s + (a.durationMin || 30), 0);
  const planMin = [...new Set(doneDates)].filter((x) => x >= from && x <= to && !actDays.has(x)).length * 30;
  const perWeek = (actMin + planMin) / 4;
  const ts = perWeek >= 150 ? 'g' : perWeek >= 75 ? 'y' : 'r';
  items.push({ key: 'training', name: 'Trening', value: `${nf(perWeek)} min per uke`, num: nf(perWeek), unit: 'min per uke',
    status: ts, trend: 'same', trendText: '', source: SOURCES.training,
    text: ts === 'g' ? 'Bra – over 150 minutter i uken.' : ts === 'y' ? 'Litt under 150 minutter i uken, som er anbefalt.' : perWeek ? 'For lite – anbefalt er 150 minutter i uken.' : 'Ingen trening registrert de siste 4 ukene.',
    tip: 'Følg ukeplanen og marker øktene som fullført.',
    tips: ['Følg ukeplanen og marker øktene som fullført.', 'Korte økter teller også – start med 10 minutter.', '150 minutter er for eksempel 30 minutter 5 dager i uken.', 'Sett av faste tider til trening, som en avtale.'] });
  const order = { r: 0, y: 1, g: 2 };
  const top = items.filter((i) => i.status !== 'g').sort((a, b) => order[a.status] - order[b.status]).slice(0, 3)
    .map((i) => ({ name: i.name, tip: i.tip }));
  const reds = items.filter((i) => i.status === 'r').length, greens = items.filter((i) => i.status === 'g').length;
  const summary = !items.length ? 'Ikke nok data ennå – hent data fra klokken først.'
    : reds === 0 && greens === items.length ? 'Alt ser bra ut. Fortsett med det du gjør.'
    : reds === 0 ? 'Stort sett bra – noen ting kan bli bedre.'
    : `${reds} ting trenger oppmerksomhet. Start med punktene under.`;
  const nDays = Object.keys(days).filter((x) => x >= now[0] && x <= now[1]).length;
  return { source: 'local', summary, items, top, period: `Siste 7 dager (${nDays} dager med data)` };
}

// "Fremgang siden start" (0.2.18): the 2 weeks before the plan start against the last 2 weeks (at least 7 days in)
const CMP = [
  { key: 'restingHr', name: 'Hvilepuls', better: -1, minDiff: 2, fmt: (v) => `${nf(v)}`, unit: 'slag i minuttet' },
  { key: 'hrv', name: 'Pulsvariasjon (HRV)', better: 1, minDiff: 3, fmt: (v) => `${nf(v)}`, unit: 'millisekunder' },
  { key: 'sleepMin', name: 'Søvn', better: 1, minDiff: 15, fmt: (v) => hmm(v), unit: 'timer per natt' },
  { key: 'steps', name: 'Skritt', better: 1, minDiff: 500, fmt: (v) => nf(v), unit: 'per dag' },
  // 0.2.85: stress and energy were left out of «Fremgang» although FormStatus shows them
  { key: 'stress', name: 'Stress', better: -1, minDiff: 3, fmt: (v) => nf(v), unit: 'av 100' },
  { key: 'bodyBattery', name: 'Energi', better: 1, minDiff: 4, fmt: (v) => nf(v), unit: 'av 100' },
];
export function progressSince(store, start, { weights = [], goal = '' } = {}) {
  const days = store?.days || {}, acts = store?.activities || [];
  const add = (d0, n) => { const x = new Date(d0 + 'T12:00'); x.setDate(x.getDate() + n); return iso(x); };
  const today = iso(new Date());
  const ran = Math.floor((new Date(today + 'T12:00') - new Date(start + 'T12:00')) / 864e5) + 1; // plan days so far, today included
  // «Nå» = the last 7 whole days, today left out (0.2.39): today is not over (steps showed 118 in the morning),
  // and the resting-pulse chart's last point uses the same 7 days, so the two numbers match
  const nowR = [add(today, -7), add(today, -1)];
  const befR = [add(start, -14), add(start, -1)];
  const full = nowR[0] >= start; // 0.2.112: the plan has run ≥ 7 whole days
  // better 0 = no right direction (weight when the goal isn't weight loss): show neutral up/down (0.2.30)
  const dir = (b, n, better, minDiff) => (b === null || n === null ? '' : Math.abs(n - b) < minDiff ? 'same' : !better ? (n > b ? 'nup' : 'ndown') : (n - b) * better > 0 ? 'up' : 'down');
  const rows = [];
  for (const m of CMP) {
    // 0.2.112: «Nå» only once the plan has run 7 whole days (all of nowR on or after the start); before that it showed
    // days from before the plan and credited the arrows to it
    const b = avgRange(days, m.key, ...befR), n = full ? avgRange(days, m.key, ...nowR, 1) : null; // «Nå»: min 1 day, same as the tiles (0.2.81)
    if (b === null && n === null) continue;
    const est = Object.entries(days).some(([x, r]) => x >= nowR[0] && x <= nowR[1] && r[m.key + 'Est']); // calculated on the phone (0.2.83)
    // «beregnet» goes on the small unit line, so the name stays on one line
    rows.push({ name: m.name, unit: est ? `${m.unit} · beregnet` : m.unit, before: b === null ? '–' : m.fmt(b), now: n === null ? '–' : m.fmt(n), dir: dir(b, n, m.better, m.minDiff) });
  }
  // weight: last weigh-in up to the start against the latest one after it
  const wb = [...weights].reverse().find((w) => w.date <= start), wn = [...weights].reverse()[0]; // the latest weigh-in is «now»
  if (wb || wn) rows.push({ name: 'Vekt', unit: 'kg', kgB: wb?.kg, kgN: wn?.kg, before: wb ? wb.kg.toLocaleString('nb-NO') : '–', now: wn ? wn.kg.toLocaleString('nb-NO') : '–',
    dir: wb && wn ? dir(wb.kg, wn.kg, goal === 'weight' ? -1 : 0, 0.3) : '' });
  // longest run: 3 months before the start against everything since
  const isRun = (a) => /run|løp|jog/i.test(a.type || '') && a.distanceKm >= 1; // ignore stray sub-1 km recordings
  const lb = acts.filter((a) => isRun(a) && a.date < start && a.date >= add(start, -90)).reduce((x, a) => Math.max(x, a.distanceKm), 0);
  const ln = ran >= 1 ? acts.filter((a) => isRun(a) && a.date >= start).reduce((x, a) => Math.max(x, a.distanceKm), 0) : lb;
  if (lb || ln || goal === 'run') rows.push({ name: 'Lengste løpetur', unit: 'km', before: lb ? lb.toLocaleString('nb-NO', { maximumFractionDigits: 1 }) : '–',
    now: ln ? ln.toLocaleString('nb-NO', { maximumFractionDigits: 1 }) : '–', dir: lb && ln ? dir(lb, ln, 1, 0.3) : '' });
  return { rows };
}
