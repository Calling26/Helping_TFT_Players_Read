"""
Build a candidate SET19_CHAMPION_SPELLS draft from CommunityDragon TFT Unreal
localization files (19.1.0 and pbe) paired against official Data Dragon data.
"""

import json
import os
import re
import urllib.request

HEADERS = {"User-Agent": "Mozilla/5.0"}
CDRAGON_BASES = [
    "https://explore.communitydragon.org/tft/19.1.0",
    "https://explore.communitydragon.org/tft/pbe",
]
LOC_REL_PATHS = [
    "tft/content/localization/game/en-us/game.json",
    "tft/content/localization/game_locchunk1/en-us/game_locchunk1.json",
]
ABILITY_TAG_MARKERS = (
    "<TFTCurveTable",
    "<TFTAttribute",
    "<physicalDamage",
    "<magicDamage",
    "<trueDamage",
    "<shield",
    "<healing",
    "<TFTKeyword",
    "<Keyword",
    "<keyword",
)
UI_STOPWORDS = {
    "loading...", "ready...", "range", "status", "pass", "play", "back",
    "next", "submit", "cancel", "confirm", "continue", "close", "done",
    "options", "settings", "audio", "video", "controls", "general",
    "online", "offline", "away", "busy", "accept", "decline", "invite",
    "gold", "health", "armor", "magic resist", "attack speed", "crit",
    "damage", "shield", "mana", "cost", "tier", "traits", "items",
}

