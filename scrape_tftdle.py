"""
TFTdle Data Scraper (Official Riot Data Dragon Only)
Fetches Set 19 champions from ddragon.leagueoflegends.com and writes
frontend/tftdle_champions.json.
"""

import json
import os
import urllib.request

DDRAGON_VERSIONS_URL = "https://ddragon.leagueoflegends.com/api/versions.json"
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
    "Elder Dragon": "Other", "Idas": "Female", "Kobuko": "Male", "Nomsy": "Male",
    "Norra": "Female", "Norra & Yuumi": "Female", "Poggles": "Other",
    "Shi Oh Yu": "Female", "Silco": "Male", "Sohm": "Female", "Sy'fen": "Male",
    "Terra": "Other", "Zippy": "Male",
}


def get_champion_gender(raw_name: str) -> str:
    clean = raw_name.strip()
    if clean in GENDER_MAP:
        return GENDER_MAP[clean]
    if "&" in clean:
        parts = [p.strip() for p in clean.split("&")]
        genders = {GENDER_MAP.get(p, "Other") for p in parts}
        return genders.pop() if len(genders) == 1 else "Other"
    return "Other"


def fetch_json(url: str):
    req = urllib.request.Request(url, headers={"User-Agent": "TFT-Quiz-App/1.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def main():
    print("=" * 55)
    print("  TFTdle Data Scraper (Riot Data Dragon)")
    print("=" * 55)

    ver = fetch_json(DDRAGON_VERSIONS_URL)[0]
    url = f"https://ddragon.leagueoflegends.com/cdn/{ver}/data/en_US/tft-champion.json"
    champs_raw = fetch_json(url).get("data", {})

    # Load traits from frontend/data.json if available
    traits_by_id = {}
    data_json_path = os.path.join("frontend", "data.json")
    if os.path.exists(data_json_path):
        with open(data_json_path, "r", encoding="utf-8") as f:
            for c in json.load(f).get("champions", []):
                cid = c.get("id") or c.get("apiName")
                if cid and c.get("traits"):
                    traits_by_id[cid] = c["traits"]

    champions = []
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
        champions.append({
            "id": champ_id,
            "name": name,
            "set": 19,
            "cost": cost,
            "range": 1,
            "traits": traits_by_id.get(champ_id) or traits_by_id.get(k) or ["Set 19"],
            "gender": get_champion_gender(gender_key),
            "image": image_url,
        })

    os.makedirs("frontend", exist_ok=True)
    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(champions, f, indent=2, ensure_ascii=False)

    print(f"  OK -- wrote {len(champions)} Set 19 champions to {OUTPUT_FILE} (DDragon {ver})")


if __name__ == "__main__":
    main()
