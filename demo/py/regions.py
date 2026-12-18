"""Regional food packs: the food people actually buy and eat in each part of the world.
Pure data (no logic). NORDIC = today's food (no changes). The other packs swap Norwegian-only items for the local
everyday equivalent (SWAPS), leave out meals that make no sense there (DROP) and add well-known local dishes (DISHES).
All names and steps are Norwegian bokmål (the app translates them on screen), like library.py.

ING values: kcal and protein per 100 g from the cited food composition table (USDA FoodData Central = FDC, the common
reference; UK CoFID, ANSES-Ciqual, BLS where they are the local table). "≈" = rounded to the table's level.
The engine must merge ING, TAGS, PACKS_SIZE, MAXG, RED_MEAT and FATTY_FISH into its own tables for _kind() and portions.
DROP names are the library names (before the region's word swaps).
"""
from library import R

PACKS = ["NORDIC", "WEU", "SEU", "UKI", "NAM", "LAT", "EEU", "MENA", "SAS", "EAS", "SEA", "AFR"]

PACK_OF = {
    # NORDIC: Norway, Sweden, Denmark, Finland, Iceland (+ Faroe Islands, Greenland, Åland, Svalbard)
    "NO": "NORDIC", "SE": "NORDIC", "DK": "NORDIC", "FI": "NORDIC", "IS": "NORDIC", "FO": "NORDIC", "GL": "NORDIC",
    "AX": "NORDIC", "SJ": "NORDIC",
    # WEU: German-speaking countries, Benelux, France
    "DE": "WEU", "AT": "WEU", "CH": "WEU", "LI": "WEU", "NL": "WEU", "BE": "WEU", "LU": "WEU", "FR": "WEU", "MC": "WEU",
    # SEU: Spain, Italy, Portugal, Greece (+ Malta, Cyprus and the micro-states)
    "ES": "SEU", "IT": "SEU", "PT": "SEU", "GR": "SEU", "MT": "SEU", "CY": "SEU", "AD": "SEU", "SM": "SEU", "VA": "SEU",
    # EEU: Central and Eastern Europe, the Baltics and the Balkans (+ Georgia, Armenia): tvorog/twaróg, kefir,
    # buckwheat, beetroot, cabbage, rye bread
    "PL": "EEU", "CZ": "EEU", "SK": "EEU", "HU": "EEU", "RO": "EEU", "BG": "EEU", "UA": "EEU", "BY": "EEU", "RU": "EEU",
    "MD": "EEU", "EE": "EEU", "LV": "EEU", "LT": "EEU", "RS": "EEU", "HR": "EEU", "SI": "EEU", "BA": "EEU", "ME": "EEU",
    "MK": "EEU", "AL": "EEU", "XK": "EEU", "GE": "EEU", "AM": "EEU",
    # MENA: the Middle East and North Africa (+ Azerbaijan and Central Asia: lamb, flatbread, rice, yoghurt). Halal: no pork
    "TR": "MENA", "SA": "MENA", "AE": "MENA", "QA": "MENA", "KW": "MENA", "BH": "MENA", "OM": "MENA", "IQ": "MENA",
    "IR": "MENA", "JO": "MENA", "LB": "MENA", "SY": "MENA", "IL": "MENA", "PS": "MENA", "YE": "MENA", "EG": "MENA",
    "LY": "MENA", "TN": "MENA", "DZ": "MENA", "MA": "MENA", "EH": "MENA", "SD": "MENA", "MR": "MENA",
    "AZ": "MENA", "KZ": "MENA", "UZ": "MENA", "KG": "MENA", "TJ": "MENA", "TM": "MENA",
    # SAS: South Asia (+ Afghanistan). No beef, no pork
    "IN": "SAS", "PK": "SAS", "BD": "SAS", "LK": "SAS", "NP": "SAS", "BT": "SAS", "MV": "SAS", "AF": "SAS",
    # EAS: East Asia
    "CN": "EAS", "JP": "EAS", "KR": "EAS", "KP": "EAS", "TW": "EAS", "HK": "EAS", "MO": "EAS", "MN": "EAS",
    # SEA: Southeast Asia. Whole pack without pork (Indonesia, Malaysia and Brunei are mostly Muslim)
    "ID": "SEA", "MY": "SEA", "SG": "SEA", "TH": "SEA", "VN": "SEA", "PH": "SEA", "KH": "SEA", "LA": "SEA", "MM": "SEA",
    "BN": "SEA", "TL": "SEA",
    # AFR: Africa south of the Sahara (South Africa stays in UKI)
    "NG": "AFR", "GH": "AFR", "KE": "AFR", "ET": "AFR", "TZ": "AFR", "UG": "AFR", "CM": "AFR", "CI": "AFR", "SN": "AFR",
    "RW": "AFR", "ZM": "AFR", "ZW": "AFR", "MZ": "AFR", "AO": "AFR", "BJ": "AFR", "BF": "AFR", "BI": "AFR", "BW": "AFR",
    "CD": "AFR", "CF": "AFR", "CG": "AFR", "CV": "AFR", "DJ": "AFR", "ER": "AFR", "GA": "AFR", "GM": "AFR", "GN": "AFR",
    "GQ": "AFR", "GW": "AFR", "KM": "AFR", "LR": "AFR", "LS": "AFR", "MG": "AFR", "ML": "AFR", "MU": "AFR", "MW": "AFR",
    "NA": "AFR", "NE": "AFR", "RE": "AFR", "SC": "AFR", "SL": "AFR", "SO": "AFR", "SS": "AFR", "ST": "AFR", "SZ": "AFR",
    "TD": "AFR", "TG": "AFR", "YT": "AFR",
    # UKI: UK, Ireland (+ Crown dependencies, Gibraltar, and Australia/New Zealand/South Africa with UK-style shops)
    "GB": "UKI", "IE": "UKI", "IM": "UKI", "JE": "UKI", "GG": "UKI", "GI": "UKI", "AU": "UKI", "NZ": "UKI", "ZA": "UKI",
    # NAM: USA, Canada (+ US territories and Bermuda)
    "US": "NAM", "CA": "NAM", "PR": "NAM", "GU": "NAM", "VI": "NAM", "AS": "NAM", "MP": "NAM", "UM": "NAM", "BM": "NAM",
    # LAT: Mexico, Central America, the Caribbean and South America
    "MX": "LAT", "GT": "LAT", "BZ": "LAT", "SV": "LAT", "HN": "LAT", "NI": "LAT", "CR": "LAT", "PA": "LAT",
    "CU": "LAT", "DO": "LAT", "HT": "LAT", "JM": "LAT", "TT": "LAT", "BS": "LAT", "BB": "LAT", "LC": "LAT", "VC": "LAT",
    "GD": "LAT", "AG": "LAT", "DM": "LAT", "KN": "LAT", "AW": "LAT", "CW": "LAT", "BQ": "LAT", "SX": "LAT",
    "CO": "LAT", "VE": "LAT", "EC": "LAT", "PE": "LAT", "BO": "LAT", "CL": "LAT", "AR": "LAT", "UY": "LAT", "PY": "LAT",
    "BR": "LAT", "GY": "LAT", "SR": "LAT", "GF": "LAT",
}

# fallback for countries not in PACK_OF (the phone's language)
PACK_BY_LANG = {"nb": "NORDIC", "nn": "NORDIC", "no": "NORDIC", "sv": "NORDIC", "da": "NORDIC", "fi": "NORDIC",
                "is": "NORDIC", "en": "UKI", "fr": "WEU", "de": "WEU", "nl": "WEU", "es": "LAT",
                "pt": "LAT", "it": "SEU", "el": "SEU",
                "pl": "EEU", "ru": "EEU", "uk": "EEU", "be": "EEU", "cs": "EEU", "sk": "EEU", "hu": "EEU", "ro": "EEU",
                "bg": "EEU", "sr": "EEU", "hr": "EEU", "bs": "EEU", "sl": "EEU", "mk": "EEU", "sq": "EEU", "lt": "EEU",
                "lv": "EEU", "et": "EEU", "ka": "EEU", "hy": "EEU",
                "tr": "MENA", "ar": "MENA", "fa": "MENA", "he": "MENA", "az": "MENA", "kk": "MENA", "uz": "MENA",
                "ky": "MENA", "tk": "MENA", "tg": "MENA",
                "hi": "SAS", "bn": "SAS", "ur": "SAS", "ta": "SAS", "te": "SAS", "mr": "SAS", "gu": "SAS", "kn": "SAS",
                "ml": "SAS", "pa": "SAS", "ne": "SAS", "si": "SAS", "dv": "SAS", "ps": "SAS",
                "zh": "EAS", "ja": "EAS", "ko": "EAS", "mn": "EAS",
                "id": "SEA", "ms": "SEA", "th": "SEA", "vi": "SEA", "tl": "SEA", "km": "SEA", "lo": "SEA",
                "my": "SEA", "fil": "SEA",  # 0.2.111: Filipino
                "sw": "AFR", "am": "AFR", "yo": "AFR", "ha": "AFR", "ig": "AFR", "zu": "AFR", "so": "AFR", "rw": "AFR",
                "mg": "AFR", "wo": "AFR"}

# ---------------------------------------------------------------- new items
# item: (kcal per 100 g, protein g per 100 g, shop section, unit) - same format as plan_local.ING
ING = {
    "Gresk yoghurt (0 % fett)": (59, 10.2, "Meieri og egg", "g"),        # FDC 330137 Yogurt, Greek, plain, nonfat (61/10.3; FNDDS 2705424: 59/10.3)
    "Laktosefri gresk yoghurt": (59, 10.2, "Meieri og egg", "g"),        # FDC 330137 (same milk, lactase added)
    "Laktosefri kvarg": (67, 12, "Meieri og egg", "g"),                  # BLS Speisequark mager ≈ (lactase added)
    "Gouda lett": (270, 29, "Meieri og egg", "g"),                       # BLS Gouda 30 % Fett i. Tr. ≈
    "Mozzarella (lett)": (254, 24.3, "Meieri og egg", "g"),              # FDC 170847 Mozzarella, part skim milk
    "Cheddar (lett)": (309, 27.4, "Meieri og egg", "g"),                 # USDA SR Cheese, cheddar, reduced fat (309/27.35)
    "Queso fresco": (299, 18.1, "Meieri og egg", "g"),                   # FDC 172223 Cheese, fresh, queso fresco
    "Lysingfilet": (76, 17, "Kjøtt og fisk", "g"),                       # hake fillet, raw ≈ (labels 73–92 / 17–18; Ciqual not checked directly)
    "Tilapiafilet": (96, 20.1, "Kjøtt og fisk", "g"),                    # FDC 175176 Tilapia, raw
    "Sardiner i tomat": (186, 20.9, "Tørrvarer", "g"),                   # FDC 175140 Sardine, canned in tomato sauce
    "Mager storfedeig (5 % fett)": (137, 21.4, "Kjøtt og fisk", "g"),    # FDC 171790 Beef, ground, 95 % lean / 5 % fat, raw
    "Kalkundeig": (150, 18.7, "Kjøtt og fisk", "g"),                     # FDC 172850 Turkey, ground, 93 % lean / 7 % fat, raw
    "Bakte bønner (boks)": (94, 4.8, "Tørrvarer", "g"),                  # FDC 175182 Beans, baked, canned, plain or vegetarian (CoFID ≈ 84/4.9)
    "Brune linser (tørre)": (352, 24.6, "Tørrvarer", "g"),               # FDC 172420 Lentils, raw
    "Havrekjeks": (441, 10, "Brød og korn", ("stk", 12, 1)),             # UK CoFID 2021 Oatcakes, plain, retail ≈ (453/9.3)
    "Riskaker": (387, 8.2, "Brød og korn", ("stk", 9, 1)),               # FDC 170250 Rice cakes, brown rice, plain, unsalted
    "Grove kavringer": (400, 12, "Brød og korn", ("stk", 10, 1)),        # Ciqual Biscotte complète ≈ (fette biscottate / tostadas integrales)
    "Fullkornsburgerbrød": (269, 12.4, "Brød og korn", ("stk", 60, 1)),  # FDC 174090 Rolls, hamburger or hot dog, whole wheat
    "Sennep": (60, 3.7, "Tørrvarer", None),                              # FDC 172234 Mustard, prepared, yellow (text only)
    "Aubergine": (25, 1, "Frukt og grønt", "g"),                         # FDC 169228 Eggplant, raw
    "Papaya": (43, 0.5, "Frukt og grønt", "g"),                          # FDC 169926 Papayas, raw
    # EEU
    "Tvorog (mager)": (99, 19.8, "Meieri og egg", "g"),                  # IŻŻ (Polish table, Kunachowicz) Ser twarogowy chudy ≈ (no ID)
    "Kefir": (52, 3.6, "Meieri og egg", "dl"),                          # FDC 2705394 Kefir (FNDDS: 52/3.59)
    "Rugbrød": (259, 8.5, "Brød og korn", ("skive", 35, 1)),            # FDC 172684 Bread, rye
    "Bokhvetegryn": (346, 11.7, "Brød og korn", "g"),                   # FDC 170685 Buckwheat groats, roasted, dry
    "Rødbeter": (43, 1.6, "Frukt og grønt", "g"),                       # FDC 169145 Beets, raw
    "Lett rømme": (136, 3.5, "Meieri og egg", "g"),                     # FDC 173443 Sour cream, light
    # MENA
    "Labneh": (165, 7, "Meieri og egg", "g"),                           # labneh (strained yoghurt): not in FDC; label level ≈ 150–180 kcal / 6–8 g (no ID)
    "Fullkornspita": (262, 9.8, "Brød og korn", ("stk", 60, 0.5)),      # FDC 174916 Bread, pita, whole-wheat
    "Lammekjøtt (magert)": (134, 20.2, "Kjøtt og fisk", "g"),           # FDC 172508 Lamb, cubed for stew or kabob (leg and shoulder), lean only, raw
    "Dadler": (282, 2.5, "Frukt og grønt", "g"),                        # FDC 171726 Dates, deglet noor
    # SAS
    "Roti (atta, fullkorn)": (299, 7.9, "Brød og korn", ("stk", 40, 1)),  # FDC 174075 Bread, chapati or roti, whole wheat, commercially prepared, frozen
    "Basmatiris": (365, 7.1, "Brød og korn", "g"),                      # FDC 169756 Rice, white, long-grain, regular, raw, unenriched (basmati = long-grain)
    "Paneer": (299, 15.9, "Meieri og egg", "g"),                        # FDC 2705740 Cheese, paneer (FNDDS: 299/15.86)
    "Kyllingdeig": (143, 17.4, "Kjøtt og fisk", "g"),                   # FDC 171116 Chicken, ground, raw
    "Makrellfilet": (205, 18.6, "Kjøtt og fisk", "g"),                  # FDC 175119 Fish, mackerel, Atlantic, raw
    # EAS
    "Soba (bokhvetenudler)": (336, 14.4, "Brød og korn", "g"),          # FDC 168906 Noodles, japanese, soba, dry
    "Misopasta": (198, 12.8, "Tørrvarer", None),                        # FDC 172442 Miso (text only, like soy sauce)
    "Wakame (tang)": (45, 3, "Tørrvarer", None),                        # FDC 170496 Seaweed, wakame, raw (text only)
    # SEA
    "Tempeh": (192, 20.3, "Kjøtt og fisk", "g"),                        # FDC 174272 Tempeh
    "Mango": (60, 0.8, "Frukt og grønt", "g"),                          # FDC 169910 Mangos, raw
    # AFR
    "Maismel (hvitt)": (362, 8.1, "Brød og korn", "g"),                 # FDC 169750 Cornmeal, whole-grain, white
    "Kokebananer": (122, 1.3, "Frukt og grønt", "g"),                   # FDC 169130 Plantains, yellow, raw
    "Kassava": (160, 1.4, "Frukt og grønt", "g"),                       # FDC 169985 Cassava, raw
    "Svartøyebønner (boks)": (116, 6.9, "Tørrvarer", "g"),              # FDC 2644293 Blackeye pea, canned, drained and rinsed
    "Peanøtter": (567, 25.8, "Tørrvarer", "g"),                         # FDC 172430 Peanuts, all types, raw
}