VERIFIED_SET19_SPELL_MAP = {
    "DA_19_Ahri": ("Instant Crush", "62F7FBFA"),
    "DA_Akali_TrueDamage19": ("Two Sides", "69E3DDE3"),
    "DA_AkaliKDA19": ("Sk8er Gurl", "5B65F60F"),
    "DA_Alistar19": ("Blue Cow Crying in the Rain", "59A5D8B1"),
    "DA_Alune19": ("Spotlight", "53945BF2"),
    "DA_Amumu19": ("So Sad and Lorn", "1303EB64"),
    "DA_Annie19": ("Tibbers! I Can't See the Stage", "0B1130A0"),
    "DA_Aphelios19": ("Crafted Cadence", "09ACDCED"),
    "DA_Ashe19": ("One Thousand Arrows", "1C01B151"),
    "DA_Aurora19": ("Between Worlds Apart", "A22CE9A6"),
    "DA_Bard19": ("Chime Me to the Moon", "5DE885B3"),
    "DA_BaronNashor19": ("Full Orchestra", "67ABD824"),
    "DA_Braum19": ("Drop the Beatdown", "DCAB23D9"),
    "DA_Briar19": ("Snack Attack", "A0A05513"),
    "DA_Camille19": ("Hookshot Through the Heart", "FFDC4E0A"),
    "DA_Draven19": ("You Spin Me Round (Like An Axe)", "B25E6EBF"),
    "DA_DrMundo19": ("Pump It Up!", "A2B20313"),
    "DA_Ekko19": ("Turn Back Time", "D738BCDF"),
    "DA_Elise19": ("Cocoon", "DFE6FD82"),
    "DA_Evelynn19": ("Villainous", "C3FED41E"),
    "DA_Ezreal19": ("Arcane Arpeggio", "C07FEF38"),
    "DA_Galio19": ("Good Reverberations", "23C2016F"),
    "DA_Garen19": ("Reverberation Devastation", "A59B2763"),
    "DA_Gnar19": ("Hard Rock", "C59D3658"),
    "DA_Gragas19": ("Feelin' Shot Shot Shot", "823C91C5"),
    "DA_Graves19": ("Bite the Bullet", "672E1FBB"),
    "DA_Gwen19": ("Snip Snip!", "86C32F15"),
    "DA_Illaoi19": ("Going Platinum", "8A5E13A5"),
    "DA_Janna19": ("Hymn of the Heaven's Gale", "C96C4C84"),
    "DA_Jax19": ("Hit the Drop", "133F301E"),
    "DA_Jhin19": ("String Quartet", "65B264AF"),
    "DA_Jinx19": ("Boom Boom POW POW", "70ADC537"),
    "DA_Kaisa19": ("Icathian Rain", "F11FAEC3"),
    "DA_Karthus19": ("Last Rites", "35B00C87"),
    "DA_Katarina19": ("Blade Sonata", "31238496"),
    "DA_Kayle19": ("Stairway to Hell", "B1FF6DFE"),
    "DA_Kayn19": ("Shadow of the Night", "DEB89B5C"),
    "DA_Kennen19": ("Electric Shock", "E993D5BD"),
    "DA_Kobuko19": ("Paws in the Air", "44766700"),
    "DA_KSante19": ("Mosh Till You Drop", "F5964226"),
    "DA_LeeSin19": ("Celestial Combo To Impress The Heavens", "98832920"),
    "DA_Leona19": ("Coordinated Light Show", "A2C243FA"),
    "DA_Lillia19": ("Glimmer in the Night", "CAB0410B"),
    "DA_Locke19": ("Pursue Sin (The Soul Nail Song)", "D16C0A35"),
    "DA_Lucian19": ("Relentless Pursuit", "C6AAD35B"),
    "DA_Lulu19": ("Glitterlance", "D4EA5104"),
    "DA_Lux19": ("Lux Lux Beam!", "5AF54F98"),
    "DA_Malzahar19": ("Forbidden Cacophony", "95F947C9"),
    "DA_Mel19": ("Chain of Blues", "7598581C"),
    "DA_MissFortune19": ("Pinball Wizard", "7805DB1D"),
    "DA_Mordekaiser19": ("Hand of Doom", "88668F64"),
    "DA_Nasus19": ("Soul Siphon", "8AB8B883"),
    "DA_Neeko19": ("Fan Clubbing", "D1156300"),
    "DA_Nidalee19": ("Pounce Party/Dance of Life", "5114EC41"),
    "DA_Nunu19": ("Snowball Boogie", "A0646367"),
    "DA_Olaf19": ("Ragnarok 'n' Roll", "8D82EB80"),
    "DA_Pyke19": ("Execute Gon' Give it to Ya", "708DAD11"),
    "DA_Qiyana19": ("Mic Drop", "1D0A55A5"),
    "DA_Rakan19": ("Fly like a Peacock", "A800319A"),
    "DA_Rell19": ("Rhythm Blaster / Metal Pony Club", "9FBB2422"),
    "DA_RenataGlasc19": ("Hostile Measures", "658F92CC"),
    "DA_Renekton19": ("Crocodile Rock", "C8F35B55"),
    "DA_Samira19": ("Bullets N' Roses", "11D95598"),
    "DA_Senna19": ("Shadow Beat Melisma", "8C558C32"),
    "DA_Seraphine19_Indie": ("Keep on Rising", "96F485B1"),
    "DA_Sett19": ("Left Hand Free", "EE326F49"),
    "DA_Shyvana19": ("Primordial Breath", "C9B5B297"),
    "DA_Smeech19": ("Lockpicking", "2D16544F"),
    "DA_Sona19": ("Prismatic Crescendo", "4E99B13B"),
    "DA_Swain19": ("A Cruel Devil's Thesis", "871B99AF"),
    "DA_Syndra19": ("Serve's Up", "EEA44791"),
    "DA_Taliyah19": ("Crowd Surfing", "63F10ABC"),
    "DA_Taric19": ("Guard the Talent", "9EC1E15B"),
    "DA_Teemo19": ("Going Viral", "4F21849B"),
    "DA_Thresh19": ("Dark Passage (Reprise)", "DF4E4A40"),
    "DA_Tibbers19": ("Hellraiser", "7A56823A"),
    "DA_Tristana19": ("GlitterBOM3S", "F25C5843"),
    "DA_TwistedFate19": ("Wildcard Cortado", "ED1ECCC7"),
    "DA_Varus19": ("We DID Start the Fire", "CC26B8FA"),
    "DA_Vayne19": ("Sword of Truth", "5A663179"),
    "DA_Vi19": ("Percussive Slam", "153A87D3"),
    "DA_Viego19": ("Heartbreaker", "E2435864"),
    "DA_Vladimir19": ("The Opera Phantom", "5E483B58"),
    "DA_Wukong19": ("The Tricks of the Many Mythical Tricksters", "6B7CA21D"),
    "DA_Xayah19": ("Feathers Flying Like Leaves on the Wind", "422A2085"),
    "DA_Yasuo19": ("Last Breath", "A69D0F52"),
    "DA_Yone19": ("Danse Macabre", "1FEFE849"),
    "DA_Yorick19": ("Undead Mosh Pit", "64DA3D76"),
    "DA_Yunara19": ("Cultivation of Teen Spirit", "F5FE9774"),
    "DA_Yuumi19": ("Girl, Put Your Records On (Your Head)", "0361D255"),
    "DA_Zac19": ("Cannonball!", "4DBDAA3A"),
    "DA_Zeri19": ("Lasers After Midnight", "7CFC07D6"),
    "DA_Ziggs19": ("Glitterbomb", "4AD3F1F7"),
    "DA_Zoe19": ("Paddle Ball", "1A37E493"),
}


