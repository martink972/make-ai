"""The planning engine (rule-based, no AI). Builds the training plan (12-week cycle), the food plan and the shopping
list from the library (library.py) and the user's profile, goal, health answers and food choices.
Every rule and its source is in library.RULES (shown in the DevCard)."""
import json
import math
import re
from datetime import date, timedelta

import library as L

DAYS = ["Man", "Tir", "Ons", "Tor", "Fre", "Lør", "Søn"]


def _num_or(x, default):
    """A finite number from a payload value («80,5» too), else the default (0.2.111)."""
    if isinstance(x, bool):
        return default
    try:
        v = float(x.replace(",", ".")) if isinstance(x, str) else float(x)
    except (TypeError, ValueError):
        return default
    return v if math.isfinite(v) else default
LANG = 11  # 11 (0.2.79): effort said as «Stopp når du føler du klarer N til». 10 (0.2.68): four week menus in turn. 9 (0.2.54): meals keep their grams for the weekly shopping list. Bump to rebuild saved plans (app.js checks the same number)


def ex(name, sets, reps, rest, intensity, how, eid=None):
    e = {"name": name, "sets": sets, "reps": reps, "rest": rest, "intensity": intensity, "how": how}
    if eid:
        e["id"] = eid
    return e


# ================================================================ health and level
FLAG_OF = {"kne": "K", "rygg": "R", "skulder": "S", "gravid": "G", "blodtrykk": "BT"}
PLAGER = ["kne", "rygg", "skulder", "blodtrykk", "diabetes", "gravid", "astma"]


def health_of(payload):
    """Health answers from settings -> (flags for exercises, mode, notice line, plager)."""
    h = payload.get("health") if isinstance(payload.get("health"), dict) else {}
    sc = h.get("screen") if isinstance(h.get("screen"), dict) else {}
    pl = h.get("plager")
    plager = [p for p in (pl if isinstance(pl, (list, tuple)) else []) if isinstance(p, str) and p in PLAGER]  # 0.2.111
    flags = {FLAG_OF[p] for p in plager if p in FLAG_OF}
    active = sc.get("aktiv") is True
    known = bool(sc.get("hjerte") or sc.get("sykdom") or "blodtrykk" in plager or "diabetes" in plager)
    if sc.get("bryst") or sc.get("svimmel") or sc.get("pust"):
        mode = "stop"          # symptoms: doctor first, only light walking and movement (ACSM 2015, PAR-Q+)
    elif known and not active:
        mode = "doctor"        # known disease and not active: doctor first, light to moderate
    elif known:
        mode = "nohard"        # active with known disease: moderate is fine, no hard sessions without the doctor's OK
    else:
        mode = "ok"
    notice = ""
    if mode != "ok":
        notice = "Snakk med lege før du øker treningen."
    elif "gravid" in plager:
        notice = "Snakk med jordmor eller lege før du øker treningen."
    return flags, mode, notice, plager, active


def regular_training(activities, today=None):
    """Watch data shows planned training at least 3 times a week in at least 10 of the last 12 weeks."""
    today = today or date.today()
    weeks = [0] * 12
    for a in activities if isinstance(activities, list) else []:  # 0.2.111: odd payloads are skipped, not a crash
        if not isinstance(a, dict):
            continue
        try:
            d = date.fromisoformat(str(a.get("date", ""))[:10])
        except ValueError:
            continue
        if _num_or(a.get("durationMin"), 30) < 20:
            continue
        w = (today - d).days // 7
        if 0 <= w < 12:
            weeks[w] += 1
    return sum(1 for n in weeks if n >= 3) >= 10


def level_of(payload, mode, active):
    if mode != "ok":
        return "nyb"
    if active or regular_training(payload.get("activities")):
        return "mid"
    return "nyb"


# ================================================================ training
def _dose(eid, level):
    e = L.EXERCISES[eid]
    d = (e[4] if level == "mid" else e[3]) or e[3] or e[4]
    m = re.match(r"\s*([\d–-]+)\s*×\s*(.+)", d)
    return (m.group(1), m.group(2)) if m else ("1", d)


def _fits(eid, level, place):
    e = L.EXERCISES[eid]
    if place == "none" and e[2] == "G":
        return False
    return bool(e[4] if level == "mid" else e[3])


def _resolve(eid, flags):
    """Swap an exercise until none of the user's health flags says "bytt"; collect the "endre" notes."""
    for _ in range(6):
        sw = next((v[1] for f, v in L.EXERCISES[eid][6].items() if f in flags and v[0] == "bytt"), None)
        if sw is None:
            break
        eid = sw
    notes = [v[1] for f, v in L.EXERCISES[eid][6].items() if f in flags and v[0] == "endre"]
    return eid, notes


def flagged(eid, flags):
    """True if the exercise should have been swapped for these health flags (used by the tests)."""
    return any(f in flags and v[0] == "bytt" for f, v in L.EXERCISES[eid][6].items())


SETS = {"nyb": {"intro": 2, "build1": 2, "deload": 1, "build2": 3, "build3": 3, "test": 3},
        "mid": {"intro": 3, "build1": 3, "deload": 2, "build2": 3, "build3": 3, "test": 3}}
# how hard each set is, said as a plain instruction (0.2.79: «Lett – du kunne tatt 4 til» read like a verdict afterwards)
EFFORT = {"intro": "Stopp når du føler du klarer 4 til", "build1": "Stopp når du føler du klarer 3 til",
          "build2": "Stopp når du føler du klarer 2–3 til", "build3": "Stopp når du føler du klarer 2–3 til",
          "test": "Stopp når du føler du klarer 2 til", "deload": "Samme vekt som før, men færre sett"}
GOALS = {"SF-A": "Hele kroppen sterkere: bein, bryst, rygg og mage.", "SF-B": "Hele kroppen sterkere, med andre øvelser enn sist.",
         "SF-C": "Tyngre løft for hele kroppen.", "SU": "Sterkere bein og sete.", "SO": "Sterkere bryst, rygg og skuldre.",
         "SIRKEL": "Styrke og puls i samme økt – bra for forbrenningen.", "BS": "Bedre balanse og sterkere bein – færre fall.",
         "ML": "Myke ledd og bedre balanse."}
COND_TIPS = {"kne": "Litt vondt er greit hvis det gir seg etterpå. Blir det verre, ta det roligere.",
             "rygg": "Hold deg i bevegelse. Stopp øvelser som gjør vondt verre.",
             "skulder": "Unngå tunge vekter over hodet og øvelser som gjør vondt.",
             "blodtrykk": "Pust ut når du løfter – ikke hold pusten.",
             "diabetes": "Ha med noe søtt på økta, og sjekk føttene etterpå.",
             "gravid": "Tren bekkenbunnen hver dag. Ikke ligg på ryggen etter 4. måned.",
             "astma": "Varm godt opp, og dekk munn og nese i kald luft."}


def _warmup(place, flags):
    jump = "Marsj på stedet 1 min" if flags & {"K", "G"} else "Jogg på stedet med høye knær og hælene mot setet 2 × 30 sek"
    return ["5 min rask gange eller sykkel" if place != "none" else "3 min marsj eller rask gange i trappa",
            "Én rolig runde: langt steg med armene opp, rund og svai rygg på alle fire, armsirkler", jump, "1 lett sett av første øvelse"]


def strength_session(code, ctx, phase):
    title, slots = L.LAYOUTS[code]
    lvl, place, flags = ctx["level"], ctx["place"], ctx["flags"]
    bt, circuit, light = "BT" in flags, code == "SIRKEL", code in ("BS", "ML")
    used, main = set(), []
    for cands in slots:
        pick = next((c for c in cands if _fits(c, lvl, place) and c not in used), None)
        if pick is None:
            pick = next((c for c in cands if _fits(c, "nyb", place) and c not in used), None)
        if pick is None:
            continue
        eid, notes = _resolve(pick, flags)
        if eid in used:
            continue
        used.add(eid)
        sets, reps = _dose(eid, lvl)
        if light:
            sets = "1" if code == "ML" else "2"
        elif circuit:
            sets = str({"nyb": 2, "mid": 3}[lvl] + (1 if phase in ("build2", "build3", "test") else -1 if phase == "deload" else 0))
            reps = "40 sek"
        else:
            sets = str(SETS[lvl][phase])
            if lvl == "mid" and ctx["goal"] == "strength" and eid in L.BIG_LIFTS and phase in ("build2", "build3", "test") and not bt:
                reps = "4–6"
        if bt and not light:
            sets = str(min(int(sets), 2))
            if re.fullmatch(r"\d+–\d+", reps) and int(reps.split("–")[0]) < 10:
                reps = "10–15"
        rest = "20 sek" if circuit else "2–3 min" if eid in L.BIG_LIFTS else "60–90 sek" if not light else "–"
        eff = "Rolig og kontrollert" if light else ("Stopp når du føler du klarer 4 til, og ikke hold pusten" if bt else EFFORT[phase])
        how = L.EXERCISES[eid][5] + "".join(" " + n for n in notes)
        main.append(ex(L.EXERCISES[eid][0], int(sets), reps, rest, eff, how, eid))
    if ctx["old"] and code not in ("ML",):
        main += balance_block(ctx, used)
    tips = []
    if circuit:
        tips.append("Gjør øvelsene etter hverandre med 20 sek pause, og ta 1–2 min pause mellom rundene.")
    elif not light:
        tips.append("Pust ut når du løfter, pust inn når du senker." if not bt else COND_TIPS["blodtrykk"])
        if phase in ("build1", "build2", "build3"):
            tips.append("Klarer du 1–2 ganger mer enn målet, ta litt tyngre vekt neste gang.")
    tips += [COND_TIPS[p] for p in ctx["plager"] if p != "blodtrykk"][:2]
    minutes = {"BS": 20, "ML": 15 if lvl == "nyb" else 20, "SIRKEL": 30 if lvl == "nyb" else 40}.get(code, 35 if lvl == "nyb" else 45)
    if phase == "deload":
        minutes -= 5 if light else 10
    if ctx["old"] and code not in ("ML", "BS"):
        minutes += 5
    intensity = "rolig" if light else "hard" if code in ("SU", "SO", "SF-C") and not bt and ctx["mode"] == "ok" else "middels"
    detail = {"SIRKEL": "Øvelsene etter hverandre i runder", "BS": "Rolig – stol eller vegg i nærheten", "ML": "Rolig"}.get(
        code, "Hjemme – egen kroppsvekt" if place == "none" else "Treningssenter")
    return {"code": code, "title": title, "detail": detail, "minutes": minutes, "intensity": intensity,
            "session": {"goal": GOALS[code], "warmup": [] if light else _warmup(place, flags), "main": main,
                        "cooldown": ["5–10 min rolig gange og tøying" if bt else "5 min rolig gange og tøying"] if not light else [],
                        "tips": tips[:3]}}