TAGS = {
    "Gresk yoghurt (0 % fett)": {"melk", "laktose"}, "Laktosefri gresk yoghurt": {"melk"}, "Laktosefri kvarg": {"melk"},
    "Gouda lett": {"melk"}, "Cheddar (lett)": {"melk"},          # hard cheese: almost no lactose (like Norvegia)
    "Mozzarella (lett)": {"melk"}, "Queso fresco": {"melk"},      # under 1 g lactose in a 20–40 g portion
    "Lysingfilet": {"fisk"}, "Tilapiafilet": {"fisk"}, "Sardiner i tomat": {"fisk"},
    "Mager storfedeig (5 % fett)": {"kjott"}, "Kalkundeig": {"kjott"},
    "Havrekjeks": {"gluten"}, "Grove kavringer": {"gluten"}, "Fullkornsburgerbrød": {"gluten"},
    "Tvorog (mager)": {"melk", "laktose"}, "Kefir": {"melk", "laktose"}, "Lett rømme": {"melk", "laktose"},
    "Labneh": {"melk", "laktose"}, "Paneer": {"melk", "laktose"},  # fresh cheese: keeps some lactose (2–3 g per 100 g)
    "Rugbrød": {"gluten"}, "Fullkornspita": {"gluten"}, "Roti (atta, fullkorn)": {"gluten"}, "Soba (bokhvetenudler)": {"gluten"},
    "Lammekjøtt (magert)": {"kjott"}, "Kyllingdeig": {"kjott"}, "Makrellfilet": {"fisk"},
    "Misopasta": {"soya", "gluten"},  # barley miso (mugi) has gluten
    "Tempeh": {"soya"}, "Peanøtter": {"peanotter"},
}

PACKS_SIZE = {"Bakte bønner (boks)": (415, "boks"), "Sardiner i tomat": (125, "boks"), "Havrekjeks": (250, "pakke"),
              "Riskaker": (130, "pakke"), "Grove kavringer": (300, "pakke"),
              "Tvorog (mager)": (250, "pakke"), "Bokhvetegryn": (500, "pakke"), "Lett rømme": (300, "boks"),
              "Labneh": (250, "boks"), "Dadler": (250, "pakke"), "Paneer": (200, "pakke"), "Soba (bokhvetenudler)": (250, "pakke"),
              "Tempeh": (200, "pakke"), "Svartøyebønner (boks)": (250, "boks"), "Peanøtter": (200, "pose")}

# for the engine's portion limits and dinner kinds (library.RED_MEAT / FATTY_FISH / plan_local.MAXG)
MAXG = {"Gresk yoghurt (0 % fett)": 400, "Laktosefri gresk yoghurt": 400, "Laktosefri kvarg": 450, "Gouda lett": 60,
        "Mozzarella (lett)": 60, "Cheddar (lett)": 60, "Queso fresco": 60, "Lysingfilet": 300, "Tilapiafilet": 300,
        "Sardiner i tomat": 125, "Mager storfedeig (5 % fett)": 200, "Kalkundeig": 200, "Bakte bønner (boks)": 300,
        "Brune linser (tørre)": 100, "Tvorog (mager)": 400, "Kefir": 500, "Labneh": 80, "Lammekjøtt (magert)": 250,
        "Paneer": 150, "Kyllingdeig": 200, "Makrellfilet": 250, "Tempeh": 250, "Svartøyebønner (boks)": 300, "Peanøtter": 40}
RED_MEAT = {"Mager storfedeig (5 % fett)", "Lammekjøtt (magert)"}
FATTY_FISH = {"Sardiner i tomat", "Makrellfilet"}

# ---------------------------------------------------------------- swaps per region
_GY = "Gresk yoghurt (0 % fett)"
_KVARG = (_GY, [("kvargen", "yoghurten"), ("kvarg", "gresk yoghurt")])
_SKYR = (_GY, [("skyren", "yoghurten"), ("skyr", "gresk yoghurt")])
_KESAM = ("Laktosefri gresk yoghurt", [("laktosefri kesam", "laktosefri gresk yoghurt")])
_BEEF = ("Mager storfedeig (5 % fett)", [])
_GF_CRISP = ("Riskaker", [("glutenfritt knekkebrød", "riskaker"), ("knekkebrødet", "riskakene"), ("knekkebrød", "riskaker")])
_RUSK = ("Grove kavringer", [("knekkebrødet", "kavringene"), ("knekkebrød", "kavringer")])
_SARD = ("Sardiner i tomat", [("makrell i tomat", "sardiner i tomat")])
_CC_GY = (_GY, [("cottage cheese", "gresk yoghurt")])  # cottage cheese is rare outside Europe/America; on bread it is dropped
_RICECAKE = ("Riskaker", [("knekkebrødet", "riskakene"), ("knekkebrød", "riskaker")])
_PORK_CHICKEN = ("Kyllingfilet", [("ferdig i ovnen i 10–12 min", "ferdig i ovnen i 15 min, til den er gjennomstekt"),
                                  ("svinefileten", "kyllingfileten"), ("svinefilet", "kyllingfilet")])
_TILAPIA = ("Tilapiafilet", [("torsken", "tilapiaen"), ("torsk", "tilapia")])
_MACKEREL_SALMON = ("Makrellfilet", [("laksen", "makrellen"), ("laks", "makrell")])
_MACKEREL_TROUT = ("Makrellfilet", [("ørreten", "makrellen"), ("ørret", "makrell")])
_MINCE_CH = ("Kyllingdeig", [("kjøttet er brunt", "kyllingdeigen er gjennomstekt"), ("kjøttdeigen", "kyllingdeigen"),
                             ("kjøttdeig", "kyllingdeig"), ("kjøttbollene", "kyllingbollene"), ("kjøttboller", "kyllingboller")])


def _fish(item, word, defin):
    """Swap for a Norwegian fish: (new item, words for sei, hyse and fiskekaker -> the new fish)."""
    return {
        "Seifilet": (item, [("seigryte", word + "gryte"), ("seien", defin), ("sei", word)]),
        "Hysefilet": (item, [("hysen", defin), ("hyse", word)]),
        "Fiskekaker": (item, [("fiskekakene", defin), ("fiskekaker", word)]),
    }