def clean_plain_spell_desc(raw: str) -> str:
    """Convert intermediate {Token} ability text into clean, readable plain English."""
    s = raw
    s = re.sub(r"(\{[^}]+\}%?)\s+\1", r"\1", s)
    s = re.sub(r"\(\s*Current Fame:[^)]*\)\s*Illaoi has gone Platinum!\s*\(\s*Gold Generated:[^)]*\)", "", s)
    s = re.sub(r"\(\s*(?:Current [^)]*|Total Increase:[^)]*|Gold Gained:[^)]*|Unleashed Beats:[^)]*|\{Stack\}[^)]*|Minimum damage:[^)]*|\{TumbleCooldown\}[^)]*)\)", "", s)
    s = re.sub(r"Current Bonus:\s*\{[^}]+\}\s*Ability Power", "", s)
    s = re.sub(r"\s+(?:Vulnerable:\s*Increase Damage Taken|Slow:\s*Reduce Attack Speed|Weaken:\s*[Rr]educe Damage (?:Amp|Dealt)|Shred:\s*reduce Magic Resist|Debuffs:\s*Burn,.*)$", "", s)

    s = re.sub(r"\{MagicDamage\}\s*\+\s*\{MagicDamage\}\s*max Health magic damage", "magic damage plus max Health magic damage", s)
    s = re.sub(r"\{PhysicalDamage\}\s*physical damage\s*\+\s*\{PhysicalDamage\}\s*per Beat", "physical damage plus bonus physical damage per Beat", s)
    s = re.sub(r"\{MagicDamage\}\s*magic damage\s*(?:to all enemies hit\s*)?\+\s*\{MagicDamage\}\s*split", lambda m: m.group(0).replace("+ {MagicDamage}", "plus bonus magic damage"), s)
    for tok, dtype in [("{MagicDamage}", "magic damage"), ("{PhysicalDamage}", "physical damage"), ("{TrueDamage}", "true damage")]:
        s = re.sub(rf"an additional\s+{re.escape(tok)}\s+{dtype}", f"bonus {dtype}", s, flags=re.IGNORECASE)
        s = re.sub(rf"{re.escape(tok)}\s+(bonus\s+)?{dtype}", lambda m: (m.group(1) or "") + dtype, s, flags=re.IGNORECASE)
        s = re.sub(rf"drain\s+{re.escape(tok)}\s+max Health", "drain max Health", s)
        s = re.sub(rf"{re.escape(tok)}\s+damage\b", dtype, s)
        s = re.sub(rf"increase damage by\s+{re.escape(tok)}", "increase the magic damage", s)
        s = re.sub(rf"{re.escape(tok)}", dtype, s)

    s = re.sub(r"\b(Grant|grant|Gain|gain)s?\s+\{Shield\}\s+Shield", lambda m: f"{m.group(0).split()[0]} a Shield", s)
    s = re.sub(r"\{Shield\}\s+Shield", "a Shield", s)
    s = re.sub(r"all damage being rewinded\s*\+\s*\{Heal\}\s*Health", "all rewound damage plus bonus Health", s)
    s = re.sub(r"\b(Restore|restore|Restores|restores|Restoring|restoring)\s+\{Heal\}\s+Health", r"\1 Health", s)
    s = re.sub(r"\b(Heal|heal)\s+\{Heal\}\s+Health", r"\1", s)
    s = re.sub(r"healing for\s+\{Heal\}", "healing Health", s)
    s = re.sub(r"healing\s+\{Heal\}\s+each second", "healing Health each second", s)
    s = re.sub(r"\b(Heal|heal)s?\s+\{Heal\}", lambda m: m.group(0).split()[0], s)
    s = re.sub(r"gaining\s+\{Heal\}\s+(max\s+)?Health", lambda m: "gaining bonus " + (m.group(1) or "") + "Health", s)
    s = re.sub(r"Increase an ally's Health by\s+\{Heal\}", "Grant an ally bonus Health", s)

    s = re.sub(r"increased to \{[^}]+\} seconds", "for longer", s)
    s = re.sub(r"\bfor\s+the\s+next\s+\{[^}]+\}\s+attacks", "for the next several attacks", s)
    s = re.sub(r"\bThe\s+next\s+\{[^}]+\}\s+attacks", "The next several attacks", s)
    s = re.sub(r"\bthe\s+next\s+\{[^}]+\}\s+attacks", "the next several attacks", s)
    s = re.sub(r"\bFor\s+\{[^}]+\}\s+seconds,\s*", "For a short duration, ", s)
    s = re.sub(r"\bCharge up for\s+\{[^}]+\}\s+seconds", "Charge up briefly", s)
    s = re.sub(r"\blasts\s+\{[^}]+\}\s+seconds", "lasts a short duration", s)
    s = re.sub(r"\bover\s+\{[^}]+\}\s+seconds", "over a short duration", s)
    s = re.sub(r"\bfor\s+\{[^}]+\}\s+seconds?", "briefly", s)
    s = re.sub(r"\bEvery\s+\{[^}]+\}(?:st|nd|rd|th)\s+cast", "Periodically on cast", s)
    s = re.sub(r"\bAfter\s+every\s+\{[^}]+\}\s+takedowns", "After enough takedowns", s)
    s = re.sub(r"\bEvery\s+\{[^}]+\}\s+takedowns", "After enough takedowns", s)
    s = re.sub(r"\bEvery\s+\{[^}]+\}\s+attacks", "Every few attacks", s)
    s = re.sub(r"\bevery\s+\{[^}]+\}\s+attacks", "every few attacks", s)
    s = re.sub(r"\bEvery\s+\{[^}]+\}\s+seconds,\s*", "Periodically, ", s)
    s = re.sub(r"\bevery\s+\{[^}]+\}\s+seconds,\s*", "periodically, ", s)

    s = re.sub(r"\bwithin\s+\{[^}]+\}\s+[Hh]ex(?:es)?\s+of\s+them", "near them", s)
    s = re.sub(r"\bwithin\s+\{[^}]+\}\s+[Hh]ex(?:es)?", "within range", s)
    s = re.sub(r"\bin\s+a\s+\{[^}]+\}\s+[Hh]ex\s+(area|radius|zone)", r"in a nearby \1", s)
    s = re.sub(r"\bcreating\s+a\s+\{[^}]+\}\s+[Hh]ex\s+zone", "creating a hex zone", s)
    s = re.sub(r"\ba\s+magnificent\s+\{[^}]+\}\s+hex\s+field", "a magnificent hex field", s)
    s = re.sub(r"\+\{RangeBonus\}\s+Attack Range", "bonus Attack Range", s)

    s = re.sub(r"Start combat with \{BaseFoxFires\} fox-fires and gain \{FoxFiresPerCast\} after casting, up to \{MaxFoxFires\}\.", "Start combat with fox-fires and gain additional fox-fires after casting up to a maximum.", s)
    s = re.sub(r"up to \{HeartsteelStan_MaxChakrams\}\.", "up to a maximum.", s)
    s = re.sub(r"After collecting \{HeartsteelStan_MaxChakrams\},", "At max Chakrams,", s)
    s = re.sub(r"Start combat with \{HeartsteelStan_CombatStartChakrams\} Chakrams", "Start combat with bonus Chakrams", s)
    s = re.sub(r"have \{AttackSpeedCalc1\} Attack Speed", "gain bonus Attack Speed", s)
    s = re.sub(r"grants Gnar \{AttackSpeedCalc1\} Attack Speed", "grants Gnar bonus Attack Speed", s)
    s = re.sub(r"Grant an ally \{AttackSpeedCalc1\} decaying Attack Speed", "Grant an ally bonus decaying Attack Speed", s)
    s = re.sub(r"an additional \{ManaCalc1\} Mana", "bonus Mana", s)
    s = re.sub(r"sold for \{MeepXP\} XP\. If you already have \{MaxMeeps\},", "sold for XP. If your bench is full of meeps,", s)
    s = re.sub(r"While Dr\. Mundo has \{PumpedUp_MaxHealthReq\} max Health or more,", "While Dr. Mundo has high max Health,", s)
    s = re.sub(r"If \{RefundManaNumEnemies\} or fewer enemies are hit, refund \{RefundManaAmount\} Mana\.", "If few enemies are hit, refund Mana.", s)
    s = re.sub(r"gains \{BlingBaseGainPerCast\} Fame \+ 1 more for every 10g you have, up to \{MaxGoldToEarnBlingFrom\}g\. At \{BlingRequired\} Fame,", "gains Fame plus bonus Fame per 10g you have. At max Fame,", s)
    s = re.sub(r"dropping \{BlingGoldAmount\} gold", "dropping gold", s)
    s = re.sub(r"After \{NumCastsForStorm\} casts,", "After several casts,", s)
    s = re.sub(r"recast this ability at \{PercentDamageOfPreviousCast\}% effectiveness", "recast this ability at reduced effectiveness", s)
    s = re.sub(r"Reduce all incoming damage by \{GenericCalc2\}\.", "Reduce all incoming damage by a flat amount.", s)
    s = re.sub(r"equal to \{HealthPerHype\}% of your Hyperpop Hype\.", "scaling with your Hyperpop Hype.", s)
    s = re.sub(r"a devastating \{GenericCalc2\}-part combo attack", "a devastating multi-part combo attack", s)
    s = re.sub(r"take \{SlamAOEPercent\}% of the damage", "take a portion of the damage", s)
    s = re.sub(r"take \{SpinAOEPercent\}% of the damage", "take a portion of the damage", s)
    s = re.sub(r"reducing their target's Magic Resist by \{MRShred\}", "reducing their target's Magic Resist", s)
    s = re.sub(r"reducing Armor by \{ArmorReduction\}", "reducing Armor", s)
    s = re.sub(r"steal \{ResistStealPerHit\} Armor and Magic Resist", "steal Armor and Magic Resist", s)
    s = re.sub(r"For every \{RadianceStacksForNegativeDR\} stacks of Blues,", "At enough stacks of Blues,", s)
    s = re.sub(r"until damaging enemies \{ProjectileHitNumBeforeExpire\} times,", "multiple times,", s)
    s = re.sub(r"reducing its damage by \{DamageReductionPerHit\}% each hit", "reducing its damage on each hit", s)
    s = re.sub(r"if at least \{PassiveNumAllies\} other allies are alive", "while other allies are alive", s)
    s = re.sub(r"drops below \{GenericCalc1\} max Health", "drops below a max Health threshold", s)
    s = re.sub(r"below \{GenericCalc1\} Health", "below the Health threshold", s)
    s = re.sub(r"applying \{PrimaryTargetStacks\} stacks of Toxin", "applying stacks of Toxin", s)
    s = re.sub(r"apply \{SecondaryTargetStacks\} stack of Toxin to \{NumSecondaryTargets\} nearby enemies", "apply Toxin to nearby enemies", s)
    s = re.sub(r"Gain between \{BeatGainMin\} and \{BeatGainMax\} Beats per attack\.", "Gain Beats on each attack.", s)
    s = re.sub(r"After unleashing \{GenericCalc1\} Beats,", "After unleashing enough Beats,", s)
    s = re.sub(r"and \{PassiveNumAllies\} allies gain", "and nearby allies gain", s)
    s = re.sub(r"1 or 2 of a Kind: \{2MatchGold\} Gold 3 of a Kind: Random champion 4 of a Kind: Mystery Box 5 of a Kind: Royale Mystery Box!", "1 or 2 of a Kind: Gold; 3 of a Kind: Random champion; 4 of a Kind: Mystery Box; 5 of a Kind: Royale Mystery Box!", s)
    s = re.sub(r"\+ \{PercentMaxHealthDamage\}% of the target's max Health as true damage", "plus a percentage of the target's max Health as true damage", s)
    s = re.sub(r"When they have \{GenericCalc1\} discs, the stack topples over, dealing \{PoppedDotPercentToMainTarget\}% of the stacked discs' total damage to the target and another \{PoppedDotPercentToOtherTargets\}% split among \{NumTargetsToDistributeDiscs\} nearby enemies\.", "At max discs, the stack topples over, dealing a portion of the stacked discs' total damage to the target and splitting bonus magic damage among nearby enemies.", s)
    s = re.sub(r"increase the size and damage of the disco ball by \{SizeDamageIncrease\}%\.", "increase the size and damage of the disco ball.", s)
    s = re.sub(r"increase both effects by \{KDAIncrease\}%\.", "increase both effects.", s)
    s = re.sub(r"increased by \{ExtraDamagePercentPerPounce\}% each pounce", "increasing with each pounce", s)
    s = re.sub(r"increased by up to \{[^}]+\}% based on missing Health", "increased based on missing Health", s)
    s = re.sub(r"increased by \{[^}]+\}% (against|for)", r"increased \1", s)
    s = re.sub(r"reduced by \{[^}]+\}% (?:for each|each|per)", lambda m: "reduced " + m.group(0).split()[-1].replace("each", "per"), s)

    s = re.sub(r"are \{[^}]+\}% Vulnerable", "become Vulnerable", s)
    s = re.sub(r"\{[^}]+\}% (Weakening|Shredding|Slows|Slow)", r"\1", s)
    s = re.sub(r"(?:by )?\{[^}]+\}% (more|reduced|bonus)", r"\1", s)
    s = re.sub(r"(healing|Heal) for \{[^}]+\}% of", r"\1 for a portion of", s)
    s = re.sub(r"heal \{[^}]+\}% of", "heal a portion of", s)
    s = re.sub(r"heal \{[^}]+\}% max Health", "heal a percentage of max Health", s)
    s = re.sub(r"Rewind \{[^}]+\}% of damage taken", "Rewind a portion of damage taken", s)
    s = re.sub(r"(Ignore|ignore|ignoring) \{[^}]+\}% of", r"\1 a portion of", s)
    s = re.sub(r"lose \{[^}]+\}% max Health", "lose max Health", s)
    s = re.sub(r"(At|drops below|falling to) \{[^}]+\}% (max )?Health", r"\1 a low \2Health threshold", s)
    s = re.sub(r"\{[^}]+\}% (Attack Speed|Attack Damage|Ability Power|Durability|Omnivamp|Damage Amp|max Health)", r"bonus \1", s)

    s = re.sub(r"\b(The|the) \{[^}]+\} (nearest|closest) enemies", r"\1 \2 enemies", s)
    s = re.sub(r"\bup to \{[^}]+\} (other )?nearby enemies", r"nearby enemies", s)
    s = re.sub(r"\bto \{[^}]+\} nearby (allies|enemies)", r"to nearby \1", s)
    s = re.sub(r"\battacks \{[^}]+\} times", "attacks multiple times", s)
    s = re.sub(r"\{[^}]+\} more times", "additional times", s)
    s = re.sub(r"\{[^}]+\} times", "multiple times", s)
    s = re.sub(r"\b(gain|Gain|refund|Refund) \{[^}]+\} (Gold|gold|Mana|Mana Regen|Durability|max Health|Armor and Magic Resist)", r"\1 bonus \2", s)
    s = re.sub(r"gaining \{[^}]+\} (max Health|Durability)", r"gaining bonus \1", s)
    s = re.sub(r"\bof \{[^}]+\} (arrows|bullets)\b", r"of \1", s)
    s = re.sub(r"\{[^}]+\}\s+(bolts|missiles|blasts|beams|swords|clones|feathers|flowers|rocks|confetti streams|bullets|lasers|bonus notes)", r"multiple \1", s)
    s = s.replace("briefly knocks up them up", "briefly knocks them up")

    s = re.sub(r"\s+", " ", s).strip()
    s = re.sub(r"\s+([.,;:!?])", r"\1", s)
    s = re.sub(r"\b(magic damage|physical damage|true damage)\s+\1\b", r"\1", s, flags=re.IGNORECASE)
    s = re.sub(r"\b(bonus)\s+\1\b", r"\1", s, flags=re.IGNORECASE)
    return s