def balance_block(ctx, used=()):
    out = []
    for eid in L.BALANCE:
        if eid in used:
            continue
        e, (sets, reps) = L.EXERCISES[eid], _dose(eid, ctx["level"])
        _, notes = _resolve(eid, ctx["flags"])
        out.append(ex(e[0], int(sets.split("–")[0]), reps, "–", "Rolig – hold i noe om du trenger", e[5] + "".join(" " + n for n in notes), eid))
    return out


def _r5(x):
    return int(5 * round(x / 5))


def cardio_session(code, base, ctx, ci):
    label, factor, phase = L.CYCLE[ci]
    lvl = ctx["level"]
    title, effort, intensity, nyb_min, mid_min, cap, how = L.CARDIO[code]
    base = base or (nyb_min if lvl == "nyb" else mid_min)
    warm, cool = [], ["5 min rolig gange", "Tøy legger, lår og hofte 30 sek hver side"]
    if code == "C25K":
        w = L.C25K_WEEK[ci]
        main = [ex("Gå og løp", None, L.C25K[w], "–", effort, how)]
        minutes, detail = L.C25K_MIN[w], f"Trinn {w} av 9"
        if phase == "deload":
            main[0]["reps"] += " – lett uke: gjør bare 2/3 av økta"
            minutes, detail = round(minutes * 0.7), f"Trinn {w} av 9, lett uke"
        warm, cool = ["5 min rask gange"], ["5 min rolig gange"]
    elif code in ("IN", "KI", "TE"):
        reps = {"IN": {"deload": "3 × 4 min"}, "KI": {"intro": "6 × 1 min", "build1": "8 × 1 min", "build2": "10 × 1 min",
                                                       "build3": "8 × 2 min", "test": "8 × 1 min", "deload": "5 × 1 min"},
                "TE": {"intro": "3 × 8 min", "build1": "3 × 8 min", "build2": "3 × 10 min", "build3": "20 min uten pause",
                       "test": "3 × 10 min", "deload": "2 × 8 min"}}[code].get(phase, "4 × 4 min")
        pause = {"IN": "3 min rolig", "KI": "1–2 min rolig", "TE": "2 min rolig"}[code]
        main = [ex({"TE": "Løp i jevn, litt hard fart"}.get(code, "Løp hardt"), None, reps, pause, effort, how)]
        minutes = base if phase != "deload" else base - 10
        detail = reps if "uten pause" in reps else f"{reps} {'jevnt' if code == 'TE' else 'hardt'}"
        warm = ["10 min rolig jogg eller rask gange"]
    else:
        minutes = max(15, min(cap, _r5(base * factor)))
        if code == "GÅ" and ctx["place"] == "gym" and "K" in ctx["flags"]:
            how += " Med vondt kne kan du sykle eller bruke ellipsemaskin i stedet."
        main = [ex(title, None, f"{minutes} min", "–", effort, how)]
        detail = {"GÅ": "Rolig fart", "RT": "Rolig – du kan prate", "LT": "Rolig og lenge"}[code]
    tips = [COND_TIPS[p] for p in ctx["plager"] if p in ("diabetes", "astma", "kne")][:2]
    return {"code": code, "title": title, "detail": detail, "minutes": minutes, "intensity": intensity,
            "session": {"goal": {"GÅ": "Bedre kondisjon og helse uten å bli sliten.", "RT": "Bedre form – rolig og jevnt.",
                                 "LT": "Holde ut lenger: ukas lengste tur.", "IN": "Bedre kondisjon på kort tid.",
                                 "KI": "Puls og forbrenning på kort tid.", "TE": "Holde farten lenger.",
                                 "C25K": "Fra gange til 30 min løping, litt mer hver uke."}[code],
                        "warmup": warm, "main": main, "cooldown": cool,
                        "tips": tips + (["Klarer du ikke å prate i hele setninger, sett ned farten."] if intensity != "hard" else
                                        ["Første harde runde skal føles litt for lett."])}}


REST = {"code": "H", "title": "Hvile", "detail": "Kroppen henter seg inn", "minutes": 0, "intensity": "hvile",
        "session": {"goal": "Kroppen bygger seg opp når du hviler.", "warmup": [],
                    "main": [ex("Rolig gåtur eller lett tøying", None, "10–20 min", "–", "Helt rolig",
                                "En rolig tur eller litt tøying er fint – eller bare hvil.")],
                    "cooldown": [], "tips": ["Sov minst 7 timer."]}}


def _adapt_code(code, ctx, ci):
    """Health and level rules on a template code. Returns (code, minutes or None, extra code or None)."""
    m = re.fullmatch(r"(.+?)(?:\+(GÅ|RT)(\d+))?", code)
    code, extra = m.group(1), (m.group(2), int(m.group(3))) if m.group(2) else None
    mins = None
    m2 = re.fullmatch(r"(GÅ|RT|LT)(\d+)", code)
    if m2:
        code, mins = m2.group(1), int(m2.group(2))
    if code == "IN/TE":
        code = "IN" if ci % 2 == 0 else "TE"
    mode, flags, lvl = ctx["mode"], ctx["flags"], ctx["level"]
    phase = L.CYCLE[ci][2]
    easy_run = "GÅ" if lvl == "nyb" or "G" in flags else "RT"
    if mode == "stop":
        return ("ML" if code in L.LAYOUTS else "GÅ"), (min(mins or 30, 30) if code not in L.LAYOUTS else None), None
    if code in ("IN", "KI", "TE") and (mode != "ok" or "BT" in flags or "G" in flags or (lvl == "nyb" and phase == "deload")):
        code, mins = easy_run, 30
    if code in ("SU", "SO", "SF-C") and ("BT" in flags or mode != "ok"):
        code = {"SU": "SF-A", "SO": "SF-B", "SF-C": "SF-A"}[code]
    if "G" in flags and lvl == "nyb":
        if code in ("C25K", "RT", "LT"):
            code, mins = "GÅ", mins or 30
        if extra and extra[0] == "RT":
            extra = ("GÅ", extra[1])
    if ctx["old"] and code == "ML":
        code = "BS"
    return code, mins, extra


def build_week(ctx, ci):
    tpl = L.TEMPLATES[ctx["goal"]][ctx["level"]][ctx["days"]]
    week = []
    for wd in range(1, 8):
        code = tpl.get(wd)
        if not code:
            week.append({"day": DAYS[wd - 1], **json.loads(json.dumps(REST))})
            continue
        code, mins, extra = _adapt_code(code, ctx, ci)
        if code in L.LAYOUTS:
            d = strength_session(code, ctx, L.CYCLE[ci][2])
        else:
            d = cardio_session(code, mins, ctx, ci)
        if extra:
            add = cardio_session(extra[0], extra[1], ctx, ci)
            d["session"]["main"] += add["session"]["main"]
            d["minutes"] += add["minutes"]
            d["detail"] = f"Avslutt med {add['minutes']} min {add['title'].lower()}"
        week.append({"day": DAYS[wd - 1], **d})
    if ctx["old"]:  # WHO 2020: 65+ balance + strength at least 3 days a week
        has = lambda d: any(e.get("id") in L.BALANCE for e in d["session"]["main"])
        for d in week:
            if sum(map(has, week)) >= 3:
                break
            if d["code"] not in ("H",) and not has(d):
                d["session"]["main"] += balance_block(ctx)
                d["minutes"] += 10
                d["detail"] = (d["detail"] + " + balanse") if d["detail"] else "Med balanse"
        for i in (1, 3, 5, 0, 2, 4):
            if sum(map(has, week)) >= 3:
                break
            if week[i]["code"] == "H":
                week[i] = {"day": DAYS[i], **strength_session("BS", ctx, L.CYCLE[ci][2])}
    return week


def easy_day(ctx):
    """What a hard day becomes when the watch says take it easy (safety.md readiness rule)."""
    d = cardio_session("GÅ", 25, ctx, 0)
    d.update({"title": "Rolig tur", "detail": "Lettere i dag", "minutes": 25, "intensity": "rolig"})
    d["session"]["goal"] = "En lett dag gir kroppen tid til å hente seg inn."
    d["session"]["main"][0].update({"name": "Rolig gåtur", "reps": "20–30 min", "intensity": "Helt rolig – du kan prate fritt"})
    d["session"]["tips"] = ["Klokken er bare et hjelpemiddel – kjenner du deg dårlig, hør på kroppen."]
    return d


# ================================================================ readiness from the watch
def _mean_sd(v):
    m = sum(v) / len(v)
    return m, math.sqrt(sum((x - m) ** 2 for x in v) / (len(v) - 1)) if len(v) > 1 else 0.0


def readiness(days, today=None):
    """Easier day when: resting HR >= baseline + 1 SD and >= +5 bpm, or sleep last night < 6 h, or the 7-day HRV
    average < baseline - 0.5 SD (baseline = the 28 days before; needs 7 readings). Only ever makes training easier."""
    if isinstance(today, str):  # 0.2.111: an ISO string from the app is fine too
        try:
            today = date.fromisoformat(today[:10])
        except ValueError:
            today = None
    today = today if isinstance(today, date) else date.today()
    days = days if isinstance(days, dict) else {}

    def get(d, k):  # a number > 0 or None (bad days and bools are skipped, 0.2.111)
        v = days.get(d.isoformat())
        v = v.get(k) if isinstance(v, dict) else None
        return v if isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) and v > 0 else None

    base = [today - timedelta(days=i) for i in range(1, 29)]
    why = []
    rhr = [v for v in (get(d, "restingHr") for d in base) if v]
    now = get(today, "restingHr") or get(today - timedelta(days=1), "restingHr")
    if len(rhr) >= 7 and now:
        m, sd = _mean_sd(rhr)
        if now >= m + sd and now >= m + 5:
            high = [d for d in (today - timedelta(days=i) for i in range(0, 3)) if (get(d, "restingHr") or 0) >= m + max(sd, 5)]
            why.append(("rhr3" if len(high) >= 3 else "rhr"))
    sl = get(today, "sleepMin")
    if sl and sl < 360:
        why.append("sleep")
    week = [v for v in (get(today - timedelta(days=i), "hrv") for i in range(0, 7)) if v]
    # 0.2.111: the baseline is the 28 days before this week (the app sends 35 days), so a low week does not pull its
    # own baseline down; with too few readings there, the old 28-day window
    hrv = [v for v in (get(today - timedelta(days=i), "hrv") for i in range(7, 35)) if v]
    if len(hrv) < 7:
        hrv = [v for v in (get(d, "hrv") for d in base) if v]
    if len(hrv) >= 7 and len(week) >= 3:
        m, sd = _mean_sd(hrv)
        avg = sum(week) / len(week)
        # 0.2.111: and at least 3 ms and 5 % lower, so a flat baseline (SD ≈ 0) does not flag a 0.2 % dip
        if avg < m - 0.5 * sd and m - avg >= max(3.0, 0.05 * m):
            why.append("hrv")
    text = {"rhr": "Lettere i dag: høyere hvilepuls enn vanlig", "sleep": "Lettere i dag: lite søvn i natt",
            "hrv": "Lettere i dag: klokka viser at kroppen er slitnere enn vanlig denne uka",
            "rhr3": "Hvilepulsen har vært høy flere dager. Føler du deg syk, hvil til du er frisk."}
    return {"easy": bool(why), "why": why, "reason": text[why[0]] if why else ""}


