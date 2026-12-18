import { summarize, newStore, mergeData } from './importers.js?v=0.2.115';
import { healthCheck, SOURCES, progressSince } from './health.js?v=0.2.115d4';
import { suggestGoal, GOAL_SOURCES, goalAdvice, runStart } from './suggest.js?v=0.2.115';
import { QUOTES } from './quotes.js?v=0.2.115';

const $ = (id) => document.getElementById(id);
const KEY = 'aipt.v1';
// 5-phone view (0.2.63): inside phones.html the app runs in frames; the side phones (?mirror) only copy what is
// done on the middle one, so they never save anything and never talk to Garmin
const MIRROR = new URLSearchParams(location.search).has('mirror');
if (window.top !== window.self) document.documentElement.classList.add('framed');
if (MIRROR) {
  Storage.prototype.setItem = () => {};
  const realFetch = window.fetch.bind(window);
  window.fetch = (u, o) => (o?.method === 'POST' && !/\/api\/(plan|shopping|readiness)$/.test(String(u))
    ? Promise.resolve(new Response(JSON.stringify({ ok: true, error: 'Speilvisning' }), { status: 400, headers: { 'Content-Type': 'application/json' } }))
    : realFetch(u, o));
} else {
  // 0.2.112: a full browser storage threw on every write (QuotaExceededError), so loading the saved state failed
  // and the app opened on the watch screen. Now a full storage first drops the old safety copy ('aipt.v1.backup')
  // and tries again; if it is still full the write is skipped (the server keeps the state) instead of crashing.
  const realSet = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) {
    try { return realSet.call(this, k, v); } catch (err) {
      const full = err?.name === 'QuotaExceededError' || err?.name === 'NS_ERROR_DOM_QUOTA_REACHED' || err?.code === 22 || err?.code === 1014;
      if (!full) throw err;
      try { this.removeItem('aipt.v1.backup'); return realSet.call(this, k, v); } catch { console.warn('storage full, not saved:', k); }
    }
  };
}
const DEFAULTS = () => ({ store: newStore(), goal: { type: 'weight', amount: 6, date: '' }, profile: {}, plan: null, progress: { done: {} } });
const readLocal = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
const state = Object.assign(DEFAULTS(), readLocal());
const HDR = { 'Content-Type': 'application/json', 'X-AIPT': '1' };

// State is saved in the personal folder via the server (survives port changes, other browsers and updates);
// localStorage is only a fast local copy.
let pushTimer = null;
function pushState() {
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => fetch('/api/state', { method: 'POST', headers: HDR, body: JSON.stringify(state) }).catch(() => {}), 400);
}
// save (0.2.59): stamp at once, but write and send the (large) state once after a short pause, not on every keystroke;
// anything still waiting is written when the page is closed or hidden, so nothing is lost
let saveTimer = null;
function flushSave(leaving = false) {
  if (!saveTimer) return;
  clearTimeout(saveTimer); saveTimer = null; clearTimeout(pushTimer);
  const body = JSON.stringify(state);
  localStorage.setItem(KEY, body);
  fetch('/api/state', { method: 'POST', headers: HDR, body, keepalive: leaving && body.length < 60000 }).catch(() => {});
  // 0.2.112: the folded DevCard shows nothing from the state, so it is not re-drawn (renderDev also skips unchanged HTML)
  if (!leaving) try { if (!devMin) renderDev(); } catch { /* DevCard not ready yet */ }
}
function save() {
  state.updatedAt = new Date().toISOString();
  clearTimeout(saveTimer);
  // 0.2.112: 800 ms (was 300) so quick taps send the whole state once; pagehide/visibilitychange still write it at once
  saveTimer = setTimeout(() => flushSave(), 800);
  try { lnSoon(); } catch { /* not ready yet */ } // phone app: reminders follow every change (done, plan, settings)
}
addEventListener('pagehide', () => flushSave(true));
document.addEventListener('visibilitychange', () => { if (document.hidden) flushSave(true); });
const hasContent = (s) => !!(s && (s.plan || Object.keys(s.store?.days || {}).length || (s.store?.activities || []).length));
const stamp = (s) => s.updatedAt || s.plan?.createdAt || '';
async function loadState() {
  let server = {};
  try { server = await (await fetch('/api/state')).json(); } catch { return; }
  const local = readLocal();
  let pick = server, push = false;
  if (!hasContent(server) && hasContent(local)) { pick = local; push = true; }          // recover from this browser
  else if (hasContent(local) && local.plan && (!server.plan || stamp(local) > stamp(server))) { pick = local; push = true; }
  // never lose progress ticks from either side, but (0.2.59) only from the same plan, and the newer copy wins:
  // an undone session is stored as false, so the other copy's old tick can't bring it back
  const newer = pick === server ? server : local, older = newer === server ? local : server;
  const samePlan = older?.plan?.createdAt && older.plan.createdAt === newer?.plan?.createdAt;
  const done = { ...(samePlan ? older.progress?.done || {} : {}), ...(newer.progress?.done || {}) };
  // never lose watch data from either side either (another window may have fetched more days)
  const other = pick === server ? local : server;
  const nDays = (s) => Object.keys(s?.store?.days || {}).length;
  const before = nDays(server);
  // safety copy (0.2.48): when the server's copy replaces a different plan or goal in this browser, keep this
  // browser's version under 'aipt.v1.backup' so it can be brought back
  if (pick === server && local?.plan && (JSON.stringify(local.goal) !== JSON.stringify(server.goal) || local.plan.createdAt !== server.plan?.createdAt))
    localStorage.setItem(`${KEY}.backup`, JSON.stringify(local));
  for (const k of Object.keys(state)) delete state[k];
  Object.assign(state, DEFAULTS(), pick);
  state.progress = { ...(state.progress || {}), done };
  if (other?.store) {
    // 0.2.112: the same merge rule as the server (mergeStores in importers.js): a deliberate wipe (store.replace) is not
    // undone by the other copy's old values, and one workout from two sources is kept once
    // (an older importers.js still in the browser's cache has no mergeStores: then this copy is kept as it is)
    const { mergeStores } = await import('./importers.js?v=0.2.115').catch(() => ({}));
    if (typeof mergeStores === 'function') {
      const hadMarks = JSON.stringify(state.store.replace || {}), m = mergeStores(state.store, other.store);
      state.store.days = m.days; state.store.activities = m.activities;
      if (Object.keys(m.replace).length) state.store.replace = m.replace;
      if (JSON.stringify(m.replace) !== hadMarks) push = true;
    }
    const ws = {};
    for (const w of [...(other.weights || []), ...(state.weights || [])]) if (w?.date) ws[w.date] = w;
    state.weights = Object.values(ws).sort((a, b) => a.date.localeCompare(b.date));
    if (nDays(state) > before) push = true;
  }
  localStorage.setItem(KEY, JSON.stringify(state));
  if (push) pushState();
}
const fmt = (n) => (n === null || n === undefined ? '–' : Math.round(n).toLocaleString('nb-NO'));
const sleepFmt = (m) => { if (!m) return '–'; const r = Math.round(m); return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`; };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let curScreen = 's-boot'; // the page opens on a blank logo screen until the saved state is loaded (0.2.14)
// fit the screen (0.2.66): on a real phone the app gets ONE fixed size, worked out once from the tallest plan tab,
// so every tab fits the screen without scrolling. It is set before the plan is first shown and never changes while
// the app is used (it only changes if the phone is turned), so nothing visibly shrinks, grows or "vibrates".
// (0.2.64-0.2.65 re-fitted on every change, which made iPhone SE visibly adjust.) Never bigger than normal size.
const FIT_MIN = 0.8;
let fitK = 0, fitW = 0;
function fitScreen() {
  const w = document.querySelector('main.wrap');
  if (!w) return;
  if (innerWidth >= 700) { w.style.zoom = ''; w.style.minHeight = ''; fitK = 0; return; } // PC phone frame has its own fit
  if (fitK && fitW === innerWidth) return; // locked
  if (curScreen !== 's-plan') return; // worked out from the plan tabs, the first time they are shown
  const pg = $('pager'), tabs = [...pg.children];
  w.style.zoom = ''; w.style.minHeight = '0';
  const cur = pg.style.height;
  pg.style.height = `${Math.max(...tabs.map((t) => t.offsetHeight))}px`; // the tallest tab
  const own = w.offsetHeight, have = innerHeight;
  pg.style.height = cur;
  const r = (have - 4) / Math.max(1, own); // a few pixels to spare for small changes (a tick, a longer name)
  const k = r < 1 ? Math.max(FIT_MIN, Math.floor(r * 1000) / 1000) : 1;
  fitK = k; fitW = innerWidth;
  w.style.zoom = k < 1 ? String(k) : '';
  w.style.minHeight = k < 1 ? `${have / k}px` : ''; // fill the screen in the app's own (shrunk) size
}
// only a turned phone (new width) gets a new size; the browser's address bar coming and going changes only the height
addEventListener('resize', () => { if (fitW && innerWidth !== fitW) { fitK = 0; fitScreen(); } });
// 0.2.97: the phone's own start screen (the logo) stays until the first real page is drawn, so there is no white gap
// while the app loads (capacitor.config.json: SplashScreen.launchAutoHide false). Two frames: the page has been painted.
function splashOff() {
  if (splashOff.done) return; splashOff.done = true;
  requestAnimationFrame(() => requestAnimationFrame(() => { try { const C = window.Capacitor; if (C?.isNativePlatform?.()) (C.Plugins?.SplashScreen || C.registerPlugin('SplashScreen')).hide(); } catch { /* not the phone app */ } }));
}
// 0.2.109: the start logo (with the gliding dot) is on screen at least 3 s from start, also where the app loads in a
// blink (Kent's iPhone). The app opens the real page behind it as before; the logo stays on top and then fades away.
const BOOT_MIN = 3000;
let bootHold = false;
function holdBoot() {
  const left = BOOT_MIN - performance.now(), boot = $('s-boot');
  if (bootHold || left <= 0 || !boot || boot.hidden) return false;
  bootHold = true; boot.classList.add('hold');
  setTimeout(() => {
    splashOff(); // Android: its own start screen stays until now as well
    boot.classList.add('fade');
    setTimeout(() => { bootHold = false; boot.hidden = curScreen !== 's-boot'; boot.classList.remove('hold', 'fade'); }, 300);
  }, left);
  return true;
}
function show(id) {
  curScreen = id;
  setTimeout(guardBack, 0); // after the screen has changed (a Back step may show a screen itself)
  if (id !== 's-boot') { document.body.classList.remove('booting'); if (!holdBoot() && !bootHold) splashOff(); }
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id && !(bootHold && s.id === 's-boot');
  fitScreen(); // right away, before the screen is drawn: the plan is shown at its fixed size from the start
  window.scrollTo({ top: 0 });
  $('appview').scrollTo({ top: 0 }); // inside the phone frame the screen scrolls, not the window
}

// ---------- 1. import ----------
// data comes from Garmin only (file upload removed in 0.1.20)
const status = $('import-status');

function stat(k, v, unit = '') { return `<div><p class="k">${k}</p><p class="n">${v}${unit ? `<small>${unit}</small>` : ''}</p></div>`; }
function renderImport() {
  const s = summarize(state.store);
  const has = s.daysWithData || s.activitiesTotal;
  $('import-result').hidden = !has;
  if (!has) return;
  // tidy 2 × 2 tiles; the day count goes in the header line instead of a tile
  const tile = (k, v, u = '') => `<div class="tile"><p class="k">${k}</p><p class="n">${v}${u ? `<small>${u}</small>` : ''}</p></div>`;
  const sl = s.avgSleepMin ? `${Math.floor(Math.round(s.avgSleepMin) / 60)}<small>t</small> ${Math.round(s.avgSleepMin) % 60}` : '–';
  $('import-stats').innerHTML = `<p class="cap">DINE DATA · ${fmt(s.daysWithData)} DAGER</p><div class="tiles">
    ${tile('Skritt per dag', s.avgSteps ? fmt(s.avgSteps) : '–')}
    ${tile('Hvilepuls', s.avgRestingHr ? fmt(s.avgRestingHr) : '–', s.avgRestingHr ? 'slag/min' : '')}
    ${tile('Søvn per natt', sl, s.avgSleepMin ? 'min' : '')}
    ${tile('Treningsøkter', fmt(s.activitiesTotal))}</div>`;
}
// ---------- Garmin connection ----------
const gStatus = $('g-status');
const gMsg = (t, bad = false) => { gStatus.textContent = t; gStatus.className = 'status' + (bad ? ' bad' : ''); };
async function api(path, body) {
  const res = await fetch(path, body === undefined ? {} : { method: 'POST', headers: HDR, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Feil ${res.status}`);
  return data;
}
let gMethod = null;
// where the Garmin card sits when not connected: first in its section (0.2.71: it has no element before it, so the old
// "after the element before it" crashed and hid the card whenever Garmin was not connected)
const gHome = $('garmin').parentElement;
function gShow(connected, method) {
  gMethod = connected ? method : null;
  try { renderDev(); } catch { /* not ready */ }
  $('g-off').hidden = connected; $('g-on').hidden = !connected;
  $('garmin').classList.toggle('on', connected); // connected: just one quiet line; disconnect link at the bottom
  $('g-foot').hidden = !connected;
  // connected: the status line moves to the bottom of the page, centered above "Koble fra Garmin"
  if (connected) $('g-foot').before($('garmin')); else gHome.prepend($('garmin'));
  // 0.2.97: one way in everywhere, «Klokke via Health Connect / Apple Helse»; the PC (and phones connected by key before)
  // still use Garmin's API key behind it, but it looks the same
  $('g-sync').textContent = `Hent data fra ${gW}`; $('g-logout2').textContent = `Koble fra ${gW}`;
  if (connected) $('g-name').textContent = 'Klokken koblet til · henter automatisk';
  else { $('g-form').hidden = true; $('g-show').parentElement.hidden = false; }
}
async function gRefresh() {
  try {
    const s = await api('/api/garmin/status');
    // 0.2.103: the browser version (no Health Connect, no PC engine) keeps the same watch box as the app instead of hiding
    // it a moment after the page shows; the button then says the watch is connected in the phone app
    if (!s.available) { gWeb = true; gShow(false); return; }
    if (s.hc) gHc(s.hub); // Android app (0.2.71): Garmin's data comes through Health Connect on the phone
    gShow(s.connected, s.method);
    const last = state.store.files.find((f) => f.name === 'Garmin Connect');
    if (s.connected && last) gMsg(`Sist hentet ${new Date(last.at).toLocaleString('nb-NO', { dateStyle: 'medium', timeStyle: 'short' })}.`);
  } catch { gWeb = true; gShow(false); }
}
// PC only: the form for Garmin's API key (0.2.112: the email login is removed, so the key is the only way)
const gOpenForm = () => {
  $('g-off').hidden = false; $('g-on').hidden = true;
  $('g-show').parentElement.hidden = true; $('g-form').hidden = false; gMsg(''); $('g-key').focus();
};
// 0.2.97: one way in, «Klokke via Health Connect» (Apple Helse on iPhone). Phone: asks Health Connect / Apple Helse.
// PC: no Health Connect there, so the Garmin API key is used behind the same look (the key form only if none is saved).
let gHub = 'Health Connect', gHcMode = false, gW = 'klokken', gWeb = false;
async function wConnect() {
  if (gWeb) { gMsg('Klokken kobles til i appen på telefonen (Health Connect eller Apple Helse). Her i nettleseren kan du fortsette uten data.'); return; }
  if (!gHcMode) { renderImport(); show('s-import'); gOpenForm(); return; }
  const b = $('g-show'); b.disabled = true;
  try { gMsg(`Åpner ${gHub} …`); await api('/api/garmin/connect', {}); await gConnected(); }
  catch (err) { gMsg(err.message, true); }
  finally { b.disabled = false; }
}
$('g-show').onclick = () => wConnect();
function gHc(hub = 'Health Connect') {
  if (gHc.done) return; gHc.done = true; gHub = hub; gHcMode = true;
  $('g-show').nextElementSibling.textContent = `Via ${hub} · henter søvn, hvilepuls, skritt og økter automatisk`;
}
$('g-show').nextElementSibling.textContent = `Via ${gHub} · henter søvn, hvilepuls, skritt og økter automatisk`;
for (const b of document.querySelectorAll('.g-cancel')) b.onclick = () => { gMsg(''); gRefresh(); };
$('g-key').addEventListener('input', () => gMsg(''));
async function gConnected() { await gRefresh(); await gSync(); }