def fetch_json(url: str) -> dict:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def fetch_unreal_strings() -> dict[str, str]:
    merged: dict[str, str] = {}
    for base in CDRAGON_BASES:
        for rel in LOC_REL_PATHS:
            url = f"{base}/{rel}"
            try:
                data = fetch_json(url)
                ns0 = data.get("", {})
                if isinstance(ns0, dict):
                    merged.update(ns0)
                print(f"  OK -- {url} ({len(ns0)} keys)")
            except Exception as exc:
                print(f"  WARN -- {url}: {exc}")
    return merged


def _attr_token(tag: str) -> str:
    low = tag.lower()
    if "magic" in low:
        return "{MagicDamage}"
    if "physical" in low:
        return "{PhysicalDamage}"
    if "true" in low:
        return "{TrueDamage}"
    if "shield" in low:
        return "{Shield}"
    if "heal" in low:
        return "{Heal}"
    m = re.search(r'attributeID="[^"]*\.([A-Za-z0-9_]+)"', tag, flags=re.IGNORECASE)
    if m:
        return "{" + m.group(1) + "}"
    return "{Value}"


def _curve_token(tag: str) -> str:
    m_row = re.search(r'row="([^"]+)"', tag, flags=re.IGNORECASE)
    row = m_row.group(1).strip() if m_row else "Value"
    is_pct = bool(re.search(r'format="p', tag, flags=re.IGNORECASE))
    return f"{{{row}}}%" if is_pct else f"{{{row}}}"


