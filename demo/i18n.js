/* 0.2.110: the app in other languages (English, French, Spanish, German).
   The app is written in Norwegian. This layer translates what it shows, as it shows it: every text and tooltip that
   appears on screen is looked up in the language's word list (i18n-en.js …) before the screen is drawn, so nothing
   Norwegian flashes by. Dates and numbers follow the language too. Norwegian phones see the app exactly as before.

   Which language: ?lang=xx-YY in the address (the GitHub Interface test phones use it; remembered), else the phone's
   own language. Languages we have no list for yet fall back to English. */
(function () {
  const HAVE = ['en', 'fr', 'es', 'de', 'pt', 'it'];
  const NORSK = ['nb', 'no', 'nn'];
  let want = '';
  try {
    const q = new URLSearchParams(location.search).get('lang');
    if (q) localStorage.setItem('aipt.lang', q);
    want = q || localStorage.getItem('aipt.lang') || '';
  } catch (e) { /* no storage */ }
  // time zone -> country, from the IANA list zone.tab (+ a few old names phones still report); 0.2.112
  const TZ = 'AD:Europe/Andorra|AE:Asia/Dubai|AF:Asia/Kabul|AG:America/Antigua|AI:America/Anguilla|AL:Europe/Tirane|AM:Asia/Yerevan|AO:Africa/Luanda|AQ:Antarctica/Casey Antarctica/Davis Antarctica/DumontDUrville Antarctica/Mawson Antarctica/McMurdo Antarctica/Palmer Antarctica/Rothera Antarctica/Syowa Antarctica/Troll Antarctica/Vostok|AR:America/Argentina/Buenos_Aires America/Argentina/Catamarca America/Argentina/Cordoba America/Argentina/Jujuy America/Argentina/La_Rioja America/Argentina/Mendoza America/Argentina/Rio_Gallegos America/Argentina/Salta America/Argentina/San_Juan America/Argentina/San_Luis America/Argentina/Tucuman America/Argentina/Ushuaia America/Buenos_Aires|AS:Pacific/Pago_Pago Pacific/Samoa|AT:Europe/Vienna|AU:Antarctica/Macquarie Australia/ACT Australia/Adelaide Australia/Brisbane Australia/Broken_Hill Australia/Canberra Australia/Darwin Australia/Eucla Australia/Hobart Australia/Lindeman Australia/Lord_Howe Australia/Melbourne Australia/NSW Australia/Perth Australia/Sydney|AW:America/Aruba|AX:Europe/Mariehamn|AZ:Asia/Baku|BA:Europe/Sarajevo|BB:America/Barbados|BD:Asia/Dacca Asia/Dhaka|BE:Europe/Brussels|BF:Africa/Ouagadougou|BG:Europe/Sofia|BH:Asia/Bahrain|BI:Africa/Bujumbura|BJ:Africa/Porto-Novo|BL:America/St_Barthelemy|BM:Atlantic/Bermuda|BN:Asia/Brunei|BO:America/La_Paz|BQ:America/Kralendijk|BR:America/Araguaina America/Bahia America/Belem America/Boa_Vista America/Campo_Grande America/Cuiaba America/Eirunepe America/Fortaleza America/Maceio America/Manaus America/Noronha America/Porto_Velho America/Recife America/Rio_Branco America/Santarem America/Sao_Paulo Brazil/East|BS:America/Nassau|BT:Asia/Thimbu Asia/Thimphu|BW:Africa/Gaborone|BY:Europe/Minsk|BZ:America/Belize|CA:America/Atikokan America/Blanc-Sablon America/Cambridge_Bay America/Creston America/Dawson America/Dawson_Creek America/Edmonton America/Fort_Nelson America/Glace_Bay America/Goose_Bay America/Halifax America/Inuvik America/Iqaluit America/Moncton America/Rankin_Inlet America/Regina America/Resolute America/St_Johns America/Swift_Current America/Toronto America/Vancouver America/Whitehorse America/Winnipeg Canada/Atlantic Canada/Central Canada/Eastern Canada/Mountain Canada/Pacific|CC:Indian/Cocos|CD:Africa/Kinshasa Africa/Lubumbashi|CF:Africa/Bangui|CG:Africa/Brazzaville|CH:Europe/Zurich|CI:Africa/Abidjan|CK:Pacific/Rarotonga|CL:America/Coyhaique America/Punta_Arenas America/Santiago Pacific/Easter|CM:Africa/Douala|CN:Asia/Chongqing Asia/Harbin Asia/Shanghai Asia/Urumqi PRC|CO:America/Bogota|CR:America/Costa_Rica|CU:America/Havana Cuba|CV:Atlantic/Cape_Verde|CW:America/Curacao|CX:Indian/Christmas|CY:Asia/Famagusta Asia/Nicosia Europe/Nicosia|CZ:Europe/Prague|DE:Europe/Berlin Europe/Busingen|DJ:Africa/Djibouti|DK:Europe/Copenhagen|DM:America/Dominica|DO:America/Santo_Domingo|DZ:Africa/Algiers|EC:America/Guayaquil Pacific/Galapagos|EE:Europe/Tallinn|EG:Africa/Cairo Egypt|EH:Africa/El_Aaiun|ER:Africa/Asmara Africa/Asmera|ES:Africa/Ceuta Atlantic/Canary Europe/Madrid|ET:Africa/Addis_Ababa|FI:Europe/Helsinki|FJ:Pacific/Fiji|FK:Atlantic/Stanley|FM:Pacific/Chuuk Pacific/Kosrae Pacific/Pohnpei|FO:Atlantic/Faroe|FR:Europe/Paris|GA:Africa/Libreville|GB:Europe/Belfast Europe/London GB|GD:America/Grenada|GE:Asia/Tbilisi|GF:America/Cayenne|GG:Europe/Guernsey|GH:Africa/Accra|GI:Europe/Gibraltar|GL:America/Danmarkshavn America/Godthab America/Nuuk America/Scoresbysund America/Thule|GM:Africa/Banjul|GN:Africa/Conakry|GP:America/Guadeloupe|GQ:Africa/Malabo|GR:Europe/Athens|GS:Atlantic/South_Georgia|GT:America/Guatemala|GU:Pacific/Guam|GW:Africa/Bissau|GY:America/Guyana|HK:Asia/Hong_Kong Hongkong|HN:America/Tegucigalpa|HR:Europe/Zagreb|HT:America/Port-au-Prince|HU:Europe/Budapest|ID:Asia/Jakarta Asia/Jayapura Asia/Makassar Asia/Pontianak Asia/Ujung_Pandang|IE:Eire Europe/Dublin|IL:Asia/Jerusalem Asia/Tel_Aviv Israel|IM:Europe/Isle_of_Man|IN:Asia/Calcutta Asia/Kolkata|IO:Indian/Chagos|IQ:Asia/Baghdad|IR:Asia/Tehran Iran|IS:Atlantic/Reykjavik Iceland|IT:Europe/Rome|JE:Europe/Jersey|JM:America/Jamaica Jamaica|JO:Asia/Amman|JP:Asia/Tokyo Japan|KE:Africa/Nairobi|KG:Asia/Bishkek|KH:Asia/Phnom_Penh|KI:Pacific/Kanton Pacific/Kiritimati Pacific/Tarawa|KM:Indian/Comoro|KN:America/St_Kitts|KP:Asia/Pyongyang|KR:Asia/Seoul ROK|KW:Asia/Kuwait|KY:America/Cayman|KZ:Asia/Almaty Asia/Aqtau Asia/Aqtobe Asia/Atyrau Asia/Oral Asia/Qostanay Asia/Qyzylorda|LA:Asia/Vientiane|LB:Asia/Beirut|LC:America/St_Lucia|LI:Europe/Vaduz|LK:Asia/Colombo|LR:Africa/Monrovia|LS:Africa/Maseru|LT:Europe/Vilnius|LU:Europe/Luxembourg|LV:Europe/Riga|LY:Africa/Tripoli Libya|MA:Africa/Casablanca|MC:Europe/Monaco|MD:Europe/Chisinau|ME:Europe/Podgorica|MF:America/Marigot|MG:Indian/Antananarivo|MH:Pacific/Kwajalein Pacific/Majuro|MK:Europe/Skopje|ML:Africa/Bamako|MM:Asia/Rangoon Asia/Yangon|MN:Asia/Hovd Asia/Ulaanbaatar Asia/Ulan_Bator|MO:Asia/Macao Asia/Macau|MP:Pacific/Saipan|MQ:America/Martinique|MR:Africa/Nouakchott|MS:America/Montserrat|MT:Europe/Malta|MU:Indian/Mauritius|MV:Indian/Maldives|MW:Africa/Blantyre|MX:America/Bahia_Banderas America/Cancun America/Chihuahua America/Ciudad_Juarez America/Hermosillo America/Matamoros America/Mazatlan America/Merida America/Mexico_City America/Monterrey America/Ojinaga America/Tijuana Mexico/General|MY:Asia/Kuala_Lumpur Asia/Kuching|MZ:Africa/Maputo|NA:Africa/Windhoek|NC:Pacific/Noumea|NE:Africa/Niamey|NF:Pacific/Norfolk|NG:Africa/Lagos|NI:America/Managua|NL:Europe/Amsterdam|NO:Europe/Oslo|NP:Asia/Kathmandu Asia/Katmandu|NR:Pacific/Nauru|NU:Pacific/Niue|NZ:NZ Pacific/Auckland Pacific/Chatham|OM:Asia/Muscat|PA:America/Panama|PE:America/Lima|PF:Pacific/Gambier Pacific/Marquesas Pacific/Tahiti|PG:Pacific/Bougainville Pacific/Port_Moresby|PH:Asia/Manila|PK:Asia/Karachi|PL:Europe/Warsaw Poland|PM:America/Miquelon|PN:Pacific/Pitcairn|PR:America/Puerto_Rico|PS:Asia/Gaza Asia/Hebron|PT:Atlantic/Azores Atlantic/Madeira Europe/Lisbon Portugal|PW:Pacific/Palau|PY:America/Asuncion|QA:Asia/Qatar|RE:Indian/Reunion|RO:Europe/Bucharest|RS:Europe/Belgrade|RU:Asia/Anadyr Asia/Barnaul Asia/Chita Asia/Irkutsk Asia/Kamchatka Asia/Khandyga Asia/Krasnoyarsk Asia/Magadan Asia/Novokuznetsk Asia/Novosibirsk Asia/Omsk Asia/Sakhalin Asia/Srednekolymsk Asia/Tomsk Asia/Ust-Nera Asia/Vladivostok Asia/Yakutsk Asia/Yekaterinburg Europe/Astrakhan Europe/Kaliningrad Europe/Kirov Europe/Moscow Europe/Samara Europe/Saratov Europe/Ulyanovsk Europe/Volgograd|RW:Africa/Kigali|SA:Asia/Riyadh|SB:Pacific/Guadalcanal|SC:Indian/Mahe|SD:Africa/Khartoum|SE:Europe/Stockholm|SG:Asia/Singapore Singapore|SH:Atlantic/St_Helena|SI:Europe/Ljubljana|SJ:Arctic/Longyearbyen Atlantic/Jan_Mayen|SK:Europe/Bratislava|SL:Africa/Freetown|SM:Europe/San_Marino|SN:Africa/Dakar|SO:Africa/Mogadishu|SR:America/Paramaribo|SS:Africa/Juba|ST:Africa/Sao_Tome|SV:America/El_Salvador|SX:America/Lower_Princes|SY:Asia/Damascus|SZ:Africa/Mbabane|TC:America/Grand_Turk|TD:Africa/Ndjamena|TF:Indian/Kerguelen|TG:Africa/Lome|TH:Asia/Bangkok|TJ:Asia/Dushanbe|TK:Pacific/Fakaofo|TL:Asia/Dili|TM:Asia/Ashgabat|TN:Africa/Tunis|TO:Pacific/Tongatapu|TR:Asia/Istanbul Europe/Istanbul Turkey|TT:America/Port_of_Spain|TV:Pacific/Funafuti|TW:Asia/Taipei|TZ:Africa/Dar_es_Salaam|UA:Europe/Kiev Europe/Kyiv Europe/Simferopol|UG:Africa/Kampala|UM:Pacific/Midway Pacific/Wake|US:America/Adak America/Anchorage America/Boise America/Chicago America/Denver America/Detroit America/Indiana/Indianapolis America/Indiana/Knox America/Indiana/Marengo America/Indiana/Petersburg America/Indiana/Tell_City America/Indiana/Vevay America/Indiana/Vincennes America/Indiana/Winamac America/Indianapolis America/Juneau America/Kentucky/Louisville America/Kentucky/Monticello America/Los_Angeles America/Louisville America/Menominee America/Metlakatla America/New_York America/Nome America/North_Dakota/Beulah America/North_Dakota/Center America/North_Dakota/New_Salem America/Phoenix America/Sitka America/Yakutat Navajo Pacific/Honolulu US/Alaska US/Central US/Eastern US/Hawaii US/Mountain US/Pacific|UY:America/Montevideo|UZ:Asia/Samarkand Asia/Tashkent|VA:Europe/Vatican|VC:America/St_Vincent|VE:America/Caracas|VG:America/Tortola|VI:America/St_Thomas|VN:Asia/Ho_Chi_Minh Asia/Saigon|VU:Pacific/Efate|WF:Pacific/Wallis|WS:Pacific/Apia|YE:Asia/Aden|YT:Indian/Mayotte|ZA:Africa/Johannesburg|ZM:Africa/Lusaka|ZW:Africa/Harare';
  const phone = (navigator.languages && navigator.languages[0]) || navigator.language || 'nb-NO';
  const locale = want || phone;
  const base = locale.toLowerCase().split(/[-_]/)[0];
  const lang = NORSK.includes(base) ? 'nb' : HAVE.includes(base) ? base : 'en';
  const loc = lang === 'nb' ? 'nb-NO' : (base === lang ? locale : lang);  // date/number style: the phone's own region
  // the phone's country (food pack, emergency number, food sources). 0.2.112: from the phone's time zone first
  // («Europe/Oslo» = Norway, no location permission needed): an English phone in Norway reports «en-US» or «en-GB», which
  // gave the US/UK food. Then the country in the language setting; a Norwegian phone without either counts as Norway.
  // A test language with a country (?lang=de-DE) wins, so every country can be checked from one PC.
  const ccOf = (l) => (String(l || '').split(/[-_]/)[1] || '').toUpperCase();
  let zone = ''; try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { /* old browser */ }
  let tzCC = '';
  if (zone) for (const part of TZ.split('|')) { const [cc, zs] = part.split(':'); if (zs.split(' ').includes(zone)) { tzCC = cc; break; } }
  const region = (ccOf(want) || tzCC || ccOf(phone) || (lang === 'nb' ? 'NO' : '')).toUpperCase();
  const I18N = window.I18N = { lang, base, region, zone, locale: loc, t: (s) => s, on: false, miss: new Set(), part: new Set() };
  window.tr = (s) => I18N.t(s);
  // 0.2.117: pounds and feet/inches where people weigh themselves that way (US, UK, Liberia, Myanmar). The app keeps
  // kg and cm inside; only what is shown and typed changes. A Norwegian phone always has kg.
  // 0.2.117: the switch «Pund og fot» in Settings overrides the country (saved on the phone as aipt.units)
  let pick = ''; try { pick = localStorage.getItem('aipt.units') || ''; } catch (e) { /* no storage */ }
  const IMP = pick ? pick === 'imp' : lang !== 'nb' && ['US', 'GB', 'LR', 'MM'].includes(region);
  I18N.imperial = IMP;
  I18N.setUnits = (imp) => { try { localStorage.setItem('aipt.units', imp ? 'imp' : 'met'); } catch (e) { /* no storage */ } location.reload(); };
  if (lang === 'nb' && !IMP) return;  // Norwegian with kg: the app exactly as it is, nothing translated
  document.documentElement.lang = lang;

  // dates and numbers: the app asks for Norwegian style ('nb-NO'); give it the chosen language's style instead
  const swap = (l) => (l === 'nb-NO' || l === 'nb' || l === 'no' || l === 'no-NO' ? loc : l);
  for (const [proto, names] of [[Date.prototype, ['toLocaleDateString', 'toLocaleTimeString', 'toLocaleString']], [Number.prototype, ['toLocaleString']]]) {
    for (const n of names) {
      const orig = proto[n];
      proto[n] = function (l, o) { return orig.call(this, swap(l), o); };
    }
  }

  // the word list for this language (a plain script, read before the app starts)
  const me = document.currentScript, v = me && me.src.includes('?') ? me.src.slice(me.src.indexOf('?')) : '';
  if (lang !== 'nb') document.write('<script src="i18n-' + lang + '.js' + v + '"><\/script>');  // Norwegian with lb: no word list, only the units

  let exact = null, pats = [], phrase = null, phraseMap = null, phraseOld = false;
  const cache = new Map();
  function setup() {
    const D = window.I18N_DICT || {};
    exact = new Map();
    const ph = [], glue = new Set(window.I18N_GLUE || []);  // short words (av, og, uke …) that join pieces on screen
    for (const [no, out] of Object.entries(D)) {
      if (!out) continue;
      exact.set(no, out);
      if (/\{\d+\}/.test(no)) {
        const rx = new RegExp('^' + no.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\\?\{(\d+)\\?\}/g, '(.*?)') + '$');  // .*: a piece may be empty (no end date …)
        const order = [...no.matchAll(/\{(\d+)\}/g)].map((m) => +m[1]);
        pats.push([rx, out, order, no.replace(/\{\d+\}/g, '').length]);
      } else if ((no.length >= 4 || glue.has(no)) && /[A-Za-zÆØÅæøå]/.test(no)) ph.push(no);
    }
    pats.sort((a, b) => b[3] - a[3]);  // the most specific pattern first
    ph.sort((a, b) => b.length - a.length);
    phraseMap = exact;
    const alt = ph.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
    // iPhones before iOS 16.4 have no lookbehind: there the word in front is matched and put back (0.2.111)
    if (ph.length) try { phrase = new RegExp('(?<![\\p{L}\\p{N}])(' + alt + ')(?![\\p{L}\\p{N}])', 'gu'); }
    catch (e) { phrase = new RegExp('(^|[^\\p{L}\\p{N}])(' + alt + ')(?![\\p{L}\\p{N}])', 'gu'); phraseOld = true; }
    I18N.on = true;
  }
  // the emergency number of the phone's country (the Norwegian text says 113)
  const SOS = { NO: '113', US: '911', CA: '911', MX: '911', AR: '911', CO: '123', GB: '999', IE: '112', AU: '000', NZ: '111', ZA: '112', IN: '112', JP: '119', CN: '120', KR: '119', BR: '192', CL: '131', PE: '106' }[region] || '112';
  function core(s) {
    const hit = exact.get(s);
    if (hit) return hit;
    for (const [rx, out, order] of pats) {
      const m = s.match(rx);
      // 0.2.117: a piece with spaces around it (« (17 fullførte økter)») is looked up without them
      if (m) return out.replace(/\{(\d+)\}/g, (_, i) => { const g = m[order.indexOf(+i) + 1]; return g === undefined ? '' : g.replace(/^(\s*)([\s\S]*?)(\s*)$/, (x, a, b, c) => a + (b ? core(b) : '') + c); });
    }
    // several pieces joined with « · » (Torsdag · uke 1 av 9 · 0 av 1 økter): each piece on its own
    if (s.includes(' · ')) return s.split(' · ').map(core).join(' · ');
    // A HEADING IN CAPITALS: look it up as normal text
    if (s.length > 2 && s === s.toUpperCase() && s !== s.toLowerCase()) {
      const low = s.charAt(0) + s.slice(1).toLowerCase(), hit2 = exact.get(low) || exact.get(s.toLowerCase());
      if (hit2) return hit2.toUpperCase();
    }
    const r = !phrase ? s : phraseOld ? s.replace(phrase, (all, pre, w) => pre + (phraseMap.get(w) || w)) : s.replace(phrase, (w) => phraseMap.get(w) || w);
    if (r !== s && I18N.part.size < 2000) I18N.part.add(s + '  =>  ' + r);  // for testing: put together from single words
    return r;
  }
  // one text: keep its outer spaces, translate the rest
  function t(s) {
    if (!exact) setup();
    if (typeof s !== 'string' || !/[A-Za-zÆØÅæøå]/.test(s)) return s;
    let r = cache.get(s);
    if (r === undefined) {
      const m = s.match(/^(\s*)([\s\S]*?)(\s*)$/);
      // the emergency number only where the Norwegian text says «ring 113» (not in «113 kg» or a pulse of 113)
      const sos = /ring 113(?!\d)/.test(m[2]);
      r = m[1] + (sos ? core(m[2].replace(/\s+/g, ' ')).replace(/(\D)113(?!\d)/g, '$1' + SOS) : core(m[2].replace(/\s+/g, ' '))) + m[3];
      if (r.replace(/\s+/g, ' ') === s.replace(/\s+/g, ' ')) { r = s; if (I18N.miss.size < 2000) I18N.miss.add(s.trim()); }  // for testing: texts with no translation
      if (cache.size > 5000) cache.clear();
      cache.set(s, r);
    }
    return r;
  }
  I18N.t = t;

  // ---------- pounds and feet/inches (0.2.117) ----------
  const LB = 2.20462262, DEC = (1.5).toLocaleString(loc).charAt(1);  // the language's decimal mark
  const num = (s) => parseFloat(String(s).replace(/[\s  ]/g, '').split(DEC === ',' ? '.' : ',').join('').replace(',', '.'));
  const fmt = (x) => x.toLocaleString(loc, { maximumFractionDigits: 1 });
  I18N.lb = (kg) => fmt(Math.round(kg * LB * 10) / 10);
  const ftin = (cm) => { const i = Math.round(cm / 2.54); return `${Math.floor(i / 12)}′${i % 12}″`; };
  const N = '(\\d[\\d.,\\u00a0\\u202f]*)';
  // what is shown: weights in lb, heights in ft/in. Food amounts (shopping list, ingredients) and protein per kg stay metric.
  function units(s, el) {
    if (!IMP || !s || !/kg|cm|Kg/.test(s) || (el && el.closest('.ing,.amt')) || /protein|g\/kg/i.test(s)) return s;
    return s
      .replace(new RegExp(N + '(\\s?[–-]\\s?)' + N + '\\s?kg\\b', 'g'), (_, a, d, b) => `${fmt(Math.round(num(a) * LB * 10) / 10)}${d}${fmt(Math.round(num(b) * LB * 10) / 10)} lb`)
      .replace(new RegExp(N + '\\s?kg\\b', 'g'), (all, a) => { const x = num(a); return isNaN(x) ? all : `${fmt(Math.round(x * LB * 10) / 10)} lb`; })
      .replace(new RegExp(N + '\\s?cm\\b', 'g'), (all, a) => { const x = num(a); return isNaN(x) ? all : ftin(x); })
      .replace(/\bKg\b/g, 'Lb').replace(/\bkg\b/g, 'lb')
      .replace(/\(cm\)/g, lang === 'nb' ? '(fot, tommer)' : '(ft, in)').replace(/\bin cm\b/g, 'in feet and inches').replace(/\bcm\b/g, lang === 'nb' ? 'fot og tommer' : 'ft/in');
  }
  // what is typed: the field shows lb (or ft + in), the app reads and writes kg (or cm) as before
  const RAW = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  function lbField(el, whole) {  // whole: the goal (lb to lose) in whole pounds
    if (el._unit) return; el._unit = 1;
    const kg0 = RAW.get.call(el), r = whole ? 1 : 10;
    Object.defineProperty(el, 'value', { configurable: true,
      get() { const v = RAW.get.call(el), x = parseFloat(v); return v === '' || isNaN(x) ? v : String(Math.round(x / LB * 100) / 100); },
      set(k) { const x = parseFloat(k); RAW.set.call(el, k === '' || k == null || isNaN(x) ? (k ?? '') : String(Math.round(x * LB * r) / r)); } });
    for (const a of ['min', 'max']) if (el.hasAttribute(a)) el.setAttribute(a, String(Math.round(+el.getAttribute(a) * LB)));
    el.removeAttribute('step'); el.step = 'any';
    if (/^\d+$/.test(el.getAttribute('placeholder') || '')) el.setAttribute('placeholder', String(Math.round(+el.getAttribute('placeholder') * LB)));
    if (kg0 !== '') el.value = kg0;
  }
  function ftinField(el) {
    if (el._unit) return; el._unit = 1;
    const cm0 = RAW.get.call(el), inch = document.createElement('input'), box = document.createElement('span');
    inch.type = 'number'; inch.min = '0'; inch.max = '11'; inch.placeholder = 'in'; inch.setAttribute('aria-label', 'inches'); inch.className = el.className;
    box.className = 'ftin'; box.style.cssText = 'display:flex;gap:8px;width:100%';
    el.replaceWith(box); box.append(el, inch);
    el.min = '3'; el.max = '7'; el.placeholder = 'ft'; el.style.flex = inch.style.flex = '1'; el.style.minWidth = inch.style.minWidth = '0';
    Object.defineProperty(el, 'value', { configurable: true,
      get() { const f = RAW.get.call(el), i = RAW.get.call(inch); if (f === '' && i === '') return ''; return String(Math.round(((+f || 0) * 12 + (+i || 0)) * 2.54)); },
      set(c) { const x = parseFloat(c); if (c === '' || c == null || isNaN(x)) { RAW.set.call(el, ''); RAW.set.call(inch, ''); return; }
        const i = Math.round(x / 2.54); RAW.set.call(el, String(Math.floor(i / 12))); RAW.set.call(inch, String(i % 12)); } });
    for (const ev of ['input', 'change']) inch.addEventListener(ev, (e) => { e.stopPropagation(); el.dispatchEvent(new Event(ev, { bubbles: true })); });
    if (cm0 !== '') el.value = cm0;
  }
  const WEIGHT_IN = ['weight', 'set-weight', 'b-kg'], HEIGHT_IN = ['height', 'set-height'];
  function unitInput(el) {
    if (!IMP || el.tagName !== 'INPUT') return;
    if (WEIGHT_IN.includes(el.id)) lbField(el);
    else if (el.id === 'g-amt' && +el.getAttribute('max') === 60) lbField(el, true);  // g-amt max 60 = kg to lose (max 100 = km)
    else if (HEIGHT_IN.includes(el.id)) ftinField(el);
  }

  // translate what is on screen, and everything that appears later
  const ATTRS = ['title', 'placeholder', 'aria-label', 'alt'];
  const done = new WeakMap();  // node -> the text we put there (so our own change is not translated again)
  const skip = (el) => !el || el.closest('script,style,textarea,[contenteditable],[data-noi18n]');
  function textNode(n) {
    const v = n.nodeValue;
    if (done.get(n) === v || skip(n.parentElement)) return;
    const o = units(t(v), n.parentElement);
    done.set(n, o);
    if (o !== v) n.nodeValue = o;
  }
  function attrs(el) {
    if (skip(el)) return;
    unitInput(el);
    for (const a of ATTRS) {
      const v = el.getAttribute(a);
      if (!v) continue;
      const key = 'i18n:' + a;
      if (el[key] === v) continue;
      const o = units(t(v), el);
      el[key] = o;
      if (o !== v) el.setAttribute(a, o);
    }
    if (el.tagName === 'INPUT' && /^(button|submit)$/i.test(el.type) && el.value) {
      const o = t(el.value); if (o !== el.value) el.value = o;
    }
  }
  function walk(root) {
    if (root.nodeType === 3) return textNode(root);
    if (root.nodeType !== 1 && root.nodeType !== 11) return;
    if (root.nodeType === 1) { if (skip(root)) return; attrs(root); }
    const it = document.createTreeWalker(root, 5);  // elements + text
    for (let n = it.nextNode(); n; n = it.nextNode()) (n.nodeType === 3 ? textNode(n) : attrs(n));
  }
  const mo = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') textNode(m.target);
      else if (m.type === 'attributes') attrs(m.target);
      else m.addedNodes.forEach(walk);
    }
  });
  function start() {
    walk(document.documentElement);
    mo.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    document.title = t(document.title);
    // the app's name in the top bar: «En dag om gangen» with the second part in green
    const NAME = { en: ['One Day', 'at a Time'], fr: ['Un jour', 'à la fois'], es: ['Un día', 'a la vez'], de: ['Ein Tag', 'nach dem anderen'], pt: ['Um dia', 'de cada vez'], it: ['Un giorno', 'alla volta'] }[lang];
    const brand = document.querySelector('.brand span[aria-label]');
    if (brand && NAME) {
      brand.setAttribute('aria-label', NAME.join(' '));
      brand.innerHTML = NAME[0] + ' <b class="brand-g">' + NAME[1] + '</b>';
    }
    const st = document.createElement('style');  // the one text that sits in the style sheet
    st.textContent = '.gnote::before{content:' + JSON.stringify(t('Forslag ut fra dine data')) + '}';
    document.head.appendChild(st);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  // texts shown outside the page (pop-up questions) go through the list too
  for (const n of ['alert', 'confirm', 'prompt']) {
    const orig = window[n];
    window[n] = function (msg, ...rest) { return orig.call(window, t(String(msg ?? '')), ...rest); };
  }
})();