SWAPS = {
    "NORDIC": {},
    "WEU": {  # quark, skyr, Knäckebrot, Seelachs (= sei) and mackerel in tomato are everyday here
        "Norvegia lett": ("Gouda lett", []),
        "Laktosefri kesam": ("Laktosefri kvarg", [("laktosefri kesam", "laktosefri kvarg")]),
        "Hysefilet": ("Torskefilet", [("hysen", "torsken"), ("hyse", "torsk")]),
        "Fiskekaker": ("Seifilet", [("fiskekakene", "seien"), ("fiskekaker", "sei")]),
        "Karbonadedeig": _BEEF,
    },
    "SEU": {  # hake is the everyday white fish; sardines in tomato; olive oil; rusks (fette biscottate / tostadas)
        "Kvarg": _KVARG, "Skyr naturell": _SKYR, "Laktosefri kesam": _KESAM,
        "Norvegia lett": ("Mozzarella (lett)", []),
        **_fish("Lysingfilet", "lysing", "lysingen"),
        "Makrell i tomat": _SARD,
        "Knekkebrød (grovt)": _RUSK, "Glutenfritt knekkebrød": _GF_CRISP,
        "Karbonadedeig": _BEEF,
        "Rapsolje": ("Olivenolje", []),
    },
    "UKI": {  # skyr, haddock, coley (= sei) and mackerel in tomato sauce are in every big supermarket
        "Kvarg": _KVARG, "Laktosefri kesam": _KESAM,
        "Norvegia lett": ("Cheddar (lett)", []),
        "Fiskekaker": ("Hysefilet", [("fiskekakene", "hysen"), ("fiskekaker", "hyse")]),
        "Knekkebrød (grovt)": ("Havrekjeks", [("knekkebrødet", "havrekjeksene"), ("knekkebrød", "havrekjeks")]),
        "Glutenfritt knekkebrød": _GF_CRISP,
        "Karbonadedeig": _BEEF,
    },
    "NAM": {  # skyr (Icelandic-style) is common; cod and tilapia are the everyday white fish
        "Kvarg": _KVARG, "Laktosefri kesam": _KESAM,
        "Norvegia lett": ("Cheddar (lett)", []),
        "Seifilet": ("Tilapiafilet", [("seigryte", "tilapiagryte"), ("seien", "tilapiaen"), ("sei", "tilapia")]),
        "Hysefilet": ("Torskefilet", [("hysen", "torsken"), ("hyse", "torsk")]),
        "Fiskekaker": ("Torskefilet", [("fiskekakene", "torsken"), ("fiskekaker", "torsk")]),
        "Makrell i tomat": _SARD,
        "Knekkebrød (grovt)": ("Riskaker", [("knekkebrødet", "riskakene"), ("knekkebrød", "riskaker")]),
        "Glutenfritt knekkebrød": _GF_CRISP,
        "Karbonadedeig": _BEEF,
    },
    "LAT": {  # corn tortilla instead of bread, tilapia, sardinas en tomate, queso fresco, pan tostado integral
        "Kvarg": _KVARG, "Skyr naturell": _SKYR, "Laktosefri kesam": _KESAM,
        "Norvegia lett": ("Queso fresco", []),
        "Fetaost": ("Queso fresco", [("fetaost", "queso fresco"), ("feta", "queso fresco")]),
        **_fish("Tilapiafilet", "tilapia", "tilapiaen"),
        "Torskefilet": ("Tilapiafilet", [("torsken", "tilapiaen"), ("torsk", "tilapia")]),
        "Makrell i tomat": _SARD,
        # wholegrain bread stays (sold everywhere, and the usual bread in Brazil, Chile and Argentina)
        "Glutenfritt brød": ("Maistortilla", [("glutenfritt brød", "maistortilla"), ("brødet", "tortillaene")]),
        "Pitabrød": ("Hvetetortilla", [("pitabrødet", "tortillaen"), ("pitabrød", "hvetetortilla")]),
        "Knekkebrød (grovt)": _RUSK, "Glutenfritt knekkebrød": _GF_CRISP,
        "Karbonadedeig": _BEEF,
    },
    "EEU": {  # tvorog/twaróg instead of kvarg and skyr, rye bread, Gouda-type cheese, cod (crispbread is sold everywhere)
        "Kvarg": ("Tvorog (mager)", [("kvargen", "tvorogen"), ("kvarg", "tvorog")]),
        "Skyr naturell": ("Tvorog (mager)", [("skyren", "tvorogen"), ("skyr", "tvorog")]),
        "Laktosefri kesam": ("Laktosefri kvarg", [("laktosefri kesam", "laktosefri kvarg")]),
        "Norvegia lett": ("Gouda lett", []),
        "Grovbrød": ("Rugbrød", [("grovbrødet", "rugbrødet"), ("grovbrød", "rugbrød")]),
        **_fish("Torskefilet", "torsk", "torsken"),
        "Seifilet": ("Torskefilet", [("seigryte", "torskegryte"), ("seien", "torsken"), ("sei", "torsk")]),  # torske-, not torsk-
        "Karbonadedeig": _BEEF,
    },
    "MENA": {  # halal: no pork. Whole-wheat pita for bread, white cheese (feta), tilapia, sardines, lamb
        "Svinefilet": ("Lammekjøtt (magert)", [("svinefileten", "lammefileten"), ("svinefilet", "lammefilet")]),
        "Kokt skinke": ("Kalkunpålegg", [("skinke", "kalkun")]),
        "Kvarg": _KVARG, "Skyr naturell": _SKYR, "Laktosefri kesam": _KESAM,
        "Norvegia lett": ("Fetaost", [("revet ost", "smuldret fetaost"), ("ost", "fetaost")]),
        "Grovbrød": ("Fullkornspita", [("grovbrødet", "pitaen"), ("grovbrød", "fullkornspita"), ("brødskivene", "pitaen")]),
        "Knekkebrød (grovt)": ("Fullkornspita", [("knekkebrødet", "pitaen"), ("knekkebrød", "fullkornspita")]),
        "Glutenfritt knekkebrød": _GF_CRISP,
        **_fish("Tilapiafilet", "tilapia", "tilapiaen"), "Torskefilet": _TILAPIA,
        "Makrell i tomat": _SARD,
        "Karbonadedeig": _BEEF,
    },
    "SAS": {  # no beef, no pork: chicken mince and chicken; roti for bread; paneer for feta and ham; tilapia and mackerel
        "Svinefilet": _PORK_CHICKEN,
        "Kokt skinke": ("Paneer", [("skinke", "paneer")]),
        "Karbonadedeig": _MINCE_CH, "Kjøttdeig": _MINCE_CH,
        "Kvarg": _KVARG, "Skyr naturell": _SKYR, "Laktosefri kesam": _KESAM, "Cottage cheese": _CC_GY,
        "Fetaost": ("Paneer", [("fetaost", "paneer"), ("feta", "paneer")]),
        "Grovbrød": ("Roti (atta, fullkorn)", [("grovbrødet", "rotien"), ("grovbrød", "roti"), ("brødskivene", "rotiene"),
                                               ("brødet", "rotien")]),
        "Knekkebrød (grovt)": ("Roti (atta, fullkorn)", [("knekkebrødet", "rotien"), ("knekkebrød", "roti")]),
        "Glutenfritt knekkebrød": _GF_CRISP,
        **_fish("Tilapiafilet", "tilapia", "tilapiaen"), "Torskefilet": _TILAPIA,
        "Laksefilet": _MACKEREL_SALMON, "Ørretfilet": _MACKEREL_TROUT,
        "Makrell i tomat": _SARD,
    },
    "EAS": {  # soy drink instead of milk, yoghurt instead of quark/skyr/cottage cheese, rice crackers, cod
        "Kvarg": _KVARG, "Skyr naturell": _SKYR, "Laktosefri kesam": _KESAM, "Cottage cheese": _CC_GY,
        "Lettmelk": ("Soyadrikk", [("melken", "soyadrikken"), ("lettmelk", "soyadrikk"), ("melk", "soyadrikk")]),
        "Knekkebrød (grovt)": _RICECAKE, "Glutenfritt knekkebrød": _GF_CRISP,
        "Seifilet": ("Torskefilet", [("seigryte", "torskegryte"), ("seien", "torsken"), ("sei", "torsk")]),
        "Hysefilet": ("Torskefilet", [("hysen", "torsken"), ("hyse", "torsk")]),
    },
    "SEA": {  # no pork in the whole pack; tilapia, mackerel, sardines in tomato; fresh mango and papaya; rice crackers
        "Svinefilet": _PORK_CHICKEN,
        "Kokt skinke": ("Kyllingpålegg", [("skinke", "kylling")]),
        "Kvarg": _KVARG, "Skyr naturell": _SKYR, "Laktosefri kesam": _KESAM, "Cottage cheese": _CC_GY,
        "Knekkebrød (grovt)": _RICECAKE, "Glutenfritt knekkebrød": _GF_CRISP,
        **_fish("Tilapiafilet", "tilapia", "tilapiaen"), "Torskefilet": _TILAPIA,
        "Ørretfilet": _MACKEREL_TROUT,
        "Makrell i tomat": _SARD,
        "Frossen mango": ("Mango", []),
        "Kiwi": ("Papaya", [("skrell og skjær kiwiene i biter", "skjær papayaen i biter"), ("kiwiene", "papayaen"),
                            ("kiwi", "papaya")]),
    },
    "AFR": {  # tilapia, mackerel and sardines; sliced brown bread instead of crispbread; chicken instead of pork
        "Svinefilet": _PORK_CHICKEN,
        "Kvarg": _KVARG, "Skyr naturell": _SKYR, "Laktosefri kesam": _KESAM, "Cottage cheese": _CC_GY,
        "Knekkebrød (grovt)": ("Grovbrød", [("knekkebrødet", "brødet"), ("knekkebrød", "grovbrød")]),
        "Glutenfritt knekkebrød": ("Glutenfritt brød", [("knekkebrødet", "brødet"), ("knekkebrød", "brød")]),
        **_fish("Tilapiafilet", "tilapia", "tilapiaen"), "Torskefilet": _TILAPIA,
        "Laksefilet": _MACKEREL_SALMON, "Ørretfilet": _MACKEREL_TROUT,
        "Makrell i tomat": _SARD,
        "Karbonadedeig": _BEEF,
    },
}

# replacements for the new items when the user does not eat one of their groups (like plan_local.SWAPS)
_YOGS = lambda w: [("Laktosefri gresk yoghurt", [(w, "laktosefri gresk yoghurt")]),
                   ("Soyayoghurt naturell", [(w, "soyayoghurt"), ("yoghurten", "soyayoghurten"), ("yoghurt", "soyayoghurt")]),
                   ("Havreyoghurt naturell", [(w, "havreyoghurt"), ("yoghurten", "havreyoghurten"), ("yoghurt", "havreyoghurt")]),
                   ("Kokosyoghurt naturell", [(w, "kokosyoghurt"), ("yoghurten", "kokosyoghurten"), ("yoghurt", "kokosyoghurt")])]
_PLANT_YOG = [("Soyayoghurt naturell", [("laktosefri gresk yoghurt", "soyayoghurt"), ("laktosefri kvarg", "soyayoghurt"),
                                        ("yoghurten", "soyayoghurten"), ("yoghurt", "soyayoghurt"), ("kvargen", "soyayoghurten")]),
              ("Havreyoghurt naturell", [("laktosefri gresk yoghurt", "havreyoghurt"), ("laktosefri kvarg", "havreyoghurt"),
                                         ("yoghurten", "havreyoghurten"), ("yoghurt", "havreyoghurt"), ("kvargen", "havreyoghurten")])]
_CHEESE = lambda w: [("Avokado", ([(w, "avokado")] if w else []) + [("revet ost", "avokado i biter"), ("ost", "avokado"), ("smuldre", "fordel")])]  # avocado is spread, not crumbled
# 0.2.111: «fisken», «fisk» and «Fisketaco» follow the swap too, and chicken gets the time it needs
_DONE = ", til den er gjennomstekt"
_FISH_ALT = lambda w, d: [("Kyllingfilet", [("fisketaco med " + w + " og", "kyllingtaco med"), (w + "gryte", "kyllinggryte"),
                                            (d, "kyllingen"), (w, "kylling"), ("fisketaco", "kyllingtaco"),
                                            ("fisken", "kyllingen"), ("fisk", "kylling"),
                                            ("3 min på hver side", "5–6 min på hver side" + _DONE),
                                            ("3–4 min på hver side", "5–6 min på hver side" + _DONE),
                                            ("4–5 min på hver side", "6–7 min på hver side" + _DONE),
                                            ("stek 10–12 min til", "stek 20 min til" + _DONE),
                                            ("stek 12–15 min til", "stek 20 min til" + _DONE),
                                            ("la den trekke i 6–8 min under lokk og", "la den trekke under lokk i 15 min" + _DONE + ", og"),
                                            ("la den trekke i 6–8 min under lokk", "la den trekke under lokk i 15 min" + _DONE),
                                            ("la den trekke i 6–8 min", "la den trekke i 15 min" + _DONE),
                                            ("la det trekke i 5–6 min", "la det trekke i 10 min, til kyllingen er gjennomstekt")]),
                          ("Tofu naturell", [("fisketaco med " + w + " og", "tofutaco med"), (w + "gryte", "tofugryte"), (d, "tofuen"),
                                             (w, "tofu"), ("fisketaco", "tofutaco"), ("fisken", "tofuen"), ("fisk", "tofu")])]
# 0.2.111: dry red lentils are cooked before they are shaped or browned; the dish names follow (Linseburgere, Linsechili …)
_LENTIL_COOK = "Kok linsene møre i 15 min, la dem renne godt av og mos dem grovt"
_MINCE_ALT = [("Røde linser", [("Bland kalkundeigen med", _LENTIL_COOK + ", og bland dem med"),
                               ("Form kjøttdeigen til en burger", _LENTIL_COOK + ", og form dem til en burger"),
                               ("Form kjøttdeigen til karbonader", _LENTIL_COOK + ", og form dem til linsekaker"),
                               ("Form kjøttdeigen til små boller og brun dem", _LENTIL_COOK + ", form små boller og brun dem"),
                               ("Stek kalkundeigen, løk og paprika", "Stek løk og paprika"),
                               ("Ha i tomater, skyllede bønner", "Ha i linsene, tomater, 2 dl vann, skyllede bønner"),
                               ("Stek kjøttdeig, løk og gulrot i oljen. Ha i ertene og 1 dl vann",
                                "Stek løk og gulrot i oljen. Ha i linsene, ertene og 3 dl vann"),
                               ("og kok i 10 min", "og kok i 15 min"),
                               ("Ha i tomatene og la sausen småkoke", "Ha i tomatene og 2 dl vann og la sausen småkoke"),
                               ("tomater og 1 dl vann", "tomater og 3 dl vann"),
                               ("Hamburger av mager kjøttdeig", "Linseburger"), ("kalkunburgere", "linseburgere"),
                               ("kalkunchili", "linsechili"), ("karbonader", "linsekaker"),
                               ("kjøttbollene", "linsebollene"), ("kjøttboller", "linseboller"),
                               ("kjøttdeigen", "linsene"), ("kalkundeigen", "linsene"), ("kjøttdeig", "linser"),
                               ("kalkundeig", "linser"), ("kjøttet er brunt", "løken er myk"), ("kjøttet", "linsene")])]