def apply_readiness(day, ready, easy):
    """Today's session: a hard day becomes the easy one when the watch says so; never harder."""
    ready = ready if isinstance(ready, dict) else {}  # 0.2.111
    if ready.get("easy") and isinstance(day, dict) and day.get("intensity") == "hard" and isinstance(easy, dict):
        return {**easy, "day": day.get("day"), "easier": True, "detail": ready.get("reason", ""), "reason": ready.get("reason", "")}
    return day


# ================================================================ energy and protein
PAL = {2: 1.4, 3: 1.5, 4: 1.55, 5: 1.6, 6: 1.7}
P_PER_KG = {"weight": 1.8, "strength": 1.8, "run": 1.4, "health": 1.2}


def _body(prof):
    """Weight, height and age from the profile, made safe (0.2.111): text and missing -> defaults, height in metres
    (1.8) -> cm, then plausible ranges (weight 30–300 kg, height 120–230 cm, age 14–100)."""
    prof = prof if isinstance(prof, dict) else {}
    male = prof.get("sex") != "kvinne"
    w, h, a = (_num_or(prof.get(k), 0) for k in ("weight", "height", "age"))
    if 0 < h < 3:
        h *= 100
    w = min(max(w, 30), 300) if w > 0 else (80 if male else 65)
    h = min(max(h, 120), 230) if h > 0 else (178 if male else 165)
    a = min(max(a, 14), 100) if a > 0 else 35
    return male, w, h, a


def targets(goal, prof, days):
    male, w, h, a = _body(prof)
    ree = 10 * w + 6.25 * h - 5 * a + (5 if male else -161)
    pal = PAL.get(days, 1.5) if isinstance(days, int) else 1.5
    tdee = ree * pal
    floor = 1500 if male else 1200
    notes = []
    if goal == "weight":
        deficit = min(500, w * 0.01 * 7700 / 7)
        kcal = tdee - deficit
        if kcal < floor:
            kcal = min(floor, tdee)
            notes.append(f"hevet til gulvet {floor} kcal")
    elif goal == "strength":
        kcal = tdee * 1.10
    else:
        kcal = tdee
    bmi = w / (h / 100) ** 2
    basis = w
    if bmi >= 30:
        ibw = 25 * (h / 100) ** 2
        basis = ibw + 0.25 * (w - ibw)
        notes.append(f"protein av justert vekt {basis:.0f} kg (BMI {bmi:.0f})")
    gkg = max(P_PER_KG.get(goal, 1.2), 1.2 if a >= 65 else 0)
    protein = round(basis * gkg)
    fat = round(kcal * 0.28 / 9)
    carbs = round((kcal - protein * 4 - fat * 9) / 4)
    return {"kcal": round(kcal), "protein_g": protein, "carbs_g": carbs, "fat_g": fat, "ree": round(ree),
            "pal": pal, "floor": floor, "gkg": gkg, "basis_kg": round(basis, 1), "notes": notes}


# ================================================================ food
# item: (kcal per 100 g, protein g per 100 g, shop section, unit)
# unit: "g" | "dl" (milk, 100 g per dl) | ("stk"/"skive", grams per piece, step) | ("ss"/"ts", grams) | None (text only)
ING = {
    "Havregryn": (370, 13, "Brød og korn", "g"),
    "Lettmelk": (40, 3.5, "Meieri og egg", "dl"),
    "Skyr naturell": (60, 11, "Meieri og egg", "g"),
    "Cottage cheese": (95, 13, "Meieri og egg", "g"),
    "Egg": (140, 12.5, "Meieri og egg", ("stk", 60, 1)),
    "Grovbrød": (235, 9, "Brød og korn", ("skive", 40, 1)),
    "Fullkornspasta": (350, 13, "Brød og korn", "g"),
    "Fullkornsris": (350, 7.5, "Brød og korn", "g"),
    "Laksefilet": (200, 20, "Kjøtt og fisk", "g"),
    "Ørretfilet": (180, 20, "Kjøtt og fisk", "g"),
    "Torskefilet": (80, 18, "Kjøtt og fisk", "g"),
    "Kyllingfilet": (110, 23, "Kjøtt og fisk", "g"),
    "Karbonadedeig": (125, 20, "Kjøtt og fisk", "g"),
    "Makrell i tomat": (185, 13, "Tørrvarer", "g"),
    "Røde linser": (340, 24, "Tørrvarer", "g"),
    "Kikerter (boks)": (120, 7, "Tørrvarer", "g"),
    "Kidneybønner (boks)": (110, 8, "Tørrvarer", "g"),
    "Hakkede tomater (boks)": (22, 1, "Tørrvarer", "g"),
    "Valnøtter": (690, 15, "Tørrvarer", "g"),
    "Olivenolje": (900, 0, "Tørrvarer", ("ss", 10)),
    "Rapsolje": (900, 0, "Tørrvarer", ("ss", 10)),
    "Soyasaus (lett)": (0, 0, "Tørrvarer", None),
    "Poteter": (75, 2, "Frukt og grønt", "g"),
    "Brokkoli": (35, 3.5, "Frukt og grønt", "g"),
    "Gulrøtter": (40, 0.7, "Frukt og grønt", "g"),
    "Løk": (40, 1.2, "Frukt og grønt", "g"),
    "Tomat": (20, 0.9, "Frukt og grønt", "g"),
    "Agurk": (12, 0.6, "Frukt og grønt", "g"),
    "Paprika": (30, 1, "Frukt og grønt", "g"),
    "Eple": (52, 0.3, "Frukt og grønt", ("stk", 150, 0.5)),
    "Banan": (90, 1.1, "Frukt og grønt", ("stk", 120, 0.5)),
    "Sitron": (0, 0, "Frukt og grønt", None),
    "Frosne blåbær": (45, 0.7, "Frys", "g"),
    "Grønne erter (frosne)": (80, 5.5, "Frys", "g"),
    "Wokgrønnsaker (frosne)": (35, 2, "Frys", "g"),
    "Knekkebrød (grovt)": (340, 10, "Brød og korn", ("skive", 15, 1)),
    "Glutenfrie havregryn": (370, 13, "Brød og korn", "g"),
    "Glutenfritt brød": (240, 5, "Brød og korn", ("skive", 40, 1)),
    "Glutenfritt knekkebrød": (380, 7, "Brød og korn", ("skive", 15, 1)),
    "Glutenfri pasta": (355, 7, "Brød og korn", "g"),
    "Tamari (glutenfri soyasaus)": (0, 0, "Tørrvarer", None),
    "Salt og pepper": (0, 0, "Tørrvarer", None),
    "Soyadrikk": (35, 3.5, "Meieri og egg", "dl"),
    "Havredrikk": (45, 1, "Meieri og egg", "dl"),
    "Risdrikk": (50, 0.1, "Meieri og egg", "dl"),
    "Soyayoghurt naturell": (50, 4, "Meieri og egg", "g"),
    "Havreyoghurt naturell": (60, 1.2, "Meieri og egg", "g"),
    "Kokosyoghurt naturell": (110, 1, "Meieri og egg", "g"),
    "Solsikkekjerner": (580, 21, "Tørrvarer", "g"),
    "Gresskarkjerner": (585, 36, "Tørrvarer", "g"),
    "Tofu naturell": (133, 13.4, "Kjøtt og fisk", "g"),
    "Hummus": (170, 5.6, "Meieri og egg", "g"),
    "Kyllingpålegg": (105, 20, "Kjøtt og fisk", "g"),
    **L.ING_LIB,
}
PACKS = {"Hakkede tomater (boks)": (400, "boks"), "Kikerter (boks)": (240, "boks"), "Kidneybønner (boks)": (230, "boks"),
         "Makrell i tomat": (170, "boks"), "Tunfisk i vann (boks)": (120, "boks"), "Mais (boks)": (140, "boks"),
         "Kokosmelk (lett)": (400, "boks"), "Hvite bønner (boks)": (240, "boks"), "Svarte bønner (boks)": (230, "boks"),
         # crispbread is sold in packs, not as loaves (0.2.59)
         "Knekkebrød (grovt)": (500, "pakke"), "Glutenfritt knekkebrød": (250, "pakke")}
SECTIONS = ["Frukt og grønt", "Kjøtt og fisk", "Meieri og egg", "Brød og korn", "Frys", "Tørrvarer"]

TAGS = {
    "Laksefilet": {"fisk"}, "Ørretfilet": {"fisk"}, "Torskefilet": {"fisk"}, "Makrell i tomat": {"fisk"},
    "Kyllingfilet": {"kjott"}, "Karbonadedeig": {"kjott"}, "Kyllingpålegg": {"kjott"},
    "Egg": {"egg"},
    "Lettmelk": {"melk", "laktose"}, "Skyr naturell": {"melk", "laktose"}, "Cottage cheese": {"melk", "laktose"},
    "Havregryn": {"gluten"}, "Grovbrød": {"gluten"}, "Fullkornspasta": {"gluten"}, "Knekkebrød (grovt)": {"gluten"},
    "Soyasaus (lett)": {"soya", "gluten"}, "Tamari (glutenfri soyasaus)": {"soya"},
    "Soyadrikk": {"soya"}, "Soyayoghurt naturell": {"soya"}, "Tofu naturell": {"soya"},
    "Havredrikk": {"gluten"}, "Havreyoghurt naturell": {"gluten"},  # most oat products are not gluten-free
    "Valnøtter": {"notter"},
    **L.TAGS_LIB,
}
# settings key -> groups it removes ("kjott" = vegetarian: no meat, poultry, fish or shellfish; "melk" = milk allergy,
# all milk products; "laktose" = lactose intolerance, lactose-free products and hard cheese are fine)
EXCLUDE = {"fisk": {"fisk"}, "skalldyr": {"skalldyr"}, "egg": {"egg"}, "melk": {"melk", "laktose"}, "laktose": {"laktose"},
           "gluten": {"gluten"}, "notter": {"notter"}, "peanotter": {"peanotter"}, "soya": {"soya"},
           "kjott": {"kjott", "svin", "fisk", "skalldyr"}, "svin": {"svin"}}
