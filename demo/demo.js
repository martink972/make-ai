/* 2MaKe.ai demo of One Day at a Time. Runs before the app.
   1. The app's storage is replaced by one that lives in memory only: nothing is saved in this browser, so the demo
      never touches anyone's real app data (the app and this site share one web address), and a reload starts over.
   2. The made-up data in seed.js was made on DEMO_DAY; every date in it is moved so that day becomes today. */
(() => {
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const base = new Date(window.DEMO_DAY + 'T12:00'), now = new Date(); now.setHours(12, 0, 0, 0);
  const off = Math.round((now - base) / 864e5);
  const shiftDate = (s) => { const d = new Date(s.slice(0, 10) + 'T12:00'); d.setDate(d.getDate() + off); return iso(d) + s.slice(10); };
  const RX = /^\d{4}-\d{2}-\d{2}/;
  const shift = (v) => {
    if (typeof v === 'string') return RX.test(v) ? shiftDate(v) : v;
    if (Array.isArray(v)) return v.map(shift);
    if (v && typeof v === 'object') { const o = {}; for (const [k, x] of Object.entries(v)) o[RX.test(k) ? shiftDate(k) : k] = shift(x); return o; }
    return v;
  };
  const seed = window.DEMO_SEED ? shift(window.DEMO_SEED) : {};
  const mem = new Map([['aipt.v1', JSON.stringify(seed)], ['aipt.noinstall', '1'], ['aipt.units', 'imp']]); // the demo always shows pounds and feet/inches
  const store = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => { mem.set(String(k), String(v)); },
    removeItem: (k) => { mem.delete(k); },
    clear: () => mem.clear(),
    key: (i) => [...mem.keys()][i] ?? null,
    get length() { return mem.size; },
  };
  try { Object.defineProperty(window, 'localStorage', { configurable: true, get: () => store }); } catch { /* very old browser */ }
  if (window.localStorage !== store) { // could not swap it: do not run the app on the real storage
    document.documentElement.innerHTML = '<p style="font:16px system-ui;padding:24px">This browser can\'t run the demo.</p>';
    throw new Error('demo storage');
  }
  sessionStorage.setItem('aipt.noinstall', '1'); // no «install the app» bar in the demo
})();
