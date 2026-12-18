// The app's saved watch data (from Health Connect / Apple Helse, or Garmin's API key on the PC): merging, workouts kept
// once, and the summary sent to the plan engine. (0.2.112: file import removed; all data comes from the watch sync.)
//
// Normalised result:
//   days:       { "YYYY-MM-DD": { steps, restingHr, sleepMin } }
//   activities: [ { date, type, durationMin, distanceKm, avgHr, start? } ]
//   files:      [ { name, kind, items, at } ]  (one entry per sync source, «Garmin Connect» = the watch sync)

const lc = (s) => String(s || '').toLowerCase();
// dates are the LOCAL day (0.2.59): a run at 00:30 Norwegian time is that day, not the day before (UTC)
const p2 = (n) => String(n).padStart(2, '0');
const localIso = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;

function newStore() { return { days: {}, activities: [], files: [] }; }
function day(store, date) { return (store.days[date] ||= {}); }
function setDay(store, date, key, val) {
  if (!date || val === null || val === undefined || !Number.isFinite(val)) return false;
  day(store, date)[key] = val; return true;
}
// ---------- same workout from several sources (0.2.112) ----------
// One vocabulary for matching only (the shown type is kept): «Løping», «Running», «treadmill_running» are one sport,
// FIT «training» is «strength_training». Same rule as _act_key/_same_act in server.py.
const TYPE_KEYS = [[/strength|styrke|weight|vekt|lift|^training$|^trening$/, 'strength'], [/treadmill|tredem|run|løp|jog/, 'run'],
  [/hik|fottur/, 'hike'], [/walk|gåing|gåtur|gange|^gå$/, 'walk'], [/cycl|bik|sykl|spinning|ride/, 'bike'], [/swim|svøm/, 'swim'],
  [/ski(ing)?\b|langrenn/, 'ski'], [/row|roing/, 'row'], [/ellip/, 'elliptical'], [/yoga/, 'yoga']];
const GENERIC = new Set(['aktivitet', 'activity', 'generic', 'other', 'workout', 'sport', 'annet']);
export const typeKey = (t) => {
  const s = lc(t).replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  for (const [re, k] of TYPE_KEYS) if (re.test(s)) return k;
  return s || 'aktivitet';
};
const startMin = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(s || '');
  return m ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) / 60000 : null;
};
// both have a start time: same when they start within 5 min (two walks the same day stay two);
// otherwise: same day, same sport and at most 2 min apart in length
export function sameAct(a, b) {
  const ka = typeKey(a.type), kb = typeKey(b.type), sa = startMin(a.start), sb = startMin(b.start);
  if (sa !== null && sb !== null) return Math.abs(sa - sb) <= 5 && (ka === kb || GENERIC.has(ka) || GENERIC.has(kb));
  return a.date === b.date && ka === kb && Math.abs((a.durationMin || 0) - (b.durationMin || 0)) <= 2;
}
// index by day (and the days a start time ±5 min touches), so adding is not a search through every workout
const IDX = new WeakMap();
const idxPut = (ix, a) => { if (!a?.date) return; let l = ix.get(a.date); if (!l) ix.set(a.date, (l = [])); l.push(a); };
function idxOf(list) {
  let ix = IDX.get(list);
  if (!ix || ix.n !== list.length) { ix = { n: list.length, by: new Map() }; for (const x of list) idxPut(ix.by, x); IDX.set(list, ix); }
  return ix;
}
function findDup(ix, a) {
  const days = new Set([a.date]), s = startMin(a.start);
  if (s !== null) for (const off of [-5, 5]) days.add(new Date((s + off) * 60000).toISOString().slice(0, 10));
  for (const d of days) for (const x of ix.by.get(d) || []) if (sameAct(x, a)) return x;
  return null;
}
const FILL = ['start', 'durationMin', 'distanceKm', 'avgHr'];
const fillAct = (x, a) => { for (const k of FILL) if ((x[k] === null || x[k] === undefined) && a[k] !== null && a[k] !== undefined) x[k] = a[k]; };
// one copy of every workout; the first one wins, later copies only fill in what it lacks
export function dedupeActs(list) {
  const out = [], ix = { n: 0, by: new Map() };
  for (const a of list || []) {
    if (!a || typeof a !== 'object' || !a.date) continue;
    const dup = findDup(ix, a);
    if (dup) { fillAct(dup, a); continue; }
    const c = { ...a }; out.push(c); idxPut(ix.by, c);
  }
  return out;
}