def clean_ability_ftext(raw: str) -> tuple[str, list[str]]:
    """Convert Unreal FText XML/curve tags into readable text and return curve row names."""
    curve_rows = re.findall(r'<TFTCurveTable[^>]*\brow="([^"]+)"', raw, flags=re.IGNORECASE)
    text = raw.replace("\r\n", " ").replace("\n", " ").replace("\\n", " ")
    text = re.sub(r"<br\s*/?>", " ", text, flags=re.IGNORECASE)
    text = re.sub(r"<img\s+[^>]*>", "", text, flags=re.IGNORECASE)
    text = re.sub(r"<TFTCurveTable[^>]*>", lambda m: _curve_token(m.group(0)), text, flags=re.IGNORECASE)
    text = re.sub(r"<TFTAttribute[^>]*>", lambda m: _attr_token(m.group(0)), text, flags=re.IGNORECASE)
    text = re.sub(r"</?(?:bright|Bright|Emphasis|Emphasis_PC|Keyword|keyword|TFTKeyword|TFTConditionalStyle|Rules|rules|physicalDamage|magicDamage|trueDamage|shield|healing|color[A-Za-z0-9_]*)[^>]*>", " ", text)
    text = text.replace("</>", " ")
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text, curve_rows


def normalize_plain(text: str) -> str:
    s = re.sub(r"\{[^}]+\}%?", "", text)
    s = re.sub(r"[^a-z0-9\s]", "", s.lower())
    return re.sub(r"\s+", " ", s).strip()