// Garmin API key (PC)
$('g-form').onsubmit = async (e) => {
  e.preventDefault();
  const key = $('g-key').value.trim();
  if (!key) { gMsg('Lim inn nøkkelen fra Garmin først.', true); return; }
  const btn = $('g-login'); btn.disabled = true;
  try {
    gMsg('Sjekker nøkkelen hos Garmin …');
    await api('/api/garmin/connect', { key });
    $('g-key').value = '';
    await gConnected();
  } catch (err) { gMsg(err.message, true); }
  finally { btn.disabled = false; }
};
let lastSyncProfile = [];
async function gSync() {
  const btn = $('g-sync');
  if (btn.disabled) return; // 0.2.112: a disabled «Hent» button = a fetch is already running in this window
  btn.disabled = true;
  const days = $('g-days').value;
  const label = $('g-days').selectedOptions[0].textContent.toLowerCase();
  gMsg(`Henter ${days === 'max' ? `alt ${gW} har` : label} fra ${gW} … ${days === 'max' || +days > 180 ? '(kan ta et par minutter)' : '(kan ta et minutt)'}`);
  // show progress while the server works through the months (API key only)
  const poll = setInterval(async () => {
    try {
      const p = await (await fetch('/api/garmin/progress')).json();
      if (p.running && p.waiting) gMsg(`Må vente litt … prøver igjen om ${p.waiting} sek`);
      else if (p.running && p.total) {
        const when = p.oldest ? new Date(p.oldest + 'T12:00').toLocaleDateString('nb-NO', { month: 'long', year: 'numeric' }) : '';
        gMsg(`Henter fra ${gW} …${Math.round((p.done / p.total) * 100)} %${when ? ` · har kommet til ${when}` : ''}`);
      }
    } catch { /* ignore */ }
  }, 1000);
  try {
    const data = await api('/api/garmin/sync', { days: days === 'max' ? 'max' : +days }).finally(() => clearInterval(poll));
    const { items, got } = applySync(data);
    lastSyncProfile = got;
    gMsg(`Hentet ${Object.keys(data.days).length} dager og ${data.activities.length} økter fra ${gW}.`
      + (data.partial ? ' Hentingen stoppet før alt var hentet – det som kom er lagret. Prøv igjen om en stund for å hente resten.' : '')
      + (lastSyncProfile.length ? ` Fylte inn ${lastSyncProfile.join(', ')} fra ${gW}.` : '')
      + (lastSyncProfile.length < 4 ? ` Alder og kjønn følger ikke med fra ${gHub} – fyll dem inn selv på neste side.` : ''));
    return items;
  } catch (err) {
    gMsg(err.message, true);
    if (/Ikke koblet/.test(err.message)) gShow(false);
    else if (/godtok ikke nøkkelen/.test(err.message)) gOpenForm();
  } finally { btn.disabled = false; }
}
// add a Garmin result to the saved data (adds and updates days, never deletes)
function applySync(data) {
  const items = mergeData(state.store, data, 'Garmin Connect');
  // phone (0.2.84): what the last fetch found, for the status line under KLOKKE in settings
  if (gHcMode) localStorage.setItem('aipt.wdiag', JSON.stringify({ at: Date.now(), m: gMethod, days: Object.keys(data.days || {}).length,
    hr: data.diag?.hr ?? null, errors: (data.errors || []).slice(0, 3) }));
  for (const w of data.weights || []) addWeight(w.date, w.kg, 'garmin');
  // fill the "Om deg" fields on the goal page from Garmin (profile via login; latest weigh-in via either method)
  const gp = { ...(data.profile || {}) };
  const lastW = (data.weights || []).slice(-1)[0];
  // only when the watch's weigh-in is the newest one: a weight typed in by hand later is kept (0.2.59)
  const newest = (state.weights || []).reduce((a, w) => (w?.date > a ? w.date : a), '');
  if (lastW && lastW.date >= newest) gp.weight = lastW.kg;
  const got = [];
  for (const [k, label] of [['age', 'alder'], ['weight', 'vekt'], ['height', 'høyde'], ['sex', 'kjønn']]) {
    if (gp[k] !== undefined && gp[k] !== null && gp[k] !== '') {
      state.profile[k] = gp[k]; got.push(label);
      state.profileSrc = { ...(state.profileSrc || {}), [k]: 'garmin' }; // shown as "Fylt inn fra klokken" in settings
    }
  }
  save(); renderImport(); if (state.plan) renderPlan();
  return { items, got };
}
$('g-sync').onclick = gSync;
$('g-logout2').onclick = () => $('g-logout').click();

// automatic fetch: when the app opens (if the last fetch is over 1 hour old) and every 3 hours while it is open.
// Fetches only the last 3 days, quietly in the background. Real-time would need Garmin's business API (Health API).
const AUTO_DAYS = 3, AUTO_MIN_AGE = 3600e3, AUTO_EVERY = 3 * 3600e3;
const auto = { last: null, ok: null, msg: '', next: null };
const lastGarmin = () => { const f = state.store.files.find((x) => x.name === 'Garmin Connect'); return f ? new Date(f.at).getTime() : 0; };
async function gAuto(force = false) {
  auto.next = Date.now() + AUTO_EVERY;
  if (!gMethod || $('g-sync').disabled) { renderDev(); return; }
  if (!force && Date.now() - lastGarmin() < AUTO_MIN_AGE) { auto.msg = 'hoppet over (hentet for under 1 time siden)'; renderDev(); return; }
  $('g-sync').disabled = true; // 0.2.112: other fetches in this window wait for this one
  try {
    const data = await api('/api/garmin/sync', { days: AUTO_DAYS });
    applySync(data);
    auto.ok = true; auto.msg = `${Object.keys(data.days || {}).length} dager${data.partial ? ' (delvis)' : ''}`;
    if (!$('s-import').hidden) gMsg(`Sist hentet ${new Date().toLocaleString('nb-NO', { dateStyle: 'medium', timeStyle: 'short' })}.`);
  } catch (err) { auto.ok = false; auto.msg = err.message; }
  finally { $('g-sync').disabled = false; }
  auto.last = Date.now(); renderDev();
}
setInterval(() => gAuto(true), AUTO_EVERY);
$('g-logout').onclick = async () => { await api('/api/garmin/disconnect', {}); gShow(false); gMsg(`Koblet fra ${gW}.`); };

$('to-goal').onclick =() => { renderGoal(); show('s-goal'); };
$('skip-import').onclick = () => { renderGoal(); show('s-goal'); };