ALLERGY_SWAPS = {
    "Gresk yoghurt (0 % fett)": _YOGS("gresk yoghurt"),
    "Laktosefri gresk yoghurt": _PLANT_YOG,
    "Laktosefri kvarg": _PLANT_YOG,
    "Gouda lett": _CHEESE(""), "Cheddar (lett)": _CHEESE(""), "Mozzarella (lett)": _CHEESE("mozzarella"),
    "Queso fresco": _CHEESE("queso fresco"),
    "Lysingfilet": _FISH_ALT("lysing", "lysingen"), "Tilapiafilet": _FISH_ALT("tilapia", "tilapiaen"),
    "Sardiner i tomat": [("Hummus", [("sardiner i tomat", "hummus"), ("sardinene", "hummusen")])],
    "Mager storfedeig (5 % fett)": _MINCE_ALT, "Kalkundeig": _MINCE_ALT,
    "Havrekjeks": [("Riskaker", [("havrekjeksene", "riskakene"), ("havrekjeks", "riskaker")])],
    "Grove kavringer": [("Riskaker", [("kavringene", "riskakene"), ("kavringer", "riskaker")])],
    "Fullkornsburgerbrød": [("Glutenfritt brød", [("burgerbrødene", "brødskivene"), ("burgerbrød", "glutenfritt brød")])],
    "Tvorog (mager)": [("Laktosefri kvarg", [("tvorogen", "kvargen"), ("tvorog", "laktosefri kvarg")])]
                      + [(a, [("tvorogen", w + "en"), ("tvorog", w)]) for a, w in
                         (("Soyayoghurt naturell", "soyayoghurt"), ("Havreyoghurt naturell", "havreyoghurt"),
                          ("Kokosyoghurt naturell", "kokosyoghurt"))],
    "Kefir": [("Laktosefri lettmelk", [("kefiren", "melken"), ("kefir", "laktosefri melk")]),
              ("Soyadrikk", [("kefiren", "soyadrikken"), ("kefir", "soyadrikk")]),
              ("Havredrikk", [("kefiren", "havredrikken"), ("kefir", "havredrikk")])],
    "Lett rømme": [("Laktosefri gresk yoghurt", [("lett rømme", "laktosefri yoghurt"), ("rømmen", "yoghurten"), ("rømme", "yoghurt")]),
                   ("Soyayoghurt naturell", [("lett rømme", "soyayoghurt"), ("rømmen", "soyayoghurten"), ("rømme", "soyayoghurt")]),
                   ("Havreyoghurt naturell", [("lett rømme", "havreyoghurt"), ("rømmen", "havreyoghurten"), ("rømme", "havreyoghurt")])],
    "Labneh": [("Laktosefri gresk yoghurt", [("labnehen", "yoghurten"), ("labneh", "laktosefri gresk yoghurt")]),
               ("Hummus", [("labnehen", "hummusen"), ("labneh", "hummus")])],
    "Paneer": [("Tofu naturell", [("paneeren", "tofuen"), ("paneer", "tofu")]),
               ("Kikerter (boks)", [("paneer-bhurji", "kikert-bhurji"), ("smuldre paneeren", "mos kikertene grovt"),
                                    ("smuldre paneer", "strø kikerter"), ("paneer i terninger", "skyllede kikerter"),
                                    ("paneeren", "kikertene"), ("paneer", "kikerter")])],
    "Rugbrød": [("Glutenfritt brød", [("rugbrødet", "brødet"), ("rugbrød", "glutenfritt brød")])],
    "Fullkornspita": [("Glutenfritt brød", [("fullkornspitaen", "brødet"), ("pitaen", "brødet"), ("fullkornspita", "glutenfritt brød")])],
    "Roti (atta, fullkorn)": [("Glutenfritt brød", [("rotiene", "brødskivene"), ("rotien", "brødet"), ("roti", "glutenfritt brød")])],
    "Soba (bokhvetenudler)": [("Risnudler", [("sobanudlene", "risnudlene"), ("sobanudler", "risnudler")])],
    "Misopasta": [("Salt og pepper", [("misolaks", "laks"), ("smør misopasta tynt på laksen", "krydre laksen med salt og pepper")])],
    # vegetarian: tofu for lamb (skewers and curry work the same way); chicken mince has no swap (like Karbonadedeig)
    "Lammekjøtt (magert)": [("Tofu naturell", [("lammefileten", "tofuen"), ("lammefilet", "tofu"), ("lammespydene", "tofuspydene"),
                                               ("lammespyd", "tofuspyd"), ("lammekarri", "tofukarri"), ("lammet", "tofuen"),
                                               ("lam", "tofu")])],
    "Makrellfilet": _FISH_ALT("makrell", "makrellen"),
    "Tempeh": [("Kikerter (boks)", [("tempeh i skiver", "skyllede kikerter"), ("tempehen", "kikertene"), ("tempeh", "kikerter")])],
    "Peanøtter": [("Gresskarkjerner", [("peanøttene", "gresskarkjernene"), ("peanøtter", "gresskarkjerner")])],
}

# meals that make no sense in the region (library names)
DROP = {
    "NORDIC": set(),
    "WEU": set(),
    "SEU": {"Svinefilet med poteter, rødkål og eple"},
    "UKI": set(),
    "NAM": {"Svinefilet med poteter, rødkål og eple"},
    "LAT": {"Svinefilet med poteter, rødkål og eple", "Grovbrød med peanøttsmør og banan",
            "Grovbrød med røkt laks og eggerøre", "Potetsalat med røkt laks og egg"},
}
_PORK_DISH = {"Svinefilet med poteter, rødkål og eple"}
_SMOKED = {"Grovbrød med røkt laks og eggerøre", "Potetsalat med røkt laks og egg"}
_MEX = {"Taco med maistortilla", "Burrito med svarte bønner og ris"}
_CC_BREAD = {"Knekkebrød med cottage cheese og tomat", "Grovbrød med egg og cottage cheese",
             "Knekkebrød med cottage cheese og et glass melk", "Grovbrød med skinke, cottage cheese og kiwi"}
_CHEESE_BREAD = {"Grovbrød med kalkun, ost og grønnsaker", "Matpakke med kalkun, ost og eple", "Et glass melk og grovbrød med ost"}
_COLD_CUTS = {"Knekkebrød med kalkun og eple", "Knekkebrød med kalkun og agurk", "Grovbrød med kalkun og banan",
              "Knekkebrød med kyllingpålegg og banan", "Knekkebrød med kyllingpålegg og paprika"}
_FETA = {"Quinoasalat med kikerter og feta", "Bulgursalat med hvite bønner og feta", "Frittata med poteter, spinat og feta"}
_COUSCOUS = {"Couscoussalat med kylling", "Kylling med couscous og ovnsgrønnsaker"}
DROP.update({
    "EEU": set(),
    "MENA": _PORK_DISH | _SMOKED | _MEX,
    # beef dishes that do not work with chicken (a steak, karbonader) are left out
    "SAS": _PORK_DISH | _SMOKED | _MEX | _CC_BREAD | _CHEESE_BREAD | _COLD_CUTS | _COUSCOUS
           | {"Biff med ovnspoteter og sopp", "Karbonader med poteter og erter", "Laksewok med nudler"},
    "EAS": _PORK_DISH | _MEX | _CC_BREAD | _CHEESE_BREAD | _COLD_CUTS | _FETA | _COUSCOUS
           | {"Et glass melk og grovbrød med ost"},
    "SEA": _PORK_DISH | _SMOKED | _MEX | _CC_BREAD | _CHEESE_BREAD | _COLD_CUTS | _FETA | _COUSCOUS,
    # Omelett med skinke left out too, so the pack has no pork at all (much of West and East Africa is Muslim)
    "AFR": _PORK_DISH | _SMOKED | _MEX | _CC_BREAD | _CHEESE_BREAD | _COLD_CUTS | _FETA | _COUSCOUS
           | {"Omelett med skinke og spinat", "Laksewok med nudler"},
})

