"""
TFTdle Data Scraper (Official Riot Data Dragon + CommunityDragon)
Combines historical TFT sets (Sets 1–18 from CommunityDragon) with Set 19
from Riot Data Dragon and writes frontend/tftdle_champions.json.
"""

import json
import os
import urllib.request

DDRAGON_VERSIONS_URL = "https://ddragon.leagueoflegends.com/api/versions.json"
CDRAGON_URL = "https://raw.communitydragon.org/latest/cdragon/tft/en_us.json"
CDRAGON_GAME_BASE = "https://raw.communitydragon.org/latest/game/"
OUTPUT_FILE = os.path.join("frontend", "tftdle_champions.json")

GENDER_MAP = {
    "Aatrox": "Male", "Ahri": "Female", "Akali": "Female", "Akshan": "Male",
    "Alistar": "Male", "Ambessa": "Female", "Amumu": "Male", "Anivia": "Female",
    "Annie": "Female", "Aphelios": "Male", "Ashe": "Female", "Aurelion Sol": "Male",
    "Aurora": "Female", "Azir": "Male", "Bard": "Other", "Bel'Veth": "Female",
    "Blitzcrank": "Other", "Brand": "Male", "Braum": "Male", "Briar": "Female",
    "Caitlyn": "Female", "Camille": "Female", "Cassiopeia": "Female", "Cho'Gath": "Male",
    "Corki": "Male", "Darius": "Male", "Diana": "Female", "Dr. Mundo": "Male",
    "Draven": "Male", "Ekko": "Male", "Elise": "Female", "Evelynn": "Female",
    "Ezreal": "Male", "Fiddlesticks": "Other", "Fiora": "Female", "Fizz": "Male",
    "Galio": "Male", "Gangplank": "Male", "Garen": "Male", "Gnar": "Male",
    "Gragas": "Male", "Graves": "Male", "Gwen": "Female", "Hecarim": "Male",
    "Heimerdinger": "Male", "Hwei": "Male", "Illaoi": "Female", "Irelia": "Female",
    "Ivern": "Male", "Janna": "Female", "Jarvan IV": "Male", "Jax": "Male",
    "Jayce": "Male", "Jhin": "Male", "Jinx": "Female", "K'Sante": "Male",
    "Kai'Sa": "Female", "Kalista": "Female", "Karma": "Female", "Karthus": "Male",
    "Kassadin": "Male", "Katarina": "Female", "Kayle": "Female", "Kayn": "Male",
    "Kennen": "Male", "Kha'Zix": "Male", "Kindred": "Other", "Kled": "Male",
    "Kog'Maw": "Male", "LeBlanc": "Female", "Lee Sin": "Male", "Leona": "Female",
    "Lillia": "Female", "Lissandra": "Female", "Lucian": "Male", "Lulu": "Female",
    "Lux": "Female", "Malphite": "Male", "Malzahar": "Male", "Maokai": "Male",
    "Master Yi": "Male", "Mel": "Female", "Milio": "Male", "Miss Fortune": "Female",
    "Mordekaiser": "Male", "Morgana": "Female", "Naafiri": "Female", "Nami": "Female",
    "Nasus": "Male", "Nautilus": "Male", "Neeko": "Female", "Nidalee": "Female",
    "Nilah": "Female", "Nocturne": "Male", "Nunu & Willump": "Male", "Nunu": "Male",
    "Olaf": "Male", "Orianna": "Female", "Ornn": "Male", "Pantheon": "Male",
    "Poppy": "Female", "Pyke": "Male", "Qiyana": "Female", "Quinn": "Female",
    "Rakan": "Male", "Rammus": "Male", "Rek'Sai": "Female", "Rell": "Female",
    "Renata Glasc": "Female", "Renekton": "Male", "Rengar": "Male", "Riven": "Female",
    "Rumble": "Male", "Ryze": "Male", "Samira": "Female", "Sejuani": "Female",
    "Senna": "Female", "Seraphine": "Female", "Sett": "Male", "Shaco": "Male",
    "Shen": "Male", "Shyvana": "Female", "Singed": "Male", "Sion": "Male",
    "Sivir": "Female", "Skarner": "Male", "Smolder": "Male", "Sona": "Female",
    "Soraka": "Female", "Swain": "Male", "Sylas": "Male", "Syndra": "Female",
    "Tahm Kench": "Male", "Taliyah": "Female", "Talon": "Male", "Taric": "Male",
    "Teemo": "Male", "Thresh": "Male", "Tristana": "Female", "Trundle": "Male",
    "Tryndamere": "Male", "Twisted Fate": "Male", "Twitch": "Male", "Udyr": "Male",
    "Urgot": "Male", "Varus": "Male", "Vayne": "Female", "Veigar": "Male",
    "Vel'Koz": "Male", "Vex": "Female", "Vi": "Female", "Viego": "Male",
    "Viktor": "Male", "Vladimir": "Male", "Volibear": "Male", "Warwick": "Male",
    "Wukong": "Male", "Xayah": "Female", "Xerath": "Male", "Xin Zhao": "Male",
    "Yasuo": "Male", "Yone": "Male", "Yorick": "Male", "Yunara": "Female",
    "Yuumi": "Female", "Zac": "Male", "Zed": "Male", "Zeri": "Female",
    "Ziggs": "Male", "Zilean": "Male", "Zoe": "Female", "Zyra": "Female",
    "Alune": "Female", "Ao Shin": "Male", "Baron Nashor": "Other", "Daeja": "Female",
    "Elder Dragon": "Other", "Idas": "Female", "Kobuko": "Male", "Locke": "Male",
    "Nomsy": "Male", "Norra": "Female", "Norra & Yuumi": "Female", "Poggles": "Other",
    "Shi Oh Yu": "Female", "Silco": "Male", "Smeech": "Male", "Sohm": "Female",
    "Sy'fen": "Male", "Terra": "Other", "Tibbers": "Other", "Zippy": "Male",
}