// ---------- 2. goal ----------
// goal details as two tidy boxed fields (amount + date) instead of a sentence with inputs
const amtField = (label, max, v) => `<label>${label}<input type="number" id="g-amt" min="1" max="${max}" value="${v}"></label>`;
// date shown the Norwegian way (9. mars 2027); the browser's own date picker opens on click
const noDate = (v) => (v ? new Date(v + 'T12:00').toLocaleDateString('nb-NO', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Velg dato');
const dateField = (g) => `<label>Innen<span class="nodate"><button type="button" class="nodate-b" id="g-date-b">${noDate(g.date)}</button><input type="date" id="g-date" value="${g.date}" tabindex="-1" aria-hidden="true"></span></label>`;
document.addEventListener('click', (e) => {
  if (e.target.id !== 'g-date-b') return;
  e.preventDefault();
  openCalendar($('g-date').value || defaultDate()); // own Norwegian calendar (0.2.19): the browser's picker follows the browser language
});
document.addEventListener('change', (e) => { if (e.target.id === 'g-date') $('g-date-b').textContent = noDate(e.target.value); });
const SENT = {
  weight: (g) => `<div class="fields gfields">${amtField('Kg ned', 60, g.amount || 6)}${dateField(g)}</div>`,
  strength: () => '<p class="gongo">Løpende plan – ingen sluttdato. Øktene blir litt tyngre hver uke, med en lett uke hver 4. uke.</p>',
  run: (g) => `<div class="fields gfields">${amtField('Km å løpe', 100, g.amount || 10)}${dateField(g)}</div>`,
  health: () => '<p class="gongo">Løpende plan – ingen sluttdato. Trening og kosthold som blir en vane, uke for uke.</p>',
};
// the plan starts tomorrow, so the goal date is counted from tomorrow
const ongoing = (type) => type === 'strength' || type === 'health';
function defaultDate(weeks = 20) { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + 1 + weeks * 7); return isoLocal(d); }
function renderGoal() {
  const g = state.goal; if (!g.date) g.date = defaultDate();
  for (const c of document.querySelectorAll('#chips .chip')) c.classList.toggle('on', c.dataset.goal === g.type);
  $('goal-sentence').innerHTML = SENT[g.type](g) + `<div id="g-note">${goalNote(g.type)}</div>`;
  const p = state.profile;
  for (const k of ['age', 'weight', 'height', 'sex', 'days']) if (p[k] !== undefined) $(k).value = p[k];
  if (!p.equipment) p.equipment = 'gym';
  for (const c of document.querySelectorAll('#equip .chip')) c.classList.toggle('on', c.dataset.eq === p.equipment);
}
$('equip').onclick = (e) => {
  const c = e.target.closest('.chip'); if (!c) return;
  state.profile.equipment = c.dataset.eq;
  for (const x of document.querySelectorAll('#equip .chip')) x.classList.toggle('on', x === c);
};
$('chips').onclick = (e) => {
  const c = e.target.closest('.chip'); if (!c) return;
  readGoal(); state.goal.type = c.dataset.goal;
  applySuggestion(); renderGoal();
};
// suggested amount, date and sessions per week from the Garmin data (sources in the DevCard)
const doneList = () => Object.keys(state.progress?.done || {}).filter((k) => state.progress.done[k]);
function applySuggestion() {
  const s = suggestGoal(state.goal.type, state.store, state.profile, doneList());
  if (s.amount) state.goal.amount = s.amount;
  else if (state.goal.type === 'weight') state.goal.amount = 2; // normal weight: smallest possible, with a warning
  const adv = goalAdvice(state.goal.type, state.goal.amount, state.store, state.profile);
  state.goal.date = defaultDate(adv && !adv.warn ? adv.weeks : s.weeks);
  state.profile.days = s.days;
}
function goalNote(type) {
  const s = { ...suggestGoal(type, state.store, state.profile, doneList()) };
  // the amount typed in decides the time (km to run, kg to lose); a date that is too early gets a warning
  const adv = goalAdvice(type, state.goal.amount, state.store, state.profile);
  if (adv) { s.note = adv.note; s.warn = adv.warn; }
  const early = adv && state.goal.date && state.goal.date < defaultDate(adv.minWeeks);
  if (early) { s.warn = true; s.note = `For kort tid. ${s.note} Tidligste realistiske dato er ${noDate(defaultDate(adv.minWeeks))}.`; }
  // weight goal at normal weight: offer the two better goals as buttons
  const alts = s.warn && type === 'weight'
    ? `<span class="galt">${[['strength', 'Bli sterkere'], ['health', 'Bedre helse']].map(([k, n]) => `<button type="button" data-alt="${k}">${n} →</button>`).join('')}</span>` : '';
  const icon = s.warn
    ? '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.01"/></svg>'
    : '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15.5l.8 1.7 1.7.8-1.7.8-.8 1.7-.8-1.7-1.7-.8 1.7-.8z"/></svg>';
  return `<div class="gtip${s.warn ? ' warn' : ''}"><span class="gtip-i">${icon}</span><div><b>${s.warn ? 'Vårt råd' : 'Forslag ut fra dine data'}</b><p>${esc(s.note)}</p>${alts}</div></div>`;
}
$('goal-sentence').addEventListener('click', (e) => {
  const b = e.target.closest('[data-alt]'); if (!b) return;
  readGoal(); state.goal.type = b.dataset.alt;
  applySuggestion(); renderGoal();
});
// typing km or kg: move the date to what is realistic and update the note; changing the date: re-check it
$('goal-sentence').addEventListener('input', (e) => {
  if (e.target.id !== 'g-amt') return;
  readGoal();
  const adv = goalAdvice(state.goal.type, state.goal.amount, state.store, state.profile);
  if (adv && !adv.keepDate) { state.goal.date = defaultDate(adv.weeks); $('g-date').value = state.goal.date; $('g-date-b').textContent = noDate(state.goal.date); }
  $('g-note').innerHTML = goalNote(state.goal.type);
});
$('goal-sentence').addEventListener('change', (e) => {
  if (e.target.id !== 'g-date') return;
  readGoal(); $('g-note').innerHTML = goalNote(state.goal.type);
});
$('goal-sentence').addEventListener('click', (e) => { if (e.target.id === 'g-suggest') { readGoal(); applySuggestion(); renderGoal(); } });
// "Om deg" changes (age, weight, height, sex) update the suggested amount, date and sessions per week
for (const id of ['age', 'weight', 'height', 'sex']) $(id).addEventListener('change', () => { readGoal(); applySuggestion(); renderGoal(); });
function readGoal() {
  const amt = $('g-amt'), dt = $('g-date');
  if (amt) state.goal.amount = parseFloat(amt.value);
  if (dt) state.goal.date = dt.value;
  const p = state.profile, before = { ...p };
  for (const k of ['age', 'weight', 'height']) p[k] = $(k).value ? parseFloat($(k).value) : undefined;
  p.sex = $('sex').value; p.days = parseInt($('days').value, 10);
  for (const k of ['age', 'weight', 'height', 'sex']) if (p[k] !== before[k] && state.profileSrc) delete state.profileSrc[k]; // typed in by hand
}
// «Endre mål» (0.2.57): the button says «Avbryt» and puts the old goal back; when making the first plan it says «Tilbake»
let editSnap = null;
function setEditing(on) {
  editSnap = on ? JSON.stringify({ goal: state.goal, profile: state.profile }) : null;
  $('back-import').textContent = on ? 'Avbryt endre mål' : 'Tilbake';
}
$('back-import').onclick = () => {
  if (!editSnap) return show('s-import');
  const o = JSON.parse(editSnap); state.goal = o.goal; state.profile = o.profile; setEditing(false); save(); // also undoes a half-edited goal an auto-sync may have saved
  renderPlan(); show('s-plan');
};
document.addEventListener('input', () => ($('goal-err').textContent = ''));

$('make-plan').onclick = async () => {
  readGoal();
  const g = state.goal, p = state.profile, err = $('goal-err');
  if (ongoing(g.type)) g.date = ''; // Bli sterkere / Bedre helse run on with no end date (0.2.10)
  else if (!g.date || g.date <= isoLocal(new Date())) return (err.textContent = 'Velg en dato fram i tid.');
  if ($('g-amt') && !(g.amount > 0)) return (err.textContent = 'Skriv inn et tall for målet.');
  const adv = goalAdvice(g.type, g.amount, state.store, p);
  if (adv?.maxKg !== undefined && g.amount > adv.maxKg) return (err.textContent = `Høyst ${adv.maxKg} kg ned er trygt for deg.`);
  if (adv && g.date < defaultDate(adv.minWeeks)) return (err.textContent = `For kort tid. Velg ${noDate(defaultDate(adv.minWeeks))} eller senere.`);
  if (g.type === 'run') g.startKm = Math.round(runStart(state.store) * 10) / 10; // the plan's long runs start here
  if (!(p.age >= 12 && p.age <= 99)) return (err.textContent = 'Skriv inn alderen din (12–99).');
  if (!(p.weight >= 30 && p.weight <= 300)) return (err.textContent = 'Skriv inn vekten din i kg.');
  if (!(p.height >= 120 && p.height <= 230)) return (err.textContent = 'Skriv inn høyden din i cm.');
  // not saved here (0.2.59): «Avbryt» in the question below must leave the old goal and plan as they were
  // a new plan resets the progress of the current one: ask first
  if (state.plan) {
    const n = doneList().length;
    return openCard(`<p class="cap">NYTT MÅL</p><h3 id="card-title">Lage ny plan?</h3>
      <p class="cnote">Den nye planen starter ${(() => { const s = nextDay(isoLocal(new Date())); return `i morgen, ${new Date(s + 'T12:00').toLocaleDateString('nb-NO', { weekday: 'long', day: 'numeric', month: 'long' })} (uke ${isoWeek(s)})`; })()}. ${n ?`De ${n} øktene du har krysset av i dagens plan, blir slettet.` : 'Dagens plan blir erstattet.'}</p>
      <div class="cbtns"><button class="go" type="button" id="np-yes">Ja, lag ny plan</button><button class="link" type="button" id="np-no">Avbryt</button></div>`);
  }
  buildPlan();
};
$('card-body').addEventListener('click', (e) => {
  if (e.target.id === 'np-no') closeCard(); // the goal page stays open with the choices; nothing is saved
  if (e.target.id === 'np-yes') { closeCard(); buildPlan(); }
});
async function buildPlan() {
  const err = $('goal-err');
  show('s-loading');
  try {
    const res = await fetch('/api/plan', { method: 'POST', headers: HDR, body: JSON.stringify(planPayload()) });
    if (!res.ok) { let m = ''; try { m = (await res.json()).error || ''; } catch { /* no text */ } throw new Error(m); }
    state.plan = await res.json(); state.plan.createdAt = new Date().toISOString(); state.plan.startDate = nextDay(isoLocal(new Date())); state.plan.healthKey = hKey(state.settings?.health); ready = null;
    state.progress = { done: {} }; // a new plan starts its own progress
    state.goal.startWeight = state.profile.weight; state.goal.startDate = isoLocal(new Date());
    addWeight(isoLocal(new Date()), state.profile.weight, 'start');
    save(); setEditing(false);
    renderPlan(); show('s-plan');
  } catch (e) {
    // 0.2.111: the real reason (on a phone: «Fikk ikke lastet planmotoren. Sjekk nettet.»), not a PC-only hint
    show('s-goal'); err.textContent = e?.message && !/^\d+$/.test(e.message) ? e.message : (window.Capacitor || location.protocol === 'https:' ? 'Fikk ikke laget planen. Sjekk nettet og prøv igjen.' : 'Fikk ikke laget planen. Sjekk nettet og prøv igjen.');
  }
}

// what the plan engine (plan_local.py + library.py) gets: goal, profile, health answers, food choices and
// the watch's workouts of the last 100 days (to see if you already train regularly)
function planPayload(start = nextDay(isoLocal(new Date()))) {
  const s = state.settings || {}, since = isoLocal(new Date(Date.now() - 100 * 864e5));
  const startKm = state.goal.startKm ?? Math.round(runStart(state.store) * 10) / 10;
  return { start, goal: { ...state.goal, startKm, text: goalLine(state.goal) }, profile: state.profile, today: isoLocal(new Date()),
    activities: (state.store.activities || []).filter((a) => a.date >= since).map((a) => ({ date: a.date, durationMin: a.durationMin })),
    exclude: s.exclude || [], excludeOther: s.excludeOther || '', health: s.health || {},
    region: window.I18N?.region || 'NO', lang: window.I18N?.base || 'nb' };  // 0.2.111: food of the phone's country
}

// ---------- 3. plan ----------
const DAYS = ['Søn', 'Man', 'Tir', 'Ons', 'Tor', 'Fre', 'Lør'];
// week number in the plan (1 = the week it was made) and that week from the 12-week cycle (light weeks 4 and 8)
// a plan starts the day after it is made (0.2.3); older plans: the day after createdAt
const nextDay = (iso) => { const d = new Date(iso + 'T12:00'); d.setDate(d.getDate() + 1); return isoLocal(d); };
const planStart = (pl) => pl?.startDate || (pl?.createdAt ? nextDay(isoLocal(new Date(pl.createdAt))) : isoLocal(new Date()));
const notStarted = (pl) => isoLocal(new Date()) < planStart(pl);
// whole days between two ISO dates, rounded so a summer-time change (23 or 25 hours) does not lose a day (0.2.59)
const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 864e5);
// plan weeks always change on a Monday (0.2.61), like the UKEN view: week 1 runs from the start day to that Sunday
const weekMon = (iso) => { const d = new Date(iso + 'T12:00'); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return isoLocal(d); };
// iso (0.2.76): the plan week of another day, for the phone's reminders a week ahead; default today
const weekNo = (pl, iso = isoLocal(new Date())) => Math.max(1, Math.min(planWeeks(pl), Math.floor(daysBetween(weekMon(planStart(pl)), iso) / 7) + 1));
// this plan week's meals (0.2.68): four week menus in turn; older plans have one menu for every week
function curMeals(pl) {
  const ms = pl?.nutrition?.menus, list = ms?.length ? ms[(weekNo(pl) - 1) % ms.length] : pl?.nutrition?.meals;
  return (list || []).filter((m) => typeof m === 'object');
}
function cur(pl, iso) {
  const c = pl?.cycle, w = weekNo(pl, iso);
  if (!c?.length) return { week: pl?.week || [], label: '', note: '' };
  const rep = pl.cycle_repeat || [c.length - 1];
  const pick = (cy, n) => cy[n <= 12 ? Math.min(n, cy.length) - 1 : rep[(n - 13) % rep.length]];
  const rw = pl.run_weeks?.[Math.min(w, pl.run_weeks.length) - 1];
  if (!rw) return pick(c, w);
  // run goal (0.2.9): Couch to 5K weeks, then the build weeks where the long run follows the km ladder
  if (rw.mode === 'c25k') { const x = pick(c, w); return rw.label ? { ...x, label: rw.label } : x; }
  const b = w - pl.run_weeks.filter((r) => r.mode === 'c25k').length;
  const x = pick(pl.cycle_b || c, Math.max(1, b));
  const goalRun = rw.label === 'Måluke';
  const week = x.week.map((d) => {
    if (d.code !== 'LT' || !rw.lt_km) return d;
    const km = rw.lt_km, min = Math.max(20, Math.round((km * 7) / 5) * 5); // about 7 min per km, easy pace
    const s = JSON.parse(JSON.stringify(d.session || {}));
    if (s.main?.[0]) s.main[0].reps = `${km} km`;
    return { ...d, title: goalRun ? `Måltur: ${km} km` : d.title, detail: `${km} km rolig`, minutes: min, session: s };
  });
  const note = goalRun ? `Måluka: løp ${pl.run_weeks[pl.run_weeks.length - 1].lt_km} km – rolig start, jevn fart.`
    : rw.label === 'Nedtrapping' ? 'Roligere uke: kortere turer, så du er uthvilt til måldagen.' : x.note;
  return { ...x, week, label: rw.label === 'Nedtrapping' ? 'Roligere uke' : rw.label || x.label, note };
}
// today's session: a hard day becomes an easy one when the watch says so (server /api/readiness; only ever easier)
let ready = null, readyBusy = null;
const curDays = (pl) => cur(pl).week.map((d) => (ready?.date === isoLocal(new Date()) && ready.day?.easier && d.day === ready.day.day ? ready.day : d));
async function checkReady() {
  const pl = state.plan; if (!pl?.easy) return;
  const today = isoLocal(new Date()), todayName = DAYS[new Date().getDay()];
  const from = isoLocal(new Date(Date.now() - 35 * 864e5));
  const days = Object.fromEntries(Object.entries(state.store.days || {}).filter(([d]) => d >= from));
  const key = today + JSON.stringify(days[today] || {}) + Object.keys(days).length + (pl.createdAt || '');
  if (ready?.key === key || readyBusy === key) return; // one request at a time for the same data (0.2.59)
  readyBusy = key;
  try {
    const r = await api('/api/readiness', { days, today, day: cur(pl).week.find((d) => d.day === todayName), easy: pl.easy });
    if (state.plan !== pl) return; // a newer plan came in meanwhile
    ready = { ...r, date: today, key };
    if (!$('s-plan').hidden) renderPlan();
    renderDev();
  } catch { /* keep the plan as it is */ } finally { if (readyBusy === key) readyBusy = null; }
}
let prevVisit = null;
const pad = (n) => String(n).padStart(2, '0');
const isoLocal = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
// date of weekday i (0 = Monday) in the current week
// (when the plan starts after this week, e.g. made on a Sunday, the week shown is next week)
function mondayOf(off = 0) { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + off * 7); return d; }
const weekOff = () => (state.plan && planStart(state.plan) > isoLocal(new Date(mondayOf().getTime() + 6 * 864e5)) ? 1 : 0);
function dateFor(i) { const d = mondayOf(weekOff()); d.setDate(d.getDate() + i); return isoLocal(d); }
const beforeStart = (i) => !!state.plan && dateFor(i) < planStart(state.plan);
const isDone = (date) => !!state.progress?.done?.[date];
const isTraining = (d) => d && d.intensity !== 'hvile' && (d.minutes || 0) > 0;
function visitLabel(iso) {
  if (!iso) return '';
  const d = new Date(iso), now = new Date();
  const days = Math.round((new Date(isoLocal(now)) - new Date(isoLocal(d))) / 864e5);
  const time = d.toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' });
  const when = days === 0 ? `i dag kl. ${time}` : days === 1 ? `i går kl. ${time}` : `${d.toLocaleDateString('nb-NO', { day: 'numeric', month: 'long' })} kl. ${time}`;
  return `Sist besøk ${when}`;
}
// the plan runs from when it was made until the goal date the user chose (not a fixed 12 weeks)
function planWeeks(pl) {
  // ongoing goals: the weeks so far (the ring counts sessions planned until now)
  if (ongoing(state.goal?.type)) return Math.max(1, Math.floor(daysBetween(weekMon(planStart(pl)), isoLocal(new Date())) / 7) + 1);
  const end = state.goal?.date ? new Date(state.goal.date + 'T00:00') : null; // same count as weeks_to() in plan_local.py
  const start = new Date(planStart(pl) + 'T00:00');
  if (end && end > start) return Math.max(1, Math.ceil((daysBetween(weekMon(planStart(pl)), state.goal.date) + 1) / 7)); // Monday weeks up to and including the goal day (0.2.61)
  return pl.weeks || 12;
}
function progress(pl) {
  const week = curDays(pl);
  const perWeek = week.filter((d, i) => isTraining(d) && !beforeStart(i)).length; // days before the start don't count
  // training days in the first calendar week that fall before the start can never be done (0.2.16)
  const sd = (new Date(planStart(pl) + 'T12:00').getDay() + 6) % 7; // 0 = Monday
  // 0.2.112: count every plan week's own training days (C25K, build and lighter weeks differ), not this week × weeks
  const mon1 = new Date(weekMon(planStart(pl)) + 'T12:00'), nW = planWeeks(pl);
  const wk = (n) => { const d = new Date(mon1); d.setDate(d.getDate() + (n - 1) * 7); return cur(pl, isoLocal(d)).week || []; };
  let total = 0;
  for (let n = 1; n <= nW; n++) total += wk(n).filter(isTraining).length;
  total -= wk(1).filter((d, i) => isTraining(d) && i < sd).length;
  const start = (pl.createdAt || '').slice(0, 10);
  const doneAll = Object.keys(state.progress?.done || {}).filter((k) => state.progress.done[k] && k >= start).length;
  const today = isoLocal(new Date());
  const weekDone = week.filter((d, i) => isTraining(d) && isDone(dateFor(i))).length;
  return { perWeek, total, doneAll, weekDone, today };
}
function goalLine(g, short = false) { // short: «22. sep. 2027», so the goal fits on one line in the banner (0.2.47)
  const when = g.date ? new Date(g.date + 'T12:00').toLocaleDateString('nb-NO', { day: 'numeric', month: short ? 'short' : 'long', year: 'numeric' }) : '';
  const by = when && !ongoing(g.type) ? ` innen ${when}` : '';
  return { weight: `Gå ned ${g.amount || 6} kg${by}`, strength: `Bli sterkere${by}`,
    run: `Løpe ${g.amount || 10} km${by}`, health: `Mer energi og bedre helse${by}` }[g.type] || `Mitt mål${by}`;
}
// weight log: [{date, kg, source}] one per day; Garmin weigh-ins and the user's own entries
function addWeight(date, kg, source) {
  kg = Math.round(parseFloat(kg) * 100) / 100;
  if (!date || !(kg >= 30 && kg <= 300)) return;
  const list = state.weights || [];
  if (source === 'start' && list.some((w) => w.date === date)) return; // a real weigh-in that day wins
  if (source === 'garmin' && list.some((w) => w.date === date && w.source === 'manual')) return; // 0.2.111: a weigh-in typed in by hand beats the watch's
  state.weights = list.filter((w) => w.date !== date);
  state.weights.push({ date, kg, source });
  state.weights.sort((a, b) => a.date.localeCompare(b.date));
}
const kgFmt = (n) => (window.I18N?.imperial ? (Math.round(n * 100) / 100).toLocaleString('nb-NO', { maximumFractionDigits: 2 }) : (Math.round(n * 10) / 10).toLocaleString('nb-NO'));
function renderBanner() {
  const g = state.goal, p = state.profile || {};
  // plans from before 0.1.8: the weight given with the goal is the starting weight
  if (g.type === 'weight' && !g.startWeight && p.weight) {
    g.startWeight = p.weight; g.startDate = (state.plan?.createdAt || new Date().toISOString()).slice(0, 10);
    addWeight(g.startDate, p.weight, 'start'); save();
  }
  const ws = state.weights || [];
  const last = ws[ws.length - 1];
  const now = last ? last.kg : p.weight;
  const left = g.date && !ongoing(g.type) ? Math.ceil((new Date(g.date + 'T12:00') - new Date()) / (7 * 864e5)) : null;
  const items = [];
  let bar = '';
  if (g.type === 'weight' && g.startWeight && g.amount) {
    const target = g.startWeight - g.amount, lost = g.startWeight - now, rest = now - target;
    const pct = Math.max(0, Math.min(100, Math.round((lost / g.amount) * 100)));
    items.push(['Vekt nå', `${kgFmt(now)} kg`], ['Målvekt', `${kgFmt(target)} kg`]); // three numbers; the bar shows the rest
    bar = `<div class="bbar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${Math.max(2, pct)}%"></i></div>
      <p class="bp">${lost > 0 ? `Ned ${kgFmt(lost)} kg` : lost < 0 ? `Opp ${kgFmt(-lost)} kg` : 'Ned 0 kg'} · ${rest > 0 ? `${kgFmt(rest)} kg igjen` : 'Målet er nådd'}${last ? ` · sist veid ${new Date(last.date + 'T12:00').toLocaleDateString('nb-NO', { day: 'numeric', month: 'short' })}${last.source === 'garmin' ? ' (klokke)' : ''}` : ''}</p>`;
  } else if (p.days) items.push(['Økter i uken', `${p.days}`]); // weight only matters for a weight goal
  if (left !== null) items.push(['Uker igjen', left > 0 ? `${left}` : 'Datoen er nådd']);
  if (g.type !== 'weight') items.push(['Trener', (state.plan?.equipment || p.equipment) === 'none' ? 'Hjemme' : 'Treningssenter']);
  $('banner').innerHTML = `<div class="btop"><p class="bk">MÅLET DITT</p><button class="link" id="b-edit">Endre mål</button></div>
    <p class="bg">${esc(goalLine(g, true))}</p>
    <div class="bs n${items.length}">${items.map(([k, v]) => `<div>${esc(k)}<b>${esc(v)}</b></div>`).join('')}</div>${bar}
    ${g.type === 'weight' ? '<form class="bw" id="b-weigh"><input type="number" id="b-kg" step="0.1" min="30" max="300" placeholder="Dagens vekt (kg)" aria-label="Vekt i dag i kg"><button class="go">Lagre</button></form>' : ''}`;
}
// "Endre mål": warning 1 of 2 (the second comes on "Lag planen min")
$('banner').addEventListener('click', (e) => {
  if (e.target.id !== 'b-edit') return;
  const n = doneList().length;
  openCard(`<p class="cap">ENDRE MÅL</p><h3 id="card-title">Vil du endre målet?</h3>
    <p class="cnote">Et nytt mål gir en ny plan, og fremgangen i dagens plan${n ? ` (${n} fullførte økter)` : ''} blir slettet. Ingenting endres før du trykker «Lag planen min».</p>
    <div class="cbtns"><button class="go" type="button" id="eg-yes">Fortsett</button><button class="link" type="button" id="eg-no">Avbryt</button></div>`);
});
$('card-body').addEventListener('click', (e) => {
  if (e.target.id === 'eg-no') closeCard();
  if (e.target.id === 'eg-yes') { closeCard(); setEditing(true); renderGoal(); show('s-goal'); }
});
// ISO week number of the year (Norwegian "uke")
function isoWeek(iso) {
  const d = new Date(iso + 'T12:00'); d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const w1 = new Date(d.getFullYear(), 0, 4, 12);
  return 1 + Math.round(((d - w1) / 864e5 - 3 + ((w1.getDay() + 6) % 7)) / 7);
}
$('banner').addEventListener('submit', (e) => {
  e.preventDefault();
  const kg = parseFloat($('b-kg').value);
  if (!(kg >= 30 && kg <= 300)) { $('b-kg').focus(); return; }
  addWeight(isoLocal(new Date()), kg, 'manual');
  state.profile.weight = Math.round(kg * 100) / 100; // the next plan uses your current weight
  save(); renderBanner();
});
// 0.2.110: by the time of day – morning 05–12, afternoon 12–18, evening 18–23, night 23–05 (no plain «Hei» any more)
function greeting() { const h = new Date().getHours(); return h >= 5 && h < 12 ? 'God morgen' : h >= 12 && h < 18 ? 'God ettermiddag' : h >= 18 && h < 23 ? 'God kveld' : 'God natt'; }
function renderPlan() {
  const pl = state.plan; if (!pl) return;
  const now = new Date(), todayName = DAYS[now.getDay()];
  const weeksTotal = planWeeks(pl), week = weekNo(pl), cw = cur(pl);
  const pr = progress(pl);
  const wd = now.toLocaleDateString('nb-NO', { weekday: 'long' });
  $('plan-cap').textContent = `${wd[0].toUpperCase() + wd.slice(1)} · uke ${week}${ongoing(state.goal?.type) ? '' : ` av ${weeksTotal}`}${cw.label ? ` · ${cw.label}` : ''} · ${pr.weekDone} av ${pr.perWeek} økter`;
  $('greet').textContent = greeting();
  $('last-visit').textContent = visitLabel(prevVisit);
  $('coach-note').textContent = cw.note || pl.coach_note || pl.summary || '';
  // one calm line: talk to a doctor first (health answers), or the watch says rest (resting HR high several days)
  const notice = pl.notice || (ready?.date === isoLocal(now) && ready.why?.includes('rhr3') ? ready.reason : '');
  $('plan-notice').textContent = notice; $('plan-notice').hidden = !notice;
  // ring = completed sessions out of all planned sessions in the plan
  const frac = pr.total ? Math.max(0.02, pr.doneAll / pr.total) : 0.02;
  requestAnimationFrame(() => ($('ring-fg').style.strokeDasharray = `${Math.round(478 * Math.min(1, frac))} 478`));
  $('ring-n').textContent = pr.doneAll; $('ring-l').textContent = `av ${pr.total}`;
  renderBanner();
  renderCmp(pl, pr);
  const s = summarize(state.store);
  $('nums').innerHTML = stat('Hvilepuls', fmt(s.avgRestingHr)) + stat('Søvn', sleepFmt(s.avgSleepMin)) + stat('Skritt', fmt(s.avgSteps));
  const weekDays = curDays(pl);
  const ti = weekDays.findIndex((d) => d.day === todayName);
  const today = weekDays[ti] || pl.today?.training || {};
  const n = pl.nutrition || {};
  const meals = curMeals(pl);
  const todayMeals = meals.filter((m) => !m.days || m.days.includes(todayName));
  const chev = '<span class="chev" aria-hidden="true">›</span>';
  const todayDone = ti >= 0 && !weekOff() && isDone(dateFor(ti));
  const startLbl = new Date(planStart(pl) + 'T12:00').toLocaleDateString('nb-NO', { weekday: 'long', day: 'numeric', month: 'long' });
  $('today-rows').innerHTML =
    (notStarted(pl) ? row('Trening', 'Planen starter i morgen', `Første dag: ${startLbl}`, '', '')
      : row('Trening i dag', (todayDone ? '✓ ' : '') + (today.title || ''), todayDone ? 'Fullført – bra jobba!' : today.detail,
        today.minutes ? `${today.minutes} min` : '', today.session ? `data-day="${ti}"` : '')) +
    row('Kosthold i dag', (todayMeals.find((m) => /middag/i.test(m.slot || '')) || todayMeals[0])?.name || pl.today?.nutrition?.title || 'Dagens mål',
      todayMeals.length ? `${todayMeals.length} måltider · ${fmt(n.protein_g)} g protein` : `${fmt(n.protein_g)} g protein`, `${fmt(n.kcal)} kcal`, todayMeals.length ? 'data-meals="today"' : '');
  const dayState = (d, i) => {
    const date = dateFor(i);
    if (date < planStart(pl)) return 'pre';
    if (isDone(date)) return 'done';
    if (isTraining(d) && date < pr.today) return 'missed';
    return '';
  };
  $('weekbar').innerHTML = weekDays.map((d, i) => `<div class="${d.day === todayName && !weekOff() ? 'now ' : ''}${dayState(d, i)}" title="${esc(d.day)}"></div>`).join('');
  // one row per day: training | food
  const dayMeals = (name) => meals.filter((m) => !m.days || m.days.includes(name));
  $('week').innerHTML = `<div class="wk-h"><span></span><span>TRENING</span><span>MAT</span></div>` + weekDays.map((d, i) => {
    const st = dayState(d, i);
    if (st === 'pre') return ''; // days before the plan starts are not shown
    const mark = st === 'done' ? '<span class="ok" aria-label="Fullført">✓</span>' : st === 'missed' ? '<span class="miss">Ikke gjort</span>' : '';
    const dm = dayMeals(d.day);
    const dinner = dm.find((m) => /middag/i.test(m.slot || '')) || dm[0];
    const kcal = dm.reduce((a, m) => a + (m.kcal || 0), 0);
    const train = `<div class="wk-c${d.session ? ' click' : ''}" ${d.session ? `data-day="${i}" role="button" tabindex="0"` : ''}><p class="t"><span class="dot ${esc(d.intensity)}"></span>${esc(d.title)}</p><span class="r">${d.minutes ? `<span class="m">${d.minutes} min</span>` : ''}${mark}${d.session ? chev : ''}</span></div>`;
    // one line each (0.2.43): training · minutes | dinner · kcal for the day, as two separate tiles
    const food = dm.length
      ? `<div class="wk-c wk-f click" data-meals="${esc(d.day)}" role="button" tabindex="0"><p class="fd">${esc(dinner.name)}</p><span class="r">${kcal ? `<span class="m">${fmt(kcal)} kcal</span>` : ''}${chev}</span></div>`
      : n.kcal ? `<div class="wk-c wk-f"><p class="fd">Mat</p><span class="r"><span class="m">${fmt(n.kcal)} kcal</span></span></div>` : '';
    return `<div class="wk-r${d.day === todayName && !weekOff() ? ' now' : ''}"><span class="day">${esc(d.day)}</span>${train}${food}</div>`;
  }).join('');
  $('macro').innerHTML = stat('Kalorier', fmt(n.kcal), 'kcal') + stat('Protein', fmt(n.protein_g), 'g') + stat('Karbo', fmt(n.carbs_g), 'g') + stat('Fett', fmt(n.fat_g), 'g');
  $('open-shop').parentElement.hidden = !(pl.shopping || []).length;
  $('meals').innerHTML = meals.map((m, i) =>
    `<li class="click" data-meal="${i}" role="button" tabindex="0"><span>${esc(m.slot)}: ${esc(m.name)}<span class="sub">${daysLabel(m.days)}${m.time_min ? ` · ${m.time_min} min` : ''}${m.kcal ? ` · ${fmt(m.kcal)} kcal` : ''}</span></span>${chev}</li>`).join('');
  $('tips').innerHTML = withDataTips(n.tips || [], s).map((m) => `<li>${esc(m)}</li>`).join('');
  $('plan-src').textContent = 'Appen gir generelle råd, ikke medisinsk behandling.';
  checkReady();
}
function row(k, t, d, r, attrs = '') {
  const c = attrs ? ' click' : '';
  return `<div class="row${c}" ${attrs}${attrs ? ' role="button" tabindex="0"' : ''}><div><p class="k">${k}</p><p class="t">${esc(t || '–')}</p>${d ? `<p class="d">${esc(d)}</p>` : ''}</div><span class="r">${esc(r)}${attrs ? '<span class="chev" aria-hidden="true">›</span>' : ''}</span></div>`;
}
const ALLDAYS = ['Man', 'Tir', 'Ons', 'Tor', 'Fre', 'Lør', 'Søn'];
function daysLabel(days) {
  if (!days || days.length >= 7) return 'Hver dag';
  return ALLDAYS.filter((d) => days.includes(d)).join(', ');
}