# ---------------------------------------------------------------- local dishes
DISHES = {
    "NORDIC": {},
    "WEU": {
        "BREAKFASTS": [
            R("Frokost", "Birchermüsli med kvarg og eple", 5,
              [("Havregryn", 50, "e"), ("Kvarg", 150, "p"), ("Lettmelk", 100, "e"), ("Eple", 120, "f"), ("Valnøtter", 10, "f")],
              ["Bland havregryn, melk og kvarg kvelden før og sett det i kjøleskapet.",
               "Riv eplet grovt og rør det inn om morgenen. Strø nøtter over."]),
        ],
        "LUNCHES": [
            R("Lunsj", "Linsesuppe med poteter og gulrot", 35,
              [("Brune linser (tørre)", 70, "p"), ("Poteter", 150, "e"), ("Grovbrød", 40, "e"), ("Gulrøtter", 80, "f"),
               ("Løk", 50, "f"), ("Rapsolje", 5, "f")],
              ["Stek hakket løk mykt i oljen.", "Ha i linser, poteter og gulrot i terninger og 6 dl vann med litt buljong. Kok i 25 min.",
               "Smak til med salt, pepper og en skvett eddik. Spis brødet til. Kan fryses i porsjoner."]),
        ],
        "DINNERS": [
            R("Middag", "Sei i sennepssaus med poteter og erter", 25,
              [("Seifilet", 170, "p"), ("Poteter", 250, "e"), ("Grønne erter (frosne)", 100, "f"), ("Lettmelk", 100, "f"),
               ("Sennep", "1 ss", "f"), ("Rapsolje", 5, "f")],
              ["Kok potetene i 20 min.", "Stek seien i oljen, 3–4 min på hver side, og ta den ut.",
               "Kok opp melken med sennepen i samme panne og smak til med salt og pepper. Varm ertene og server alt sammen."]),
            R("Middag", "Kyllingfrikassé med sopp, erter og ris", 30,
              [("Kyllingfilet", 150, "p"), ("Fullkornsris", 60, "e"), ("Champignon", 80, "f"), ("Grønne erter (frosne)", 60, "f"),
               ("Lettmelk", 100, "f"), ("Løk", 40, "f"), ("Rapsolje", 5, "f")],
              ["Kok risen etter anvisningen.", "Stek kylling i biter, løk og sopp i oljen til kyllingen er gjennomstekt.",
               "Ha i melk og erter, kok i 5 min og smak til med salt, pepper og litt sitron. Server med risen."]),
            R("Middag", "Ratatouille med hvite bønner og bulgur", 35,
              [("Hvite bønner (boks)", 150, "p"), ("Bulgur", 60, "e"), ("Aubergine", 100, "f"), ("Squash", 100, "f"),
               ("Paprika", 80, "f"), ("Hakkede tomater (boks)", 200, "f"), ("Olivenolje", 10, "f")],
              ["Kok bulguren i 10–12 min.", "Skjær aubergine, squash og paprika i terninger og stek dem i oljen i 8 min.",
               "Ha i tomater og skyllede bønner, og la det småkoke i 15 min med litt timian. Server med bulguren."]),
            R("Middag", "Gulasj med poteter og paprika", 35,
              [("Biffkjøtt (storfe)", 150, "p"), ("Poteter", 250, "e"), ("Løk", 80, "f"), ("Paprika", 100, "f"),
               ("Hakkede tomater (boks)", 150, "f"), ("Rapsolje", 5, "f")],
              ["Skjær kjøttet i strimler og brun det i oljen. Ha i løk og paprika og stek 3 min til.",
               "Ha i tomater, 1 ss paprikapulver og 1 dl vann, og la det småkoke i 15 min.",
               "Kok potetene i 20 min og server med gulasjen."]),
        ],
    },
    "SEU": {
        "BREAKFASTS": [
            R("Frokost", "Grovbrød med tomat, skinke og egg", 10,
              [("Grovbrød", 80, "e"), ("Kokt skinke", 40, "p"), ("Egg", 60, "p"), ("Tomat", 100, "f"), ("Olivenolje", 5, "f")],
              ["Rist brødet og gni revet tomat over. Drypp med olje og litt salt.",
               "Kok egget i 8 min, avkjøl det i kaldt vann og skjær i skiver.", "Legg skinke og egg på brødet."]),
        ],
        "LUNCHES": [
            R("Lunsj", "Gresk salat med kikerter og feta", 10,
              [("Kikerter (boks)", 120, "p"), ("Fetaost", 40, "p"), ("Grovbrød", 40, "e"), ("Tomat", 150, "f"), ("Agurk", 100, "f"),
               ("Løk", 20, "f"), ("Olivenolje", 10, "f")],
              ["Skyll kikertene i kaldt vann.", "Skjær tomat, agurk og litt løk i biter og bland med kikertene.",
               "Legg feta på toppen, drypp med olje og strø over oregano. Spis brødet til."]),
            R("Lunsj", "Spansk potetomelett med salat", 30,
              [("Egg", 180, "p"), ("Poteter", 150, "e"), ("Løk", 50, "f"), ("Olivenolje", 10, "f"), ("Isbergsalat", 50, "f"),
               ("Tomat", 80, "f")],
              ["Skjær poteter og løk i tynne skiver og stek dem møre i oljen på lav varme i 15 min.",
               "Visp eggene med litt salt, bland inn potetene og hell alt tilbake i pannen.",
               "Stek på lav varme til omeletten har stivnet, snu den med en tallerken og stek 2 min til. Spis salat og tomat til."]),
        ],
        "DINNERS": [
            R("Middag", "Ovnsbakt lysing med poteter og paprika", 30,
              [("Lysingfilet", 180, "p"), ("Poteter", 250, "e"), ("Paprika", 100, "f"), ("Løk", 50, "f"), ("Olivenolje", 10, "f"),
               ("Sitron", "1/2", "f")],
              ["Sett ovnen på 200 °C. Skjær poteter, paprika og løk i skiver, vend i oljen og stek i 20 min.",
               "Legg lysingen på grønnsakene og stek 10–12 min til.", "Press sitron over og strø over persille."]),
            R("Middag", "Kylling med ris, paprika og erter", 30,
              [("Kyllingfilet", 140, "p"), ("Fullkornsris", 70, "e"), ("Paprika", 100, "f"), ("Grønne erter (frosne)", 60, "f"),
               ("Hakkede tomater (boks)", 100, "f"), ("Løk", 40, "f"), ("Olivenolje", 10, "f")],
              ["Stek kylling i biter, løk og paprika i oljen i 5 min.",
               "Ha i risen, tomatene, 1 ts paprikapulver og vann etter anvisningen på pakken. Kok under lokk til risen er mør.",
               "Rør inn ertene de siste 5 minuttene."]),
            R("Middag", "Pasta med bønner og tomat", 25,
              [("Hvite bønner (boks)", 150, "p"), ("Fullkornspasta", 70, "e"), ("Hakkede tomater (boks)", 200, "f"),
               ("Gulrøtter", 50, "f"), ("Løk", 40, "f"), ("Olivenolje", 10, "f")],
              ["Stek hakket løk og gulrot mykt i oljen.", "Ha i tomater, skyllede bønner og 3 dl vann, og kok i 10 min.",
               "Ha i pastaen og kok til den er mør, rør ofte. Smak til med salt, pepper og rosmarin."]),
            R("Middag", "Souvlaki med pitabrød og tzatziki", 25,
              [("Svinefilet", 150, "p"), ("Pitabrød", 70, "e"), ("Gresk yoghurt (0 % fett)", 60, "f"), ("Agurk", 80, "f"),
               ("Tomat", 80, "f"), ("Løk", 20, "f"), ("Olivenolje", 5, "f")],
              ["Skjær kjøttet i terninger, vend i oljen med oregano, salt og sitron, og træ på spyd.",
               "Stek spydene i en grillpanne i 8–10 min til kjøttet er gjennomstekt.",
               "Riv halve agurken og bland med yoghurten til tzatziki. Server i pitabrød med tomat, resten av agurken og løk."]),
        ],
    },
    "UKI": {
        "BREAKFASTS": [
            R("Frokost", "Bakte bønner og egg på grovbrød", 10,
              [("Bakte bønner (boks)", 200, "p"), ("Egg", 60, "p"), ("Grovbrød", 80, "e"), ("Tomat", 80, "f")],
              ["Varm bønnene i en kjele.", "Kok egget i 7–8 min, eller pocher det i vann som så vidt koker i 3 min.",
               "Rist brødet og legg bønner og egg på. Spis tomat til."]),
        ],
        "LUNCHES": [
            R("Lunsj", "Bakt potet med tunfisk og mais", 15,
              [("Poteter", 300, "e"), ("Tunfisk i vann (boks)", 100, "p"), ("Mais (boks)", 40, "f"),
               ("Gresk yoghurt (0 % fett)", 30, "f"), ("Isbergsalat", 40, "f")],
              ["Stikk hull i poteten og stek den i mikrobølgeovnen i 8–10 min (eller i ovnen på 200 °C i 1 time).",
               "Bland tunfisk, mais og yoghurt.", "Del poteten, fyll den med tunfiskblandingen og spis salat til."]),
        ],
        "DINNERS": [
            R("Middag", "Ovnsbakt hyse med potetbåter og erter", 30,
              [("Hysefilet", 180, "p"), ("Poteter", 250, "e"), ("Grønne erter (frosne)", 100, "f"), ("Rapsolje", 10, "f"),
               ("Sitron", "1/2", "f")],
              ["Sett ovnen på 220 °C. Del potetene i båter, vend i oljen og stek i 20 min.",
               "Legg hysen på brettet og stek 10–12 min til.", "Kok ertene i 3 min, gjerne mos dem lett. Press sitron over fisken."]),
            R("Middag", "Kalkunburgere med søtpotetbåter og salat", 35,
              [("Kalkundeig", 140, "p"), ("Søtpotet", 250, "e"), ("Isbergsalat", 50, "f"), ("Tomat", 80, "f"), ("Løk", 30, "f"),
               ("Rapsolje", 5, "f")],
              ["Sett ovnen på 220 °C. Skjær søtpoteten i båter, vend i oljen og stek i 25 min.",
               "Bland kalkundeigen med hakket løk, salt og pepper, form to burgere og stek dem 5 min på hver side.",
               "Server med båtene, salat og tomat."]),
            R("Middag", "Gjeterpai med linser", 40,
              [("Røde linser", 70, "p"), ("Poteter", 250, "e"), ("Lettmelk", 50, "f"), ("Gulrøtter", 80, "f"), ("Løk", 50, "f"),
               ("Hakkede tomater (boks)", 200, "f"), ("Rapsolje", 5, "f")],
              ["Kok potetene i 20 min og mos dem med melken.", "Stek løk og gulrot i oljen, ha i linser, tomater og 2 dl vann og kok i 15 min.",
               "Ha linsene i en ildfast form, legg mosen på toppen og stek på 200 °C i 15 min."]),
            R("Middag", "Cottage pie med grønnsaker", 45,
              [("Mager storfedeig (5 % fett)", 130, "p"), ("Poteter", 250, "e"), ("Lettmelk", 50, "f"), ("Gulrøtter", 80, "f"),
               ("Løk", 50, "f"), ("Grønne erter (frosne)", 60, "f"), ("Rapsolje", 5, "f")],
              ["Kok potetene i 20 min og mos dem med melken.",
               "Stek kjøttdeig, løk og gulrot i oljen. Ha i ertene og 1 dl vann med litt buljong, og kok i 10 min.",
               "Ha kjøttet i en ildfast form, legg mosen på toppen og stek på 200 °C i 15 min."]),
        ],
    },
    "NAM": {
        "BREAKFASTS": [
            R("Frokost", "Havregrøt over natten med gresk yoghurt og blåbær", 5,
              [("Havregryn", 50, "e"), ("Gresk yoghurt (0 % fett)", 150, "p"), ("Lettmelk", 100, "e"), ("Frosne blåbær", 100, "f"),
               ("Chiafrø", 5, "f")],
              ["Bland havregryn, yoghurt, melk og chiafrø i et glass kvelden før og sett det i kjøleskapet.", "Topp med blåbær om morgenen."]),
            R("Frokost", "Frokostburrito med egg og svarte bønner", 10,
              [("Egg", 120, "p"), ("Svarte bønner (boks)", 60, "p"), ("Hvetetortilla", 65, "e"), ("Tomat", 60, "f"),
               ("Paprika", 40, "f"), ("Rapsolje", 5, "f")],
              ["Stek paprika kort i oljen, ha i eggene og rør til de så vidt har stivnet.", "Varm de skyllede bønnene.",
               "Fyll lefsa med egg, bønner og tomat, og rull sammen."]),
        ],
        "LUNCHES": [
            R("Lunsj", "Cobbsalat med kylling og egg", 20,
              [("Kyllingfilet", 100, "p"), ("Egg", 60, "p"), ("Grovbrød", 40, "e"), ("Isbergsalat", 80, "f"), ("Tomat", 80, "f"),
               ("Avokado", 30, "f"), ("Olivenolje", 5, "f")],
              ["Stek kyllingen gjennom i 6–8 min (eller bruk rester) og kok egget i 8 min.",
               "Legg salat, tomat, avokado, kylling og egg i rader på et fat.", "Drypp olje og litt eddik over. Spis brødet til."]),
        ],
        "DINNERS": [
            R("Middag", "Fisketaco med tilapia og kålsalat", 20,
              [("Tilapiafilet", 150, "p"), ("Maistortilla", 60, "e"), ("Hvitkål", 80, "f"), ("Gresk yoghurt (0 % fett)", 30, "f"),
               ("Avokado", 30, "f"), ("Rapsolje", 5, "f"), ("Sitron", "1/2", "f")],
              ["Krydre fisken med spisskummen, salt og pepper, og stek den i oljen 3 min på hver side.",
               "Strimle kålen tynt og bland med yoghurten og litt sitron.", "Fyll tortillaene med fisk, kålsalat og avokado."]),
            R("Middag", "Kalkunchili med bønner og ris", 30,
              [("Kalkundeig", 120, "p"), ("Kidneybønner (boks)", 100, "p"), ("Fullkornsris", 50, "e"), ("Hakkede tomater (boks)", 200, "f"),
               ("Løk", 50, "f"), ("Paprika", 80, "f"), ("Mais (boks)", 50, "f"), ("Rapsolje", 5, "f")],
              ["Kok risen etter anvisningen.", "Stek kalkundeigen, løk og paprika i oljen med 1 ts chilikrydder.",
               "Ha i tomater, skyllede bønner og mais, kok i 15 min og server med risen."]),
            R("Middag", "Quinoabolle med svarte bønner, mais og avokado", 20,
              [("Svarte bønner (boks)", 150, "p"), ("Quinoa", 60, "e"), ("Mais (boks)", 50, "f"), ("Tomat", 80, "f"),
               ("Paprika", 50, "f"), ("Avokado", 30, "f")],
              ["Kok quinoaen i 12–15 min.", "Varm bønnene med litt spisskummen og salt.",
               "Legg quinoa, bønner, mais, tomat, paprika og avokado i en bolle og press over litt sitron."]),
            R("Middag", "Hamburger av mager kjøttdeig med salat", 25,
              [("Mager storfedeig (5 % fett)", 130, "p"), ("Fullkornsburgerbrød", 60, "e"), ("Isbergsalat", 40, "f"), ("Tomat", 80, "f"),
               ("Løk", 20, "f"), ("Gulrøtter", 100, "f"), ("Rapsolje", 5, "f")],
              ["Form kjøttdeigen til en burger med litt salt og pepper, og stek den i oljen 4–5 min på hver side.",
               "Rist burgerbrødet og legg på salat, burger, tomat og løk.", "Spis gulrotstaver til."]),
        ],
    },
    "LAT": {
        "BREAKFASTS": [
            R("Frokost", "Egg med bønner og maistortilla", 15,
              [("Egg", 120, "p"), ("Svarte bønner (boks)", 80, "p"), ("Maistortilla", 60, "e"), ("Hakkede tomater (boks)", 100, "f"),
               ("Løk", 20, "f"), ("Rapsolje", 5, "f")],
              ["Stek hakket løk i oljen, ha i tomatene og litt chili, og kok til en tykk saus.",
               "Stek eggene i en panne og varm bønnene.", "Legg egg og bønner på de varme tortillaene og hell sausen over."]),
            R("Frokost", "Papaya med gresk yoghurt og havregryn", 5,
              [("Gresk yoghurt (0 % fett)", 150, "p"), ("Papaya", 200, "f"), ("Havregryn", 30, "e"), ("Banan", 60, "e")],
              ["Skjær papaya og banan i biter.", "Topp yoghurten med frukt og havregryn, og press over litt lime."]),
        ],
        "LUNCHES": [
            R("Lunsj", "Ris, bønner og kylling med salat", 25,
              [("Kyllingfilet", 120, "p"), ("Svarte bønner (boks)", 100, "p"), ("Fullkornsris", 60, "e"), ("Tomat", 80, "f"),
               ("Isbergsalat", 40, "f"), ("Løk", 20, "f"), ("Rapsolje", 5, "f")],
              ["Kok risen etter anvisningen.", "Stek kyllingen gjennom i oljen i 6–8 min, og varm bønnene med litt hvitløk og salt.",
               "Server ris, bønner og kylling med salat, tomat og løk."]),
        ],
        "DINNERS": [
            R("Middag", "Tilapia i tomatsaus med ris", 25,
              [("Tilapiafilet", 170, "p"), ("Fullkornsris", 60, "e"), ("Hakkede tomater (boks)", 200, "f"), ("Løk", 50, "f"),
               ("Paprika", 60, "f"), ("Olivenolje", 10, "f")],
              ["Kok risen etter anvisningen.", "Stek løk og paprika mykt i oljen, ha i tomatene, oregano og litt chili, og kok i 5 min.",
               "Legg fisken i sausen og la den trekke i 6–8 min under lokk. Server med risen."]),
            R("Middag", "Kyllingfajitas med maistortilla", 20,
              [("Kyllingfilet", 140, "p"), ("Maistortilla", 60, "e"), ("Paprika", 120, "f"), ("Løk", 60, "f"), ("Avokado", 30, "f"),
               ("Rapsolje", 5, "f")],
              ["Skjær kylling, paprika og løk i strimler.", "Stek alt i oljen på høy varme i 6–8 min med spisskummen og chili.",
               "Fyll de varme tortillaene og topp med avokado og en skvett lime."]),
            R("Middag", "Linsegryte med poteter og gulrot", 35,
              [("Brune linser (tørre)", 70, "p"), ("Poteter", 150, "e"), ("Fullkornsris", 30, "e"), ("Gulrøtter", 80, "f"),
               ("Løk", 40, "f"), ("Hakkede tomater (boks)", 150, "f"), ("Rapsolje", 5, "f")],
              ["Kok risen etter anvisningen.", "Stek hakket løk mykt i oljen, ha i linser, poteter og gulrot i terninger, tomater og 5 dl vann.",
               "Kok i 25 min til linsene er møre, og server med risen."]),
            R("Middag", "Picadillo med ris", 30,
              [("Mager storfedeig (5 % fett)", 120, "p"), ("Fullkornsris", 50, "e"), ("Poteter", 100, "e"), ("Gulrøtter", 80, "f"),
               ("Hakkede tomater (boks)", 150, "f"), ("Løk", 40, "f"), ("Rapsolje", 5, "f")],
              ["Kok risen etter anvisningen.", "Stek kjøttdeig og løk i oljen til kjøttet er brunt.",
               "Ha i poteter og gulrot i små terninger, tomater og 1 dl vann, og kok i 15 min. Server med risen."]),
        ],
    },
    "EEU": {
        "BREAKFASTS": [
            R("Frokost", "Tvorog med blåbær og rugbrød", 5,
              [("Tvorog (mager)", 150, "p"), ("Frosne blåbær", 100, "f"), ("Rugbrød", 70, "e"), ("Agurk", 60, "f")],
              ["Rør tvorogen myk med en skvett vann og bland inn blåbærene.", "Spis rugbrød og agurk til."]),
            R("Frokost", "Bokhvetegrøt med egg og kefir", 15,
              [("Bokhvetegryn", 60, "e"), ("Egg", 120, "p"), ("Kefir", 200, "p"), ("Agurk", 60, "f")],
              ["Kok bokhveten i dobbelt så mye vann med litt salt i 12–15 min, til vannet er borte.",
               "Kok eggene i 8 min og avkjøl dem i kaldt vann.", "Spis grøten med egg og agurk, og drikk et glass kefir til."]),
        ],
        "LUNCHES": [
            R("Lunsj", "Borsjtsj med hvite bønner og rugbrød", 40,
              [("Hvite bønner (boks)", 150, "p"), ("Rødbeter", 150, "f"), ("Hvitkål", 100, "f"), ("Poteter", 100, "e"),
               ("Gulrøtter", 50, "f"), ("Løk", 40, "f"), ("Rugbrød", 35, "e"), ("Lett rømme", 30, "f"), ("Rapsolje", 5, "f")],
              ["Stek hakket løk og revet gulrot mykt i oljen.",
               "Ha i rødbeter og poteter i strimler, strimlet kål og 6 dl vann med litt buljong. Kok i 25 min.",
               "Ha i skyllede bønner, smak til med salt, pepper og en skvett eddik, og kok 5 min til.",
               "Server med en skje rømme og rugbrød. Kan fryses i porsjoner."]),
        ],
        "DINNERS": [
            R("Middag", "Torsk med bokhvete og rødbetsalat", 25,
              [("Torskefilet", 170, "p"), ("Bokhvetegryn", 60, "e"), ("Rødbeter", 150, "f"), ("Lett rømme", 30, "f"),
               ("Rapsolje", 5, "f"), ("Sitron", "1/2", "f")],
              ["Kok bokhveten i dobbelt så mye vann med litt salt i 12–15 min.", "Stek torsken i oljen, 3–4 min på hver side.",
               "Riv rødbetene grovt og bland med rømmen, litt sitron og salt. Server alt sammen."]),
            R("Middag", "Kylling med bokhvete, sopp og kålsalat", 25,
              [("Kyllingfilet", 150, "p"), ("Bokhvetegryn", 60, "e"), ("Champignon", 100, "f"), ("Hvitkål", 100, "f"),
               ("Løk", 40, "f"), ("Rapsolje", 10, "f")],
              ["Kok bokhveten i dobbelt så mye vann med litt salt i 12–15 min.",
               "Stek kylling i biter, løk og sopp i oljen til kyllingen er gjennomstekt, og vend inn bokhveten.",
               "Strimle kålen tynt og bland den med litt salt og en skvett eddik."]),
            R("Middag", "Bønnegryte (pasulj) med rugbrød", 35,
              [("Hvite bønner (boks)", 200, "p"), ("Rugbrød", 70, "e"), ("Gulrøtter", 60, "f"), ("Løk", 50, "f"),
               ("Paprika", 60, "f"), ("Hakkede tomater (boks)", 100, "f"), ("Rapsolje", 5, "f")],
              ["Stek hakket løk, gulrot og paprika mykt i oljen med 1 ts paprikapulver.",
               "Ha i skyllede bønner, tomater, 3 dl vann og et laurbærblad, og la det småkoke i 20 min.",
               "Smak til med salt og pepper, og spis rugbrød til."]),
            R("Middag", "Kålruletter med kjøttdeig og ris", 60,
              [("Mager storfedeig (5 % fett)", 130, "p"), ("Fullkornsris", 40, "e"), ("Poteter", 150, "e"), ("Hvitkål", 200, "f"),
               ("Hakkede tomater (boks)", 200, "f"), ("Løk", 40, "f")],
              ["Kok kålbladene i lettsaltet vann i 3–4 min til de er myke.",
               "Bland kjøttdeigen med ukokt ris, hakket løk, salt og pepper. Legg en skje på hvert blad og rull dem sammen.",
               "Legg rullene i en gryte, hell over tomatene og 2 dl vann, og la det småkoke under lokk i 45 min. Kok potetene og server til."]),
        ],
    },
    "MENA": {
        "BREAKFASTS": [
            R("Frokost", "Fullkornspita med labneh, egg og grønnsaker", 10,
              [("Egg", 120, "p"), ("Labneh", 40, "f"), ("Fullkornspita", 60, "e"), ("Tomat", 80, "f"), ("Agurk", 80, "f"),
               ("Olivenolje", 5, "f")],
              ["Kok eggene i 8 min, avkjøl dem i kaldt vann og del dem i to.",
               "Smør labneh på pitaen, drypp over litt olje og strø over za'atar eller tørket timian.", "Spis egg, tomat og agurk til."]),
        ],
        "LUNCHES": [
            R("Lunsj", "Mujaddara med yoghurt og salat", 35,
              [("Brune linser (tørre)", 60, "p"), ("Bulgur", 50, "e"), ("Gresk yoghurt (0 % fett)", 100, "p"), ("Løk", 80, "f"),
               ("Tomat", 80, "f"), ("Agurk", 80, "f"), ("Olivenolje", 10, "f")],
              ["Kok linsene i rikelig vann i 15 min.", "Ha i bulguren og kok 10–12 min til, til alt er mørt. Hell av vannet.",
               "Stek løken i strimler gyllen i oljen og legg den over. Server med yoghurt og tomat- og agurksalat."]),
        ],
        "DINNERS": [
            R("Middag", "Tilapia i marokkansk tomatsaus med poteter", 30,
              [("Tilapiafilet", 170, "p"), ("Poteter", 200, "e"), ("Paprika", 80, "f"), ("Tomat", 100, "f"), ("Løk", 40, "f"),
               ("Olivenolje", 10, "f"), ("Sitron", "1/2", "f")],
              ["Skjær poteter i tynne skiver og stek dem med løk og paprika i oljen i 10 min med 1 ts spisskummen og 1 ts paprikapulver.",
               "Ha i tomat i biter og 1 dl vann, legg tilapiaen på toppen og la det trekke under lokk i 10–12 min.",
               "Press sitron over og strø over persille eller koriander."]),
            R("Middag", "Kyllingshawarma i fullkornspita med yoghurtsaus", 25,
              [("Kyllingfilet", 150, "p"), ("Fullkornspita", 60, "e"), ("Gresk yoghurt (0 % fett)", 50, "f"), ("Tomat", 80, "f"),
               ("Agurk", 60, "f"), ("Løk", 30, "f"), ("Olivenolje", 5, "f")],
              ["Skjær kyllingen i tynne strimler og vend den i oljen med 1 ts spisskummen, 1 ts paprikapulver, litt kanel, salt og sitron.",
               "Stek kyllingen på høy varme i 6–8 min til den er gjennomstekt.",
               "Rør yoghurten med litt hvitløk og salt. Fyll pitaen med kylling, tomat, agurk, løk og yoghurtsaus."]),
            R("Middag", "Harira med linser, kikerter og fullkornspita", 35,
              [("Røde linser", 50, "p"), ("Kikerter (boks)", 150, "p"), ("Fullkornspita", 60, "e"), ("Hakkede tomater (boks)", 200, "f"),
               ("Løk", 50, "f"), ("Gulrøtter", 50, "f"), ("Olivenolje", 5, "f"), ("Sitron", "1/2", "f")],
              ["Stek hakket løk og gulrot mykt i oljen med 1 ts spisskummen, 1 ts gurkemeie og litt kanel.",
               "Ha i linser, tomater og 6 dl vann, og kok i 15 min.",
               "Ha i skyllede kikerter og kok 5 min til. Press over sitron og spis pitaen til."]),
            R("Middag", "Lammespyd med bulgur og tomatsalat", 30,
              [("Lammekjøtt (magert)", 150, "p"), ("Bulgur", 60, "e"), ("Tomat", 100, "f"), ("Agurk", 80, "f"), ("Paprika", 60, "f"),
               ("Løk", 30, "f"), ("Olivenolje", 5, "f")],
              ["Skjær lammet i terninger, vend i oljen med spisskummen, paprikapulver, salt og pepper, og træ på spyd med paprika og løk.",
               "Kok bulguren i 10–12 min.", "Stek spydene i en grillpanne i 8–10 min, og server med bulgur og tomat- og agurksalat."]),
        ],
        "SNACKS_REST": [
            R("Mellommåltid", "Gresk yoghurt med dadler og valnøtter", 2,
              [("Gresk yoghurt (0 % fett)", 150, "p"), ("Dadler", 30, "e"), ("Valnøtter", 10, "e")],
              ["Hakk dadlene og strø dem over yoghurten sammen med valnøtter."]),
        ],
    },
    "SAS": {
        "BREAKFASTS": [
            R("Frokost", "Paneer-bhurji med roti", 15,
              [("Paneer", 80, "p"), ("Roti (atta, fullkorn)", 80, "e"), ("Løk", 30, "f"), ("Tomat", 80, "f"), ("Paprika", 40, "f"),
               ("Rapsolje", 5, "f")],
              ["Stek hakket løk, tomat og paprika i oljen i 3–4 min med 1/2 ts gurkemeie og 1 ts spisskummen.",
               "Smuldre paneeren i pannen og stek 2–3 min til. Smak til med salt og koriander.",
               "Varm rotiene i en tørr panne og spis dem til."]),
        ],
        "LUNCHES": [
            R("Lunsj", "Dal med ris og agurkraita", 30,
              [("Røde linser", 70, "p"), ("Basmatiris", 50, "e"), ("Yoghurt naturell", 100, "f"), ("Agurk", 60, "f"), ("Løk", 40, "f"),
               ("Tomat", 80, "f"), ("Rapsolje", 5, "f")],
              ["Kok linsene i 4 dl vann med 1/2 ts gurkemeie i 15 min til de er møre.",
               "Stek hakket løk og tomat i oljen med 1 ts spisskummen og litt hvitløk, og rør det inn i linsene.",
               "Kok risen etter anvisningen. Riv agurken og bland med yoghurt og litt salt til raita."]),
            R("Lunsj", "Rajma (kidneybønnegryte) med ris", 30,
              [("Kidneybønner (boks)", 200, "p"), ("Basmatiris", 50, "e"), ("Hakkede tomater (boks)", 150, "f"), ("Løk", 50, "f"),
               ("Rapsolje", 5, "f")],
              ["Kok risen etter anvisningen.", "Stek hakket løk gyllen i oljen med 1 ts garam masala, 1 ts spisskummen, litt ingefær og hvitløk.",
               "Ha i tomater, skyllede bønner og 1 dl vann, og la det småkoke i 15 min. Server med risen."]),
        ],
        "DINNERS": [
            R("Middag", "Karri med makrell, kokosmelk og ris", 30,
              [("Makrellfilet", 140, "p"), ("Basmatiris", 60, "e"), ("Kokosmelk (lett)", 80, "f"), ("Hakkede tomater (boks)", 100, "f"),
               ("Løk", 40, "f"), ("Rapsolje", 5, "f")],
              ["Kok risen etter anvisningen.", "Stek hakket løk mykt i oljen med 1 ts karri, 1/2 ts gurkemeie og litt ingefær.",
               "Ha i tomater og kokosmelk, kok opp og legg makrellen i biter i sausen. La den trekke i 6–8 min under lokk og server med risen."]),
            R("Middag", "Tandoorikylling med roti og agurksalat", 35,
              [("Kyllingfilet", 150, "p"), ("Yoghurt naturell", 50, "f"), ("Roti (atta, fullkorn)", 80, "e"), ("Agurk", 80, "f"),
               ("Tomat", 80, "f"), ("Løk", 30, "f")],
              ["Rør yoghurt med 1 ts garam masala, 1 ts paprikapulver, litt ingefær, hvitløk og salt, og vend kyllingen i blandingen. "
               "La den gjerne stå en time i kjøleskapet.",
               "Stek kyllingen i ovnen på 220 °C i 20–25 min til den er gjennomstekt.",
               "Skjær agurk, tomat og løk i biter. Server med kyllingen og rotiene."]),
            R("Middag", "Chana masala med roti og spinat", 30,
              [("Kikerter (boks)", 200, "p"), ("Roti (atta, fullkorn)", 80, "e"), ("Hakkede tomater (boks)", 150, "f"), ("Spinat", 60, "f"),
               ("Løk", 50, "f"), ("Rapsolje", 5, "f")],
              ["Stek hakket løk gyllen i oljen med 1 ts garam masala, 1 ts spisskummen, litt ingefær og hvitløk.",
               "Ha i tomater og skyllede kikerter og la det småkoke i 15 min. Rør inn spinaten til slutt.",
               "Varm rotiene i en tørr panne og server til."]),
            R("Middag", "Lammekarri med ris og spinat", 50,
              [("Lammekjøtt (magert)", 130, "p"), ("Basmatiris", 60, "e"), ("Hakkede tomater (boks)", 150, "f"), ("Spinat", 60, "f"),
               ("Løk", 60, "f"), ("Yoghurt naturell", 40, "f"), ("Rapsolje", 5, "f")],
              ["Stek hakket løk gyllen i oljen med 1 ts garam masala, 1 ts spisskummen, litt ingefær og hvitløk.",
               "Ha i lammet i terninger og stek til alt har fått farge. Ha i tomater og 2 dl vann, og la det småkoke under lokk i 40 min.",
               "Kok risen etter anvisningen. Rør inn spinat og yoghurt til slutt (ikke la det koke), og server med risen."]),
        ],
    },
    "EAS": {
        "BREAKFASTS": [
            R("Frokost", "Risgrøt (congee) med kylling og egg", 40,
              [("Fullkornsris", 50, "e"), ("Kyllingfilet", 70, "p"), ("Egg", 60, "p"), ("Spinat", 40, "f"), ("Soyasaus (lett)", "1 ts", "f")],
              ["Kok risen i 8 dl vann med litt ingefær og salt i 35–40 min til en tykk grøt, gjerne kvelden før.",
               "Skjær kyllingen i tynne strimler og la den trekke i grøten de siste 8–10 min.",
               "Ha i spinaten, kok egget i 7 min og legg det på toppen. Smak til med litt soyasaus."]),
        ],
        "LUNCHES": [
            R("Lunsj", "Sobanudler med kylling og edamame", 20,
              [("Kyllingfilet", 100, "p"), ("Edamamebønner (frosne)", 60, "p"), ("Soba (bokhvetenudler)", 70, "e"), ("Agurk", 60, "f"),
               ("Gulrøtter", 50, "f"), ("Soyasaus (lett)", "1 ss", "f")],
              ["Kok nudlene etter anvisningen og skyll dem i kaldt vann.",
               "Stek kyllingen i strimler gjennom i 6–8 min, og kok edamamebønnene i 3 min.",
               "Bland nudlene med kylling, edamame, agurk og gulrot i strimler, og smak til med soyasaus og litt sesamolje."]),
        ],
        "DINNERS": [
            R("Middag", "Misolaks med ris og spinat", 25,
              [("Laksefilet", 140, "p"), ("Fullkornsris", 60, "e"), ("Spinat", 100, "f"), ("Misopasta", "1 ss", "f")],
              ["Kok risen etter anvisningen.", "Sett ovnen på 200 °C. Smør misopasta tynt på laksen og stek den i 12–15 min.",
               "Kok spinaten raskt i lettsaltet vann og server med laks og ris."]),
            R("Middag", "Saltgrillet makrell med ris og agurksalat", 25,
              [("Makrellfilet", 140, "p"), ("Fullkornsris", 60, "e"), ("Agurk", 100, "f"), ("Wakame (tang)", "1 ss tørket", "f"),
               ("Sitron", "1/2", "f")],
              ["Kok risen etter anvisningen.",
               "Strø salt på makrellen og stek den under grillen i ovnen eller i en tørr panne, 4–5 min på hver side.",
               "Bløtlegg tangen i kaldt vann i 5 min, klem ut vannet og bland med agurk i tynne skiver og en skvett riseddik. Server med sitron."]),
            R("Middag", "Oyakodon (kylling og egg på ris)", 20,
              [("Kyllingfilet", 120, "p"), ("Egg", 120, "p"), ("Fullkornsris", 70, "e"), ("Løk", 60, "f"), ("Spinat", 50, "f"),
               ("Soyasaus (lett)", "1 ss", "f")],
              ["Kok risen etter anvisningen.",
               "Kok løk i strimler og kylling i små biter i 1 dl vann med soyasaus i 6–8 min, til kyllingen er gjennomstekt.",
               "Hell over sammenpisket egg, legg på lokk og la det stivne i 1–2 min. Legg det over risen med spinat ved siden av."]),
            R("Middag", "Mapo tofu med sopp og ris", 20,
              [("Tofu naturell", 180, "p"), ("Fullkornsris", 60, "e"), ("Champignon", 80, "f"), ("Brokkoli", 100, "f"), ("Rapsolje", 5, "f"),
               ("Soyasaus (lett)", "1 ss", "f")],
              ["Kok risen etter anvisningen.", "Stek hakket sopp i oljen med hvitløk, ingefær og litt chili i 3–4 min.",
               "Ha i tofuen i terninger, soyasaus og 1 dl vann, og la det småkoke i 5 min. Kok brokkolien i 4 min og server alt med risen."]),
            R("Middag", "Bulgogi med ris og grønnsaker", 25,
              [("Biffkjøtt (storfe)", 130, "p"), ("Fullkornsris", 60, "e"), ("Løk", 40, "f"), ("Gulrøtter", 50, "f"), ("Spinat", 60, "f"),
               ("Rapsolje", 5, "f"), ("Soyasaus (lett)", "1 ss", "f")],
              ["Skjær kjøttet i tynne strimler og vend det i soyasaus, litt revet pære, hvitløk og sesamolje.",
               "Kok risen etter anvisningen.",
               "Stek kjøttet raskt på høy varme med løk og gulrot i strimler, ha i spinaten til slutt og server med risen."]),
        ],
    },
    "SEA": {
        "BREAKFASTS": [
            R("Frokost", "Nasi goreng (stekt ris) med egg", 15,
              [("Egg", 120, "p"), ("Fullkornsris", 60, "e"), ("Wokgrønnsaker (frosne)", 100, "f"), ("Løk", 30, "f"), ("Agurk", 60, "f"),
               ("Rapsolje", 5, "f"), ("Soyasaus (lett)", "1 ss", "f")],
              ["Bruk kokt ris fra dagen før, eller kok risen etter anvisningen og la den bli kald.",
               "Stek løk og grønnsaker i oljen i 3 min, ha i risen og soyasaus og stek til risen er varm.",
               "Stek eggene i en panne og legg dem på toppen. Spis agurk til, gjerne med litt chili."]),
        ],
        "LUNCHES": [
            R("Lunsj", "Gado-gado med tempeh og egg", 25,
              [("Tempeh", 100, "p"), ("Egg", 60, "p"), ("Poteter", 150, "e"), ("Grønne bønner (frosne)", 80, "f"), ("Hvitkål", 80, "f"),
               ("Agurk", 60, "f"), ("Peanøttsmør", 15, "f")],
              ["Kok potetene i 20 min og egget i 8 min. Kok bønner og kål i 3 min.",
               "Stek tempeh i skiver i en tørr panne eller litt olje til de er gylne.",
               "Rør peanøttsmøret ut med varmt vann, litt salt, lime og chili til en saus. Legg alt på et fat og hell sausen over."]),
            R("Lunsj", "Pho med kylling og risnudler", 30,
              [("Kyllingfilet", 120, "p"), ("Risnudler", 60, "e"), ("Løk", 40, "f"), ("Spinat", 50, "f"), ("Sitron", "1/2", "f"),
               ("Soyasaus (lett)", "1 ss", "f")],
              ["Kok 6 dl vann med buljong, løk i båter, litt ingefær, kanel og stjerneanis i 15 min.",
               "Ha i kyllingen i tynne skiver og la den trekke i 5–6 min til den er gjennomkokt. Kok nudlene etter anvisningen.",
               "Legg nudler og spinat i en bolle, hell over suppa og smak til med soyasaus, sitron eller lime og frisk koriander."]),
        ],
        "DINNERS": [
            R("Middag", "Tilapia i kokoskarri med ris", 25,
              [("Tilapiafilet", 170, "p"), ("Fullkornsris", 60, "e"), ("Kokosmelk (lett)", 100, "f"), ("Paprika", 80, "f"),
               ("Sukkererter", 60, "f"), ("Rapsolje", 5, "f")],
              ["Kok risen etter anvisningen.", "Stek 1 ss rød karripasta (eller 1 ts karri) kort i oljen, ha i kokosmelk og paprika og kok i 3 min.",
               "Legg tilapiaen i biter og sukkerertene i sausen og la det trekke i 5–6 min. Smak til med lime og server med risen."]),
            R("Middag", "Kylling-adobo med ris og grønne bønner", 35,
              [("Kyllingfilet", 150, "p"), ("Fullkornsris", 60, "e"), ("Grønne bønner (frosne)", 100, "f"), ("Løk", 40, "f"),
               ("Rapsolje", 5, "f"), ("Soyasaus (lett)", "2 ss", "f")],
              ["Kok risen etter anvisningen.",
               "Brun kylling i biter og løk i oljen. Ha i soyasaus, 1 ss eddik, hvitløk, laurbærblad, pepper og 1 dl vann.",
               "La det småkoke under lokk i 15–20 min til kyllingen er gjennomkokt. Kok bønnene i 4 min og server alt med risen."]),
            R("Middag", "Tempeh med wokgrønnsaker og ris", 20,
              [("Tempeh", 150, "p"), ("Fullkornsris", 60, "e"), ("Wokgrønnsaker (frosne)", 150, "f"), ("Rapsolje", 10, "f"),
               ("Soyasaus (lett)", "1 ss", "f")],
              ["Kok risen etter anvisningen.", "Stek tempeh i skiver i oljen til de er gylne, og ta dem ut.",
               "Stek grønnsakene i 4 min, ha i tempeh og soyasaus, og server med risen."]),
            R("Middag", "Thailandsk biffwok med basilikum og ris", 20,
              [("Biffkjøtt (storfe)", 130, "p"), ("Fullkornsris", 60, "e"), ("Paprika", 80, "f"), ("Sukkererter", 60, "f"), ("Løk", 40, "f"),
               ("Rapsolje", 5, "f"), ("Soyasaus (lett)", "1 ss", "f")],
              ["Kok risen etter anvisningen.", "Skjær kjøttet i tynne strimler og stek det raskt i oljen på høy varme med hvitløk og chili.",
               "Ha i grønnsakene og stek 3 min. Smak til med soyasaus og en neve frisk basilikum, og server med risen."]),
        ],
    },
    "AFR": {
        "BREAKFASTS": [
            R("Frokost", "Maisgrøt (uji) med melk, peanøtter og egg", 15,
              [("Maismel (hvitt)", 50, "e"), ("Lettmelk", 250, "p"), ("Egg", 60, "p"), ("Peanøtter", 15, "f"), ("Banan", 60, "e")],
              ["Rør maismelet ut i 2 dl kaldt vann, ha i melken og kok opp under omrøring. La grøten småkoke i 8–10 min.",
               "Kok egget i 8 min.", "Topp grøten med banan i skiver og hakkede peanøtter, og spis egget til."]),
        ],
        "LUNCHES": [
            R("Lunsj", "Githeri (mais og bønner) med spinat", 25,
              [("Kidneybønner (boks)", 200, "p"), ("Mais (boks)", 100, "e"), ("Spinat", 80, "f"), ("Tomat", 80, "f"), ("Løk", 40, "f"),
               ("Rapsolje", 5, "f")],
              ["Stek hakket løk og tomat mykt i oljen med litt karri og salt.",
               "Ha i skyllede bønner, mais og 1 dl vann, og la det småkoke i 10 min.", "Rør inn spinaten til den faller sammen."]),
        ],
        "DINNERS": [
            R("Middag", "Tilapia med ugali og kål", 30,
              [("Tilapiafilet", 170, "p"), ("Maismel (hvitt)", 70, "e"), ("Hvitkål", 120, "f"), ("Tomat", 80, "f"), ("Løk", 40, "f"),
               ("Rapsolje", 5, "f")],
              ["Kok opp 3 dl vann, rør inn maismelet litt etter litt og rør kraftig på lav varme i 5–8 min til ugalien er fast.",
               "Stek tilapiaen i oljen, 3–4 min på hver side.",
               "Stek løk, tomat og strimlet kål i samme panne i 5 min med litt salt, og server alt sammen."]),
            R("Middag", "Kylling-yassa med ris", 40,
              [("Kyllingfilet", 150, "p"), ("Fullkornsris", 60, "e"), ("Løk", 150, "f"), ("Sitron", "1", "f"), ("Sennep", "1 ts", "f"),
               ("Rapsolje", 10, "f")],
              ["Vend kylling i biter i saften av sitronen, sennep, salt og pepper, og la den stå i minst 30 min.",
               "Stek løk i strimler mykt i oljen i 10 min. Ha i kyllingen med marinaden og 1 dl vann, og la det småkoke i 15 min "
               "til kyllingen er gjennomkokt.",
               "Kok risen etter anvisningen og server med kyllingen og løken."]),
            R("Middag", "Red red (svartøyebønner) med kokebanan", 30,
              [("Svartøyebønner (boks)", 200, "p"), ("Kokebananer", 150, "e"), ("Hakkede tomater (boks)", 150, "f"), ("Løk", 50, "f"),
               ("Rapsolje", 10, "f")],
              ["Stek hakket løk mykt i halve oljen med litt chili og ingefær.",
               "Ha i tomatene og skyllede bønner, og la det småkoke i 10 min.",
               "Skjær kokebananen i skiver og stek den gyllen i resten av oljen. Server til bønnene."]),
            R("Middag", "Suya (krydrede biffspyd) med kassava og tomatsalat", 40,
              [("Biffkjøtt (storfe)", 140, "p"), ("Kassava", 200, "e"), ("Tomat", 100, "f"), ("Løk", 40, "f"), ("Peanøtter", 10, "f"),
               ("Rapsolje", 5, "f")],
              ["Skrell kassavaen, skjær den i biter og kok den i lettsaltet vann i 20–25 min til den er mør. Fjern den harde tråden i midten.",
               "Knus peanøttene og bland med 1 ts chili, ingefær, paprikapulver og salt. Skjær kjøttet i tynne strimler, vend det i oljen "
               "og krydderet, og træ det på spyd.",
               "Stek spydene i en grillpanne i 6–8 min og server med kassava, tomat og løk."]),
        ],
    },
}