_RANGE_GROUPS = {
    1: [
        "DA_Akali_TrueDamage19", "DA_AkaliKDA19", "DA_Alistar19", "DA_Amumu19",
        "DA_BaronNashor19", "DA_Braum19", "DA_Briar19", "DA_Camille19",
        "DA_DrMundo19", "DA_Ekko19", "DA_Elise19", "DA_Evelynn19",
        "DA_Galio19", "DA_Garen19", "DA_Gragas19", "DA_Gwen19",
        "DA_Illaoi19", "DA_Jax19", "DA_Katarina19", "DA_Kayn19",
        "DA_Kennen19", "DA_Kobuko19", "DA_KSante19", "DA_LeeSin19",
        "DA_Leona19", "DA_Lillia19", "DA_Locke19", "DA_Mordekaiser19",
        "DA_Nasus19", "DA_Nunu19", "DA_Olaf19", "DA_Pyke19",
        "DA_Qiyana19", "DA_Rakan19", "DA_Rell19", "DA_Renekton19",
        "DA_Sett19", "DA_Shyvana19", "DA_Smeech19", "DA_Swain19",
        "DA_Taric19", "DA_Thresh19", "DA_Tibbers19", "DA_Vi19",
        "DA_Viego19", "DA_Wukong19", "DA_Yasuo19", "DA_Yone19",
        "DA_Yorick19", "DA_Zac19",
    ],
    2: [
        "DA_Graves19", "DA_Samira19",
    ],
    4: [
        "DA_19_Ahri", "DA_Alune19", "DA_Annie19", "DA_Aphelios19",
        "DA_Ashe19", "DA_Aurora19", "DA_Bard19", "DA_Draven19",
        "DA_Ezreal19", "DA_Gnar19", "DA_Janna19", "DA_Jhin19",
        "DA_Jinx19", "DA_Kaisa19", "DA_Karthus19", "DA_Kayle19",
        "DA_Lucian19", "DA_Lulu19", "DA_Lux19", "DA_Malzahar19",
        "DA_Mel19", "DA_MissFortune19", "DA_Neeko19", "DA_Nidalee19",
        "DA_RenataGlasc19", "DA_Senna19", "DA_Seraphine19_Indie", "DA_Sona19",
        "DA_Syndra19", "DA_Taliyah19", "DA_Teemo19", "DA_Tristana19",
        "DA_TwistedFate19", "DA_Varus19", "DA_Vayne19", "DA_Vladimir19",
        "DA_Xayah19", "DA_Yunara19", "DA_Yuumi19", "DA_Zeri19",
        "DA_Ziggs19", "DA_Zoe19",
    ],
}
SET19_CHAMPION_RANGE = {cid: rng for rng, ids in _RANGE_GROUPS.items() for cid in ids}


def get_champion_gender(raw_name: str, warn: bool = False) -> str:
    clean = raw_name.strip()
    if clean in GENDER_MAP:
        return GENDER_MAP[clean]
    if "&" in clean:
        parts = [p.strip() for p in clean.split("&")]
        genders = {GENDER_MAP.get(p, "Other") for p in parts}
        if len(genders) == 1:
            return genders.pop()
    if warn:
        print(f"WARN gender fallback: {clean}")
    return "Other"


def normalize_icon(path: str, api_name: str) -> str:
    """Return a full CDragon URL for a historical champion portrait."""
    if path and not path.startswith("{"):
        p = path.lower().replace(".tex", ".png").replace(".dds", ".png")
        return CDRAGON_GAME_BASE + p
    guessed = "assets/ux/tft/championsplashes/{}_mobile.png".format(api_name.lower())
    return CDRAGON_GAME_BASE + guessed


def build_trait_lookup(set_data: dict) -> dict:
    lookup = {}
    for trait in set_data.get("traits", []):
        api = trait.get("apiName", "")
        name = trait.get("name", "")
        if api and name:
            lookup[api] = name
    return lookup


