"""
TFT Quiz App — Data Pipeline (Set 19: Prismatic Tour)
Fetches official Set 19 data exclusively from Riot Data Dragon.
"""

import json
import os
import re
import urllib.request

DDRAGON_VERSIONS_URL = "https://ddragon.leagueoflegends.com/api/versions.json"
OUTPUT_DIR = "frontend"
OUTPUT_FILE = os.path.join(OUTPUT_DIR, "data.json")

SET19_CHAMPION_TRAITS = {
    "DA_19_Ahri": ["K/DA", "Choreographer"],
    "DA_Akali_TrueDamage19": ["True Damage", "Freestyle"],
    "DA_AkaliKDA19": ["K/DA"],
    "DA_Alistar19": ["Country"],
    "DA_Alune19": ["Heartsteel", "Manager", "Prodigy"],
    "DA_Amumu19": ["Emo"],
    "DA_Annie19": ["Ionic Spark", "Arcanist", "Juggernaut"],
    "DA_Aphelios19": ["Heartsteel"],
    "DA_Ashe19": ["Beach Pop", "Swiftstriker"],
    "DA_Aurora19": ["Ionic Spark", "Renegade"],
    "DA_Bard19": ["Jazz", "Swiftstriker"],
    "DA_BaronNashor19": ["One Monster Band"],
    "DA_Braum19": ["Illbeats", "Juggernaut"],
    "DA_Briar19": ["Ionic Spark", "Slayer"],
    "DA_Camille19": ["Rock", "Slayer"],
    "DA_Draven19": ["Illbeats", "Trickshot"],
    "DA_DrMundo19": ["Record Mogul", "Manager"],
    "DA_Ekko19": ["True Damage", "Juggernaut", "Prodigy"],
    "DA_Elise19": ["Ionic Spark", "Frontman"],
    "DA_Evelynn19": ["K/DA", "Renegade"],
    "DA_Ezreal19": ["Heartsteel", "Encore"],
    "DA_Galio19": ["Jazz", "Frontman"],
    "DA_Garen19": ["Synthwave", "Choreographer"],
    "DA_Gnar19": ["Pentakill", "Trickshot"],
    "DA_Gragas19": ["K/DA", "Juggernaut"],
    "DA_Graves19": ["Beach Pop", "Renegade"],
    "DA_Gwen19": ["Ionic Spark", "Melodic Heart"],
    "DA_Illaoi19": ["Illbeats", "Frontman"],
    "DA_Janna19": ["Windblessed", "Gu Feng", "Prodigy"],
    "DA_Jax19": ["EDM", "Bodyguard", "Swiftstriker"],
    "DA_Jhin19": ["Classical", "Encore"],
    "DA_Jinx19": ["Ionic Spark", "Hitmaker"],
    "DA_Kaisa19": ["K/DA", "Trickshot"],
    "DA_Karthus19": ["Pentakill", "Arcanist"],
    "DA_Katarina19": ["Classical", "Slayer"],
    "DA_Kayle19": ["Pentakill", "Swiftstriker"],
    "DA_Kayn19": ["Heartsteel", "Slayer"],
    "DA_Kennen19": ["True Damage", "Bodyguard"],
    "DA_Kobuko19": ["Hyperpop", "Frontman"],
    "DA_KSante19": ["Heartsteel", "Bodyguard"],
    "DA_LeeSin19": ["Gu Feng"],
    "DA_Leona19": ["K/DA", "Bodyguard", "Manager"],
    "DA_Lillia19": ["K/DA", "Bodyguard"],
    "DA_Locke19": ["Rock", "Swiftstriker"],
    "DA_Lucian19": ["Jazz", "Encore", "Hitmaker"],
    "DA_Lulu19": ["Hyperpop", "Choreographer"],
    "DA_Lux19": ["Ionic Spark", "Prodigy"],
    "DA_Malzahar19": ["Composer", "Prodigy"],
    "DA_Mel19": ["R&B", "Arcanist"],
    "DA_MissFortune19": ["8-Bit", "Hitmaker"],
    "DA_Mordekaiser19": ["Pentakill"],
    "DA_Nasus19": ["Classical", "Bodyguard"],
    "DA_Neeko19": ["K/DA", "Encore", "Prodigy"],
    "DA_Nidalee19": ["Mariachi", "Choreographer"],
    "DA_Nunu19": ["Disco", "Frontman"],
    "DA_Olaf19": ["Pentakill", "Rock", "Juggernaut"],
    "DA_Pyke19": ["Rock", "Renegade"],
    "DA_Qiyana19": ["True Damage", "Renegade"],
    "DA_Rakan19": ["Boy Band", "Choreographer"],
    "DA_Rell19": ["R&B", "Beat Master"],
    "DA_RenataGlasc19": ["Classical", "Choreographer"],
    "DA_Renekton19": ["Beach Pop", "Frontman"],
    "DA_Samira19": ["Classical", "Renegade", "Trickshot"],
    "DA_Senna19": ["True Damage", "Hitmaker"],
    "DA_Seraphine19_Indie": ["Indie"],
    "DA_Sett19": ["Heartsteel", "Frontman"],
    "DA_Shyvana19": ["Ionic Spark", "Frontman"],
    "DA_Smeech19": ["Jazz", "Slayer"],
    "DA_Sona19": ["Producer"],
    "DA_Swain19": ["Rock", "Arcanist", "Frontman"],
    "DA_Syndra19": ["Beach Pop", "Choreographer"],
    "DA_Taliyah19": ["Beach Pop", "Encore"],
    "DA_Taric19": ["Beach Pop", "Juggernaut"],
    "DA_Teemo19": ["Hyperpop", "Hype Man"],
    "DA_Thresh19": ["Classical", "Frontman"],
    "DA_Tibbers19": ["Ionic Spark", "Bodyguard"],
    "DA_Tristana19": ["Hyperpop", "Hitmaker"],
    "DA_TwistedFate19": ["Tango", "Trickshot"],
    "DA_Varus19": ["Rock", "Encore"],
    "DA_Vayne19": ["Rock", "Trickshot"],
    "DA_Vi19": ["EDM", "Juggernaut"],
    "DA_Viego19": ["Pentakill", "Choreographer", "Slayer"],
    "DA_Vladimir19": ["Classical", "Arcanist"],
    "DA_Wukong19": ["Gu Feng"],
    "DA_Xayah19": ["Gu Feng", "Hitmaker"],
    "DA_Yasuo19": ["True Damage", "Slayer"],
    "DA_Yone19": ["Heartsteel", "Slayer"],
    "DA_Yorick19": ["Pentakill", "Juggernaut"],
    "DA_Yunara19": ["Ionic Spark", "Swiftstriker"],
    "DA_Yuumi19": ["Illbeats", "Encore"],
    "DA_Zac19": ["Beach Pop", "Juggernaut"],
    "DA_Zeri19": ["Goth", "Swiftstriker"],
    "DA_Ziggs19": ["Hyperpop", "Arcanist", "Swiftstriker"],
    "DA_Zoe19": ["Beach Pop", "Arcanist"],
}