function addAct(store, a) {
  if (!a.date) return false;
  const t = String(a.type || 'Aktivitet').replace(/_/g, ' ').trim();
  a.type = t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
  const rec = { date: a.date, type: a.type,
    durationMin: a.durationMin ? Math.round(a.durationMin) : null,
    distanceKm: a.distanceKm ? Math.round(a.distanceKm * 100) / 100 : null,
    avgHr: a.avgHr ? Math.round(a.avgHr) : null };
  if (a.start && startMin(a.start) !== null) rec.start = String(a.start).slice(0, 16).replace(' ', 'T'); // 0.2.112
  // de-duplicate the same activity coming from several files / sources
  const ix = idxOf(store.activities), dup = findDup(ix, rec);
  if (dup) { fillAct(dup, rec); return false; }
  store.activities.push(rec); idxPut(ix.by, rec); ix.n = store.activities.length;
  return true;
}

// ---------- merging two saved copies (0.2.112) ----------
// store.replace = { field: { at: ISO time, upTo?: 'YYYY-MM-DD', dates?: [...] } } marks a deliberate wipe of that field
// (sleepRefetch). A copy that has not seen the newest mark still holds the old values: they are dropped, so a merge
// can't bring the wiped values back. Same rule as _merge_data in server.py.
function replaceMarks(a, b) {
  const out = {};
  for (const r of [a?.replace, b?.replace]) {
    if (!r || typeof r !== 'object') continue;
    for (const [f, m] of Object.entries(r)) if (m && typeof m.at === 'string' && (!out[f] || m.at > out[f].at)) out[f] = m;
  }
  return out;
}
const marked = (m, d) => (typeof m.upTo === 'string' && d <= m.upTo) || (Array.isArray(m.dates) && m.dates.includes(d));
function daysSeen(store, marks) {
  const days = {};
  for (const [d, row] of Object.entries(store?.days || {})) {
    if (!row || typeof row !== 'object') continue;
    const r = { ...row };
    for (const [f, m] of Object.entries(marks)) if (!(store.replace?.[f]?.at >= m.at) && marked(m, d)) delete r[f];
    days[d] = r;
  }
  return days;
}
// newer wins value by value; workouts are the union without copies
export function mergeStores(newer, older) {
  const marks = replaceMarks(newer, older);
  const days = daysSeen(older, marks);
  for (const [d, row] of Object.entries(daysSeen(newer, marks))) days[d] = { ...(days[d] || {}), ...row };
  const activities = dedupeActs([...(newer?.activities || []), ...(older?.activities || [])])
    .sort((a, b) => a.date.localeCompare(b.date));
  return { days, activities, replace: marks };
}

// Averages over the last 7 whole days, plus activity totals.
export function summarize(store) {
  const dates = Object.keys(store.days).sort();
  // today is left out of the averages (0.2.39): the day is not over, so its steps are far too low
  const t = new Date(), today = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  // the same 7 whole days as «Nå» in Fremgang and the resting-pulse chart (0.2.54), so every screen shows the same average
  const w = new Date(t); w.setDate(t.getDate() - 7);
  const from = `${w.getFullYear()}-${String(w.getMonth() + 1).padStart(2, '0')}-${String(w.getDate()).padStart(2, '0')}`;
  const last = dates.filter((d) => d < today && d >= from);
  const avg = (k) => {
    const v = last.map((d) => store.days[d][k]).filter((x) => Number.isFinite(x) && x > 0);
    return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
  };
  const acts = store.activities;
  const lastDate = acts.length ? acts[acts.length - 1].date : null;
  // the last 4 weeks up to today (0.2.59), not 4 weeks before the last workout, which may be months ago
  const c = new Date(t); c.setDate(t.getDate() - 28);
  const cutoff = lastDate ? localIso(c) : null;
  const recent = cutoff ? acts.filter((a) => a.date > cutoff) : [];
  const byType = {};
  for (const a of recent) byType[a.type] = (byType[a.type] || 0) + 1;
  return {
    daysWithData: dates.length,
    period: dates.length ? `${dates[0]} – ${dates[dates.length - 1]}` : null,
    avgSteps: avg('steps'), avgRestingHr: avg('restingHr'), avgSleepMin: avg('sleepMin'), avgStress: avg('stress'),
    activitiesTotal: acts.length,
    last4Weeks: { sessions: recent.length, perWeek: Math.round((recent.length / 4) * 10) / 10,
      minutes: Math.round(recent.reduce((s, a) => s + (a.durationMin || 0), 0)),
      km: Math.round(recent.reduce((s, a) => s + (a.distanceKm || 0), 0) * 10) / 10, byType },
    recentActivities: acts.slice(-15),
  };
}

// Merge data already in the normalised shape (e.g. from the Garmin sync) into the store.
export function mergeData(store, data, source) {
  let items = 0;
  for (const [d, row] of Object.entries(data.days || {})) {
    for (const [k, v] of Object.entries(row)) if (setDay(store, d, k, v)) items++;
  }
  for (const a of data.activities || []) if (addAct(store, a)) items++;
  store.activities.sort((a, b) => a.date.localeCompare(b.date));
  store.files = store.files.filter((f) => f.name !== source);
  store.files.push({ name: source, kind: 'SYNC', items, at: new Date().toISOString() });
  return items;
}

export { newStore };