// ---------- detail cards ----------
let lastFocus = null;
const cardStack = []; // a card opened from inside a card (meal from the day's meal list): X goes back to it
function openCard(html, keep = false) {
  if (!keep) { cardStack.length = 0; lastFocus = document.activeElement; }
  else cardStack.push({ html: $('card-body').innerHTML, top: $('overlay').scrollTop, ctop: $('overlay').querySelector('.card').scrollTop }); // 0.2.98: where it was scrolled to
  $('card-body').innerHTML = html;
  $('overlay').querySelector('.card').style.zoom = ''; // only FormStatus is shrunk to fit (fitCard)
  $('overlay').hidden = false;
  document.body.style.overflow = 'hidden';
  $('card-close').focus();
  $('overlay').scrollTop = 0;
  guardBack();
}

// ---------- phone Back button (0.2.65) ----------
// Android's Tilbake (and the browser's back) goes one step back in the app: closes the open card (or goes back to the
// card it was opened from), leaves settings and the goal page the same way their own button does, goes from another
// tab to "I dag", and only closes the app from the start page. One extra history entry ("guard") is kept while there
// is something to go back to; the browser takes it on Back, and we do the step instead of leaving.
function atRoot() {
  if (!$('overlay').hidden) return false;
  if (curScreen === 's-settings' || curScreen === 's-goal') return false;
  if (curScreen === 's-plan') return tabNow === 0;
  if (curScreen === 's-import') return !state.plan; // from settings → watch, there is a plan to go back to
  return true;
}
function backStep() {
  if (!$('overlay').hidden) { closeCard(); return true; }
  if (curScreen === 's-settings') { $('set-back').click(); return true; }
  if (curScreen === 's-goal') { $('back-import').click(); return true; }
  if (curScreen === 's-plan' && tabNow !== 0) { goTab(0); return true; }
  if (curScreen === 's-import' && state.plan) { renderPlan(); show('s-plan'); return true; }
  return false; // start page: Back closes the app
}
function guardBack() {
  if (window.top !== window.self) return; // the 5-phone view drives Back itself (window.aiptBack)
  try {
    if (!atRoot() && history.state?.aiptGuard !== 1) history.pushState({ aiptGuard: 1 }, '');
  } catch { /* called before the tabs are set up while the app starts: nothing to guard yet */ }
}
addEventListener('popstate', () => {
  if (window.top !== window.self) return;
  if (backStep()) guardBack();
  else history.back(); // nothing left in the app: leave it (an installed app closes)
});
window.aiptBack = backStep; // true = done in the app, false = the app would close
// after a reload the page can start on an old guard entry: don't count it, so a new one is added when needed
if (history.state?.aiptGuard && window.top === window.self) history.replaceState(null, '');
function closeCard(all = false) {
  if (!all && cardStack.length) { // 0.2.98: back to the card underneath exactly where it was scrolled to (not the top)
    const prev = cardStack.pop(), card = $('overlay').querySelector('.card');
    card.style.zoom = ''; $('card-body').innerHTML = prev.html;
    $('card-close').focus({ preventScroll: true });
    $('overlay').scrollTop = prev.top; card.scrollTop = prev.ctop;
    return;
  }
  cardStack.length = 0;
  $('overlay').hidden = true;
  document.body.style.overflow = '';
  if (lastFocus) lastFocus.focus();
}
$('card-close').onclick = () => closeCard();
$('overlay').addEventListener('click', (e) => { if (e.target.id === 'overlay') closeCard(true); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('overlay').hidden) closeCard();
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.click')) { e.preventDefault(); e.target.click(); }
});
const list = (arr, tag = 'ul') => (arr && arr.length ? `<${tag}>${arr.map((x) => `<li>${esc(x)}</li>`).join('')}</${tag}>` : '');