_YOG = [("Laktosefri kesam", []), ("Soyayoghurt naturell", []), ("Havreyoghurt naturell", []), ("Kokosyoghurt naturell", [])]


def _yog(word):
    return [(a, [(word, {"Laktosefri kesam": "laktosefri kesam", "Soyayoghurt naturell": "soyayoghurt",
                         "Havreyoghurt naturell": "havreyoghurt", "Kokosyoghurt naturell": "kokosyoghurt"}[a])]) for a, _ in _YOG]


# like-for-like swaps (first one the user eats wins), with words to change in the meal name and steps
SWAPS = {
    "Havregryn": [("Glutenfrie havregryn", [("havregryn", "glutenfrie havregryn")])],
    "Grovbrød": [("Glutenfritt brød", [("Grovbrød", "Glutenfritt brød"), ("grovbrød", "glutenfritt brød")])],
    "Knekkebrød (grovt)": [("Glutenfritt knekkebrød", [("Knekkebrød", "Glutenfritt knekkebrød")])],
    "Fullkornspasta": [("Glutenfri pasta", [("Fullkornspasta", "Glutenfri pasta"), ("fullkornspasta", "glutenfri pasta")])],
    "Hvetetortilla": [("Maistortilla", [("lefsa", "tortillaen")])],
    "Soyasaus (lett)": [("Tamari (glutenfri soyasaus)", [("soyasaus", "glutenfri soyasaus")]),
                        ("Salt og pepper", [("litt soyasaus", "salt og pepper"), ("soyasaus", "salt og pepper")])],
    # 0.2.111: the definite form («melken») is swapped too
    "Lettmelk": [("Laktosefri lettmelk", [("melk", "laktosefri melk"), ("melken", "den laktosefrie melken")]),
                 ("Soyadrikk", [("melk", "soyadrikk"), ("melken", "soyadrikken")]),
                 ("Havredrikk", [("melk", "havredrikk"), ("melken", "havredrikken")]),
                 ("Risdrikk", [("melk", "risdrikk"), ("melken", "risdrikken")])],
    "Soyadrikk": [("Lettmelk", [("soyadrikk", "melk"), ("soyadrikken", "melken")]),
                  ("Laktosefri lettmelk", [("soyadrikk", "laktosefri melk"), ("soyadrikken", "den laktosefrie melken")]),
                  ("Havredrikk", [("soyadrikk", "havredrikk"), ("soyadrikken", "havredrikken")])],
    "Skyr naturell": _yog("skyr"), "Kvarg": _yog("kvarg"), "Gresk yoghurt": _yog("yoghurt"),
    "Yoghurt naturell": _yog("yoghurt"), "Cottage cheese": _yog("cottage cheese"),
    "Valnøtter": [("Solsikkekjerner", [("valnøtter", "solsikkekjerner"), ("nøtter", "solsikkekjerner")]),
                  ("Gresskarkjerner", [("valnøtter", "gresskarkjerner"), ("nøtter", "gresskarkjerner")])],
    "Mandler": [("Gresskarkjerner", [("mandler", "gresskarkjerner")])],
    "Kalkunpålegg": [("Kyllingpålegg", [("kalkun", "kyllingpålegg")])],
    "Kokt skinke": [("Kyllingpålegg", [("skinke", "kyllingpålegg")])],
    "Edamamebønner (frosne)": [("Grønne erter (frosne)", [("edamamebønnene", "ertene"), ("edamame", "erter")])],
    "Tofu naturell": [("Kikerter (boks)", [("tofuen i terninger", "skyllede kikerter"), ("mapo tofu", "krydret kikertgryte"),
                                          ("Tofu", "Kikert"), ("tofu", "kikerter")])],
    # 0.2.68
    "Bulgur": [("Quinoa", [("bulgur", "quinoa"), ("bulguren", "quinoaen")])],
    "Couscous": [("Quinoa", [("couscous", "quinoa"), ("couscousen", "quinoaen")])],
    "Pitabrød": [("Glutenfritt brød", [("pitabrød", "glutenfritt brød"), ("pitabrødet", "brødet")])],
    "Cashewnøtter": [("Gresskarkjerner", [("cashewnøtter", "gresskarkjerner")])],
}


def _norm_exclude(exclude, other=""):
    """(groups the user does not eat, own words from the free-text field)"""
    tags = set()
    for k in exclude or []:
        tags |= EXCLUDE.get(str(k), set())
    words = [w.strip().lower() for w in re.split(r"[,;\n]", other or "") if len(w.strip()) >= 3]
    return tags, words


def _bad(item, tags, words):
    low = item.lower()
    return bool(TAGS.get(item, set()) & tags) or any(w in low for w in words)


def _reword(text, pairs):
    """Swap whole words, keeping a capital first letter ("Skyr med ..." -> "Soyayoghurt med ...")."""
    for a, b in pairs:
        for x, y in ((a, b), (a[0].upper() + a[1:], b[0].upper() + b[1:])):
            text = re.sub(rf"(?<![\wæøå]){re.escape(x)}(?![\wæøå])", y, text)
    # two swaps can give the same food twice («kikerter og kikerter»): say it once (0.2.111)
    return re.sub(r"(?<![\wæøå])([\wæøå]+) og \1(?![\wæøå])", r"\1", text)


def _adapt(tpl, tags, words):
    """The meal without the food the user does not eat: like-for-like swaps (oats -> gluten-free oats, milk -> soy drink).
    Returns (meal, protein part swapped?) or (None, _) when a main ingredient has no swap."""
    if not tags and not words:
        return tpl, False
    ings, pairs, p_swap = [], [], False
    for item, g, role in tpl["ing"]:
        if _bad(item, tags, words):
            alt = next(((a, w) for a, w in SWAPS.get(item, []) if not _bad(a, tags, words)), None)
            if not alt:
                return None, False
            item, w = alt
            pairs += w
            p_swap = p_swap or role == "p"
        ings.append((item, g, role))
    if not pairs and ings == tpl["ing"]:
        return tpl, False
    return {**tpl, "ing": ings, "name": _reword(tpl["name"], pairs), "steps": [_reword(s, pairs) for s in tpl["steps"]]}, p_swap


def _lean(t):  # protein per kcal of a meal at its normal portion (leaner first)
    k = sum(ING[i][0] * g for i, g, _ in t["ing"] if isinstance(g, (int, float)))
    return -sum(ING[i][1] * g for i, g, _ in t["ing"] if isinstance(g, (int, float))) / k if k else 0


_ADAPT = {}  # 0.2.111: (recipe, exclusions) -> _adapt result; the recipe is kept in the value, so its id stays unique


def _adapt_c(t, tags, words):
    key = (id(t), frozenset(tags), tuple(words))
    hit = _ADAPT.get(key)
    if hit is None or hit[0] is not t:
        if len(_ADAPT) > 20000:
            _ADAPT.clear()
        hit = _ADAPT[key] = (t, _adapt(t, tags, words))
    return hit[1]


def _ok_list(cands, tags, words):
    good, swapped = [], []
    for t in cands:
        m, p_swap = _adapt_c(t, tags, words)
        if m:
            (swapped if p_swap else good).append(m)
    return good + swapped


def _pick(cands, tags, words, n=1, used=(), lean=False, wk=0, need=0.0):
    """n meals the user eats: the first candidate if it fits, then the leanest (all by leanness when lean=True);
    meals with a swapped protein part last. wk: menu week, started further along the list."""
    cands = sorted(cands, key=_lean) if lean else cands[:1] + sorted(cands[1:], key=_lean)
    ok = _ok_list(cands, tags, words)
    if not ok:  # nothing fits: the first meal with the offending ingredients left out
        t = cands[0]
        ok = [{**t, "ing": [i for i in t["ing"] if not _bad(i[0], tags, words)]}]
    ok = _turn(ok, wk, n, lean, need)
    fresh = [m for m in ok if m["name"] not in used]
    out = (fresh + [m for m in ok if m["name"] in used])[:n]
    while len(out) < n:
        out.append(ok[len(out) % len(ok)])
    return out


def _kind(t):
    items = {i for i, g, r in t["ing"] if r == "p"}
    if items & L.FATTY_FISH or any("fisk" in TAGS.get(i, ()) for i in items):
        return "fish"
    if items & L.RED_MEAT:
        return "red"
    if any("kjott" in TAGS.get(i, ()) or "skalldyr" in TAGS.get(i, ()) for i in items):
        return "white"
    return "veg"


# Helsedirektoratet: fish for dinner 2-3 times a week, red meat at most 350 g a week, legumes -> weekday pattern
DINNER_DAYS = ["fish", "white", "veg", "red", "fish", "white", "fish"]


N_MENUS = 4  # 0.2.68: four different week menus in turn (week 1, 2, 3, 4, then 1 again)