def parse_set_champions(set_key: str, set_data: dict, trait_lookup: dict) -> list:
    set_num = int(set_key)
    champions = []
    for champ in set_data.get("champions", []):
        api = champ.get("apiName", "")
        if not api:
            continue
        name = (champ.get("name") or "").strip()
        if not name:
            name = api.split("_", 1)[-1] if "_" in api else api
        cost = champ.get("cost", 0)
        if cost < 1:
            continue
        raw_traits = champ.get("traits", [])
        if not raw_traits:
            continue
        traits = [
            trait_lookup.get(t, t.split("_", 1)[-1] if "_" in t else t)
            for t in raw_traits
        ]
        stats = champ.get("stats") or {}
        range_val = int(round(stats.get("range") or 1))
        sq = champ.get("squareIcon", "") or ""
        ico = champ.get("icon", "") or ""
        if sq and not sq.startswith("{"):
            image = normalize_icon(sq, api)
        elif ico and not ico.startswith("{"):
            image = normalize_icon(ico, api)
        else:
            image = normalize_icon("", api)
        champions.append({
            "id": api,
            "name": name,
            "set": set_num,
            "cost": cost,
            "range": range_val,
            "traits": traits,
            "gender": get_champion_gender(name, warn=False),
            "image": image,
        })
    return champions


def fetch_json(url: str, timeout: int = 30):
    req = urllib.request.Request(url, headers={"User-Agent": "TFT-Quiz-App/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def main():
    print("=" * 55)
    print("  TFTdle Data Scraper (All Sets + Set 19 DDragon)")
    print("=" * 55)

    # 1. Historical TFT sets from CommunityDragon
    print("\n[1/2] Fetching historical TFT sets from CommunityDragon ...")
    cdragon_data = fetch_json(CDRAGON_URL, timeout=120)
    sets = cdragon_data.get("sets", {})
    hist_keys = sorted([k for k in sets.keys() if k.isdigit() and int(k) < 19], key=int)

    historical_champions = []
    seen = set()
    for set_key in hist_keys:
        set_data = sets[set_key]
        trait_lookup = build_trait_lookup(set_data)
        parsed = parse_set_champions(set_key, set_data, trait_lookup)
        count = 0
        for c in parsed:
            key = (c["id"], c["set"])
            if key not in seen:
                seen.add(key)
                historical_champions.append(c)
                count += 1
        print(f"  Set {set_key:>2}: {count:>3} champions")

    # 2. Authoritative Set 19 from Riot Data Dragon
    print("\n[2/2] Fetching Set 19 from Riot Data Dragon ...")
    ver = fetch_json(DDRAGON_VERSIONS_URL)[0]
    url = f"https://ddragon.leagueoflegends.com/cdn/{ver}/data/en_US/tft-champion.json"
    champs_raw = fetch_json(url).get("data", {})

    traits_by_id = {}
    data_json_path = os.path.join("frontend", "data.json")
    if os.path.exists(data_json_path):
        with open(data_json_path, "r", encoding="utf-8") as f:
            for c in json.load(f).get("champions", []):
                cid = c.get("id") or c.get("apiName")
                if cid and c.get("traits"):
                    traits_by_id[cid] = c["traits"]

    missing_ids = [v.get("id", k) for k, v in champs_raw.items() if v.get("id", k) not in SET19_CHAMPION_RANGE]
    if missing_ids:
        raise SystemExit(f"Missing attack range mapping for: {missing_ids}")

    set19_champions = []
    for k, v in champs_raw.items():
        champ_id = v.get("id", k)
        raw_name = (v.get("name") or k).strip()
        if champ_id == "DA_Akali_TrueDamage19":
            name = "Akali (True Damage)"
            gender_key = "Akali"
        elif champ_id == "DA_AkaliKDA19":
            name = "Akali (K/DA)"
            gender_key = "Akali"
        else:
            name = raw_name
            gender_key = raw_name

        cost = v.get("cost") or v.get("tier") or 1
        img = v.get("image") or {}
        icon_file = img.get("icon") or img.get("full")
        image_url = f"https://ddragon.leagueoflegends.com/cdn/{ver}/img/tft-champion/{icon_file}" if icon_file else ""
        traits = traits_by_id.get(champ_id) or traits_by_id.get(k) or ["Set 19"]
        assert traits != ["Set 19"], f"Missing real traits for {champ_id}"
        set19_champions.append({
            "id": champ_id,
            "name": name,
            "set": 19,
            "cost": cost,
            "range": SET19_CHAMPION_RANGE[champ_id],
            "traits": traits,
            "gender": get_champion_gender(gender_key, warn=True),
            "image": image_url,
        })

    assert len(set19_champions) == 94, f"Expected 94 Set 19 champions, got {len(set19_champions)}"
    print(f"  Set 19: {len(set19_champions):>3} champions (DDragon {ver})")

    all_champions = historical_champions + set19_champions
    os.makedirs("frontend", exist_ok=True)
    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(all_champions, f, indent=2, ensure_ascii=False)

    print(f"\n  OK -- wrote {len(all_champions)} total champions ({len(historical_champions)} historical + {len(set19_champions)} Set 19) to {OUTPUT_FILE}")


if __name__ == "__main__":
    main()