function markButton(i) {
  const date = dateFor(i), today = isoLocal(new Date());
  if (date > today) return `<div class="mark"><span class="hint">Kan markeres som fullført på dagen.</span></div>`;
  return isDone(date)
    ? `<div class="mark"><button class="go done" data-mark="${i}">✓ Fullført</button><span class="hint">Trykk for å angre</span></div>`
    : `<div class="mark"><button class="go" data-mark="${i}">Marker som fullført</button></div>`;
}
// 0.2.108: our own drawings of all 53 exercises, start and end position side by side in one picture, one set for men and
// one for women (chosen from «Kjønn» in the profile). Files: ex/m-01.webp … ex/w-53.webp (768 × 512).
const EX_COUNT = 53;
const exPic = (x) => (x?.id >= 1 && x.id <= EX_COUNT ? x.id : null);
const exImg = (id) => `ex/${state.profile?.sex === 'kvinne' ? 'w' : 'm'}-${String(id).padStart(2, '0')}.webp`;
let cardExs = []; // the exercises of the session card on screen, for a tap on one of them
function exCard(x) {
  const p = exPic(x);
  const bits = [x.sets ? `${x.sets} sett` : '', x.reps ? `${x.reps}` : ''].filter(Boolean).map((b) => `<span class="pill">${esc(b)}</span>`).join('');
  const pics = `<div class="expics wide"><figure><img src="${exImg(p)}" alt="${esc(x.name)}: start og slutt"></figure></div>`;
  return `<h3 id="card-title">${esc(x.name)}</h3>${bits ? `<div class="meta">${bits}</div>` : ''}${pics}${x.how ? `<p class="lead exhow">${esc(x.how)}</p>` : ''}`;
}
function sessionCard(d, i) {
  const s = d.session || {};
  cardExs = s.main || [];
  const exs = cardExs.map((x, k) => {
    const bits = [x.sets ? `${x.sets} sett` : '', x.reps ? `${x.reps}` : '', x.rest && x.rest !== '–' ? `pause ${x.rest}` : '']
      .filter(Boolean).map((b) => `<span class="pill">${esc(b)}</span>`).join('');
    const p = exPic(x);
    return `<div class="exr${p ? ' haspic click' : ''}"${p ? ` data-ex="${k}" role="button" tabindex="0"` : ''}><div class="exb"><p class="t">${esc(x.name)}${p ? '<span class="exgo" aria-hidden="true">›</span>' : ''}</p><div class="meta" style="margin:.25rem 0 0">${bits}${x.intensity ? `<span class="pill g">${esc(x.intensity)}</span>` : ''}</div>${x.how ? `<p class="how">${esc(x.how)}</p>` : ''}</div></div>`;
  }).join('');
  return `<div class="sesscard"><p class="cap" style="margin-bottom:.5rem">${esc(d.day).toUpperCase()} · TRENING</p>
    <h3 id="card-title">${esc(d.title)}</h3>
    <div class="meta">${d.minutes ? `<span class="pill">${d.minutes} min</span>` : ''}${d.intensity ? `<span class="pill g">${esc(d.intensity)}</span>` : ''}</div>
    ${s.goal ? `<p class="lead" style="margin:0">${esc(s.goal)}</p>` : ''}
    ${s.warmup?.length ? `<h4>OPPVARMING</h4>${list(s.warmup)}` : ''}
    ${exs ? `<h4>HOVEDDEL</h4><div class="exs">${exs}</div>` : ''}
    ${s.cooldown?.length ? `<h4>ROLIG AVSLUTNING</h4>${list(s.cooldown)}` : ''}
    ${s.tips?.length ? `<h4>TIPS</h4>${list(s.tips)}` : ''}
    ${i !== undefined && isTraining(d) ? markButton(i) : ''}</div>`;
}
function mealCard(m) {
  return `<p class="cap" style="margin-bottom:.5rem">${esc(m.slot || '').toUpperCase()} · ${esc(daysLabel(m.days)).toUpperCase()}</p>
    <h3 id="card-title">${esc(m.name)}</h3>
    <div class="meta">${m.time_min ? `<span class="pill">${m.time_min} min</span>` : ''}${m.kcal ? `<span class="pill">${fmt(m.kcal)} kcal</span>` : ''}${m.protein_g ? `<span class="pill g">${fmt(m.protein_g)} g protein</span>` : ''}</div>
    ${m.ingredients?.length ? `<h4>DU TRENGER</h4><ul class="ing">${m.ingredients.map((i) => `<li><span>${esc(i.item)}</span><span>${esc(i.amount || '')}</span></li>`).join('')}</ul>` : ''}
    ${m.steps?.length ? `<h4>SLIK GJØR DU</h4>${list(m.steps, 'ol')}` : ''}`;
}
const DAY_FULL = { Man: 'mandag', Tir: 'tirsdag', Ons: 'onsdag', Tor: 'torsdag', Fre: 'fredag', Lør: 'lørdag', Søn: 'søndag' };
function mealsTodayCard(meals, day) {
  return `<p class="cap" style="margin-bottom:.5rem">${day ? `KOSTHOLD ${(DAY_FULL[day] || day).toUpperCase()}` : 'KOSTHOLD I DAG'}</p><h3 id="card-title">${day ? `Måltider ${esc(DAY_FULL[day] || day)}` : 'Dagens måltider'}</h3>
    <ul class="list" style="margin-top:1.25rem">${meals.map((m) => `<li class="click mrow" data-meal="${curMeals(state.plan).indexOf(m)}" role="button" tabindex="0"><span><span class="mslot">${esc(m.slot)}</span><span class="mname">${esc(m.name)}</span><span class="sub">${m.kcal ? `${fmt(m.kcal)} kcal` : ''}${m.time_min ? ` · ${m.time_min} min` : ''}</span></span><span class="chev">›</span></li>`).join('')}</ul>`;
}
const shopKey = (sec, it) => `${sec}|${it.item}`;
// shopping list for the rest of THIS week only (0.2.54): today up to and including Sunday, with the dates.
// The server adds up the grams of the meals on those days; plans made before 0.2.54 show the whole week.
let shopNow = null; // { sections, week, from, to }
function shopDays() {
  const now = new Date(), i = (now.getDay() + 6) % 7, mon = new Date(now); mon.setDate(now.getDate() - i);
  const to = new Date(mon); to.setDate(mon.getDate() + 6);
  // a plan that starts later this week (made today, starts tomorrow): shop from its first day (0.2.56)
  const ps = state.plan ? new Date(planStart(state.plan) + 'T12:00') : now;
  // 0.2.112: a plan that starts after this week (made on a Sunday): shop for its whole first week, Mon–Sun
  if (isoLocal(ps) > isoLocal(to)) {
    const m2 = new Date(weekMon(isoLocal(ps)) + 'T12:00'), t2 = new Date(m2); t2.setDate(m2.getDate() + 6);
    return { names: ALLDAYS.slice((ps.getDay() + 6) % 7), week: isoLocal(m2), from: ps, to: t2 };
  }
  const from = ps > now && ps <= to ? ps : new Date(now), j = (from.getDay() + 6) % 7;
  return { names: ALLDAYS.slice(j), week: isoLocal(mon), from, to };
}
function shopRange(from, to) {
  const wd = (d) => d.toLocaleDateString('nb-NO', { weekday: 'long' });
  const dm = (d, m) => d.toLocaleDateString('nb-NO', m ? { day: 'numeric', month: 'long' } : { day: 'numeric' });
  if (isoLocal(from) === isoLocal(to)) return `${wd(to)} ${dm(to, true)}`;
  return `${wd(from)} ${dm(from, from.getMonth() !== to.getMonth())}–${wd(to)} ${dm(to, true)}`;
}
async function loadShop() {
  const pl = state.plan, d = shopDays(), meals = curMeals(pl);
  let sections = pl.shopping_weeks?.[(weekNo(pl) - 1) % pl.shopping_weeks.length] || pl.shopping || [], whole = true;
  if (meals.some((m) => m.grams)) {
    try {
      const res = await fetch('/api/shopping', { method: 'POST', headers: HDR, body: JSON.stringify({ meals, days: d.names }) });
      if (res.ok) { sections = (await res.json()).shopping || []; whole = false; }
    } catch { /* keep the whole-week list */ }
  }
  // ticks belong to one week: a new week starts with an empty list
  if (pl.checkedWeek !== d.week) { pl.checked = {}; pl.checkedWeek = d.week; save(); }
  shopNow = { sections, whole, ...d };
}
function shopCard() {
  const s = shopNow, done = state.plan.checked || {};
  const keys = s.sections.flatMap((x) => x.items.map((it) => shopKey(x.section, it)));
  const got = keys.filter((k) => done[k]).length;
  return `<p class="cap" style="margin-bottom:.5rem">HANDLELISTE</p><h3 id="card-title">Handleliste denne uken</h3>
    <p class="shop-when">${esc(shopRange(s.whole ? new Date(s.week + 'T12:00') : s.from, s.to))}</p>
    <div class="meta"><span class="pill g" id="shop-count">${got} av ${keys.length} handlet</span></div>
    ${keys.length ? `<div class="shop">${s.sections.map((x) => `<h4>${esc(x.section).toUpperCase()}</h4>${x.items.map((it) => {
      const k = shopKey(x.section, it);
      return `<label class="${done[k] ? 'done' : ''}"><input type="checkbox" data-k="${esc(k)}" ${done[k] ? 'checked' : ''}><span>${esc(it.item)}</span><span class="amt">${esc(it.amount || '')}</span></label>`;
    }).join('')}`).join('')}</div>
    <div class="actions"><button class="link" id="shop-reset">Nullstill</button></div>` : '<p class="cnote">Ingenting mer å handle denne uken.</p>'}`;
}$('card-body').addEventListener('change', (e) => {
  const k = e.target.dataset?.k; if (!k) return;
  state.plan.checked = { ...(state.plan.checked || {}), [k]: e.target.checked }; save();
  e.target.closest('label').classList.toggle('done', e.target.checked);
  const keys = (shopNow?.sections || []).flatMap((x) => x.items.map((it) => shopKey(x.section, it)));
  $('shop-count').textContent = `${keys.filter((k) => state.plan.checked[k]).length} av ${keys.length} handlet`;
});
$('card-body').addEventListener('click', (e) => {
  // 0.2.112: re-draw only the card body, so closing still returns focus to the button that opened the list
  if (e.target.id === 'shop-reset') { state.plan.checked = {}; save(); $('card-body').innerHTML = shopCard(); $('card-close').focus(); return; }
  const mk = e.target.closest('[data-mark]');
  if (mk) {
    const i = +mk.dataset.mark, date = dateFor(i);
    state.progress = state.progress || { done: {} };
    state.progress.done = { ...(state.progress.done || {}) };
    state.progress.done[date] = !state.progress.done[date]; // false (not deleted) so another copy's tick can't return (0.2.59)
    save(); renderPlan();
    $('card-body').innerHTML = sessionCard(curDays(state.plan)[i], i);
    return;
  }
  const m = e.target.closest('[data-meal]'); if (m) openCard(mealCard(curMeals(state.plan)[+m.dataset.meal]), true);
  const xe = e.target.closest('[data-ex]'); if (xe && cardExs[+xe.dataset.ex]) openCard(exCard(cardExs[+xe.dataset.ex]), true); // 0.2.96
});
$('s-plan').addEventListener('click', (e) => {
  const d = e.target.closest('[data-day]');
  if (d) return openCard(sessionCard(curDays(state.plan)[+d.dataset.day], +d.dataset.day));
  const m = e.target.closest('[data-meal]');
  if (m) return openCard(mealCard(curMeals(state.plan)[+m.dataset.meal]));
  const ms = e.target.closest('[data-meals]');
  if (ms) {
    const today = DAYS[new Date().getDay()];
    const name = ms.dataset.meals === 'today' ? today : ms.dataset.meals;
    return openCard(mealsTodayCard(curMeals(state.plan).filter((x) => !x.days || x.days.includes(name)), name === today ? null : name));
  }
});
$('open-shop').onclick = async () => { await loadShop(); openCard(shopCard()); };
// FormStatus card: built-in check (health.js)
const DOT = { g: 'Bra', y: 'Kan bli bedre', r: 'Trenger oppmerksomhet' };
function healthHtml(h) {
  const items = h.items || [];
  const n = (s) => items.filter((i) => i.status === s).length;
  const arrow = (i) => i.trendText ? `<span class="hx ${esc(i.trend)}" title="${esc(i.trendText)}">${i.trend === 'up' ? '↗' : i.trend === 'down' ? '↘' : '→'}</span>` : '<span class="hx"></span>'; // always the same width, so the values line up (0.2.48)
  return `<p class="cap" style="margin-bottom:.5rem">FormStatus</p><h3 id="card-title">Slik står det til</h3>
    ${h.top?.length ? `<div class="hfirst"><p class="cap">GJØR DETTE FØRST</p><ol>${h.top.map((t) => `<li><b>${esc(t.name)}:</b> ${esc(t.tip)}</li>`).join('')}</ol></div>` : ''}
    <div class="hlist">${items.map((i) => {
      // not green: tap the row to see what you can do to improve it
      const open = i.status !== 'g' && i.tips?.length;
      // table layout like «Fremgang siden start» (0.2.48): dot | name + note | value | trend arrow | open arrow
      const head = `<span class="hd ${esc(i.status)}" title="${esc(DOT[i.status] || '')}"></span>
        <div class="hname"><span class="hn">${esc(i.name)}</span><small class="hdesc"><span>${esc(i.text)}</span>${i.estNote ? ` <span>${esc(i.estNote)}</span>` : ''}</small></div>
        <span class="hval">${esc(i.num ?? i.value)}${i.unit ? `<small>${esc(i.unit)}</small>` : ''}</span>${arrow(i)}`;
      return open
        ? `<details class="hrow hx2"><summary>${head}<span class="hmore" aria-hidden="true"></span></summary><div class="htips"><p class="cap">SLIK KAN DU BLI BEDRE</p><ul>${i.tips.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div></details>`
        : `<div class="hrow">${head}<span class="hmore hmore-x" aria-hidden="true"></span></div>`; // empty arrow slot keeps the values in line
    }).join('')}</div>
    <p class="hfoot">Snitt siste 7 dager · pil = endring fra måneden før<br>Veiledning, ikke medisinsk råd</p>`;
}
function openHealth() {
  const h = healthCheck(state.store, state.store.activities, Object.keys(state.progress?.done || {}).filter((k) => state.progress.done[k]), state.profile);
  openCard(healthHtml(h));
  fitCard();
}
// FormStatus fits the phone screen without scrolling (0.2.69): the card is shrunk once when it opens, before it is
// shown (never below 80 %, like the main page). An opened row may still make it scroll - that is the user's choice.
function fitCard() {
  const ov = $('overlay'), c = ov.querySelector('.card');
  if (!c || innerWidth >= 700) return;
  const cs = getComputedStyle(ov), have = ov.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const r = (have - 2) / Math.max(1, c.offsetHeight);
  if (r < 1) c.style.zoom = String(Math.max(FIT_MIN, Math.floor(r * 1000) / 1000));
}
$('health-a').onclick = openHealth;
$('health-b').onclick = openHealth;

// version number -> change log card (read from CHANGELOG.md via the server)
$('ver').onclick = async () => {
  if ($('ver').dataset.upd) { location.reload(); return; } // a new version is waiting
  let log = [];
  try { log = await (await fetch('/api/changelog')).json(); } catch { /* shown as empty */ }
  const md = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');
  const date = (d) => { const x = new Date(d + 'T12:00'); return isNaN(x) ? d : x.toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' }); };
  // 0.2.113: one line per version (number, date, the start of its first change); tap it to see everything it changed,
  // sub-points («  - » in CHANGELOG.md) included (they were left out)
  const txt = (i) => (typeof i === 'string' ? i : i?.t || '');
  const item = (i) => `<li>${md(txt(i))}${i?.sub?.length ? `<ul>${i.sub.map((s) => `<li>${md(s)}</li>`).join('')}</ul>` : ''}</li>`;
  openCard(`<p class="cap" style="margin-bottom:.5rem">ENDRINGSLOGG</p><h3 id="card-title">Hva er nytt</h3>
    <div class="log">${log.length ? log.map((v, k) => `<details${k ? '' : ' open'}><summary><h4>${/^0\./.test(v.version) ? 'Alpha ' : ''}${esc(v.version)}<span>${esc(date(v.date))}${v.time ? ` kl. ${esc(v.time)}` : ''}</span></h4><p class="lsum">${md(txt(v.items[0]).replace(/:$/, ''))}</p></summary><ul>${v.items.map(item).join('')}</ul></details>`).join('') : '<p class="d">Fant ikke endringsloggen.</p>'}</div>`);
};
$('home').onclick = (e) => {
  e.preventDefault(); if (!termsOk()) return;
  // 0.2.111: leaving «Endre mål» this way also cancels it (the half-edited goal used to stay with the old plan)
  if (editSnap) { const o = JSON.parse(editSnap); state.goal = o.goal; state.profile = o.profile; setEditing(false); save(); }
  state.plan ? (renderPlan(), show('s-plan'), goTab(0, false)) : show('s-import'); };

// ---------- start ----------
let pageVersion = null, RULES = [];
fetch('/api/version').then((r) => r.json()).then((v) => { pageVersion = v.version; $('ver').textContent = `Alpha ${v.version}`; renderDev(); }).catch(() => {});
fetch('/api/rules').then((r) => r.json()).then((r) => { RULES = r; renderDev(); }).catch(() => {});

// DevCard (top right): where the health check, the training plan and the food plan come from
// folded by default on phones so it doesn't cover the page
let devMin = localStorage.getItem('aipt.devmin') !== null ? localStorage.getItem('aipt.devmin') === '1' : innerWidth < 700; // open on a PC (beside the phone), folded on a real phone

// phone frame on a PC: shrink the whole phone so it always fits the window height
function fitPhone() { $('device').style.setProperty('--fit', Math.min(1, (innerHeight - 76) / 988).toFixed(3)); }
addEventListener('resize', fitPhone); fitPhone();
// rules with sources from library.py (verified links only; "eget valg" = design choice made from the sources)
// 0.2.111: outside the Nordic countries the food rules cite that region's own guidelines and food table
function regRule(r) {
  const own = state.plan?.sources;
  if (!own || !own.length || state.plan.pack === 'NORDIC' || r.area !== 'kost') return r;
  if (r.src === 'Helsedirektoratet kostråd') return { ...r, src: own[0].name, url: own[0].url };
  if (r.src === 'Mattilsynet') {
    const t = own.find((s) => /tab|FoodData|CoFID|BEDCA|Ciqual|BLS|compos|Zusammensetz/i.test(s.name + ' ' + s.what)) || own[1] || own[0];
    return { ...r, text: 'Næringsinnhold i maten', src: t.name, url: t.url };
  }
  return r;
}
const ruleList = (area) => `<ul class="drules">${RULES.filter((r) => r.area === area).map(regRule).map((r) => `<li>${esc(r.text)} – ${r.url
  ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.src)}</a>` : `<i>${esc(r.src)}</i>`}</li>`).join('')}</ul>`;
const MODE = { ok: 'vanlig', nohard: 'ingen harde økter (sykdom, men aktiv)', doctor: 'lett – snakk med lege først', stop: 'bare gange og bevegelse – symptomer, lege først' };
let devHtml = ''; // 0.2.112: what the open DevCard shows now ('' = folded)
function renderDev() {
  const el = $('dev');
  const pl = state.plan, s = state.store || {}, p = state.profile || {};
  if (devMin) { devHtml = ''; el.className = 'dev min'; el.innerHTML = '<div class="dh" id="dev-t">DEV ▸</div>'; return; }
  el.className = 'dev';
  const dt = (x) => (x ? new Date(x).toLocaleString('nb-NO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '–');
  const days = Object.keys(s.days || {}).sort();
  const files = (s.files || []).map((f) => `${esc(f.name)}${f.at ? ` (${dt(f.at)})` : ''}`).join(', ') || 'ingen';
  const lib = pl?.source === 'library', b = pl?.nutrition?.basis, cw = pl ? cur(pl) : null;
  const made = !pl ? 'ingen plan ennå' : lib ? '<b class="ok">Innebygd bibliotek</b>' : '<b class="warn">Eldre plan</b> (lages på nytt med biblioteket ved neste oppdatering)';
  const hs = state.settings?.health || {};
  const html = `<div class="dh" id="dev-t">DEVCARD · KILDER <span>▾</span></div><div class="db">
    <p>Motor: regelbasert bibliotek (library.py + plan_local.py), ingen AI</p>
    <h5>FormStatus</h5>
    <p>Laget av: <b class="ok">Innebygd</b></p>
    <p>Regler: søvn ≥7 t bra / ≥6 ok; hvilepuls ≤70 / ≤80; skritt ${(Number(p.age) || 0) >= 60 ? '6 000' : '8 000'}/dag (60 % = ok); stress ≤50 / ≤75; energi ≥76 / ≥51; trening ≥150 / ≥75 min/uke</p>
    <p>Kilder: ${Object.values(SOURCES).map((x) => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.name.split(':')[0])}</a>`).join(', ')}</p>
    <h5>TRENINGSPLAN</h5>
    <p>Laget av: ${made}${pl ? ` · ${dt(pl.createdAt)}` : ''}</p>
    ${lib ? `<p>Mål ${esc(pl.goalType)} · nivå ${pl.level === 'mid' ? 'middels' : 'nybegynner'} · ${pl.days} økter/uke · ${pl.equipment === 'none' ? 'hjemme' : 'treningssenter'} · uke ${weekNo(pl)} (syklus ${esc(cw?.n || '–')}${cw?.label ? `, ${esc(cw.label)}` : ''}) · helse: ${esc(MODE[pl.health?.mode] || '–')}${pl.health?.plager?.length ? `, plager: ${esc(pl.health.plager.join(', '))}` : ''}</p>` : ''}
    <p>Klokke i dag: ${ready?.date === isoLocal(new Date()) ? (ready.easy ? `<b class="warn">lettere</b> (${esc(ready.why.join(', '))})` : '<b class="ok">vanlig</b>') : 'ikke sjekket'}</p>
    <p>Målforslag (mengde, dato, økter/uke): ${Object.values(GOAL_SOURCES).map((x) => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.name)}</a>`).join('; ')}</p>
    ${ruleList('trening')}
    <h5>HELSE</h5>
    <p>Svar: ${esc(Object.entries(hs.screen || {}).filter(([, v]) => v).map(([k]) => k).join(', ') || 'ingen ja')}${hs.plager?.length ? ` · plager: ${esc(hs.plager.join(', '))}` : ''}</p>
    ${ruleList('helse')}
    <h5>KOSTHOLD</h5>
    ${b ? `<p>${Math.round(pl.nutrition.kcal)} kcal = hvileforbrenning ${b.ree} × ${String(b.pal).replace('.', ',')}${pl.goalType === 'weight' ? ' − 500' : pl.goalType === 'strength' ? ' + 10 %' : ''}${b.notes?.length ? ` (${esc(b.notes.join('; '))})` : ''} · gulv ${b.floor} · protein ${String(b.gkg).replace('.', ',')} g × ${String(b.basis_kg).replace('.', ',')} kg = ${pl.nutrition.protein_g} g</p>` : ''}
    ${(state.settings?.exclude || []).length || state.settings?.excludeOther ? `<p>Spiser ikke: ${esc([...(state.settings.exclude || []), state.settings.excludeOther || ''].filter(Boolean).join(', '))} (byttet til alternativer, samme kcal/protein-sjekk)</p>` : ''}
    ${ruleList('kost')}
    <h5>PÅMINNELSER</h5>
    <p>Vann: EFSA (2010) – nok vann totalt er 2,0 L/dag for kvinner og 2,5 L for menn; ca. 20 % kommer fra maten, så standard å drikke er 1,6 L / 2,0 L. Mengde per påminnelse = liter ÷ antall påminnelser, rundet til nærmeste 0,05 L. Kilde: <a href="https://doi.org/10.2903/j.efsa.2010.1459" target="_blank" rel="noopener">EFSA Journal 2010;8(3):1459</a></p>
    <p>Trening: på dager med økt som ikke er markert fullført. Bare mens appen er åpen (varsel fra nettleseren, ellers melding i appen).</p>
    <h5>DATA</h5>
    <p>Garmin: ${gMethod === 'key' ? 'API-nøkkel' : 'ikke koblet til'}</p>
    <p>Dager: ${days.length}${days.length ? ` (${days[0]} → ${days[days.length - 1]})` : ''} · økter: ${(s.activities || []).length}</p>
    <p>Kilder: ${files}</p>
    <p>Automatisk henting: ${gMethod ? `ved åpning (hvis over 1 t siden sist) og hver 3. time, siste ${AUTO_DAYS} dager` : 'av (Garmin ikke koblet til)'}</p>
    ${gMethod ? `<p>Sist auto: ${auto.last ? `${dt(auto.last)} – ${auto.ok ? '<b class="ok">ok</b>' : '<b class="warn">feil</b>'} ${esc(auto.msg)}` : esc(auto.msg || 'ikke kjørt ennå')} · neste: ${auto.next ? dt(auto.next) : '–'}</p>` : ''}
    <p>Sanntid: ikke mulig med API-nøkkel. Krever Garmins bedriftsløsning (Garmin Health API) med godkjenning fra Garmin og en server på nettet som Garmin kan sende data til.</p></div>`;
  if (html === devHtml) return; // 0.2.112: nothing it shows changed: don't re-draw
  devHtml = html; el.innerHTML = html;
}
$('dev').addEventListener('click', (e) => {
  if (!e.target.closest('#dev-t')) return;
  devMin = !devMin; localStorage.setItem('aipt.devmin', devMin ? '1' : '0'); renderDev();
});
// the app restarts itself when a new version arrives (e.g. via Dropbox): reload the page then,
// unless you're in the middle of something (a card open, filling in the goal, making a plan)
setInterval(async () => {
  try {
    const v = (await (await fetch('/api/version')).json()).version;
    if (!pageVersion || v === pageVersion) return;
    const busy = !$('overlay').hidden || !$('s-goal').hidden || !$('s-loading').hidden || !$('s-settings').hidden;
    if (busy) { $('ver').textContent = `Ny versjon ↻`; $('ver').dataset.upd = v; $('ver').title = `Versjon ${v} er klar – trykk for å laste inn`; return; } // short label: a long one squeezed the logo
    location.reload();
  } catch { /* server restarting - try again next round */ }
}, 30000);
// the plan is rebuilt with the library (plan_local.py) when it was made by an older version (also old Claude plans)
// or when "Helse" or "Mat du ikke spiser" in settings changed. Start date and progress ticks are kept.
const exclKey = (o) => JSON.stringify([[...(o?.exclude || [])].sort(), (o?.excludeOther || '').trim()]);
const hKey = (h) => JSON.stringify([Object.entries(h?.screen || {}).filter(([, v]) => v).map(([k]) => k).sort(), [...(h?.plager || [])].sort()]);
const exclStale = (pl) => pl && exclKey(pl) !== exclKey(state.settings);
const healthStale = (pl) => pl && hKey(state.settings?.health) !== (pl.healthKey || hKey({}));
// 0.2.111: a plan made for another country's food is rebuilt (plans from before have no region: they are Nordic)
const NORDIC = ['NO', 'SE', 'DK', 'FI', 'IS', 'AX', 'FO', 'GL', 'SJ'];
const regionStale = (pl) => { const r = window.I18N?.region || 'NO'; return pl.region === undefined ? !NORDIC.includes(r) : pl.region !== r; };
const needsRebuild = (pl) => pl && (pl.lang !== 11 || exclStale(pl) || healthStale(pl) || regionStale(pl));
// 0.2.112: one rebuild at a time. Two food changes >700 ms apart started two at once: the first won with the older
// list and the second gave up, so the meals kept the excluded food. Now each call waits for the one before, and
// if the settings changed while it ran, the plan is built once more with the newest ones. true = the plan changed.
let rebuildChain = Promise.resolve();
function rebuildPlan() {
  const run = rebuildChain.then(async () => {
    let changed = await rebuildOnce();
    for (let n = 0; changed && n < 2 && needsRebuild(state.plan); n++) if (!(await rebuildOnce())) break;
    return changed;
  });
  rebuildChain = run.catch(() => false);
  return run;
}
async function rebuildOnce() {
  // the Helse card was removed (0.2.2): old answers and plager no longer shape the plan
  if (state.settings?.health) { delete state.settings.health; save(); }
  const old = state.plan;
  if (!needsRebuild(old)) return false;
  // a km/kg goal with a date that is too early (made before 0.2.9): move the date to what is realistic
  const adv = goalAdvice(state.goal.type, state.goal.amount, state.store, state.profile);
  if (adv && !adv.keepDate) {
    const min = new Date(planStart(old) + 'T12:00'); min.setDate(min.getDate() + adv.minWeeks * 7);
    if (!state.goal.date || state.goal.date < isoLocal(min)) state.goal.date = isoLocal(min);
  }
  try {
    const res = await fetch('/api/plan', { method: 'POST', headers: HDR, body: JSON.stringify(planPayload(planStart(old))) });
    if (!res.ok) return false;
    const plan = await res.json();
    plan.createdAt = old.createdAt || new Date().toISOString();
    if (old.startDate) plan.startDate = old.startDate;
    plan.healthKey = hKey(state.settings?.health);
    const keys = new Set((plan.shopping_weeks || [plan.shopping || []]).flat().flatMap((s) => s.items.map((i) => `${s.section}|${i.item}`)));
    plan.checked = Object.fromEntries(Object.entries(old.checked || {}).filter(([k]) => keys.has(k)));
    plan.checkedWeek = old.checkedWeek; // keep this week's ticks in the shopping list (0.2.59)
    if (state.plan !== old) return false; // a new plan was made meanwhile: don't replace it with a rebuilt old one
    state.plan = plan; ready = null; save(); return true;
  } catch { return false; } // keep the plan as it is
}// ---------- terms (must be accepted before use; re-asked when TERMS_V changes) ----------
const TERMS_V = '2026-12-15';
const TERMS_HTML = `
<p><b>Ikke medisinsk råd.</b> Appen gir generelle forslag til trening og kosthold. Den er ikke helsepersonell, stiller ingen diagnose og erstatter ikke lege, fysioterapeut eller ernæringsfysiolog.</p>
<p><b>Snakk med lege først</b> hvis du har sykdom, skade, smerter, høyt blodtrykk, hjerte- eller lungeproblemer, diabetes, en spiseforstyrrelse, er gravid eller bruker medisiner – eller er usikker.</p>
<p><b>Stopp med en gang</b> ved brystsmerter, svimmelhet, tung pust, besvimelse eller smerte, og søk hjelp. Ved fare: ring 113.</p>
<p><b>Du bruker appen på eget ansvar.</b> Du velger selv om og hvordan du følger forslagene, og du kjenner kroppen din best.</p>
<p><b>Ingen garanti.</b> Planer, kalorier, næringsinnhold, FormStatus og tall fra klokken (f.eks. Garmin) kan være feil eller mangle. Appen leveres «som den er», uten garanti for at den er riktig, passer for deg eller virker uten feil.</p>
<p><b>Ansvar.</b> Så langt loven tillater, er utvikleren ikke ansvarlig for skade, sykdom, tap eller kostnader som følger av bruk av appen eller av at du følger forslagene. Dette begrenser ikke rettigheter du har etter ufravikelig lov.</p>
<p><b>Allergier og mat.</b> Sjekk selv ingredienser for allergier og intoleranser.</p>
<p><b>Alder.</b> Appen er bare for personer som er 18 år eller eldre.</p>
<p class="k">Versjon ${TERMS_V}</p>`;
$('terms-text').innerHTML = TERMS_HTML;
$('terms-ok').onchange = () => { $('terms-go').disabled = !$('terms-ok').checked; };
$('terms-go').onclick = () => {
  if (!$('terms-ok').checked) return;
  state.terms = { version: TERMS_V, acceptedAt: new Date().toISOString() };
  save();
  $('terms-link').hidden = false; $('gear').hidden = false;
  if (state.plan) { renderPlan(); show('s-plan'); } else show('s-import');
};
$('terms-link').onclick = () => openCard(`<p class="cap">VILKÅR OG ANSVAR</p><div class="terms">${TERMS_HTML}</div>${state.terms ? `<p class="k">Godtatt ${new Date(state.terms.acceptedAt).toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' })}</p>` : ''}`);
const termsOk = () => state.terms?.version === TERMS_V;

// ---------- settings (cogwheel in the header, 0.1.57) ----------
const S = () => (state.settings ||= {});
let setFrom = null; // the screen to go back to
$('gear').onclick = () => {
  if (!termsOk() || curScreen === 's-loading') return;
  if (curScreen === 's-settings') { $('set-back').click(); return; } // 0.2.95: the cogwheel also closes settings
  setFrom = curScreen;
  renderSettings(); show('s-settings');
};
$('set-back').onclick = () => {
  const to = setFrom && setFrom !== 's-settings' ? setFrom : state.plan ? 's-plan' : 's-import';
  if (to === 's-plan') renderPlan();
  if (to === 's-goal') renderGoal();
  show(to);
};

// a. Om deg - same values as the goal page; marked when they came from the watch
const lastGarminWeight = () => [...(state.weights || [])].reverse().find((w) => w.source === 'garmin');
function fromWatch(k) {
  const p = state.profile || {};
  if (state.profileSrc?.[k] === 'garmin') return true;
  const w = lastGarminWeight(); // weigh-ins fetched before 0.1.57 carry their source
  return k === 'weight' && w && p.weight !== undefined && Math.abs(w.kg - p.weight) < 0.05 && w === (state.weights || []).slice(-1)[0];
}
function renderAbout() {
  const p = state.profile ||= {};
  const w = lastGarminWeight();
  if (p.weight === undefined && w) { p.weight = w.kg; state.profileSrc = { ...(state.profileSrc || {}), weight: 'garmin' }; save(); }
  for (const k of ['age', 'sex', 'weight', 'height']) {
    const el = $(`set-${k}`);
    if (document.activeElement !== el) el.value = p[k] ?? (k === 'sex' ? 'mann' : '');
    document.querySelector(`.fromw[data-w="${k}"]`).hidden = !fromWatch(k);
  }
}
for (const k of ['age', 'sex', 'weight', 'height']) {
  $(`set-${k}`).addEventListener('input', () => {
    const v = $(`set-${k}`).value;
    state.profile[k] = k === 'sex' ? v : v === '' ? undefined : parseFloat(v);
    if (state.profileSrc) delete state.profileSrc[k];
    document.querySelector(`.fromw[data-w="${k}"]`).hidden = true;
    save();
    if (k === 'sex') renderWater(); // the default amount of water depends on it
  });
}

// b. Klokke - only Garmin works so far
// when data was last fetched from Garmin, said simply (0.2.33)
function lastFetch() {
  const at = state.store?.files?.find((f) => f.name === 'Garmin Connect')?.at; if (!at) return '';
  const d = new Date(at), t = d.toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' });
  const days = Math.round((new Date(isoLocal(new Date()) + 'T12:00') - new Date(isoLocal(d) + 'T12:00')) / 864e5);
  return days === 0 ? `i dag ${t}` : days === 1 ? `i går ${t}` : `${d.toLocaleDateString('nb-NO', { day: 'numeric', month: 'short' })} ${t}`;
}
function renderWatches() {
  S().watch = 'garmin';
  const on = !!gMethod;
  // 0.2.97: one row on every version: «Klokke via Health Connect» (Apple Helse on iPhone); the PC uses the Garmin key behind it
  $('watches').innerHTML = `<div class="wrow sel"><span class="wdot${on ? ' on' : ''}"></span><span class="wn">Klokke via ${esc(gHub)}${on ? (lastFetch() ? `<small class="wlast">Hentet ${lastFetch()}</small>` : '') : '<small>Garmin, Samsung, Fitbit, Polar, Apple Watch og andre</small>'}</span>`
    + (on ? '<button class="link" type="button" id="w-off">Koble fra</button>' : '<button class="go wgo" type="button" id="w-on">Koble til</button>') + '</div>';
  if (gHcMode) { wDiag(); lnDiag(); }
}
// phone (0.2.84): what the watch data holds right now, so «no stress in FormStatus» can be explained on the spot
function wDiag() {
  const el = $('w-diag'); if (!el) return;
  el.hidden = !gHcMode || !gMethod; if (el.hidden) return;
  let g = {}; try { g = JSON.parse(localStorage.getItem('aipt.wdiag') || '{}'); } catch { /* none yet */ }
  const days = state.store?.days || {}, d7 = []; for (let i = 1; i <= 7; i++) { const x = new Date(); x.setDate(x.getDate() - i); d7.push(days[isoLocal(x)] || {}); }
  const n = (k) => d7.filter((r) => r[k] > 0).length;
  const lines = [`Siste 7 dager: hvilepuls ${n('restingHr')}, søvn ${n('sleepMin')}, skritt ${n('steps')}, stress ${n('stress')} og energi ${n('bodyBattery')} av 7 dager.`];
  if (g.at) lines.push(`Siste henting ${new Date(g.at).toLocaleString('nb-NO', { dateStyle: 'short', timeStyle: 'short' })}: ${g.days} dager${g.hr !== null && g.hr !== undefined ? `, ${nb(g.hr)} pulsmålinger` : ''}.`);
  if (gMethod === 'hc' && g.hr === 0) lines.push(`Fant ingen pulsmålinger i ${gHub}, så stress og energi kan ikke beregnes. Gi appen lov til å lese puls (${gHub} → Apper → Én dag om gangen), og slå på deling av puls i klokkens app.`);
  if (g.errors?.length) lines.push('Feil: ' + g.errors.join(' · '));  $('w-diag-t').innerHTML = lines.map(esc).join('<br>');
}
async function wRefetch(btn) {
  const gs = $('g-sync');
  if (gs.disabled) return; // 0.2.112: a fetch is already running in this window (the server answers 409 to a second one)
  if (btn) btn.disabled = true;
  gs.disabled = true;
  try { const data = await api('/api/garmin/sync', { days: gMethod === 'hc' ? 45 : 30 }); applySync(data); }
  catch (err) { localStorage.setItem('aipt.wdiag', JSON.stringify({ at: Date.now(), m: gMethod, days: 0, hr: null, errors: [err.message] })); }
  finally { gs.disabled = false; if (btn) btn.disabled = false; wDiag(); }
}
// 0.2.89, once: sleep read through Apple Health / Health Connect was counted wrong (in-bed time and a second source
// added in, ~13 h a night on iPhone). Clear the saved sleep and read all of it again with the fixed counting.
async function sleepRefetch() {
  const gs = $('g-sync');
  if (gs.disabled) return; // 0.2.112: another fetch is running; not marked done, so it runs again next start
  gs.disabled = true;
  let ok = false;
  try {
    const data = await api('/api/garmin/sync', { days: 'max' });
    for (const r of Object.values(state.store.days || {})) delete r.sleepMin;
    // 0.2.112: mark the wipe, so neither the server's nor another copy's merge brings the old sleep back
    const t = new Date(), upTo = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
    state.store.replace = { ...(state.store.replace || {}), sleepMin: { at: t.toISOString(), upTo } };
    applySync(data);
    localStorage.setItem('aipt.sleep89', '1'); localStorage.setItem('aipt.refetch84', '1');
    ok = true;
  } catch { /* no net now: try again next start */ } finally { gs.disabled = false; }
  if (!ok) gAuto();
}
// ?. (0.2.85): right after an update the phone can get this new app.js with the old cached page, where the button is
// missing; a plain $('w-refetch').onclick then crashed the whole app on the logo screen
$('w-refetch')?.addEventListener('click', (e) => wRefetch(e.currentTarget));
$('watches').addEventListener('click', async (e) => {
  // phone: «Koble til» starts the phone connect (0.2.75: it opened the PC key form, which the phone can't use)
  if (e.target.id === 'w-on') { renderImport(); show('s-import'); wConnect(); }
  if (e.target.id === 'w-off') { await api('/api/garmin/disconnect', {}).catch(() => {}); gShow(false); gMsg(`Koblet fra ${gW}.`); renderWatches(); }
});

// c. Mat du ikke spiser - the built-in meal plan is rebuilt without them (plan_local.py)
// 'melk' = milk allergy (all milk products; also what 'Melk/laktose' saved before 0.2.0), 'laktose' = lactose-free is fine
const FOODS = [['fisk', 'Fisk'], ['skalldyr', 'Skalldyr'], ['egg', 'Egg'], ['melk', 'Melk (allergi)'], ['laktose', 'Laktose'],
  ['gluten', 'Gluten'], ['notter', 'Nøtter'], ['peanotter', 'Peanøtter'], ['soya', 'Soya'], ['kjott', 'Kjøtt (vegetar)'], ['svin', 'Svinekjøtt']];
function renderFood() {
  const ex = S().exclude || [];
  $('excl').innerHTML = FOODS.map(([k, n]) => `<button type="button" class="chip${ex.includes(k) ? ' on' : ''}" data-ex="${k}" aria-pressed="${ex.includes(k)}">${esc(n)}</button>`).join('');
  if (document.activeElement !== $('excl-other')) $('excl-other').value = S().excludeOther || '';
  $('excl-note').textContent = 'Kostplanen oppdateres uten disse.';
}
let exclTimer = null;
function exclChanged() {
  save();
  clearTimeout(exclTimer);
  exclTimer = setTimeout(async () => {
    if (!exclStale(state.plan)) return;
    $('excl-note').textContent = 'Oppdaterer kostplanen …';
    await rebuildPlan();
    const ok = !exclStale(state.plan); // 0.2.112: done when the plan matches the list now (a queued rebuild may have done it)
    const none = !(S().exclude || []).length && !(S().excludeOther || '').trim();
    $('excl-note').textContent = ok ? (none ? 'Kostplanen er oppdatert.' : 'Kostplanen er oppdatert uten disse.') :'Fikk ikke oppdatert kostplanen nå – prøver igjen neste gang appen åpnes.';
  }, 700);
}
$('excl').onclick = (e) => {
  const c = e.target.closest('[data-ex]'); if (!c) return;
  const set = new Set(S().exclude || []);
  set.has(c.dataset.ex) ? set.delete(c.dataset.ex) : set.add(c.dataset.ex);
  S().exclude = FOODS.map(([k]) => k).filter((k) => set.has(k));
  c.classList.toggle('on'); c.setAttribute('aria-pressed', set.has(c.dataset.ex));
  exclChanged();
};
$('excl-other').addEventListener('input', () => { S().excludeOther = $('excl-other').value.slice(0, 200); exclChanged(); });

// d. Påminnelser - training and water, while the app is open (browser notifications or a message in the app)
// Water: EFSA (2010) adequate intake of total water 2.0 L women / 2.5 L men; about 20 % comes from food,
// so the default to drink is 1.6 L / 2.0 L (sources in the DevCard).
const waterDefault = () => (state.profile?.sex === 'kvinne' ? 1.6 : 2.0);
const toMin = (t) => { const [h, m] = String(t || '').split(':').map(Number); return h * 60 + m; };
const hhmm = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const nb = (x, d = 1) => x.toLocaleString('nb-NO', { maximumFractionDigits: d });
function waterPlan() {
  const w = S().water || {};
  const liters = w.liters > 0 ? w.liters : waterDefault();
  const from = toMin(w.from || '08:00'), to = toMin(w.to || '21:00'), every = +w.every || 60;
  const n = to >= from ? Math.floor((to - from) / every) + 1 : 0;
  const per = n ? liters / n : 0; // exact share, so the glasses add up to the daily amount (was rounded to 0.05 L, giving 2,3 L for 2 L)
  const times = Array.from({ length: n }, (_, i) => hhmm(from + i * every));
  return { liters, every, n, per, times };
}
function renderWater() {
  const w = S().water || {}, wp = waterPlan();
  if (document.activeElement !== $('r-w-l')) $('r-w-l').value = wp.liters;
  setTsel('r-w-from', w.from || '08:00'); setTsel('r-w-to', w.to || '21:00'); $('r-w-every').value = String(wp.every);
  // three small figures: one glass, how often, in total for the day
  $('r-w-line').classList.toggle('bad', !wp.n);
  $('r-w-line').innerHTML = wp.n
    ? `<div><b>${nb(wp.per * 10)} dl</b><span>hver gang</span></div><div><b>${wp.n} ganger</b><span>hver ${wp.every}. min</span></div><div><b>${nb(wp.liters, 1)} L</b><span>per dag</span></div>`
    : 'Velg et «Til»-klokkeslett etter «Fra».';
}
function renderReminders() {
  const s = S(), t = s.train || {}, w = s.water || {};
  $('r-train').checked = !!t.on; setTsel('r-train-t', t.time || '17:00'); $('r-train-f').hidden = !t.on;
  $('r-water').checked = !!w.on; $('r-water-f').hidden = !w.on;
  const q = s.quotes || {}; $('r-quote').checked = !!q.on; $('r-quote-f').hidden = !q.on; $('r-q-n').value = String(q.n || 1);
  $('r-q-when').textContent = 'Kommer kl. ' + QUOTE_TIMES[q.n || 1].join(', ').replace(/, ([^,]*)$/, ' og $1') + '.';
  renderWater(); permNote();
}
function permNote() {
  const s = S(), any = s.train?.on || s.water?.on || s.quotes?.on;
  const p = LN() ? lnPerm : 'Notification' in window ? Notification.permission : 'unsupported';
  $('r-perm').hidden = !any || p === 'granted';
  $('r-perm').textContent = LN()
    ? (p === 'denied' ? 'Varsler er slått av for appen. Slå dem på i telefonens Innstillinger → Apper → Én dag → Varsler.' : 'Tillat varsler for å få påminnelser, også når appen er lukket.')
    : p === 'default' ? 'Tillat varsler i nettleseren for å få påminnelser når appen ligger i bakgrunnen.'
    : 'Varsler er slått av i nettleseren – du får beskjed inne i appen i stedet.';
}
async function askPermission() {
  if (LN()) { await lnAsk(); permNote(); return; }
  if ('Notification' in window && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch { /* old browsers */ } }
  permNote();
}
$('r-train').onchange = () => { S().train = { ...(S().train || {}), on: $('r-train').checked, time: $('r-train-t').value || '17:00' }; save(); renderReminders(); if ($('r-train').checked) askPermission(); };
$('r-train-t').onchange = () => { S().train = { ...(S().train || {}), time: $('r-train-t').value || '17:00' }; save(); };
$('r-water').onchange = () => { S().water = { ...(S().water || {}), on: $('r-water').checked }; save(); renderReminders(); if ($('r-water').checked) askPermission(); };
// motivational sayings (0.2.36): shuffled order kept in this browser, so none repeats before all have been shown
const QUOTE_TIMES = { 1: ['10:00'], 2: ['09:00', '15:00'], 3: ['08:30', '13:00', '18:00'] };
function nextQuote() {
  let q; try { q = JSON.parse(localStorage.getItem('aipt.quotes') || '{}'); } catch { q = {}; }
  if (!Array.isArray(q.order) || q.order.length !== QUOTES.length || !(q.i < q.order.length)) {
    const o = QUOTES.map((_, i) => i);
    for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
    q = { order: o, i: 0 };
  }
  const text = QUOTES[q.order[q.i]]; q.i += 1;
  localStorage.setItem('aipt.quotes', JSON.stringify(q));
  return text;
}
$('r-quote').onchange = () => { S().quotes = { ...(S().quotes || {}), on: $('r-quote').checked }; save(); renderReminders(); if ($('r-quote').checked) { askPermission(); toast(nextQuote()); } };
$('r-q-n').onchange = () => { S().quotes = { ...(S().quotes || {}), n: +$('r-q-n').value || 1 }; save(); renderReminders(); };
// PC only (not in the phone app, 0.2.76): right-click a reminder to see it as a pop-up right away
if (!window.Capacitor?.isNativePlatform?.()) for (const b of document.querySelectorAll('.rem[data-demo]')) b.oncontextmenu = (e) => {
  e.preventDefault();
  const k = b.dataset.demo, wp = waterPlan();
  toast(k === 'water' ? `Drikk et glass vann (ca. ${nb(wp.per * 10)} dl)` : k === 'quote' ? nextQuote() : 'Tid for dagens økt: Rask gange');
};for (const id of ['r-w-l', 'r-w-from', 'r-w-to', 'r-w-every']) {
  $(id).addEventListener(id === 'r-w-l' ? 'input' : 'change', () => {
    const l = parseFloat($('r-w-l').value);
    S().water = { ...(S().water || {}), liters: l > 0 && l <= 5 ? Math.round(l * 10) / 10 : undefined,
      from: $('r-w-from').value || '08:00', to: $('r-w-to').value || '21:00', every: +$('r-w-every').value || 60 };
    save(); renderWater();
  });
}
function renderSettings() { renderAbout(); renderWatches(); renderFood(); renderReminders(); }

// one scheduler for all reminders: checks every 30 s; what fired today is remembered in this browser,
// and only times from the last few minutes count, so nothing fires twice or comes late after a reload
const REM_KEY = 'aipt.rem', REM_GRACE = 3;
let toastTimer = null;
function toast(text) {
  const el = $('toast'); $('toast-t').textContent = text; el.hidden = false; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (el.hidden = true), 10000);
}
$('toast').onclick = () => ($('toast').hidden = true);
function remind(text) {
  const sys = 'Notification' in window && Notification.permission === 'granted' && !document.hasFocus();
  if (sys) { try { new Notification('Én dag om gangen', { body: text, icon: 'logo.svg', tag: 'aipt-' + text }); return; } catch { /* fall back to the toast */ } }
  toast(text);
}
function remTick() {
  const s = state.settings; if (!s || !termsOk() || LN()) return; // phone app: the system shows them (lnSync)
  const now = new Date(), today = isoLocal(now), nowMin = now.getHours() * 60 + now.getMinutes();
  let fired; try { fired = JSON.parse(localStorage.getItem(REM_KEY) || '{}'); } catch { fired = {}; }
  if (fired.date !== today) fired = { date: today, keys: [] };
  const due = [];
  if (s.train?.on && state.plan) {
    const wk = curDays(state.plan), ti = wk.findIndex((d) => d.day === DAYS[now.getDay()]);
    const d = wk[ti];
    if (d && isTraining(d) && !notStarted(state.plan) && !weekOff() && !isDone(dateFor(ti))) due.push([`t-${s.train.time || '17:00'}`, s.train.time || '17:00', `Tid for dagens økt: ${d.title}`]);
  }
  if (s.water?.on) {
    const wp = waterPlan();
    for (const t of wp.times) due.push([`w-${t}`, t, `Drikk et glass vann (ca. ${nb(wp.per * 10)} dl)`]);
  }
  if (s.quotes?.on) for (const t of QUOTE_TIMES[s.quotes.n || 1]) due.push([`q-${t}`, t, nextQuote]);
  let changed = false;
  for (const [key, t, text] of due) {
    const m = toMin(t);
    if (fired.keys.includes(key) || m > nowMin || nowMin - m > REM_GRACE) continue;
    fired.keys.push(key); changed = true; remind(typeof text === 'function' ? text() : text);
  }
  if (changed || !localStorage.getItem(REM_KEY)) localStorage.setItem(REM_KEY, JSON.stringify(fired));
}
setInterval(remTick, 30000);

// ---------- phone app (0.2.76): reminders as real system notifications ----------
// The phone's web view has no browser notifications, so the app asked nothing and Android showed every notification as
// blocked. Now the reminders for the next days are handed to Android/iPhone (LocalNotifications), so they come when the
// app is closed too. Rebuilt after every change and each time the app is opened. Inexact alarms: may come a few
// minutes late, but Android never opens its "Alarms & reminders" settings screen for them.
function LN() { const C = window.Capacitor; return C?.isNativePlatform?.() ? (C.Plugins?.LocalNotifications || C.registerPlugin?.('LocalNotifications')) : null; }
let lnPerm = 'default', lnTimer = null;
const lnMap = (d) => (d === 'granted' ? 'granted' : d === 'denied' ? 'denied' : 'default');
async function lnAsk() {
  const L = LN(); if (!L) return;
  try { lnPerm = lnMap((await L.requestPermissions()).display); } catch { /* old Android: allowed without asking */ }
  lnSoon();
}
function lnSoon() { if (!LN()) return; clearTimeout(lnTimer); lnTimer = setTimeout(() => lnSync().catch((e) => console.error('reminders', e)), 1200); }
const LN_DAYS = 7;
function lnList() {
  const s = state.settings || {}, out = [], now = Date.now() + 60e3;
  const at = (iso, t) => new Date(`${iso}T${t}:00`);
  const quote = (iso, k) => { // the same saying for a given day and time each time the list is rebuilt
    const n = Math.round(new Date(iso + 'T12:00') / 864e5) * 3 + k;
    return QUOTES[((n * 7919) % QUOTES.length + QUOTES.length) % QUOTES.length];
  };
  for (let i = 0; i < LN_DAYS; i++) {
    const d = new Date(); d.setDate(d.getDate() + i); const iso = isoLocal(d);
    if (s.train?.on && state.plan && iso >= planStart(state.plan) && !isDone(iso)) {
      const day = (i === 0 ? curDays(state.plan) : cur(state.plan, iso).week).find((x) => x.day === DAYS[d.getDay()]); // that day's own plan week
      if (isTraining(day)) out.push([at(iso, s.train.time || '17:00'), `Tid for dagens økt: ${day.title}`, 0]);
    }
    if (s.water?.on) { const wp = waterPlan(); for (const t of wp.times) out.push([at(iso, t), `Drikk et glass vann (ca. ${nb(wp.per * 10)} dl)`, 1]); }
    if (s.quotes?.on) QUOTE_TIMES[s.quotes.n || 1].forEach((t, k) => out.push([at(iso, t), quote(iso, k), 2]));
  }
  return out.filter(([w]) => w.getTime() > now).sort((a, b) => a[0] - b[0]).slice(0, 300); // Android allows about 500
}
// one fixed number per reminder: its minute + kind (0.2.78). The plugin removes a SHOWING notification with the same
// number when it schedules, and the numbers used to start at 1 each time, so opening the app wiped the reminder away.
const lnId = (when, kind) => (Math.floor(when.getTime() / 60000) * 3 + kind) % 2147483647;
async function lnSync() { try { await lnPlan(); } finally { lnDiag(); } }
async function lnPlan() {
  const L = LN(); if (!L || !state.settings) return;
  // clear what was planned before (never one that is showing), then plan again from the current settings
  const shown = new Set(((await L.getDeliveredNotifications?.().catch(() => null))?.notifications || []).map((n) => n.id));
  const p = await L.getPending();
  const old = (p.notifications || []).filter((n) => !shown.has(n.id));
  if (old.length) await L.cancel({ notifications: old.map((n) => ({ id: n.id })) });
  if (lnPerm !== 'granted' || !termsOk()) return;
  const list = lnList().filter(([when, , kind]) => !shown.has(lnId(when, kind))); if (!list.length) return;
  await lnChannel();
  const exact = await lnExactOk();
  await L.schedule({ notifications: list.map(([when, body, kind]) => ({ id: lnId(when, kind), title: (window.tr || String)('Én dag om gangen'), body: window.tr ? window.tr(body) : body, channelId: LN_CHANNEL,
    schedule: { at: when, allowWhileIdle: true }, isExactNotification: exact, smallIcon: 'ic_stat_endag', iconColor: '#1F9D6A' })) });
}
// exact time only when Android already allows it (0.2.86): the plugin opens Android's «Alarms & reminders» page on EVERY
// schedule() that asks for exact time without permission, and the app plans on each open – so the page kept coming back
// (and on the old app download, without the permission, its switch can't even be turned on)
async function lnExactOk() { try { return (await LN().checkExactNotificationSetting()).exact_alarm === 'granted'; } catch { return false; } }
// status line + test button under PÅMINNELSER (0.2.84): shows what Android really has planned, so a reminder that
// never comes can be found. Exact time (0.2.84): inexact alarms could come hours late; exact ones need Android's OK.
const LN_TEST_ID = 2147480000;
async function lnDiag() {
  const L = LN(), el = $('ln-diag'); if (!L || !el) return;
  el.hidden = false;
  let n = 0, next = null, exact = '';
  // match Android's pending list against our own list by number (the plugin hands the time back as Java text)
  try { const ids = new Set(((await L.getPending()).notifications || []).map((x) => x.id)); const fut = lnList().filter(([w, , k]) => ids.has(lnId(w, k))); n = fut.length; next = fut[0]?.[0]; } catch { /* none */ }
  try { exact = (await L.checkExactNotificationSetting()).exact_alarm; } catch { exact = 'granted'; } // iPhone: always on time
  const when = next ? next.toLocaleString('nb-NO', { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : '';
  const late = lnPerm === 'granted' && n && exact !== 'granted';
  $('ln-diag-t').textContent = (lnPerm !== 'granted' ? 'Varsler er ikke tillatt for appen ennå.'
    : n ? `${n} påminnelser er planlagt. Neste: ${when}.` : 'Ingen påminnelser planlagt – slå på en påminnelse over.')
    + (late ? ' De kan komme litt for sent. Trykk «Slå på nøyaktig tid» for å få dem på minuttet. Er bryteren grå, last ned appen på nytt fra nedlastingslenken.' : '');
  const btn = $('ln-exact'); if (btn) btn.hidden = exact === 'granted' || lnPerm !== 'granted';
}
$('ln-test')?.addEventListener('click', async () => {
  const L = LN(); if (!L) return;
  if (lnPerm !== 'granted') await lnAsk();
  if (lnPerm !== 'granted') { $('ln-diag-t').textContent = 'Varsler er ikke tillatt. Slå dem på i telefonens innstillinger for appen.'; return; }
  await lnChannel();
  await L.schedule({ notifications: [{ id: LN_TEST_ID, title: (window.tr || String)('Én dag om gangen'), body: (window.tr || String)('Testvarsel – slik ser påminnelsene ut. Sveip det bort når du har sett det.'), channelId: LN_CHANNEL,
    schedule: { at: new Date(Date.now() + 10e3), allowWhileIdle: true }, isExactNotification: await lnExactOk(), smallIcon: 'ic_stat_endag', iconColor: '#1F9D6A' }] });
  $('ln-diag-t').textContent = 'Testvarselet kommer om 10 sekunder. Gå gjerne ut av appen for å se det.';
});
$('ln-exact')?.addEventListener('click', async () => { try { await LN().changeExactNotificationSetting(); } catch { /* not on this phone */ } lnSoon(); });
// own Android category with high priority (0.2.78): the default one only played a sound, with no banner on screen
const LN_CHANNEL = 'paminnelser';
let lnChanDone = false;
async function lnChannel() {
  if (lnChanDone) return; lnChanDone = true;
  try { await LN().createChannel({ id: LN_CHANNEL, name: 'Påminnelser', description: 'Trening, vann og motivasjon', importance: 4, visibility: 1, vibration: true }); }
  catch { /* iPhone has no categories */ }
}
async function lnStart() {
  const L = LN(); if (!L) return;
  try { lnPerm = lnMap((await L.checkPermissions()).display); } catch { /* keep default */ }
  const s = state.settings || {};
  if (lnPerm === 'default' && termsOk() && (s.train?.on || s.water?.on || s.quotes?.on)) await lnAsk(); // reminders already on: ask once
  lnSoon();
  // opened again: notifications may have been switched on in the phone's settings meanwhile; plan the next days
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) return;
    try { lnPerm = lnMap((await L.checkPermissions()).display); permNote(); } catch { /* keep */ }
    lnSoon();
  });
}

// 0.2.111: the app left open overnight showed yesterday as «I dag»: redraw when the date has changed
let shownDay = isoLocal(new Date());
function dayCheck() {
  const d = isoLocal(new Date());
  if (d === shownDay) return;
  shownDay = d;
  if (state.plan && curScreen === 's-plan') renderPlan();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) dayCheck(); });
setInterval(dayCheck, 60000);

(async function boot() {
  try {
  await loadState();
  if (!termsOk()) { $('terms-link').hidden = true; $('gear').hidden = true; show('s-terms'); }
  // 0.2.111: an old plan that must be rebuilt (new engine, other country) is shown at once and rebuilt in the
  // background; waiting here kept the logo up so long on slow phones that the 8 s safety net reloaded the app
  const rebuilding = rebuildPlan();
  prevVisit = state.lastVisit || null;
  // only this browser's copy (0.2.48): just opening the app is not a change, so it must not make this copy
  // «newer» than the server's and overwrite a goal or plan changed in another browser
  state.lastVisit = new Date().toISOString(); localStorage.setItem(KEY, JSON.stringify(state));
  renderImport();
  // phone (0.2.84): one full re-fetch after this update, so stress and energy fill in for the last weeks at once
  // (the hourly auto fetch only takes 3 days and skips if it ran under an hour ago)
  gRefresh().then(() => (gHcMode && gMethod === 'hc' && localStorage.getItem('aipt.sleep89') !== '1' ? sleepRefetch()
    : gHcMode && gMethod && localStorage.getItem('aipt.refetch84') !== '1'
    ? (localStorage.setItem('aipt.refetch84', '1'), wRefetch()) : gAuto()));
  lnStart(); // phone app: reminders as system notifications
  if (termsOk() && state.plan) { renderPlan(); show('s-plan'); }
  rebuilding.then((ok) => { if (ok && curScreen === 's-plan') renderPlan(); });
  remTick();
  } finally {
    if (curScreen === 's-boot') show('s-import'); // first time, or no plan yet
  }
})();

// ---------- sources, in plain words (0.2.17) ----------
// 0.2.112: the links below are escaped (esc(url)) like every other href
const SRC = [
  ['TRENING', [
    ['Hvor mye du bør trene i uka', 'Verdens helseorganisasjon (WHO)', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7719906/'],
    ['Råd om fysisk aktivitet for voksne og eldre', 'Helsedirektoratet', 'https://www.helsedirektoratet.no/faglige-rad/fysisk-aktivitet-i-forebygging-og-behandling/voksne-og-eldre'],
    ['Hvordan styrketrening bygges opp', 'American College of Sports Medicine (2026)', 'https://doi.org/10.1249/mss.0000000000003897'],
    ['Styrketrening for bedre helse', 'American Heart Association', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11209834'],
    ['Hvor raskt du trygt kan løpe lenger', 'Garmin-RUNSAFE, 5 200 løpere (2025)', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12421110'],
    ['Intervaller: 4 × 4 minutter', 'NTNU, Generation 100 (2020)', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7539760'],
    ['Snakketesten: hvor hardt du trener', 'CDC (USA)', 'https://www.cdc.gov/physical-activity-basics/measuring/index.html'],
  ]],
  ['KOSTHOLD', [
    ['Kostrådene', 'Helsedirektoratet', 'https://www.helsedirektoratet.no/faglige-rad/kostradene-og-naeringsstoffer/kostrad-for-befolkningen'],
    ['Næringsinnhold i maten', 'Matvaretabellen (Mattilsynet)', 'https://www.matvaretabellen.no/'],
    ['Hvor mye protein du trenger', 'International Society of Sports Nutrition', 'https://jissn.biomedcentral.com/articles/10.1186/s12970-017-0177-8'],
    ['Hvor mye energi kroppen bruker', 'Mifflin m.fl. (1990)', 'https://pubmed.ncbi.nlm.nih.gov/2305711/'],
    ['Trygt vekttap', 'Harvard Health', 'https://www.harvardhealth.org/staying-healthy/calorie-counting-made-easy'],
    ['Vegetarmat: dette må du passe på', 'Helsenorge', 'https://www.helsenorge.no/kosthold-og-ernaring/vegetarisk-kosthold/pass-pa-naringsstoffer-vegetar/'],
  ]],
  ['SØVN OG HELSE', [
    ['Hvor mye du bør sove', 'American Academy of Sleep Medicine', 'https://aasm.org/seven-or-more-hours-of-sleep-per-night-a-health-necessity-for-adults/'],
    ['Trening når du er gravid', 'NHS (England)', 'https://www.nhs.uk/pregnancy/keeping-well/exercise/'],
    ['Trening med diabetes type 2', 'Helsedirektoratet', 'https://www.helsedirektoratet.no/faglige-rad/fysisk-aktivitet-i-forebygging-og-behandling/sykdommer-og-tilstander/diabetes/personer-med-diabetes-type-2'],
  ]],
];
// 0.2.111: outside the Nordic countries the food part cites that region's own dietary guidelines and food tables
function srcList() {
  const own = state.plan?.sources;
  if (!own || !own.length || state.plan.pack === 'NORDIC') return SRC;
  const nordic = new Set(['Kostrådene', 'Næringsinnhold i maten', 'Vegetarmat: dette må du passe på']);
  return SRC.map(([h, items]) => h !== 'KOSTHOLD' ? [h, items]
    : [h, [...own.map((s) => [s.what, s.name, s.url]), ...items.filter(([what]) => !nordic.has(what))]]);
}
$('src-link').onclick = () => openCard(`<p class="cap" style="margin-bottom:.5rem">KILDER</p><h3 id="card-title">Hva planene bygger på</h3>
  <p class="cnote">Øktene og maten i appen følger råd fra disse. Trykk for å lese mer.</p>
  ${srcList().map(([h, items]) => `<h4>${h}</h4><ul class="srcl">${items.map(([what, who, url]) => `<li><a href="${esc(url)}" target="_blank" rel="noopener"><span class="sw-what">${esc(what)}</span><span class="sw-who">${esc(who)} ↗</span></a></li>`).join('')}</ul>`).join('')}`);

// before/now comparison since the plan started (0.2.18)
function renderCmp(pl, pr) {
  $('rhr-chart').innerHTML = rhrChart(state.store, planStart(pl));
  const c = progressSince(state.store, planStart(pl), { weights: state.weights || [], goal: state.goal?.type });
  const arrow = { up: '<span class="cdir up">↗ bedre</span>', down: '<span class="cdir down">↘ dårligere</span>', same: '<span class="cdir same">→ likt</span>', nup: '<span class="cdir same">↗ opp</span>', ndown: '<span class="cdir same">↘ ned</span>' };
  const rows = c.rows.map((r) => `<div class="crow"><div class="cname">${esc(r.name)}<span>${esc(r.unit)}</span></div><div class="cb">${esc(window.I18N?.imperial && r.kgB !== undefined ? I18N.lb(r.kgB) : r.before)}</div><div class="cd">${arrow[r.dir] || ''}</div><div class="cn ${r.dir}">${esc(window.I18N?.imperial && r.kgN !== undefined ? I18N.lb(r.kgN) : r.now)}</div></div>`).join('');
  $('cmp').innerHTML = `<div class="crow chead"><div></div><div class="cb">Før</div><div class="cd"></div><div class="cn">Nå</div></div>${rows}
    <div class="crow"><div class="cname">Økter fullført</div><div class="cb">–</div><div class="cd"></div><div class="cn">${pr.doneAll}</div></div>
    <p class="cfoot cfl"><span>Før = snitt 2 uker før start.</span><span>Nå = snitt de siste 7 hele dagene.</span></p>`;
}
// ---------- 24-hour time choices (0.2.19): the browser's time field follows the browser language (AM/PM) ----------
function setTsel(id, v) {
  const el = $(id);
  if (!el.options.length) for (let m = 0; m < 24 * 60; m += 30) { const s = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; el.add(new Option(s, s)); }
  if (![...el.options].some((o) => o.value === v)) { el.add(new Option(v, v)); [...el.options].sort((a, b) => a.value.localeCompare(b.value)).forEach((o) => el.add(o)); }
  el.value = v;
}
for (const [id, v] of [['r-train-t', '17:00'], ['r-w-from', '08:00'], ['r-w-to', '21:00']]) setTsel(id, v);

// ---------- Norwegian calendar for the goal date (0.2.19) ----------
// month names in the app's language (0.2.111: Norwegian gives januar … desember as before)
const MONTHS = Array.from({ length: 12 }, (_, i) => new Date(2020, i, 15).toLocaleDateString('nb-NO', { month: 'long' }));
let calMonth = null;
function calHtml(sel) {
  const [y, m] = calMonth, first = new Date(y, m, 1, 12), lead = (first.getDay() + 6) % 7, n = new Date(y, m + 1, 0).getDate();
  const min = nextDay(isoLocal(new Date())), today = isoLocal(new Date());
  let cells = '';
  for (let i = 0; i < lead; i++) cells += '<span></span>';
  for (let d = 1; d <= n; d++) {
    const v = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    cells += `<button type="button" class="cal-d${v === sel ? ' sel' : ''}${v === today ? ' tod' : ''}" data-cal="${v}"${v < min ? ' disabled' : ''}>${d}</button>`;
  }
  return `<p class="cap" style="margin-bottom:.5rem">VELG DATO</p>
    <div class="cal-h"><button type="button" class="cal-nav" data-calnav="-1" aria-label="Forrige måned">‹</button><h3 id="card-title">${MONTHS[m][0].toUpperCase() + MONTHS[m].slice(1)} ${y}</h3><button type="button" class="cal-nav" data-calnav="1" aria-label="Neste måned">›</button></div>
    <div class="cal-g cal-w"><span>ma</span><span>ti</span><span>on</span><span>to</span><span>fr</span><span>lø</span><span>sø</span></div>
    <div class="cal-g">${cells}</div>`;
}
function openCalendar(sel) {
  const d = new Date(sel + 'T12:00'); calMonth = [d.getFullYear(), d.getMonth()];
  openCard(calHtml(sel));
}
$('card-body').addEventListener('click', (e) => {
  const nav = e.target.closest('[data-calnav]');
  if (nav) { const d = new Date(calMonth[0], calMonth[1] + +nav.dataset.calnav, 1); calMonth = [d.getFullYear(), d.getMonth()]; $('card-body').innerHTML = calHtml($('g-date')?.value); return; }
  const day = e.target.closest('[data-cal]');
  if (day && $('g-date')) { const el = $('g-date'); el.value = day.dataset.cal; el.dispatchEvent(new Event('change', { bubbles: true })); closeCard(true); }
});

// ---------- resting heart rate over time (0.2.19): weekly averages, last 6 months, line at the plan start ----------
function rhrChart(store, start) {
  // ONE number everywhere (0.2.81): every point is the average of the 7 whole days up to that day – the same average
  // as the Hvilepuls tile, FormStatus and «Nå» – so the last point is always exactly the tile's number.
  // (0.2.80 drew today's single value as the last point: 56 in the graph while the tile said 59.)
  const days = store?.days || {}, d0 = new Date(); d0.setHours(12, 0, 0, 0); d0.setDate(d0.getDate() - 1); // whole days only, today left out
  const avg7 = (end) => { const v = []; for (let i = 0; i < 7; i++) { const x = new Date(end); x.setDate(x.getDate() - i); const r = days[isoLocal(x)]?.restingHr; if (r > 0) v.push(r); }
    return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };
  const pts = (n, step) => { const out = []; for (let k = n - 1; k >= 0; k--) { const e = new Date(d0); e.setDate(e.getDate() - k * step); const v = avg7(e); if (v !== null) out.push({ end: isoLocal(e), v }); } return out; };
  const foot = 'Hvert punkt er snittet av 7 dager. Lavere betyr som regel bedre form.'; // one line, so FREMGANG fits without scrolling (0.2.86)
  const weeks = pts(26, 7);
  if (weeks.length >= 3) return rhrSvg(weeks, start, 'Hvilepuls, snitt 7 dager', foot);
  const daily = pts(14, 1); // short history: one point per day, still the 7-day average
  if (daily.length >= 2) return rhrSvg(daily, start, 'Hvilepuls, snitt 7 dager', foot);
  return `<div class="rhr-h"><span>Hvilepuls, snitt 7 dager</span></div>
    <p class="cfoot" style="margin:2px 0 12px">Grafen kommer når klokka har delt hvilepuls i minst 2 hele dager (nå: ${daily.length}).</p>`;
}
function rhrSvg(weeks, start, title, foot) {
  const W = 300, H = 80, P = { l: 26, r: 8, t: 10, b: 20 }; // 80 (0.2.86, was 120): FREMGANG must fit on one screen
  const lo = Math.floor(Math.min(...weeks.map((p) => p.v)) - 2), hi = Math.ceil(Math.max(...weeks.map((p) => p.v)) + 2);
  const t0 = new Date(weeks[0].end + 'T12:00').getTime(), t1 = new Date(weeks[weeks.length - 1].end + 'T12:00').getTime() || t0 + 1;
  const X = (iso) => P.l + ((new Date(iso + 'T12:00').getTime() - t0) / Math.max(1, t1 - t0)) * (W - P.l - P.r);
  const Y = (v) => P.t + (1 - (v - lo) / Math.max(1, hi - lo)) * (H - P.t - P.b);
  const pts = weeks.map((p) => `${X(p.end).toFixed(1)},${Y(p.v).toFixed(1)}`).join(' ');
  const last = weeks[weeks.length - 1];
  const sx = start >= weeks[0].end && start <= last.end ? X(start) : null;
  const day1 = (iso) => new Date(iso + 'T12:00').getDate() + '.';
  const mon = (iso) => (weeks.length && daysBetween(weeks[0].end, weeks[weeks.length - 1].end) < 28 ? (window.I18N?.lang && window.I18N.lang !== 'nb' ? new Date(iso + 'T12:00').toLocaleDateString('nb-NO', { day: 'numeric', month: 'short' }) : day1(iso) + ' ' + MONTHS[new Date(iso + 'T12:00').getMonth()].slice(0, 3)) : MONTHS[new Date(iso + 'T12:00').getMonth()].slice(0, 3));  // 0.2.111: other languages get their own date style
  return `<div class="rhr-h"><span>${title}</span><b>${Math.round(last.v)} <small>slag/min</small></b></div>
    <svg viewBox="0 0 ${W} ${H}" class="rhr" role="img" aria-label="Hvilepuls over tid">
      <line x1="${P.l}" x2="${W - P.r}" y1="${Y(hi)}" y2="${Y(hi)}" class="gl"/><line x1="${P.l}" x2="${W - P.r}" y1="${Y(lo)}" y2="${Y(lo)}" class="gl"/>
      <text x="${P.l - 5}" y="${Y(hi) + 4}" text-anchor="end">${hi}</text><text x="${P.l - 5}" y="${Y(lo) + 4}" text-anchor="end">${lo}</text>
      ${sx !== null ? `<line x1="${sx}" x2="${sx}" y1="${P.t - 4}" y2="${H - P.b}" class="st"/><text x="${sx + 4}" y="${P.t + 4}" class="stl">Start</text>` : ''}
      <polyline points="${pts}" class="ln"/>
      <circle cx="${X(last.end)}" cy="${Y(last.v)}" r="3.5" class="dot"/>
      <text x="${P.l}" y="${H - 5}">${mon(weeks[0].end)}</text><text x="${W - P.r}" y="${H - 5}" text-anchor="end">${mon(last.end)}</text>
    </svg>
    <p class="cfoot" style="margin:2px 0 12px">${foot}</p>`;
}

// plan tabs (0.2.39): I DAG / FREMGANG / UKEN / KOSTHOLD; tap a tab or swipe sideways between the pages
const pager = $('pager'), ptabs = [...$('ptabs').children], panes = [...pager.children];
let tabNow = 0, tabMoving = false, tabT = 0;
function fitPager() { const h = panes[tabNow].offsetHeight; if (h) pager.style.height = `${h}px`; }
function markTab(i) {
  tabNow = i;
  ptabs.forEach((b, k) => b.setAttribute('aria-selected', String(k === i)));
  panes.forEach((p, k) => p.inert = k !== i);
  fitPager();
  guardBack(); // also when the tab is changed by swiping
}
function goTab(i, smooth = true) {
  markTab(i);
  pager.scrollTo({ left: i * pager.clientWidth, behavior: smooth ? 'smooth' : 'instant' });
  const top = $('ptabs').offsetTop, sc = $('appview').scrollHeight > $('appview').clientHeight ? $('appview') : window;
  if ((sc.scrollY ?? sc.scrollTop) > top) sc.scrollTo({ top: 0 });
}
ptabs.forEach((b, i) => b.onclick = () => goTab(i));
pager.addEventListener('scroll', () => {
  tabMoving = true; clearTimeout(tabT);
  const i = Math.round(pager.scrollLeft / (pager.clientWidth || 1));
  if (i !== tabNow) markTab(i);
  tabT = setTimeout(() => { tabMoving = false; }, 120);
}, { passive: true });
// iPhone app only (0.2.93): Safari's own swipe on the pages stopped a few pixels short (a sliver of the next page) or
// flew past it and bounced back. There the app moves the pages itself, like for the margins below: the page follows the
// finger and on release slides into place the same way as a tab tap. (CSS: touch-action pan-y on the pages.)
const IOS_APP = document.documentElement.classList.contains('ios-app');
new ResizeObserver(() => {
  fitPager();
  if (!tabMoving && pager.clientWidth && Math.abs(pager.scrollLeft - tabNow * pager.clientWidth) > 2) pager.scrollTo({ left: tabNow * pager.clientWidth, behavior: 'instant' });
}).observe(pager);
panes.forEach((p) => new ResizeObserver(fitPager).observe(p));
// drag sideways with the mouse on PC too (0.2.42); since 0.2.46 anywhere on the plan screen (also the empty space
// below a short page), except in text fields, menus and links. Touch and trackpad already swipe natively.
let drag = null, dragMoved = false;
const planOpen = () => !$('s-plan').hidden && $('overlay').hidden;
const noDrag = (t) => t.closest('input, textarea, select, a[href], label, #ptabs, .toast');
document.addEventListener('pointerdown', (e) => {
  dragMoved = false;
  if (e.pointerType !== 'mouse' || e.button !== 0 || !planOpen() || noDrag(e.target)) return;
  if (!e.target.closest('#appview, main.wrap')) return;
  drag = { x: e.clientX, y: e.clientY, left: pager.scrollLeft }; dragMoved = false;
});
document.addEventListener('mousedown', (e) => { if (drag && e.button === 0) e.preventDefault(); }); // no text selection or image drag
window.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x;
  if (!dragMoved && (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(e.clientY - drag.y))) return;
  if (!dragMoved) { dragMoved = true; pager.classList.add('dragging'); document.body.classList.add('dragging'); }
  pager.scrollLeft = drag.left - dx;
});
function endDrag(e) {
  if (!drag) return;
  const dx = (e.clientX ?? drag.x) - drag.x, w = pager.clientWidth || 1, from = Math.round(drag.left / w);
  drag = null;
  if (!dragMoved) return;
  const to = e.type === 'pointerup' && Math.abs(dx) > w * 0.15 ? from + (dx < 0 ? 1 : -1) : from;
  goTab(Math.max(0, Math.min(panes.length - 1, to)));
  document.body.classList.remove('dragging');
  setTimeout(() => { dragMoved = false; }, 60); // only the click that ends this drag is swallowed
  setTimeout(() => pager.classList.remove('dragging'), 450); // snapping back on only after the slide
}
window.addEventListener('pointerup', endDrag);
window.addEventListener('pointercancel', endDrag);
window.addEventListener('blur', () => endDrag({ type: 'blur' }));
// touch (0.2.77): the finger only swiped natively on the pages themselves; the side margins and the empty space below
// a short page (a third to half of a phone screen) did nothing. There a sideways swipe now moves the pages the same way.
let tdrag = null;
document.addEventListener('touchstart', (e) => {
  tdrag = null;
  if (e.touches.length !== 1 || !planOpen() || (e.target.closest('#pager') && !IOS_APP) || noDrag(e.target) || !e.target.closest('#appview, main.wrap')) return;
  const t = e.touches[0]; tdrag = { x: t.clientX, y: t.clientY, left: pager.scrollLeft, dx: 0, on: false, t: Date.now() };
}, { passive: true });
document.addEventListener('touchmove', (e) => {
  if (!tdrag) return;
  const t = e.touches[0], dx = t.clientX - tdrag.x, dy = t.clientY - tdrag.y;
  if (!tdrag.on) {
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
    if (Math.abs(dx) <= Math.abs(dy)) { tdrag = null; return; } // up/down: leave it to the page's own scrolling
    tdrag.on = true; pager.classList.add('dragging');
  }
  e.preventDefault(); // sideways: no up/down scrolling meanwhile
  tdrag.dx = dx; pager.scrollLeft = tdrag.left - dx;
}, { passive: false });
function touchEnd(e) {
  const d = tdrag; tdrag = null;
  if (!d?.on) return;
  const w = pager.clientWidth || 1, from = Math.round(d.left / w);
  // iPhone: a quick flick also turns the page, even if short (as the native swipe did)
  const flick = IOS_APP && Date.now() - d.t < 300 && Math.abs(d.dx) > 30;
  const to = e.type === 'touchend' && (Math.abs(d.dx) > w * 0.15 || flick) ? from + (d.dx < 0 ? 1 : -1) : from;
  goTab(Math.max(0, Math.min(panes.length - 1, to)));
  setTimeout(() => pager.classList.remove('dragging'), 450); // snapping back on only after the slide
}
document.addEventListener('touchend', touchEnd);
document.addEventListener('touchcancel', touchEnd);
// a drag must not also count as a tap on a row it started on
document.addEventListener('click', (e) => { if (dragMoved) { e.stopPropagation(); e.preventDefault(); dragMoved = false; } }, true);
// two-finger swipe on a trackpad or a sideways mouse wheel, anywhere on the plan screen (0.2.47);
// over the pages themselves the browser already scrolls them natively
let wheelX = 0, wheelT = 0, wheelLock = 0;
document.addEventListener('wheel', (e) => {
  if (!planOpen() || Math.abs(e.deltaX) <= Math.abs(e.deltaY) || e.target.closest('#pager')) return;
  if (!e.target.closest('#appview, main.wrap')) return;
  e.preventDefault();
  if (Date.now() < wheelLock) return;
  clearTimeout(wheelT); wheelT = setTimeout(() => { wheelX = 0; }, 200);
  wheelX += e.deltaX;
  if (Math.abs(wheelX) > 40) {
    goTab(Math.max(0, Math.min(panes.length - 1, tabNow + (wheelX > 0 ? 1 : -1))));
    wheelX = 0; wheelLock = Date.now() + 600;
  }
}, { passive: false });
markTab(0);
// tips from the watch data first (0.2.32): sleep, steps and stress over the last 7 whole days (0.2.54), then the general food tips
function withDataTips(general, s) {
  const out = [];
  if (s.avgSleepMin && s.avgSleepMin < 420)
    out.push(`Du sover ${Math.floor(s.avgSleepMin / 60)} t ${Math.round(s.avgSleepMin) % 60} min i snitt. Legg deg 30 minutter tidligere – kroppen trenger 7 timer for å hente seg inn etter trening.`);
  const stepGoal = Number(state.profile?.age) >= 60 ? 6000 : 8000;
  if (s.avgSteps && s.avgSteps < stepGoal)
    out.push(`Du går ${fmt(s.avgSteps)} skritt om dagen i snitt. En gåtur på 15 minutter etter middag gir ca. 1 500 skritt til.`);
  if (s.avgStress && s.avgStress > 50)
    out.push(`Stressnivået ditt er ${s.avgStress} av 100 i snitt. Spis til faste tider og ta en rolig tur uten mobil hver dag.`);
  const gen = general.map((t) => (out.length && /sov minst 7 timer/.test(t) && s.avgSleepMin < 420 ? t.replace(/ og sov minst 7 timer/, '') : t));
  return [...out.slice(0, 2), ...gen].slice(0, 6); // room for the tip about food you leave out
}