def _turn(seq, wk, n=1, lean=False, need=0.0):
    """The list started further along for menu week wk, so each week gets other meals (as far as the list goes).
    Only meals with enough protein take turns: at least 3/4 of the plan's protein share (need = protein kcal / kcal),
    and for lean plans at least 80 % of the best meal's, so the days still reach their protein."""
    if not seq or not wk:
        return list(seq)
    best = min(_lean(m) for m in seq)  # _lean is minus protein per kcal
    low = max(0.75 * need / 4, -0.8 * best if lean else 0)  # protein g per kcal
    head = [m for m in seq if -_lean(m) >= low]
    if len(head) < n:
        head = sorted(seq, key=_lean)[:n]
    tail = [m for m in seq if all(m is not h for h in head)]
    cut = len(head)
    step = max(1, min(n, cut // 2), cut // N_MENUS)
    s = (wk * step) % cut
    return head[s:] + head[:s] + tail


# ================================================================ regional food packs (0.2.111)
# The phone's country picks a food pack (regions.py): Norwegian-only items are swapped for what shoppers there buy,
# a few local dishes are added, and the pack's own sources are shown. NORDIC = the food as it has always been.
try:
    import regions as RG
except ImportError:  # an old copy without the packs: everyone gets the Nordic food
    RG = None
if RG:
    for _k, _v in RG.ING.items():
        ING.setdefault(_k, _v)
    for _k, _v in RG.TAGS.items():
        TAGS.setdefault(_k, _v)
    for _k, _v in getattr(RG, "PACKS_SIZE", {}).items():
        PACKS.setdefault(_k, _v)
    for _k, _v in getattr(RG, "ALLERGY_SWAPS", {}).items():
        SWAPS.setdefault(_k, _v)
    L.RED_MEAT |= getattr(RG, "RED_MEAT", set())  # so the new red meat and fatty fish count in the dinner rotation
    L.FATTY_FISH |= getattr(RG, "FATTY_FISH", set())


def pack_of(country="", lang=""):
    """The food pack for a country code (NO, DE, US …); unknown countries go by language, then Nordic."""
    if not RG:
        return "NORDIC"
    # the language code before «-»/«_» (0.2.111: «fil» is Filipino, not «fi» Finnish)
    c, l = str(country or "").upper(), re.split(r"[-_]", str(lang or "").lower())[0]
    return RG.PACK_OF.get(c) or RG.PACK_BY_LANG.get(l) or "NORDIC"


def _regional(tpl, pack):
    """The recipe with the pack's everyday swaps (ingredients and the words in its name and steps)."""
    sw = RG.SWAPS.get(pack, {}) if RG else {}
    if not sw or not any(i in sw for i, _, _ in tpl["ing"]):
        return tpl
    ings, pairs = [], []
    for item, g, role in tpl["ing"]:
        if item in sw:
            item, w = sw[item]
            pairs += w
        ings.append((item, g, role))
    return {**tpl, "ing": ings, "name": _reword(tpl["name"], pairs), "steps": [_reword(s, pairs) for s in tpl["steps"]]}


_LISTS = {}


def lists_for(pack):
    """The recipe lists of a pack: every list with the pack's swaps, without the dishes it drops, plus its own dishes."""
    if pack not in _LISTS:
        drop = RG.DROP.get(pack, set()) if RG else set()
        extra = RG.DISHES.get(pack, {}) if RG else {}
        # the region's own dishes first, so they are picked before the shared ones (0.2.111)
        _LISTS[pack] = {k: list(extra.get(k, [])) + [_regional(t, pack) for t in getattr(L, k) if t["name"] not in drop]
                        for k in ("BREAKFASTS", "LUNCHES", "DINNERS", "SNACKS_TRAIN", "SNACKS_REST", "EVENINGS")}
    return _LISTS[pack]


COUNTRY_NO = {"NO": "Norge", "SE": "Sverige", "DK": "Danmark", "FI": "Finland", "DE": "Tyskland", "AT": "Østerrike",
              "CH": "Sveits", "LI": "Sveits", "FR": "Frankrike", "MC": "Frankrike", "LU": "Frankrike", "NL": "Nederland",
              "BE": "Belgia", "ES": "Spania", "AD": "Spania", "IT": "Italia", "SM": "Italia", "VA": "Italia", "MT": "Italia",
              "PT": "Portugal", "GB": "Storbritannia", "UK": "Storbritannia", "IE": "Irland", "US": "USA", "CA": "Canada",
              "MX": "Mexico", "BR": "Brasil",
              "PL": "Polen", "HU": "Ungarn", "RO": "Romania", "HR": "Kroatia", "CZ": "Tsjekkia", "EE": "Estland", "TR": "Tyrkia",
              "SA": "Saudi-Arabia", "AE": "De forente arabiske emirater", "QA": "Qatar", "OM": "Oman", "LB": "Libanon",
              "IR": "Iran", "IL": "Israel", "IN": "India", "BD": "Bangladesh", "LK": "Sri Lanka", "NP": "Nepal", "CN": "Kina",
              "JP": "Japan", "KR": "Sør-Korea", "ID": "Indonesia", "MY": "Malaysia", "TH": "Thailand", "VN": "Vietnam",
              "PH": "Filippinene", "NG": "Nigeria", "GH": "Ghana", "KE": "Kenya", "ET": "Etiopia", "SN": "Senegal",
              "CI": "Elfenbenskysten", "ML": "Mali", "BF": "Burkina Faso",
              # 0.2.111: Crown dependencies and Gibraltar use the UK sources
              "IM": "Storbritannia", "JE": "Storbritannia", "GG": "Storbritannia", "GI": "Storbritannia"}


def _lands(what):
    """The countries a source is for: «kostråd, Tyskland/Østerrike» -> {Tyskland, Østerrike} (exact names, so Niger is not
    Nigeria). 0.2.111: «…, Vest-Afrika (Nigeria, Ghana … m.fl.)» lists its countries; a comma inside the first brackets
    («næringsverdier (lysing, kavringer)») is no country list."""
    i = what.find(",")
    if i < 0 or what[:i].count("(") > what[:i].count(")"):
        return set()
    return {re.sub(r"\s*m\.fl\.$", "", x.strip()) for x in re.split(r"[/,()]", what[i + 1:]) if x.strip()}


def sources_for(pack, country=""):
    """The pack's guidelines and food tables for this country: its own first, then the shared ones (no other
    country's); guidelines before food tables."""
    src = RG.SOURCES.get(pack, []) if RG else []
    land = COUNTRY_NO.get(str(country or "").upper(), "")
    own = [s for s in src if land and land in _lands(s[2])]
    shared = [s for s in src if not _lands(s[2])]
    # 0.2.111: never every country's list; a missing guideline or food table is the pack's first one
    out = own + shared
    for is_guide in (True, False):
        if src and not any(s[2].startswith("kostråd") == is_guide for s in out):
            out += [s for s in src if s[2].startswith("kostråd") == is_guide][:1]
    src = sorted(out, key=lambda s: not s[2].startswith("kostråd"))
    return [{"name": n, "url": u, "what": "Kostrådene" if w.startswith("kostråd") else "Næringsinnhold i maten"} for n, u, w in src]


def menu_for(exclude=None, other="", lean=False, wk=0, need=0.0, pack="NORDIC"):
    LL = lists_for(pack)
    """The week's meals with the user's exclusions applied. lean: much protein for the calories (small eaters with a
    high protein goal) -> the leanest meals first. wk: menu week 0-3, each with other meals."""
    tags, words = _norm_exclude(exclude, other)
    ok = _ok_list(sorted(LL["DINNERS"], key=_lean) if lean else LL["DINNERS"], tags, words)
    if not ok:
        ok = [{**LL["DINNERS"][0], "ing": [i for i in LL["DINNERS"][0]["ing"] if not _bad(i[0], tags, words)]}]
    if wk:  # each kind (fish, white meat, veg, red meat) takes turns on its own, so a fish dinner does not come back next week
        by = {}
        for m in ok:
            by.setdefault(_kind(m), []).append(m)
        for k, lst in by.items():
            by[k] = _turn(lst, wk, max(1, DINNER_DAYS.count(k)), lean, need)
        ok = [m for k in ("fish", "white", "veg", "red") for m in by.get(k, [])]
    used, dinners = set(), []
    for kind in DINNER_DAYS:
        fresh = [m for m in ok if m["name"] not in used]
        pool = [m for m in fresh if _kind(m) == kind] or [m for m in fresh if _kind(m) in ("veg", "white")] or fresh or ok
        m = pool[0]
        used.add(m["name"]); dinners.append(m)
    rest1 = _pick(LL["SNACKS_REST"], tags, words, lean=lean, wk=wk, need=need)[0]
    rest2 = [rest1, next((m for m in _pick(LL["SNACKS_REST"], tags, words, n=3, lean=lean, wk=wk, need=need)
                          if m["name"] != rest1["name"]), None)]
    return {"breakfast": _pick(LL["BREAKFASTS"], tags, words, lean=lean, wk=wk, need=need)[0],
            # the first lunch is eaten on Wednesday too, the day of the vegetarian dinner: the one with most protein first
            "lunches": sorted(_pick(LL["LUNCHES"], tags, words, n=2, lean=lean, wk=wk, need=need), key=lambda m: (_kind(m) == "veg", _lean(m))),
            "snack_train": _pick(LL["SNACKS_TRAIN"], tags, words, lean=lean, wk=wk, need=need)[0],
            "snack_rest": rest2[0], "snack_extra": rest2[1],  # 0.2.111: a second snack for days that cannot reach their kcal
            "dinners": dinners, "evening": _pick(LL["EVENINGS"], tags, words, lean=lean, wk=wk, need=need)[0]}


# most of one protein item in one meal (a normal portion; more goes to other meals instead)
MAXG = {"Egg": 180, "Laksefilet": 300, "Ørretfilet": 300, "Torskefilet": 300, "Kyllingfilet": 300, "Karbonadedeig": 200,
        "Makrell i tomat": 170, "Tofu naturell": 250, "Hummus": 100, "Skyr naturell": 500, "Cottage cheese": 350,
        "Soyayoghurt naturell": 400, "Kyllingpålegg": 120, "Kikerter (boks)": 240, "Kidneybønner (boks)": 300, "Røde linser": 100,
        "Kvarg": 450, "Laktosefri kesam": 450, "Gresk yoghurt": 400, "Kalkunpålegg": 120, "Kjøttdeig": 200, "Svinefilet": 250,
        "Reker (pillede)": 250, "Tunfisk i vann (boks)": 185, "Norvegia lett": 60, "Fetaost": 60, "Soyadrikk": 500,
        "Lettmelk": 500, "Laktosefri lettmelk": 500, "Peanøttsmør": 30, "Gresskarkjerner": 40, "Edamamebønner (frosne)": 150,
        "Kokt skinke": 100, "Chiafrø": 40, "Mandler": 30, "Valnøtter": 30, "Yoghurt naturell": 300,
        "Seifilet": 300, "Hysefilet": 300, "Røkt laks": 150, "Fiskekaker": 300, "Biffkjøtt (storfe)": 250,
        "Hvite bønner (boks)": 300, "Svarte bønner (boks)": 300, "Cashewnøtter": 30}
SPLIT = 0.05  # training days get ~5 % more food than rest days
P_MIN, P_MAX, E_MIN, E_MAX = 0.65, 2.0, 0.4, 1.6  # portion factors stay in a normal range
E_EVENING = 1.25  # above this, add the evening meal instead of making the other portions bigger
if RG:  # portion caps for the regional protein items
    for _k, _v in getattr(RG, "MAXG", {}).items():
        MAXG.setdefault(_k, _v)


def _parts(meals, weights=None):
    """Sum kcal and protein of the protein part (p), energy part (e) and fixed part (f) of some meal templates."""
    s = {r: [0.0, 0.0] for r in "pef"}
    for j, m in enumerate(meals):
        w = weights[j] if weights else 1
        for item, g, role in m["ing"]:
            if isinstance(g, (int, float)):
                k, p = ING[item][:2]
                s[role][0] += w * g * k / 100
                s[role][1] += w * g * p / 100
    return s


def _solve(parts, kcal, protein, e_max=E_MAX, p_max=P_MAX, e_min=E_MIN):
    """Portion factors (protein part, energy part) so the meals hit kcal and at least the protein."""
    (kp, pp), (ke, pe), (kf, pf) = [parts[r] for r in "pef"]
    if not kp or not ke:
        k = kp or ke
        f = min(max((kcal - kf) / k, P_MIN), p_max) if k else 1.0
        return f, f
    det = kp * pe - ke * pp
    sp = ((kcal - kf) * pe - ke * (protein - pf)) / det if det else 1.0
    sp = min(max(sp, P_MIN), p_max)
    se = (kcal - kf - sp * kp) / ke
    if not e_min <= se <= e_max:
        se = min(max(se, e_min), e_max)
        sp = min(max((kcal - kf - se * ke) / kp, P_MIN), p_max)
    return sp, se


def _num(x):
    return {0.5: "1/2"}.get(x, f"{x:g}".replace(".", ","))


def _amount(item, g):
    """Round a gram amount to what you would measure at home; returns (text, grams after rounding)."""
    unit = ING[item][3]
    if unit == "g":
        step = 10 if g >= 100 else 5
        g = max(step, round(g / step) * step)
        return f"{g:g} g", g
    if unit == "dl":
        dl = max(0.5, round(g / 50) / 2)
        return f"{_num(dl)} dl", dl * 100
    name, per = unit[0], unit[1]
    if name in ("ss", "ts"):  # 0.2.111: at least 1/2 (never «0 ss»), and the grams of the rounded amount
        n = max(0.5, round(g / per * 2) / 2)
        return f"{_num(n)} {name}", n * per
    step = unit[2]
    n = max(step, round(g / per / step) * step)
    whole, half = int(n), n - int(n) >= 0.5
    txt = ("1/2" if not whole else f"{whole}{' 1/2' if half else ''}")
    plural = "skiver" if name == "skive" and n > 1 else name
    return f"{txt} {plural}", n * per


def _make(tpl, sp, se):
    """A meal for the plan from a template and the two portion factors."""
    ings, kcal, prot, grams = [], 0.0, 0.0, {}
    for item, g, role in tpl["ing"]:
        if not isinstance(g, (int, float)):
            ings.append({"item": item, "amount": g})
            continue
        txt, g2 = _amount(item, min(g * {"p": sp, "e": se, "f": 1.0}[role], _CAPS[0].get(item, 1e9)))
        k, p = ING[item][:2]
        kcal += g2 * k / 100
        prot += g2 * p / 100
        grams[item] = g2
        ings.append({"item": item, "amount": txt})
    return {"slot": tpl["slot"], "name": tpl["name"], "days": [], "kcal": round(kcal), "protein_g": round(prot),
            "time_min": tpl["time_min"], "ingredients": ings, "steps": tpl["steps"], "_g": grams, "_f": (sp, se)}


def _day_ok(day, kcal_day, protein, tol=0.045):
    k = sum(m["kcal"] for m in day)
    return abs(k / kcal_day - 1) <= tol and sum(m["protein_g"] for m in day) >= protein


# 0.2.111: bigger legume, tofu and soy portions, used only for days that cannot reach their protein with the normal caps
BIG_LEGUMES = {"Tofu naturell": 400, "Tempeh": 400, "Kikerter (boks)": 400, "Kidneybønner (boks)": 450,
               "Hvite bønner (boks)": 450, "Svarte bønner (boks)": 450, "Svartøyebønner (boks)": 450, "Bakte bønner (boks)": 450,
               "Røde linser": 150, "Brune linser (tørre)": 150, "Edamamebønner (frosne)": 250, "Soyadrikk": 750,
               "Soyayoghurt naturell": 500}
_CAPS = [MAXG]  # the portion caps in use (_CAPS[0]); build_meals swaps in the bigger ones for a retry


def _pcap(tpl):
    caps = [_CAPS[0][i] / g for i, g, r in tpl["ing"] if r == "p" and i in _CAPS[0] and isinstance(g, (int, float))]
    return min([2.5] + caps)


_FIX_MEMO = {}  # 0.2.111: same templates, factors and targets -> same result (plans are often built again)


def _fix_day(day, tpls, kcal_target, protein, kcal_plan=None, e_top=3.0):
    """Last step for one day that is still off: move portions between the meals' protein and energy parts in small
    steps until the day is within ±2.5 % of its own kcal target and has at least its protein.
    0.2.111: the day's own target (it was the week's average, so training days ended below rest days); the best move
    is repeated while it gains the same (same greedy steps, ~5× faster), rounds without progress stop early, and
    results are remembered; e_top > 3 lets energy parts grow more."""
    if _day_ok(day, kcal_target, protein):
        return day
    key = (tuple((t["name"], tuple(map(tuple, t["ing"]))) for t in tpls), tuple(m["_f"] for m in day),
           round(kcal_target, 4), protein, e_top, _CAPS[0] is MAXG)
    if key in _FIX_MEMO:
        fs = _FIX_MEMO[key]
        return day if fs is None else [_make(t, a, b) for t, (a, b) in zip(tpls, fs)]
    parts = [_parts([t]) for t in tpls]
    cap = [_pcap(t) for t in tpls]
    STEP = 0.05
    best_day, best_score, best_f = day, None, None
    kc = lambda d: sum(m["kcal"] for m in d)
    score = lambda d: (max(0, protein - sum(m["protein_g"] for m in d)) / protein + max(0, abs(kc(d) / kcal_target - 1) - 0.045))
    need = protein * 1.03
    tops = (1.6, 2.0, 3.0) + ((e_top,) if e_top > 3.0 else ())
    var = [(j, r, *parts[j]["pe"[r]]) for j in range(len(tpls)) for r in (0, 1) if parts[j]["pe"[r]][0]]
    # every move: one part ±STEP, or one part ±STEP and another the opposite way with the same kcal;
    # (kcal change / day target, protein change / protein target, part a, step a, part b or -1, step b)
    cand = []
    for a, (ja, ra, ka, qa) in enumerate(var):
        for da in (STEP, -STEP):
            cand.append((da * ka / kcal_target, da * qa / protein, a, da, -1, 0.0))
            for b, (jb, rb, kb, qb) in enumerate(var):
                if b != a:
                    db = -da * ka / kb
                    cand.append(((da * ka + db * kb) / kcal_target, (da * qa + db * qb) / protein, a, da, b, db))
    cxy = [(x, y) for x, y, *_ in cand]
    done, prev = False, None
    for top in tops:  # energy parts up to 1.6 (normal), then 2.0, then 3.0 for very big eaters
        lo_b = [(0.5 if r == 0 else 0.3) - 1e-9 for j, r, _, _ in var]
        hi_b = [(cap[j] if r == 0 else top) + 1e-9 for j, r, _, _ in var]

        def fits(c):
            _, _, a, da, b, db = c
            return lo_b[a] <= fv[a] + da <= hi_b[a] and (b < 0 or lo_b[b] <= fv[b] + db <= hi_b[b])

        def tot():
            k = sum(p["f"][0] + a * p["p"][0] + b * p["e"][0] for p, (a, b) in zip(parts, f))
            q = sum(p["f"][1] + a * p["p"][1] + b * p["e"][1] for p, (a, b) in zip(parts, f))
            return k / kcal_target, q / protein

        shift, g_best = 0.0, None
        if prev is None:  # (later groups go on from the last one: their bounds are only wider)
            f = [[min(m["_f"][0], c), m["_f"][1]] for m, c in zip(day, cap)]
        fv = [f[j][r] for j, r, _, _ in var]
        for rnd in range(3):  # rounds: the kcal window moved by the rounding error of the round before
            # (0.2.111: each round goes on from where the last one stopped instead of from the start)
            lo, hi, nd = 0.975 - shift / kcal_target, 1.025 - shift / kcal_target, need / protein  # all as fractions

            def pen(k, q):
                return (k - hi if k > hi else lo - k if k < lo else 0.0) + (nd - q if q < nd else 0.0)

            steps = 0
            while steps < 800:
                k, q = tot()
                p0 = pen(k, q)
                if p0 <= 0:
                    break
                K, L, Q = k - hi, lo - k, nd - q
                ps = [(K + x if K + x > 0 else L - x if L - x > 0 else 0.0) + (Q - y if Q - y > 0 else 0.0) for x, y in cxy]
                bp, bm = p0 - 1e-6, None
                for i in sorted(range(len(ps)), key=ps.__getitem__):  # lowest penalty inside the bounds (first on ties)
                    if ps[i] >= bp:
                        break
                    if fits(cand[i]):
                        bp, bm = ps[i], cand[i]
                        break
                if bm is None:
                    break
                dk, dq, a, da, b, db = bm
                gain = p0 - bp
                while True:  # the same move again while it gains just as much (what the next greedy step would pick)
                    fv[a] += da
                    f[var[a][0]][var[a][1]] = fv[a]
                    if b >= 0:
                        fv[b] += db
                        f[var[b][0]][var[b][1]] = fv[b]
                    k, q, p0 = k + dk, q + dq, bp
                    steps += 1
                    if p0 <= 0 or steps >= 800 or not fits(bm):
                        break
                    bp = pen(k + dk, q + dq)
                    if abs(p0 - bp - gain) > 1e-9:
                        break
            new = [_make(t, a, b) for t, (a, b) in zip(tpls, f)]
            sc = score(new)
            if best_score is None or sc < best_score:
                best_day, best_score, best_f = new, sc, [tuple(x) for x in f]
            if sc <= 0:
                done = True
                break
            if g_best is not None and sc >= g_best - 1e-9:  # 0.2.111: a round without progress ends the group
                break
            g_best = sc if g_best is None else min(g_best, sc)
            shift += kc(new) - tot()[0] * kcal_target
        if done or (prev is not None and g_best >= prev - 0.002):  # bigger energy parts did not help (much): stop
            break
        if not any(r == 1 and fv[a] >= hi_b[a] - 0.01 for a, (_, r, _, _) in enumerate(var)):
            break  # no energy part at its top: a higher top changes nothing
        prev = g_best
    better = best_score < score(day)
    if len(_FIX_MEMO) > 5000:
        _FIX_MEMO.clear()
    _FIX_MEMO[key] = best_f if better else None
    return best_day if better else day


def _dev(day, kcal_day, protein):
    """(kcal / day target - 1, protein / target - 1) of a finished day (0.2.111)"""
    return sum(m["kcal"] for m in day) / kcal_day - 1, sum(m["protein_g"] for m in day) / protein - 1


def _score(day, kcal_day, protein):  # how far off a day is (0 = on target), as in _fix_day
    k, p = _dev(day, kcal_day, protein)
    return max(0, -p) + max(0, abs(k) - 0.045)


def _rest_day(day):
    return day.get("intensity") == "hvile" or (day.get("minutes") or 0) == 0


def _day_targets(week, kcal):
    """{day name: kcal target}: training days get SPLIT more than rest days, the week's average stays kcal."""
    names = [d.get("day") or DAYS[i] for i, d in enumerate(week[:7])] or list(DAYS)
    rest = [_rest_day(d) for d in week[:7]] or [False] * 7
    f_rest = 1 - SPLIT * rest.count(False) / len(rest)
    return {n: kcal * (f_rest + (0 if r else SPLIT)) for n, r in zip(names, rest)}


def food_notes(menus, week, kcal, protein, exclude):
    """0.2.111: a short note when the days still miss protein or kcal by more than 5 % (shown with the basis)."""
    tgt = _day_targets(week, kcal)
    low_p, low_k, high_k = [], [], []
    for meals in menus:
        per = {}
        for m in meals:
            for d in m.get("days", []):
                s = per.setdefault(d, [0, 0])
                s[0] += m["kcal"]
                s[1] += m["protein_g"]
        for d, (k, p) in per.items():
            t = tgt.get(d, kcal)
            if p < protein * 0.95:
                low_p.append(p)
            if k < t * 0.95:
                low_k.append(k)
            elif k > t * 1.05:
                high_k.append(k)
    notes = []
    if low_p:
        words = [w for k, w in (("kjott", "kjøtt"), ("fisk", "fisk"), ("melk", "melk"), ("egg", "egg"), ("soya", "soya"))
                 if k in exclude and not (k == "fisk" and "kjott" in exclude)]
        what = ("uten " + (" og ".join(words) if len(words) < 3 else ", ".join(words[:-1]) + " og " + words[-1])) if words \
            else "med vanlige porsjoner"
        notes.append(f"Proteinmålet er vanskelig å nå {what}: dagene gir rundt {_r5(sum(low_p) / len(low_p))} g")
    if low_k:
        notes.append(f"Så mye mat er vanskelig å få plass til i måltidene: dagene gir rundt {50 * round(sum(low_k) / len(low_k) / 50)} kcal")
    elif high_k and not low_p:  # (over because of the protein: the protein note says it)
        notes.append(f"Dagene gir rundt {50 * round(sum(high_k) / len(high_k) / 50)} kcal, litt over målet, selv med små porsjoner")
    return notes


def _day_plan(menu, snack, kcal, protein, evenings=(False, True)):
    lunches, dinners = menu["lunches"], menu["dinners"]
    for evening in evenings:
        tpls = [menu["breakfast"], snack] + lunches + dinners + ([menu["evening"]] if evening else [])
        w = [1, 1] + [1 / len(lunches)] * len(lunches) + [1 / len(dinners)] * len(dinners) + ([1] if evening else [])
        sp, se = _solve(_parts(tpls, w), kcal, protein, e_max=E_EVENING if not evening else E_MAX)
        if se < E_EVENING or evening or len(evenings) == 1:
            return (sp, se), evening


def build_meals(week, kcal, protein, exclude=None, other="", wk=0, pack="NORDIC"):
    """Meals for each day of the week + shopping list, scaled so every day hits kcal (±5 %) and protein.
    Same rounded meal on several days is listed once with all its days. wk: menu week 0-3."""
    menu = menu_for(exclude, other, lean=protein * 4 / kcal > 0.27, wk=wk, need=protein * 4 / kcal, pack=pack)
    BREAKFAST, LUNCHES, DINNERS, EVENING = menu["breakfast"], menu["lunches"], menu["dinners"], menu["evening"]
    SNACK_TRAIN, SNACK_REST = menu["snack_train"], menu["snack_rest"]
    names = [d.get("day") or DAYS[i] for i, d in enumerate(week[:7])] or list(DAYS)
    rest = [_rest_day(d) for d in week[:7]] or [False] * 7
    n_train = rest.count(False)
    f_rest = 1 - SPLIT * n_train / len(rest)
    target = {True: kcal * f_rest, False: kcal * (f_rest + SPLIT)}
    p_day = protein * 1.02
    meals = {}
    evening = _day_plan(menu, SNACK_TRAIN, max(target.values()), p_day)[1]

    def add(meal, day):
        key = json.dumps([meal["name"], meal["ingredients"]], ensure_ascii=False)
        meals.setdefault(key, meal)["days"].append(day)

    for i, name in enumerate(names):
        r = rest[i]
        snack = SNACK_REST if r else SNACK_TRAIN
        sp, se = _day_plan(menu, snack, target[r], p_day, (evening,))[0]
        fixed = [_make(t, sp, se) for t in [BREAKFAST, LUNCHES[i % len(LUNCHES)], snack] + ([EVENING] if evening else [])]
        dinner = DINNERS[i % len(DINNERS)]
        k_left = target[r] - sum(m["kcal"] for m in fixed)
        p_left = p_day - sum(m["protein_g"] for m in fixed)
        din = _make(dinner, *_solve(_parts([dinner]), k_left, p_left))
        for j in (2, 1, 0):
            k_gap = target[r] - sum(m["kcal"] for m in fixed) - din["kcal"]
            p_gap = p_day - sum(m["protein_g"] for m in fixed) - din["protein_g"]
            if abs(k_gap) <= 0.03 * target[r] and p_gap <= 0.03 * p_day:
                break
            tpl = [BREAKFAST, LUNCHES[i % len(LUNCHES)], snack][j]
            m = fixed[j]
            fixed[j] = _make(tpl, *_solve(_parts([tpl]), m["kcal"] + k_gap, m["protein_g"] + max(p_gap, 0), p_max=2.5, e_min=0.3))
        tpls = [BREAKFAST, LUNCHES[i % len(LUNCHES)], snack] + ([EVENING] if evening else []) + [dinner]
        day = _fix_day(fixed + [din], tpls, target[r], protein, kcal)
        k_dev, p_dev = _dev(day, target[r], protein)
        if k_dev < -0.05 or p_dev < -0.05:
            # 0.2.111: still more than 5 % short: too little kcal -> the evening meal and a second snack, and energy parts
            # up to 4×; too little protein -> bigger legume/tofu/soy portions. Kept only when the day gets better.
            extra = []
            if k_dev < -0.05:
                ex2 = menu.get("snack_extra")
                extra = ([] if evening else [EVENING]) + ([ex2] if ex2 and ex2["name"] != snack["name"] else [])
            if p_dev < -0.05:
                _CAPS[0] = {**MAXG, **BIG_LEGUMES}
            try:
                day2 = _fix_day(day[:-1] + [_make(t, sp, se) for t in extra] + day[-1:], tpls[:-1] + extra + tpls[-1:],
                                target[r], protein, kcal, e_top=4.0 if k_dev < -0.05 else 3.0)
            finally:
                _CAPS[0] = MAXG
            if _score(day2, target[r], protein) < _score(day, target[r], protein) \
                    and abs(_dev(day2, target[r], protein)[0]) <= max(0.05, abs(k_dev)):  # not more protein for too much kcal
                day = day2
        for m in day:
            add(m, name)
    order = {"Frokost": 0, "Lunsj": 1, "Mellommåltid": 2, "Etter trening": 2, "Middag": 3, "Kveldsmat": 4}
    out = sorted(meals.values(), key=lambda m: order.get(m["slot"], 9))
    shopping = _shopping(out)
    for m in out:
        # grams per portion stay in the plan (0.2.54), so the shopping list can be made for the days left this week
        m["grams"] = {k: round(v, 1) for k, v in m["_g"].items()}
        m.pop("_g", None)
        m.pop("_f", None)
    return out, shopping


def shopping_for_days(meals, days):
    """Shopping list for only the given days (0.2.54): each meal counts once for every one of its days in `days`."""
    picked = []
    days = days if isinstance(days, (list, tuple, set)) else []
    for m in meals if isinstance(meals, list) else []:
        if not isinstance(m, dict) or not isinstance(m.get("grams"), dict):
            continue
        ds = [d for d in (m.get("days") if isinstance(m.get("days"), list) else []) if isinstance(d, str) and d in days]
        if ds:
            # items no longer in the food table (old saved plans) are left out instead of failing the whole list (0.2.59);
            # 0.2.111: grams that are not a number >= 0 and ingredients that are not {"item": …} are skipped too
            g = {k: _num_or(v, -1) for k, v in m["grams"].items() if isinstance(k, str) and k in ING}
            ings = m.get("ingredients") if isinstance(m.get("ingredients"), list) else []
            picked.append({"_g": {k: v for k, v in g.items() if v >= 0}, "days": ds,
                           "ingredients": [i for i in ings if isinstance(i, dict) and isinstance(i.get("item"), str) and i["item"] in ING]})
    return _shopping(picked)


def _shopping(meals):
    total = {}
    for m in meals:
        for item, g in m["_g"].items():
            total[item] = total.get(item, 0) + g * len(m["days"])
    for m in meals:
        for i in m["ingredients"]:
            if i["item"] not in m["_g"]:
                total.setdefault(i["item"], None)
    out = {s: [] for s in SECTIONS}
    for item, g in total.items():
        unit = ING[item][3]
        if g is None or (isinstance(unit, tuple) and unit[0] in ("ss", "ts")):
            amt = "1 stk" if item == "Sitron" else "hvis tom"
        elif item in PACKS:
            size, word = PACKS[item]
            n = -(-g // size)
            amt = f"{n:g} {word if n == 1 else word + ('r' if word.endswith('e') else 'er')}"  # pakke → pakker, boks → bokser
        elif unit == "dl":
            amt = f"{_num(-(-g // 500) / 2)} liter"
        elif isinstance(unit, tuple) and unit[0] == "skive":
            amt = f"{_num(-(-g // 375) / 2)} brød"
        elif isinstance(unit, tuple):
            amt = f"{-(-g // unit[1]):g} stk"
        elif -(-g // 50) * 50 >= 1000:  # also 951–999 g, which rounds up to «1000 g» (0.2.54: shown as kg)
            amt = f"{_num(-(-g // 100) / 10)} kg"
        else:
            amt = f"{-(-g // 50) * 50:g} g"
        out[ING[item][2]].append({"item": item, "amount": amt})
    return [{"section": s, "items": items} for s, items in out.items() if items]


def tips_for(exclude):
    """Short food tips (Helsedirektoratet kostråd) + one tip for what the user leaves out."""
    ex = set(exclude or [])
    tips = ["Grønnsaker, frukt eller bær til hvert måltid",
            "Bønner, linser eller kikerter et par ganger i uka" if ex & {"fisk", "kjott"} else "Fisk til middag 2–3 ganger i uka",
            "Drikk vann til måltidene og sov minst 7 timer"]
    extra = [("kjott", "Vegetar: ta B12-tilskudd, og spis bønner, linser og tofu."),
             ("fisk", "Uten fisk: rapsolje, valnøtter og chiafrø gir omega-3. Vurder vitamin D-tilskudd."),
             ("melk", "Uten melk: velg plantedrikk med kalsium."),
             ("laktose", "Laktose: velg laktosefrie varer. Hard gulost er nesten laktosefri."),
             ("gluten", "Glutenfritt: havre bare når den er merket glutenfri.")]
    tips += [t for k, t in extra if k in ex][:1]
    return tips


def weeks_to(payload):
    """Plan weeks from the plan start (the day after it was made; sent by the app) to the goal date."""
    g = payload.get("goal") if isinstance(payload, dict) and isinstance(payload.get("goal"), dict) else {}  # 0.2.111
    try:
        end = date.fromisoformat(str(g.get("date") or "")[:10])  # null date: ongoing goal (0.2.59)
        try:
            start = date.fromisoformat(str(payload.get("start") or ""))
        except ValueError:
            start = date.today()
        monday = start - timedelta(days=start.weekday())  # weeks change on Mondays, like the app (0.2.61)
        return max(1, -(-((end - monday).days + 1) // 7))
    except ValueError:
        return 12


# ---------------------------------------------------------------- run goal: long-run ladder (0.2.9)
# Same rules as runPlan() in static/suggest.js (keep the two in step):
# - no runs over 2 km lately: Couch to 5K first (NHS 9 weeks; 11 here with the two light weeks), then build from 5 km
# - the long run grows under 10 % a week (Frandsen 2025, Garmin-RUNSAFE: no run over 10 % longer than the longest in 30 days), every 4th week is a light week (eget valg)
# - peak long run: the goal itself up to 10 km; 19 km for a half; 32 km for a marathon; 60 % (max 50 km) for ultra
# - taper before the goal day: 1 week (≤ 21 km), 2 weeks (marathon), 3 weeks (ultra); the last week is the goal run
C25K_WEEKS = L.C25K_WEEK.index(9) + 1  # plan weeks until Couch to 5K week 9 (light weeks included)


HALF_KM, FULL_KM = 21.5, 42.5  # 0.2.111: 21.1 is a half and 42.2 a marathon (the limits were 21 and 42); same in suggest.js


def run_peak(target):
    # 0.2.111: never longer than the goal (25 km -> 25, not 32), and an ultra never below the marathon's 32 km
    return target if target <= 10 else min(target, 19) if target <= HALF_KM else min(target, 32) if target <= FULL_KM \
        else min(max(32, round(target * 0.6)), 50)


def run_taper(target):
    return 1 if target <= HALF_KM else 2 if target <= FULL_KM else 3


def run_ladder(target, start_km, weeks):
    """One entry per plan week: {"mode": "c25k"|"build", "lt_km": km or None, "label": str}."""
    target = min(max(1.0, _num_or(target, 5.0)), 250.0)  # 0.2.111: text, NaN and inf -> safe numbers
    start_km = min(max(0.0, _num_or(start_km, 0.0)), 250.0)
    weeks = int(min(max(1, _num_or(weeks, 12)), 520))
    c25k = C25K_WEEKS if start_km < 2 else 0
    s0 = 5.0 if c25k else max(3.0, start_km)
    peak, taper = run_peak(target), run_taper(target)
    out = [{"mode": "c25k", "lt_km": None, "label": ""} for _ in range(c25k)]
    if c25k and target <= 5:  # Couch to 5K ends with 5 km / 30 min: that is the goal run
        out[-1]["label"] = "Måluke"
        return out + [{"mode": "c25k", "lt_km": None, "label": ""} for _ in range(max(0, weeks - len(out)))]
    build_weeks = max(1, weeks - c25k - taper)
    km, n, top = min(peak, s0), 0, 0  # 0.2.111: the first build week is capped at the peak too
    build = []
    while len(build) < build_weeks:
        n += 1
        if n % 4 == 0:  # light week
            build.append({"mode": "build", "lt_km": round(km * 0.8), "label": "Lett uke"})
            continue
        km = min(peak, km * 1.1) if build else km
        lt = round(km)
        if top and lt > max(int(top * 1.1), top + 1):  # 0.2.111: the rounded km never more than 10 % (under 10 km:
            lt = max(int(top * 1.1), top + 1)  # 1 km) over the longest so far, and the ladder goes on from there
            km = float(lt)
        top = max(top, lt)
        build.append({"mode": "build", "lt_km": lt, "label": ""})
    out += build
    for i in range(taper, 0, -1):
        last = i == 1
        # 0.2.111: the taper is cut from the longest run actually planned, not the planned peak
        out.append({"mode": "build", "lt_km": round(target) if last else round(top * (0.5 + 0.2 * (i - 1) / max(1, taper - 1))),
                    "label": "Måluke" if last else "Nedtrapping"})
    return out


def food_exclude(payload):
    ex = payload.get("exclude")
    ex = [str(k) for k in ex if str(k) in EXCLUDE] if isinstance(ex, list) else []
    other = payload.get("excludeOther")
    return ex, (other.strip()[:200] if isinstance(other, str) else "")


# ================================================================ texts (rule-based Norwegian templates)
GOAL_WORD = {"weight": "vektnedgang", "strength": "å bli sterkere", "run": "å løpe lenger", "health": "bedre helse"}


def week_note(goal, phase, n, days, amount=None):
    if phase == "intro":
        return "Start rolig – du skal kunne prate under øktene."  # the session count is in the caption (counts only days from the start)
    if phase == "build1":
        return "Øk litt denne uka: et par ganger mer per øvelse, eller litt lengre turer."
    if phase == "deload":
        return "Lett uke: færre sett og kortere turer, så kroppen henter seg inn."
    if phase == "test":
        km = min(float(amount or 5), 10) if str(amount or "").replace(".", "", 1).isdigit() else 5
        return {"run": f"Testuke: løp {km:g} km i rolig fart og kjenn hvor langt du har kommet.",
                "strength": "Testuke: tell hvor mange knebøy og armhevinger du klarer, og sammenlign med uke 1.",
                "weight": "Testuke: vei deg og se hvor langt du har kommet. Det viktigste er å holde det gående.",
                }.get(goal, "Testuke: kjenn etter hvor mye lettere øktene går enn i uke 1.")
    return "Nå bygger vi: stopp når du føler du klarer 2–3 til, og øk litt når det går lett." if phase == "build2" \
        else "Siste harde uker: hold det jevnt – nå kommer formen."


# ================================================================ the plan
def local_plan(payload):
    # 0.2.111: a payload, goal or profile that is not a dict (or a goal type that is not text) gets the defaults
    payload = payload if isinstance(payload, dict) else {}
    g = payload.get("goal") if isinstance(payload.get("goal"), dict) else {}
    goal = g.get("type", "health")
    goal = goal if isinstance(goal, str) and goal in L.TEMPLATES else "health"
    prof = payload.get("profile") if isinstance(payload.get("profile"), dict) else {}
    days = int(min(6, max(2, _num_or(prof.get("days"), 3) or 3)))
    place = "none" if prof.get("equipment") == "none" else "gym"
    flags, mode, notice, plager, active = health_of(payload)
    level = level_of(payload, mode, active)
    age = _body(prof)[3]
    ctx = {"goal": goal, "level": level, "days": days, "place": place, "flags": flags, "mode": mode,
           "plager": plager, "old": age >= 65}
    cycle = [{"n": i + 1, "label": L.CYCLE[i][0], "note": week_note(goal, L.CYCLE[i][2], i + 1, days, g.get("amount")),
              "week": build_week(ctx, i)} for i in range(len(L.CYCLE))]
    cycle[12]["n"] = None  # light week used only when the plan runs past 12 weeks
    run = {}
    if goal == "run":
        target, start_km = _num_or(g.get("amount"), 0) or 5.0, _num_or(g.get("startKm"), 0)
        target = target if target > 0 else 5.0
        # after Couch to 5K (or for runners already past 2 km) the weeks follow the build template with long runs
        ctx_b = {**ctx, "level": "mid"} if level == "nyb" else ctx
        run = {"run_weeks": run_ladder(target, start_km, weeks_to(payload)),
               "cycle_b": [{"n": i + 1, "label": L.CYCLE[i][0], "note": "", "week": build_week(ctx_b, i)} for i in range(len(L.CYCLE))]}
    t = targets(goal, prof, days)
    exclude, other = food_exclude(payload)
    week = cycle[0]["week"]
    # four week menus in turn (0.2.68); "meals"/"shopping" stay week 1 for older app versions
    pack = pack_of(payload.get("region"), payload.get("lang"))  # 0.2.111: the food of the phone's country
    menus = [build_meals(week, t["kcal"], t["protein_g"], exclude, other, wk, pack) for wk in range(N_MENUS)]
    meals, shopping = menus[0]
    t["notes"] = t["notes"] + food_notes([m for m, _ in menus], week, t["kcal"], t["protein_g"], exclude)  # 0.2.111
    lvl_word = "middels" if level == "mid" else "nybegynner"
    summary = (f"Plan for {GOAL_WORD[goal]}: {days} økter i uka, nivå {lvl_word}, "
               f"{'hjemme' if place == 'none' else 'på treningssenter'}. Uke 4 og 8 er lette uker.")
    return {
        "lang": LANG, "source": "library", "region": str(payload.get("region") or ""), "pack": pack, "sources": sources_for(pack, payload.get("region")),
        "exclude": exclude, "excludeOther": other,
        "health": {"plager": plager, "mode": mode}, "notice": notice,
        "equipment": place, "level": level, "days": days, "goalType": goal,
        "summary": summary, "weeks": weeks_to(payload),
        "coach_note": cycle[0]["note"],
        "today": {"nutrition": {"title": "Protein i hvert måltid", "kcal": t["kcal"]}},
        "week": week, "cycle": cycle, "cycle_repeat": L.REPEAT, **run,
        "easy": easy_day(ctx),
        "nutrition": {"kcal": t["kcal"], "protein_g": t["protein_g"], "carbs_g": t["carbs_g"], "fat_g": t["fat_g"],
                      "meals": meals, "menus": [m for m, _ in menus], "tips": tips_for(exclude),
                      "basis": {k: t[k] for k in ("ree", "pal", "floor", "gkg", "basis_kg", "notes")}},
        "shopping": shopping, "shopping_weeks": [s for _, s in menus],
        "today_index": date.today().weekday(),
    }


def rules():
    return [{"area": a, "text": t, "src": s, "url": u, "own": not u} for a, t, s, u in L.RULES]