def is_excluded_non_ability(raw: str, cleaned: str) -> bool:
    if re.match(r"^\(\d+\)", cleaned):
        return True
    if any(x in cleaned for x in ("Emblem", "Prismatic Quest", "The holder gains the ", "Est. Value:")):
        return True
    if re.search(r"<TFTAttribute[^>]*/>\s*=", raw):
        return True
    alpha_words = re.findall(r"[A-Za-z]{2,}", re.sub(r"\{[^}]+\}", "", cleaned))
    if len(alpha_words) < 6:
        return True
    return False


def main():
    print("Loading frontend/data.json ...")
    with open(os.path.join("frontend", "data.json"), "r", encoding="utf-8") as f:
        data = json.load(f)

    champions = data.get("champions", [])
    aug_norms = {normalize_plain(a.get("description") or a.get("desc") or "") for a in data.get("augments", [])}
    unlock_norms = {normalize_plain(u.get("description") or "") for u in data.get("unlockables", [])}
    known_names = {
        *(c.get("name", "").strip().lower() for c in champions),
        *(t.get("name", "").strip().lower() for t in data.get("traits", [])),
        *(a.get("name", "").strip().lower() for a in data.get("augments", [])),
        *(i.get("name", "").strip().lower() for i in data.get("items", [])),
    }

    print("Fetching Unreal localization JSONs from 19.1.0 & pbe ...")
    ns0 = fetch_unreal_strings()
    print(f"Total merged default-namespace strings: {len(ns0)}")

    ability_candidates = []
    spell_name_candidates = []

    for guid, val in ns0.items():
        if not isinstance(val, str) or not val.strip():
            continue
        if any(m in val for m in ABILITY_TAG_MARKERS):
            cleaned, rows = clean_ability_ftext(val)
            if is_excluded_non_ability(val, cleaned):
                continue
            norm = normalize_plain(cleaned)
            if norm in aug_norms or norm in unlock_norms:
                continue
            ability_candidates.append({
                "guid": guid,
                "text": cleaned,
                "curve_rows": rows,
            })
        elif (
            len(guid) == 32
            and re.fullmatch(r"[0-9A-F]{32}", guid)
            and "<" not in val
            and "{" not in val
            and "/" not in val
            and ":" not in val
            and 3 <= len(val.strip()) <= 32
        ):
            s = val.strip()
            words = s.split()
            if 1 <= len(words) <= 4 and s[0].isupper() and s.lower() not in known_names and s.lower() not in UI_STOPWORDS:
                spell_name_candidates.append((guid, s))

    ability_candidates.sort(key=lambda x: x["guid"])
    spell_name_candidates.sort(key=lambda x: (x[1].lower(), x[0]))

    # Build verified spell dictionary from official localization GUIDs
    by_guid = {ab["guid"]: ab["text"] for ab in ability_candidates}
    verified_spells: dict[str, dict] = {}
    for c in champions:
        cid = c["id"]
        if cid in VERIFIED_SET19_SPELL_MAP:
            sp_name, pref = VERIFIED_SET19_SPELL_MAP[cid]
            matches = [txt for g, txt in by_guid.items() if g.startswith(pref)]
            if len(matches) == 1:
                sp_desc = clean_plain_spell_desc(matches[0])
                verified_spells[cid] = {"name": sp_name, "description": sp_desc}

    with open("set19_spells_draft.py", "w", encoding="utf-8") as f:
        f.write('"""\n')
        f.write("Verified Set 19 Champion Spells extracted from CommunityDragon TFT Unreal localization.\n")
        f.write('"""\n\n')
        f.write("SET19_CHAMPION_SPELLS = {\n")
        for c in champions:
            cid = c["id"]
            cname = c["name"]
            entry = verified_spells.get(cid)
            if entry:
                f.write(
                    f"    {json.dumps(cid)}: {{\n"
                    f"        \"name\": {json.dumps(entry['name'], ensure_ascii=False)},\n"
                    f"        \"description\": {json.dumps(entry['description'], ensure_ascii=False)},\n"
                    f"    }},  # {cname}\n"
                )
            else:
                f.write(f"    {json.dumps(cid)}: None,  # {cname}\n")
        f.write("}\n\n")
        f.write("ABILITY_DESCRIPTION_CANDIDATES = ")
        f.write(json.dumps(ability_candidates, indent=2, ensure_ascii=False))
        f.write("\n\nSPELL_NAME_CANDIDATES = ")
        f.write(json.dumps(spell_name_candidates, indent=2, ensure_ascii=False))
        f.write("\n")

    print(
        f"Wrote set19_spells_draft.py: {len(champions)} champion slots "
        f"({len(verified_spells)} verified), {len(ability_candidates)} ability descriptions, "
        f"{len(spell_name_candidates)} spell name candidates."
    )


if __name__ == "__main__":
    main()