# ---------------------------------------------------------------- sources (name, url, used for)
SOURCES = {
    "NORDIC": [
        ("Helsedirektoratet: Kostråd for befolkningen",
         "https://www.helsedirektoratet.no/faglige-rad/kostradene-og-naeringsstoffer/kostrad-for-befolkningen", "kostråd"),
        ("Matvaretabellen (Mattilsynet)", "https://www.matvaretabellen.no/", "næringsverdier"),
        ("Livsmedelsverket (Sverige)", "https://www.livsmedelsverket.se/", "kostråd og næringsverdier, Sverige"),
        ("Frida (DTU Fødevareinstituttet, Danmark)", "https://frida.fooddata.dk/", "næringsverdier, Danmark"),
        ("Fineli (THL, Finland)", "https://fineli.fi/", "næringsverdier, Finland"),
    ],
    "WEU": [
        ("DGE-Empfehlungen (Deutsche Gesellschaft für Ernährung)",
         "https://www.dge.de/gesunde-ernaehrung/gut-essen-und-trinken/dge-empfehlungen/", "kostråd, Tyskland/Østerrike/Sveits"),
        ("Bundeslebensmittelschlüssel (BLS, Max Rubner-Institut)", "https://www.blsdb.de/", "næringsverdier, Tyskland/Østerrike"),
        ("ANSES-Ciqual", "https://ciqual.anses.fr/", "næringsverdier, Frankrike"),
        ("Manger Bouger (Santé publique France)", "https://www.mangerbouger.fr/", "kostråd, Frankrike"),
        ("Voedingscentrum: Schijf van Vijf", "https://www.voedingscentrum.nl/nl/gezond-eten-met-de-schijf-van-vijf.aspx",
         "kostråd, Nederland/Belgia"),
        ("NEVO-online (RIVM)", "https://nevo-online.rivm.nl/", "næringsverdier, Nederland/Belgia"),
        ("Schweizer Nährwertdatenbank", "https://naehrwertdaten.ch/", "næringsverdier, Sveits"),
    ],
    "SEU": [
        ("AESAN (Agencia Española de Seguridad Alimentaria y Nutrición)", "https://www.aesan.gob.es/", "kostråd, Spania"),
        ("BEDCA (Base de Datos Española de Composición de Alimentos)", "https://www.bedca.net/", "næringsverdier, Spania"),
        ("CREA: Linee guida per una sana alimentazione 2018",
         "https://www.crea.gov.it/web/alimenti-e-nutrizione/-/linee-guida-per-una-sana-alimentazione-2018", "kostråd, Italia"),
        ("CREA: Tabelle di composizione degli alimenti", "https://www.alimentinutrizione.it/", "næringsverdier, Italia"),
        ("PortFIR (INSA): Tabela da Composição de Alimentos", "https://portfir.insa.pt/", "næringsverdier, Portugal"),
        ("ANSES-Ciqual", "https://ciqual.anses.fr/", "næringsverdier (lysing, kavringer)"),
    ],
    "UKI": [
        ("NHS: The Eatwell Guide",
         "https://www.nhs.uk/live-well/eat-well/food-guidelines-and-food-labels/the-eatwell-guide/", "kostråd, Storbritannia"),
        ("Composition of foods integrated dataset (CoFID, McCance and Widdowson)",
         "https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid", "næringsverdier, Storbritannia"),
        ("Healthy Ireland: The Food Pyramid", "https://www.gov.ie/en/healthy-ireland/publications/the-food-pyramid/", "kostråd, Irland"),
    ],
    "NAM": [
        ("Dietary Guidelines for Americans (USDA/HHS)", "https://www.dietaryguidelines.gov/", "kostråd, USA"),
        ("USDA FoodData Central", "https://fdc.nal.usda.gov/", "næringsverdier"),
        ("Canada's Food Guide (Health Canada)", "https://food-guide.canada.ca/", "kostråd, Canada"),
        ("Canadian Nutrient File (Health Canada)", "https://food-nutrition.canada.ca/cnf-fce/", "næringsverdier, Canada"),
    ],
    "LAT": [
        ("FAO: Guías alimentarias de México", "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/countries/mexico/en/",
         "kostråd, Mexico"),
        ("FAO: Kostråd i Latin-Amerika og Karibia",
         "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/latin-america-caribbean/en/", "kostråd per land"),
        ("Guia Alimentar para a População Brasileira (Ministério da Saúde)",
         "https://www.gov.br/saude/pt-br/assuntos/saude-brasil/publicacoes-para-promocao-a-saude/guia_alimentar_populacao_brasileira_2ed.pdf",
         "kostråd, Brasil"),
        ("TBCA (Tabela Brasileira de Composição de Alimentos)", "https://www.tbca.net.br/", "næringsverdier, Brasil"),
        ("USDA FoodData Central", "https://fdc.nal.usda.gov/", "næringsverdier (felles referanse)"),
    ],
    # FAO country pages summarise each country's official food-based dietary guidelines (with links to the originals)
    "EEU": [
        ("FAO: Kostråd i Polen", "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/countries/poland/en/",
         "kostråd, Polen"),
        ("FAO: Kostråd i Ungarn", "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/countries/hungary/en/",
         "kostråd, Ungarn"),
        ("FAO: Kostråd i Romania", "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/countries/romania/en/",
         "kostråd, Romania"),
        ("FAO: Kostråd i Kroatia", "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/countries/croatia/en/",
         "kostråd, Kroatia"),
        ("Tervise Arengu Instituut: toitumine.ee", "https://toitumine.ee/", "kostråd, Estland"),
        ("NutriDatabáze (Databáze složení potravin ČR)", "https://www.nutridatabaze.cz/", "næringsverdier, Tsjekkia"),
        ("Toidu koostise andmebaas (Tervise Arengu Instituut)", "https://tka.nutridata.ee/", "næringsverdier, Estland"),
        ("FAO: Kostråd i Europa", "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/europe/en/", "kostråd per land"),
        ("USDA FoodData Central", "https://fdc.nal.usda.gov/", "næringsverdier (felles referanse)"),
    ],
    "MENA": [
        ("FAO: Kostråd i Tyrkia", "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/countries/turkey/en/",
         "kostråd, Tyrkia"),
        ("FAO: Kostråd i Saudi-Arabia",
         "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/countries/saudi-arabia/en/", "kostråd, Saudi-Arabia"),
        ("FAO: Kostråd i De forente arabiske emirater",
         "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/countries/united-arab-emirates/en/",
         "kostråd, De forente arabiske emirater"),
        ("FAO: Kostråd i Qatar", "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/countries/qatar/en/",
         "kostråd, Qatar"),
        ("FAO: Kostråd i Oman", "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/countries/oman/en/",
         "kostråd, Oman"),
        ("FAO: Kostråd i Libanon", "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/countries/lebanon/en/",
         "kostråd, Libanon"),
        ("FAO: Kostråd i Iran", "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/countries/iran/en/",
         "kostråd, Iran"),
        ("FAO: Kostråd i Israel", "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/countries/israel/en/",
         "kostråd, Israel"),
        ("FAO: Kostråd i Midtøsten og Nord-Afrika",
         "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/near-east/en/", "kostråd per land"),
        ("USDA FoodData Central", "https://fdc.nal.usda.gov/", "næringsverdier (felles referanse)"),
    ],
    "SAS": [
        ("ICMR-NIN: Dietary Guidelines for Indians", "https://www.nin.res.in/dietaryguidelines/", "kostråd, India"),
        ("ICMR-NIN: Indian Food Composition Tables 2017", "https://www.nin.res.in/ebooks/IFCT2017.pdf", "næringsverdier, India"),
        ("FAO: Kostråd i Bangladesh",
         "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/countries/bangladesh/en/", "kostråd, Bangladesh"),
        ("FAO: Kostråd i Sri Lanka", "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/countries/sri-lanka/en/",
         "kostråd, Sri Lanka"),
        ("FAO: Kostråd i Nepal", "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/countries/nepal/en/",
         "kostråd, Nepal"),
        ("FAO: Kostråd i Asia og Stillehavet",
         "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/asia-pacific/en/", "kostråd per land"),
        ("USDA FoodData Central", "https://fdc.nal.usda.gov/", "næringsverdier (felles referanse)"),
    ],
    "EAS": [
        ("Chinese Dietary Guidelines (Chinese Nutrition Society)", "http://dg.cnsoc.org/", "kostråd, Kina"),
        ("MAFF: Japanese Food Guide Spinning Top", "https://www.maff.go.jp/j/balance_guide/", "kostråd, Japan"),
        ("MEXT: Food Composition Database (Japan)", "https://fooddb.mext.go.jp/", "næringsverdier, Japan"),
        ("FAO: Kostråd i Sør-Korea",
         "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/countries/republic-of-korea/en/", "kostråd, Sør-Korea"),
        ("FAO: Kostråd i Asia og Stillehavet",
         "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/asia-pacific/en/", "kostråd per land"),
        ("USDA FoodData Central", "https://fdc.nal.usda.gov/", "næringsverdier (felles referanse)"),
    ],
    "SEA": [
        ("FAO: Kostråd i Indonesia", "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/countries/indonesia/en/",
         "kostråd, Indonesia"),
        ("Tabel Komposisi Pangan Indonesia (Kemenkes)", "https://www.panganku.org/", "næringsverdier, Indonesia"),
        ("FAO: Kostråd i Malaysia", "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/countries/malaysia/en/",
         "kostråd, Malaysia"),
        ("FAO: Kostråd i Thailand", "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/countries/thailand/en/",
         "kostråd, Thailand"),
        ("FAO: Kostråd i Vietnam", "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/countries/viet-nam/en/",
         "kostråd, Vietnam"),
        ("FAO: Kostråd i Filippinene",
         "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/countries/philippines/en/", "kostråd, Filippinene"),
        ("DOST-FNRI (Food and Nutrition Research Institute)", "https://fnri.dost.gov.ph/", "næringsverdier, Filippinene"),
        ("FAO: Kostråd i Asia og Stillehavet",
         "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/asia-pacific/en/", "kostråd per land"),
        ("USDA FoodData Central", "https://fdc.nal.usda.gov/", "næringsverdier (felles referanse)"),
    ],
    "AFR": [
        ("FAO: Kostråd i Nigeria", "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/countries/nigeria/en/",
         "kostråd, Nigeria"),
        ("FAO: Kostråd i Ghana", "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/countries/ghana/en/",
         "kostråd, Ghana"),
        ("FAO: Kostråd i Kenya", "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/countries/kenya/en/",
         "kostråd, Kenya"),
        ("FAO: Kostråd i Etiopia", "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/countries/ethiopia/en/",
         "kostråd, Etiopia"),
        ("FAO/INFOODS Food Composition Table for Western Africa (2019)",
         "https://openknowledge.fao.org/handle/20.500.14283/ca7779b",
         "næringsverdier, Vest-Afrika (Nigeria, Ghana, Senegal, Elfenbenskysten, Mali, Burkina Faso m.fl.)"),
        ("FAO: Kostråd i Afrika", "https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/africa/en/", "kostråd per land"),
        ("USDA FoodData Central", "https://fdc.nal.usda.gov/", "næringsverdier (felles referanse)"),
    ],
}