# Verified Set 19 champion spells extracted from CommunityDragon TFT Unreal localization
try:
    from set19_spells_draft import SET19_CHAMPION_SPELLS
except ImportError:
    SET19_CHAMPION_SPELLS: dict[str, dict] = {}


def fetch_json(url: str):
    req = urllib.request.Request(url, headers={"User-Agent": "TFT-Quiz-App/1.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def clean_description(text: str) -> str:
    """Strip <img id="..."/>, <rules>, <Rules>, </>, HTML tags, and normalize \\r\\n."""
    if not text:
        return ""
    cleaned = text.replace("\r\n", " ").replace("\n", " ").replace("\\n", " ")
    cleaned = re.sub(r"<img\s+[^>]*>", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"</?(?:rules|Rules)>", " ", cleaned)
    cleaned = cleaned.replace("</>", " ")
    cleaned = re.sub(r"<[^>]+>", " ", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def fetch_unlockables(ver: str) -> dict:
    """Fetch official Set 19 unlockable champion requirements (tft-unlockable.json)."""
    url = f"https://ddragon.leagueoflegends.com/cdn/{ver}/data/en_US/tft-unlockable.json"
    try:
        return fetch_json(url).get("data", {})
    except Exception:
        return {}


def main():
    print("=" * 55)
    print("  TFT Quiz App -- Set 19 Data Dragon Pipeline")
    print("=" * 55)

    print("\n[1/6] Fetching latest Data Dragon version ...")
    versions = fetch_json(DDRAGON_VERSIONS_URL)
    ver = versions[0]
    base = f"https://ddragon.leagueoflegends.com/cdn/{ver}/data/en_US"
    print(f"  OK -- version {ver}")

    print("\n[2/6] Fetching tft-unlockable.json ...")
    unlockables_raw = fetch_unlockables(ver)
    print(f"  OK -- {len(unlockables_raw)} unlockables")

    print("\n[3/6] Fetching tft-champion.json ...")
    champs_raw = fetch_json(f"{base}/tft-champion.json").get("data", {})
    champions = []
    unlockables = []

    for k, v in champs_raw.items():
        champ_id = v.get("id", k)
        name = v.get("name", k)
        img = v.get("image") or {}
        icon_file = img.get("icon") or img.get("full")
        icon_url = f"https://ddragon.leagueoflegends.com/cdn/{ver}/img/tft-champion/{icon_file}" if icon_file else None
        cost = v.get("cost") or v.get("tier") or 1

        # Parse traits natively if Riot adds them; otherwise use SET19_CHAMPION_TRAITS
        raw_traits = v.get("traits")
        if isinstance(raw_traits, list) and raw_traits:
            traits = list(raw_traits)
        else:
            traits = list(SET19_CHAMPION_TRAITS.get(champ_id) or SET19_CHAMPION_TRAITS.get(k, []))

        raw_ability = v.get("ability")
        spell = None
        if isinstance(raw_ability, dict):
            ab_name = (raw_ability.get("name") or "").strip()
            ab_desc = clean_description(raw_ability.get("desc", "") or raw_ability.get("description", ""))
            if ab_name and ab_name.lower() != name.strip().lower() and ab_desc:
                spell = {
                    "name": ab_name,
                    "desc": ab_desc,
                    "description": ab_desc,
                    "variables": raw_ability.get("variables", {}),
                }

        if spell is None:
            draft_spell = SET19_CHAMPION_SPELLS.get(champ_id) or SET19_CHAMPION_SPELLS.get(k)
            if isinstance(draft_spell, dict):
                sp_name = (draft_spell.get("name") or "").strip()
                sp_desc = clean_description(draft_spell.get("description") or draft_spell.get("desc") or "")
                if sp_name and sp_name.lower() != name.strip().lower() and sp_desc:
                    spell = {
                        "name": sp_name,
                        "desc": sp_desc,
                        "description": sp_desc,
                        "variables": draft_spell.get("variables", {}),
                    }

        # Attach unlockable metadata if present in tft-unlockable.json
        u_raw = unlockables_raw.get(champ_id) or unlockables_raw.get(k)
        unlockable = None
        if isinstance(u_raw, dict):
            conds = [
                clean_description(c.get("description", ""))
                for c in (u_raw.get("conditions") or [])
                if isinstance(c, dict) and c.get("description")
            ]
            if conds:
                unlockable = {
                    "requiredPlayerLevel": u_raw.get("requiredPlayerLevel", 0),
                    "conditions": conds,
                }
                unlockables.append({
                    "id": champ_id,
                    "name": name,
                    "cost": cost,
                    "icon": icon_url,
                    "requiredPlayerLevel": u_raw.get("requiredPlayerLevel", 0),
                    "conditions": conds,
                    "description": " ".join(conds),
                })

        champions.append({
            "id": champ_id,
            "apiName": champ_id,
            "name": name,
            "tier": v.get("tier", cost),
            "cost": cost,
            "traits": traits,
            "icon": icon_url,
            "spell": spell,
            "unlockable": unlockable,
        })
    print(f"  OK -- {len(champions)} champions ({len(unlockables)} unlockable)")

    print("\n[4/6] Fetching tft-trait.json ...")
    traits_raw = fetch_json(f"{base}/tft-trait.json").get("data", {})
    traits = []
    for k, v in traits_raw.items():
        img = v.get("image") or {}
        full_file = img.get("full")
        traits.append({
            "id": v.get("id", k),
            "apiName": v.get("id", k),
            "name": v.get("name", k),
            "desc": clean_description(v.get("desc", "") or v.get("description", "")),
            "icon": f"https://ddragon.leagueoflegends.com/cdn/{ver}/img/tft-trait/{full_file}" if full_file else None,
        })
    print(f"  OK -- {len(traits)} traits")

    print("\n[5/6] Fetching tft-augments.json ...")
    augs_raw = fetch_json(f"{base}/tft-augments.json").get("data", {})
    augments = []
    for k, v in augs_raw.items():
        aug_id = v.get("id", k)
        if aug_id.startswith("DA_18_") or k.startswith("DA_18_"):
            continue
        img = v.get("image") or {}
        full_file = img.get("full")
        desc = clean_description(v.get("description", ""))
        augments.append({
            "id": aug_id,
            "apiName": aug_id,
            "name": v.get("name", k),
            "desc": desc,
            "description": desc,
            "icon": f"https://ddragon.leagueoflegends.com/cdn/{ver}/img/tft-augment/{full_file}" if full_file else None,
        })
    print(f"  OK -- {len(augments)} augments")

    print("\n[6/6] Fetching tft-item.json ...")
    items_raw = fetch_json(f"{base}/tft-item.json").get("data", {})
    items = []
    for k, v in items_raw.items():
        img = v.get("image") or {}
        full_file = img.get("full")
        items.append({
            "id": v.get("id", k),
            "name": v.get("name", k),
            "icon": f"https://ddragon.leagueoflegends.com/cdn/{ver}/img/tft-item/{full_file}" if full_file else None,
        })
    print(f"  OK -- {len(items)} items")

    os.makedirs(OUTPUT_DIR, exist_ok=True)
    output = {
        "version": ver,
        "champions": champions,
        "traits": traits,
        "augments": augments,
        "items": items,
        "unlockables": unlockables,
    }
    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(output, f, indent=2, ensure_ascii=False)

    print("\n" + "=" * 55)
    print(f"  DONE  Wrote {OUTPUT_FILE} (DDragon {ver})")
    print(f"      Champions   : {len(champions)}")
    print(f"      Unlockables : {len(unlockables)}")
    print(f"      Traits      : {len(traits)}")
    print(f"      Augments    : {len(augments)}")
    print(f"      Items       : {len(items)}")
    print("=" * 55)


if __name__ == "__main__":
    main()
