/* ═══════════════════════════════════════════════════════
   TFT Quiz — App Engine
   DataStore · QuizEngine · UIController · 5 Game Modes
   ═══════════════════════════════════════════════════════ */

"use strict";

// ──────────────────────────────────────────────
// Utility helpers
// ──────────────────────────────────────────────
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pick(arr, n) {
  return shuffle(arr).slice(0, n);
}

function stripHtml(s) {
  if (!s) return "";
  return s
    .replace(/%i:[^%]+%/g, "")
    .replace(/\{[^}]+\}/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\\n/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeHtml(str) {
  if (!str) return "";
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Replace @Var@ placeholders using spell.variables (star-level index). */
function resolveSpellText(desc, variables, starIndex) {
  if (!desc) return "";
  const idx = starIndex || 1;
  const cleanedDesc = desc.replace(/%i:[^%]+%/g, "");
  let resolved = cleanedDesc.replace(/@([^@]+)@/g, (_, raw) => {
    // Handle TFTUnitProperty refs
    if (raw.includes(".") && raw.includes("TFT")) return "";
    const parts = raw.split("*");
    const varName = parts[0].trim();
    let multiplier = 1;
    if (parts.length > 1) {
      const m = parseFloat(parts[1]);
      if (!isNaN(m)) multiplier = m;
    }
    // Case-insensitive & underscore/brace-stripped lookup
    const cleanVar = varName.replace(/[{}\s_]/g, "").toLowerCase();
    const key = Object.keys(variables || {}).find(
      (k) =>
        k.toLowerCase() === varName.toLowerCase() ||
        k.replace(/[{}\s_]/g, "").toLowerCase() === cleanVar
    );
    if (!key || !variables[key]) return "X";
    const vals = variables[key];
    let val = Array.isArray(vals) ? (vals[idx] ?? vals[0] ?? 0) : vals;
    val *= multiplier;
    if (Number.isFinite(val)) {
      return val === Math.floor(val) ? String(Math.floor(val)) : val.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
    }
    return String(val);
  });
  return stripHtml(resolved);
}

// ──────────────────────────────────────────────
// DataStore — loads and caches data.json
// ──────────────────────────────────────────────
const DataStore = {
  champions: [],
  traits: [],
  augments: [],
  items: [],
  unlockables: [],

  async load() {
    const res = await fetch("data.json?v=6");
    if (!res.ok) throw new Error("Failed to load data.json");
    const data = await res.json();
    this.champions = data.champions || [];
    this.traits = data.traits || [];
    this.augments = data.augments || [];
    this.items = data.items || [];
    this.unlockables = data.unlockables || [];
  },

  /** Champions that have at least 1 spell variable. */
  championsWithVars() {
    return this.champions.filter(
      (c) => c.spell && c.spell.variables && Object.keys(c.spell.variables).length >= 2
    );
  },
};

/** Return true only when a champion has a real, non-empty spell distinct from its own name. */
function hasValidSpell(champ, minDescLen = 15) {
  if (!champ || !champ.spell) return false;
  const sName = (champ.spell.name || "").trim();
  const sDesc = (champ.spell.description || champ.spell.desc || "").trim();
  if (!sName || sName.toLowerCase() === (champ.name || "").trim().toLowerCase()) return false;
  return sDesc.length >= minDescLen;
}

/**
 * Generate up to `count` distinct, TFT-safe number-mutated variants of an unlock condition.
 */
function mutateUnlockNumbers(text, count) {
  if (!text || count <= 0) return [];

  const fixGrammar = (str, startIdx, oldEndIdx, newNum) => {
    const prefix = str.slice(0, startIdx) + String(newNum);
    let suffix = str.slice(oldEndIdx);
    suffix = suffix.replace(
      /^(\s+)(item|champion|time|combat|member|second|level|kill)s?\b/i,
      (_, sp, noun) => `${sp}${noun}${newNum === 1 ? "" : "s"}`
    );
    return prefix + suffix;
  };

  // Special handling for item-count quests: strictly clamp item counts to [1, 2, 3]
  const itemMatch = /\b(\d+)\s+items?\b/i.exec(text);
  if (itemMatch) {
    const itemNum = parseInt(itemMatch[1], 10);
    const itemStart = itemMatch.index;
    const itemEnd = itemStart + itemMatch[1].length;
    const starMatch = /\b(\d+)-star\b/i.exec(text);

    const poolVariants = [];
    for (const ic of shuffle([1, 2, 3])) {
      if (ic !== itemNum) {
        poolVariants.push(fixGrammar(text, itemStart, itemEnd, ic));
      }
    }

    // If star + item (e.g. "2-star Annie holding 1 item."), also allow star level in [1, 2, 3]
    if (starMatch) {
      const starNum = parseInt(starMatch[1], 10);
      const starStart = starMatch.index;
      const starEnd = starStart + starMatch[1].length;
      for (const sc of shuffle([1, 2, 3])) {
        if (sc !== starNum) {
          const starMut = text.slice(0, starStart) + String(sc) + text.slice(starEnd);
          poolVariants.push(starMut);
        }
      }
    }

    const results = [];
    const seen = new Set([text]);
    for (const v of poolVariants) {
      if (!seen.has(v)) {
        seen.add(v);
        results.push(v);
        if (results.length >= count) break;
      }
    }
    return results;
  }

  const matches = [];
  const regex = /\d+/g;
  let m;
  while ((m = regex.exec(text)) !== null) {
    matches.push({ index: m.index, raw: m[0], num: parseInt(m[0], 10) });
  }
  if (matches.length === 0) return [];

  const isProtected = (entry) => {
    const before = text.slice(Math.max(0, entry.index - 12), entry.index);
    const after = text.slice(entry.index + entry.raw.length, entry.index + entry.raw.length + 18);
    if (/stage\s*$/i.test(before)) return true;
    if (/^\s+front\s+rows?/i.test(after)) return true;
    return false;
  };

  const isStarNumber = (entry) => {
    const after = text.slice(entry.index + entry.raw.length, entry.index + entry.raw.length + 6);
    return /^-star\b/i.test(after);
  };

  let candidates = matches.filter((e) => !isProtected(e));
  const nonStarCandidates = candidates.filter((e) => !isStarNumber(e));
  if (nonStarCandidates.length > 0) {
    candidates = nonStarCandidates;
  }
  if (candidates.length === 0) return [];

  // Prefer largest numeric value if multiple candidates exist
  const target = candidates.reduce((best, cur) => (cur.num > best.num ? cur : best), candidates[0]);

  const starOnly = isStarNumber(target);
  let candidateNums = [];
  const n = target.num;

  if (starOnly) {
    candidateNums = [1, 2, 3].filter((v) => v !== n);
  } else if (n >= 10000) {
    candidateNums = shuffle([-10000, -5000, 5000, 10000])
      .map((d) => n + d)
      .filter((v) => v >= 5000 && v !== n);
  } else if (n >= 100) {
    candidateNums = shuffle([-100, -50, -25, 25, 50, 100])
      .map((d) => n + d)
      .filter((v) => v >= 25 && v !== n);
  } else if (n >= 15) {
    candidateNums = shuffle([-15, -10, -5, 5, 10, 15])
      .map((d) => n + d)
      .filter((v) => v >= 5 && v !== n);
  } else {
    candidateNums = shuffle([-3, -2, -1, 1, 2, 3])
      .map((d) => n + d)
      .filter((v) => v >= 1 && v !== n);
  }

  const results = [];
  const seen = new Set([text]);
  const oldEnd = target.index + target.raw.length;

  for (const newVal of candidateNums) {
    const mutated = fixGrammar(text, target.index, oldEnd, newVal);
    if (!seen.has(mutated)) {
      seen.add(mutated);
      results.push(mutated);
      if (results.length >= count) break;
    }
  }
  return results;
}

// ──────────────────────────────────────────────
// QuizEngine — manages quiz state
// ──────────────────────────────────────────────
const QuizEngine = {
  mode: 0,
  questions: [],
  currentIndex: 0,
  score: 0,
  totalQuestions: 10,

  // Per-question state
  selectedAnswer: null,
  submitted: false,

  // Mode 1 sub-step tracking (cost, traits, spell)
  subStep: 0,
  subScore: 0,
  subTotal: 3,

  reset() {
    this.questions = [];
    this.currentIndex = 0;
    this.score = 0;
    this.selectedAnswer = null;
    this.submitted = false;
    this.subStep = 0;
    this.subScore = 0;
  },

  currentQuestion() {
    return this.questions[this.currentIndex] || null;
  },

  generate(mode) {
    this.mode = mode;
    this.reset();
    switch (mode) {
      case 1: this._genChampionFlashcard(); break;
      case 2: this._genReverseRecall(); break;
      case 3: this._genAugmentIdentifier(); break;
      case 4: this._genReverseAugment(); break;
      case 5: this._genSpotTheError(); break;
      case 6: this._genUnlockChallenge(); break;
    }
    // Cap at totalQuestions
    this.questions = this.questions.slice(0, this.totalQuestions);
  },

  // ── Mode 1: Champion Flashcard ─────────────
  _genChampionFlashcard() {
    const pool = shuffle(DataStore.champions);
    const allCosts = [...new Set(DataStore.champions.map((c) => c.cost))].sort((a, b) => a - b);
    const allTraitNames = [
      ...new Set(DataStore.champions.flatMap((c) => c.traits || []).filter(Boolean)),
    ];
    const allSpellNames = [
      ...new Set(
        DataStore.champions
          .filter((c) => hasValidSpell(c))
          .map((c) => c.spell.name.trim())
      ),
    ];

    for (const champ of pool) {
      const otherNames = DataStore.champions
        .filter((c) => c.name !== champ.name)
        .map((c) => c.name);
      const nameOptions = this._buildOptions(champ.name, [...new Set(otherNames)], 3);

      const champTraits = Array.isArray(champ.traits) ? champ.traits : [];
      const distractorTraits = pick(
        allTraitNames.filter((t) => !champTraits.includes(t)),
        Math.max(0, 6 - champTraits.length)
      );
      const traitChipOptions = shuffle([...champTraits, ...distractorTraits]).slice(0, 6);

      const costOptions = this._buildOptions(
        String(champ.cost),
        allCosts.filter((c) => c !== champ.cost).map(String),
        3
      );

      const subs = [
        { prompt: "Which champion is this?", answer: champ.name, options: nameOptions },
        {
          type: "multi-trait",
          prompt: "Which traits does this champion have? (Select all that apply)",
          answer: champTraits,
          options: traitChipOptions,
        },
        { prompt: "What is this champion's gold cost?", answer: String(champ.cost), options: costOptions },
      ];

      if (hasValidSpell(champ)) {
        const spellName = champ.spell.name.trim();
        const spellDesc = (champ.spell.description || champ.spell.desc || "").trim();
        const otherSpellNames = allSpellNames.filter((s) => s !== spellName);
        const spellOptions = this._buildOptions(spellName, otherSpellNames, 3);
        subs.push({
          type: "spell-name",
          prompt: "What is this champion's Set 19 spell name?",
          answer: spellName,
          spellDescription: spellDesc,
          options: spellOptions,
        });
      }

      this.questions.push({
        type: "flashcard",
        champion: champ,
        subs,
      });

      if (this.questions.length >= this.totalQuestions) break;
    }
  },

  // ── Mode 2: Reverse Recall (Champion Spells only) ──
  _genReverseRecall() {
    const champNames = [...new Set(DataStore.champions.map((c) => c.name))];
    const champIcons = {};
    for (const c of DataStore.champions) {
      if (c.icon) champIcons[c.name] = c.icon;
    }

    const clueEntries = DataStore.champions
      .filter((c) => hasValidSpell(c, 15))
      .map((c) => ({
        name: c.name,
        icon: c.icon || "",
        text: resolveSpellText(c.spell.description || c.spell.desc, c.spell.variables || {}, 1),
      }));

    for (const entry of shuffle(clueEntries)) {
      const escaped = entry.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const nameRegex = new RegExp(`\\b(?:Mega\\s+)?${escaped}\\w*\\b`, "gi");
      const displayText = entry.text.replace(nameRegex, "......").trim();
      if (displayText.length < 15) continue;

      const otherNames = champNames.filter((n) => n !== entry.name);
      const options = this._buildOptions(entry.name, otherNames, 3);
      const optionIcons = {};
      for (const opt of options) {
        if (champIcons[opt]) optionIcons[opt] = champIcons[opt];
      }

      this.questions.push({
        type: "reverse-recall",
        promptQuestion: "Which champion has this ability?",
        spellText: displayText,
        answer: entry.name,
        options,
        optionIcons,
      });
      if (this.questions.length >= this.totalQuestions) break;
    }
  },

  // ── Mode 3: Augment Identifier ─────────────
  _genAugmentIdentifier() {
    const pool = shuffle(DataStore.augments).filter((a) => a.desc.length > 20);
    for (const aug of pool) {
      const otherDescs = DataStore.augments
        .filter((a) => a.name !== aug.name && a.desc.length > 20)
        .map((a) => a.desc);
      this.questions.push({
        type: "augment-id",
        augmentName: aug.name,
        answer: aug.desc,
        options: this._buildOptions(aug.desc, [...new Set(otherDescs)], 3),
      });
      if (this.questions.length >= this.totalQuestions) break;
    }
  },

  // ── Mode 4: Reverse Augment ────────────────
  _genReverseAugment() {
    const pool = shuffle(DataStore.augments).filter((a) => a.desc.length > 20);
    for (const aug of pool) {
      const otherNames = DataStore.augments
        .filter((a) => a.name !== aug.name)
        .map((a) => a.name);
      this.questions.push({
        type: "reverse-augment",
        augmentDesc: aug.desc,
        answer: aug.name,
        options: this._buildOptions(aug.name, [...new Set(otherNames)], 3),
      });
      if (this.questions.length >= this.totalQuestions) break;
    }
  },

  // ── Mode 5: Spot the Error (Exact 8 Champions / 2 Augments, Same-Category Pools) ──
  _genSpotTheError() {
    const augEntries = shuffle(
      DataStore.augments
        .filter((a) => (a.description || a.desc || "").trim().length > 20 && /\d/.test(a.description || a.desc))
        .map((a) => ({
          kind: "augment",
          name: a.name,
          icon: a.icon || "",
          spell: { name: "Set 19 Augment", desc: (a.description || a.desc).trim(), variables: {} },
        }))
    );

    let champEntries = shuffle(
      DataStore.champions
        .filter((c) => hasValidSpell(c, 20))
        .map((c) => ({
          kind: "champion",
          name: c.name,
          icon: c.icon || "",
          spell: {
            name: c.spell.name,
            desc: (c.spell.description || c.spell.desc).trim(),
            variables: c.spell.variables || {},
          },
        }))
    );

    this._recentSpotChamps = this._recentSpotChamps || [];
    const recent = new Set(this._recentSpotChamps);
    champEntries = [
      ...champEntries.filter((e) => !recent.has(e.name)),
      ...champEntries.filter((e) => recent.has(e.name)),
    ];

    const extractCleanSentences = (rawDesc, vars = null, minLen = 3) => {
      let cleanDesc = (rawDesc || "")
        .replace(/%i:[^%]+%/g, "")
        .replace(/<br\s*\/?>/gi, ". ")
        .replace(/\\n/g, ". ")
        .replace(/[\r\n]+/g, ". ");

      cleanDesc = cleanDesc.replace(/@([^@]+)@/g, (_, raw) => {
        if (!vars) return "X";
        if (raw.includes(".") && raw.includes("TFT")) return "";
        const parts = raw.split("*");
        const varName = parts[0].trim();
        let multiplier = 1;
        if (parts.length > 1) {
          const m = parseFloat(parts[1]);
          if (!isNaN(m)) multiplier = m;
        }
        const cleanVar = varName.replace(/[{}\s_]/g, "").toLowerCase();
        const key = Object.keys(vars).find(
          (k) =>
            k.toLowerCase() === varName.toLowerCase() ||
            k.replace(/[{}\s_]/g, "").toLowerCase() === cleanVar
        );
        if (!key || !vars[key]) return "X";
        const vals = vars[key];
        let val = Array.isArray(vals) ? (vals[1] ?? vals[0] ?? 0) : vals;
        val *= multiplier;
        if (Number.isFinite(val)) {
          return val === Math.floor(val)
            ? String(Math.floor(val))
            : val.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
        }
        return String(val);
      });

      cleanDesc = cleanDesc.replace(/<[^>]+>/g, " ");
      return cleanDesc
        .split(/\.\s+/)
        .map((s) => s.replace(/\s+/g, " ").replace(/\.+$/, "").trim())
        .filter((s) => s.length > minLen && !/^[:\-–—\s]+$/.test(s));
    };

    // Match proper champion names (including short forms in Set 19 spells) to avoid leaking rival names
    const champNameTokens = [
      ...new Set([
        ...DataStore.champions.map((c) => (c.name || "").trim()).filter(Boolean),
        "Renata",
        "Mundo",
        "Nunu",
        "Willump",
      ]),
    ].sort((a, b) => b.length - a.length);
    const allChampNameRegex = new RegExp(
      `\\b(?:${champNameTokens.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b`,
      "i"
    );

    const champSentencePool = [];
    for (const e of champEntries) {
      for (const s of extractCleanSentences(e.spell.desc, null, 15)) {
        if (!allChampNameRegex.test(s)) {
          champSentencePool.push({ originName: e.name, text: s });
        }
      }
    }

    const augSentencePool = [];
    for (const e of augEntries) {
      const originLow = e.name.toLowerCase();
      for (const s of extractCleanSentences(e.spell.desc, null, 15)) {
        if (!s.toLowerCase().includes(originLow)) {
          augSentencePool.push({ originName: e.name, text: s });
        }
      }
    }

    const addedSpotChamps = [];

    // ── Keyword swap rules ──
    const swapRules = [
      {
        regex: /\bmagic damage\b/gi,
        real: "magic damage",
        replacements: ["physical damage", "true damage"],
        makeExplanation: (fake) => `This sentence was altered — '${fake}' should be 'magic damage'.`,
      },
      {
        regex: /\bphysical damage\b/gi,
        real: "physical damage",
        replacements: ["magic damage", "true damage"],
        makeExplanation: (fake) => `This sentence was altered — '${fake}' should be 'physical damage'.`,
      },
      {
        regex: /\btrue damage\b/gi,
        real: "true damage",
        replacements: ["magic damage", "physical damage"],
        makeExplanation: (fake) => `This sentence was altered — '${fake}' should be 'true damage'.`,
      },
      {
        regex: /\bArmor\b/g,
        real: "Armor",
        replacements: ["Magic Resist", "Health", "Attack Speed"],
        makeExplanation: (fake) => `This sentence was altered — '${fake}' should be 'Armor'.`,
      },
      {
        regex: /\bMagic Resist\b/gi,
        real: "Magic Resist",
        replacements: ["Armor", "Health", "Attack Speed"],
        makeExplanation: (fake) => `This sentence was altered — '${fake}' should be 'Magic Resist'.`,
      },
      {
        regex: /\bAttack Speed\b/gi,
        real: "Attack Speed",
        replacements: ["Ability Power", "Movement Speed", "Shield"],
        makeExplanation: (fake) => `This sentence was altered — '${fake}' should be 'Attack Speed'.`,
      },
      {
        regex: /\bAbility Power\b/gi,
        real: "Ability Power",
        replacements: ["Attack Speed", "Attack Damage"],
        makeExplanation: (fake) => `This sentence was altered — '${fake}' should be 'Ability Power'.`,
      },
      {
        regex: /\bAttack Damage\b/gi,
        real: "Attack Damage",
        replacements: ["Ability Power", "Armor"],
        makeExplanation: (fake) => `This sentence was altered — '${fake}' should be 'Attack Damage'.`,
      },
      {
        regex: /\bShield(s)?\b/gi,
        real: "Shield",
        replacements: ["Attack Speed", "Heal", "Omnivamp"],
        makeExplanation: (fake) => `This sentence was altered — '${fake}' should be 'Shield'.`,
      },
      {
        regex: /\bStun(s)?\b/gi,
        real: "Stun",
        replacements: ["Silence", "Disarm", "Chill"],
        makeExplanation: (fake) => `This sentence was altered — '${fake}' should be 'Stun'.`,
      },
      {
        regex: /\bWound(s)?\b/gi,
        real: "Wound",
        replacements: ["Burn", "Sunder"],
        makeExplanation: (fake) => `This sentence was altered — '${fake}' should be 'Wound'.`,
      },
      {
        regex: /\bBurn(s)?\b/gi,
        real: "Burn",
        replacements: ["Wound", "Sunder"],
        makeExplanation: (fake) => `This sentence was altered — '${fake}' should be 'Burn'.`,
      },
      {
        regex: /\bhex(es)?\b/gi,
        real: "Hexes",
        replacements: ["Rows", "Columns"],
        makeExplanation: (fake) => `This sentence was altered — '${fake}' should be 'Hexes'.`,
      },
      {
        regex: /\bSilence(s|d)?\b/gi,
        real: "Silence",
        replacements: ["Stun", "Disarm", "Chill"],
        makeExplanation: (fake) => `This sentence was altered — '${fake}' should be 'Silence'.`,
      },
      {
        regex: /\bDisarm(s|ed)?\b/gi,
        real: "Disarm",
        replacements: ["Stun", "Silence", "Chill"],
        makeExplanation: (fake) => `This sentence was altered — '${fake}' should be 'Disarm'.`,
      },
    ];

    const buildQuestion = (champ) => {
      if (!champ.spell || !champ.spell.desc) return null;

      // ── 1. Sentence-Level Splitting ──
      const sentences = extractCleanSentences(champ.spell.desc, champ.spell.variables || {}, 3);
      if (sentences.length < 1) return null;

      // ── 2. The Corruption Logic ──
      const swappableSentences = [];
      for (let si = 0; si < sentences.length; si++) {
        for (const rule of swapRules) {
          rule.regex.lastIndex = 0;
          if (rule.regex.test(sentences[si])) {
            swappableSentences.push({ sentenceIdx: si, rule });
          }
        }
      }

      const canMutate = swappableSentences.length > 0 && sentences.length >= 2;
      const doInject = !canMutate || Math.random() < 0.5;

      let corruptedIndex = -1;
      let explanation = "";

      if (doInject) {
        let pickedSentence = "";
        let fakeOriginName = "";

        const sourcePool = champ.kind === "champion"
          ? champSentencePool.filter((s) => s.originName !== champ.name)
          : augSentencePool.filter((s) => s.originName !== champ.name);

        if (sourcePool.length > 0) {
          const chosen = sourcePool[Math.floor(Math.random() * sourcePool.length)];
          pickedSentence = chosen.text;
          fakeOriginName = chosen.originName;
        } else {
          pickedSentence = champ.kind === "champion"
            ? "Also Stuns all enemies hit for 1.5 seconds"
            : "Also grants 10% Attack Speed to your team";
        }

        const insertIdx = Math.floor(Math.random() * (sentences.length + 1));
        sentences.splice(insertIdx, 0, pickedSentence);
        corruptedIndex = insertIdx;
        if (fakeOriginName) {
          explanation = champ.kind === "champion"
            ? `This sentence belongs to ${fakeOriginName} — ${champ.name}'s ability does not contain this effect.`
            : `This sentence belongs to the augment '${fakeOriginName}' — ${champ.name} does not grant this effect.`;
        } else {
          explanation = `This sentence was fabricated — ${champ.name} does not contain this effect.`;
        }
      } else {
        const pick = swappableSentences[Math.floor(Math.random() * swappableSentences.length)];
        const rule = pick.rule;
        const fake = rule.replacements[Math.floor(Math.random() * rule.replacements.length)];

        rule.regex.lastIndex = 0;
        sentences[pick.sentenceIdx] = sentences[pick.sentenceIdx].replace(rule.regex, fake);
        corruptedIndex = pick.sentenceIdx;
        explanation = rule.makeExplanation(fake);
      }

      if (corruptedIndex < 0 || corruptedIndex >= sentences.length) return null;

      // ── 3. Wrap Full Sentences ONLY ──
      const htmlDesc = sentences.map((s, i) => {
        const isError = (i === corruptedIndex);
        const cleanS = s.replace(/\.+$/, "");
        return `<span class="spot-phrase" data-id="${i}" data-is-error="${isError}">${escapeHtml(cleanS)}.</span>`;
      }).join(" ");

      return {
        type: "spot-error",
        champion: champ,
        renderedHtml: htmlDesc,
        explanation,
      };
    };

    const champQuota = Math.min(8, champEntries.length, this.totalQuestions);
    const augQuota = Math.min(this.totalQuestions - champQuota, augEntries.length);
    const schedule = shuffle([
      ...Array(champQuota).fill("champion"),
      ...Array(augQuota).fill("augment"),
    ]);

    const usedChampNames = new Set();
    const usedAugNames = new Set();
    let ci = 0;
    let ai = 0;

    for (const slotKind of schedule) {
      let q = null;
      if (slotKind === "champion") {
        while (ci < champEntries.length && !q) {
          const cand = champEntries[ci++];
          if (usedChampNames.has(cand.name)) continue;
          q = buildQuestion(cand);
          if (q) {
            usedChampNames.add(cand.name);
            addedSpotChamps.push(cand.name);
          }
        }
      } else {
        while (ai < augEntries.length && !q) {
          const cand = augEntries[ai++];
          if (usedAugNames.has(cand.name)) continue;
          q = buildQuestion(cand);
          if (q) {
            usedAugNames.add(cand.name);
          }
        }
      }
      if (q) this.questions.push(q);
      if (this.questions.length >= this.totalQuestions) break;
    }

    if (addedSpotChamps.length) {
      this._recentSpotChamps = [...this._recentSpotChamps, ...addedSpotChamps].slice(-20);
    }
  },

  // ── Mode 6: Unlock Challenge (4 unlock options + pinned 5th Shop option) ──
  _genUnlockChallenge() {
    const STANDARD_LABEL = "Available in standard Shop";
    const unlockableChamps = shuffle(
      DataStore.champions.filter(
        (c) => c.unlockable && Array.isArray(c.unlockable.conditions) && c.unlockable.conditions.length > 0
      )
    );
    const standardChamps = shuffle(
      DataStore.champions.filter(
        (c) => !c.unlockable || !Array.isArray(c.unlockable.conditions) || c.unlockable.conditions.length === 0
      )
    );

    const allUnlockTexts = [
      ...new Set(
        unlockableChamps.map((c) => c.unlockable.conditions.join(" + ")).filter(Boolean)
      ),
    ];
    const numeric3Texts = allUnlockTexts.filter((t) => mutateUnlockNumbers(t, 3).length >= 3);
    const numeric1Texts = allUnlockTexts.filter((t) => mutateUnlockNumbers(t, 1).length >= 1);

    // Weight ~75% unlockable (7-8) and ~25% standard-shop (2-3) for a 10-question round
    const targetUnlockCount = Math.min(unlockableChamps.length, Math.round(this.totalQuestions * 0.75));
    const targetStandardCount = Math.min(standardChamps.length, this.totalQuestions - targetUnlockCount);
    const selected = shuffle([
      ...unlockableChamps.slice(0, targetUnlockCount),
      ...standardChamps.slice(0, targetStandardCount),
    ]);

    for (const champ of selected) {
      const isUnlockable =
        champ.unlockable && Array.isArray(champ.unlockable.conditions) && champ.unlockable.conditions.length > 0;

      let answer;
      let unlockSlots = [];

      if (isUnlockable) {
        answer = champ.unlockable.conditions.join(" + ");
        const variants = mutateUnlockNumbers(answer, 3);
        const useLayoutA = variants.length >= 3 && Math.random() < 0.5;

        if (useLayoutA) {
          // Layout A (~50%): [realCondition, v1, v2, v3]
          unlockSlots = [answer, variants[0], variants[1], variants[2]];
        } else if (variants.length >= 1) {
          // Layout B (~50%): Two paired number traps [realCondition, v1(real), v1(other), v2(other)]
          const otherPool = numeric1Texts.filter((t) => t !== answer && t !== variants[0]);
          const other = pick(otherPool, 1)[0];
          const otherVars = other ? mutateUnlockNumbers(other, 2) : [];
          if (otherVars.length >= 2) {
            unlockSlots = [answer, variants[0], otherVars[0], otherVars[1]];
          } else if (other) {
            unlockSlots = [answer, variants[0], other, ...(otherVars.slice(0, 1))];
          } else {
            unlockSlots = [answer, variants[0], ...variants.slice(1, 3)];
          }
        } else {
          // Fallback for non-numeric unlockables (e.g., Alistar, Taliyah)
          const donor = pick(numeric3Texts.filter((t) => t !== answer), 1)[0];
          const donorVars = donor ? mutateUnlockNumbers(donor, 3) : [];
          unlockSlots = [answer, ...donorVars.slice(0, 3)];
        }
      } else {
        answer = STANDARD_LABEL;
        const useLayoutA = numeric3Texts.length > 0 && Math.random() < 0.5;

        if (useLayoutA) {
          // Layout A (~50%): 4 variants (real + 3 mutated) of one random numeric unlockable
          const donor = pick(numeric3Texts, 1)[0];
          const donorVars = mutateUnlockNumbers(donor, 3);
          unlockSlots = [donor, ...donorVars.slice(0, 3)];
        } else {
          // Layout B (~50%): Two paired number traps (2 + 2)
          const donors = pick(numeric1Texts, 2);
          if (donors.length === 2) {
            const vA = mutateUnlockNumbers(donors[0], 2);
            const vB = mutateUnlockNumbers(donors[1], 2);
            const pairA = vA.length >= 2 ? [vA[0], vA[1]] : [donors[0], ...(vA.slice(0, 1))];
            const pairB = vB.length >= 2 ? [vB[0], vB[1]] : [donors[1], ...(vB.slice(0, 1))];
            unlockSlots = [...pairA, ...pairB];
          } else {
            unlockSlots = pick(allUnlockTexts, 4);
          }
        }
      }

      // Deduplicate the 4 unlock slots and top up if needed, never duplicating STANDARD_LABEL
      const unique4 = [...new Set(unlockSlots.filter((o) => o && o !== STANDARD_LABEL))];
      if (unique4.length < 4) {
        for (const extra of shuffle(allUnlockTexts)) {
          if (!unique4.includes(extra) && extra !== STANDARD_LABEL) unique4.push(extra);
          if (unique4.length === 4) break;
        }
      }

      // Shuffle ONLY slots 1-4, then pin "Available in standard Shop" as slot 5
      const finalOptions = [...shuffle(unique4.slice(0, 4)), STANDARD_LABEL];

      this.questions.push({
        type: "unlock-challenge",
        champion: champ,
        answer,
        options: finalOptions,
        requiredPlayerLevel: isUnlockable ? (champ.unlockable.requiredPlayerLevel || 0) : 0,
      });
    }
  },

  // Helper: build an array of 4 options (1 correct + 3 distractors), shuffled
  _buildOptions(correct, distractorPool, count) {
    const distractors = pick(
      distractorPool.filter((d) => d !== correct),
      count
    );
    return shuffle([correct, ...distractors]);
  },
};

// ──────────────────────────────────────────────
// UIController — all DOM manipulation
// ──────────────────────────────────────────────
const UI = {
  // Cached DOM elements
  el: {},

  init() {
    this.el = {
      loading:      document.getElementById("loading-screen"),
      app:          document.getElementById("app"),
      btnHome:      document.getElementById("btn-home"),
      scoreDisplay: document.getElementById("score-display"),
      scoreCurrent: document.getElementById("score-current"),
      scoreTotal:   document.getElementById("score-total"),
      screenHome:   document.getElementById("screen-home"),
      screenQuiz:   document.getElementById("screen-quiz"),
      screenResults:document.getElementById("screen-results"),
      progressBar:  document.getElementById("progress-bar"),
      quizCard:     document.getElementById("quiz-card"),
      btnSubmit:    document.getElementById("btn-submit"),
      btnNext:      document.getElementById("btn-next"),
      resultsScore: document.getElementById("results-score"),
      resultsTotal: document.getElementById("results-total"),
      resultsMsg:   document.getElementById("results-message"),
      ringProgress: document.getElementById("ring-progress"),
      btnPlayAgain: document.getElementById("btn-play-again"),
      btnGoHome:    document.getElementById("btn-go-home"),
    };

    // ── Event listeners ──
    // Mode selection
    document.querySelectorAll(".mode-card").forEach((card) => {
      card.addEventListener("click", () => {
        const modeStr = card.dataset.mode;
        if (!modeStr || isNaN(modeStr)) return;
        const mode = parseInt(modeStr, 10);
        this.startQuiz(mode);
      });
    });

    this.el.btnHome.addEventListener("click", () => this.showHome());
    this.el.btnSubmit.addEventListener("click", () => this.handleSubmit());
    this.el.btnNext.addEventListener("click", () => this.handleNext());
    this.el.btnPlayAgain.addEventListener("click", () => this.startQuiz(QuizEngine.mode));
    this.el.btnGoHome.addEventListener("click", () => this.showHome());
  },

  // ── Screen transitions ──────────────────────
  showHome() {
    this.el.screenHome.classList.remove("hidden");
    this.el.screenQuiz.classList.add("hidden");
    this.el.screenResults.classList.add("hidden");
    this.el.btnHome.style.display = "none";
    this.el.scoreDisplay.style.display = "none";
  },

  showQuiz() {
    this.el.screenHome.classList.add("hidden");
    this.el.screenQuiz.classList.remove("hidden");
    this.el.screenResults.classList.add("hidden");
    this.el.btnHome.style.display = "flex";
    this.el.scoreDisplay.style.display = "block";
  },

  showResults() {
    this.el.screenHome.classList.add("hidden");
    this.el.screenQuiz.classList.add("hidden");
    this.el.screenResults.classList.remove("hidden");
    this.el.btnHome.style.display = "none";
    this.el.scoreDisplay.style.display = "none";

    const total = QuizEngine.totalQuestions;
    const score = QuizEngine.score;
    const pct = score / total;

    this.el.resultsScore.textContent = score;
    this.el.resultsTotal.textContent = `/${total}`;

    // Animate ring
    const circumference = 2 * Math.PI * 52; // r=52
    const offset = circumference * (1 - pct);

    // Add SVG gradient definition if missing
    const svg = this.el.ringProgress.closest("svg");
    if (!svg.querySelector("#ring-grad")) {
      const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
      defs.innerHTML = `<linearGradient id="ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#fbbd23"/>
        <stop offset="100%" stop-color="#d97706"/>
      </linearGradient>`;
      svg.prepend(defs);
    }

    this.el.ringProgress.style.strokeDashoffset = circumference;
    requestAnimationFrame(() => {
      this.el.ringProgress.style.strokeDashoffset = offset;
    });

    // Message
    if (pct >= 0.9) this.el.resultsMsg.textContent = "Miraculous! A TFT player who can actually read! 🏆";
    else if (pct >= 0.7) this.el.resultsMsg.textContent = "Impressive reading comprehension! Mortdog would be proud.";
    else if (pct >= 0.5) this.el.resultsMsg.textContent = "Average TFT player — skimmed the tooltip and prayed for a top 4.";
    else this.el.resultsMsg.textContent = "Illiterate fast-8 enjoyer detected. Back to reading kindergarten!";
  },

  // ── Quiz flow ────────────────────────────────
  startQuiz(mode) {
    QuizEngine.generate(mode);
    if (QuizEngine.questions.length === 0) {
      alert("Not enough data for this quiz mode. Try running the pipeline first.");
      return;
    }
    QuizEngine.totalQuestions = Math.min(QuizEngine.totalQuestions, QuizEngine.questions.length);
    this.el.scoreTotal.textContent = QuizEngine.totalQuestions;
    this.el.scoreCurrent.textContent = "0";
    this.showQuiz();
    this.renderQuestion();
  },

  renderQuestion() {
    const q = QuizEngine.currentQuestion();
    if (!q) { this.showResults(); return; }

    QuizEngine.selectedAnswer = null;
    QuizEngine.submitted = false;
    this.el.btnSubmit.disabled = true;
    this.el.btnSubmit.classList.remove("hidden");
    this.el.btnNext.classList.add("hidden");

    // Progress
    const pct = (QuizEngine.currentIndex / QuizEngine.totalQuestions) * 100;
    this.el.progressBar.style.width = pct + "%";

    // Render by type
    switch (q.type) {
      case "flashcard":        this._renderFlashcard(q); break;
      case "reverse-recall":   this._renderReverseRecall(q); break;
      case "augment-id":       this._renderAugmentId(q); break;
      case "reverse-augment":  this._renderReverseAugment(q); break;
      case "spot-error":       this._renderSpotError(q); break;
      case "unlock-challenge": this._renderUnlockChallenge(q); break;
    }
  },

  // ── Renderers ────────────────────────────────
  _renderFlashcard(q) {
    QuizEngine.subStep = 0;
    QuizEngine.subScore = 0;
    this._renderFlashcardSub(q);
  },

  _renderFlashcardSub(q) {
    const champ = q.champion;
    const sub = q.subs[QuizEngine.subStep];
    const card = this.el.quizCard;

    // Reset per sub-question
    QuizEngine.selectedAnswer = null;
    QuizEngine.submitted = false;
    this.el.btnSubmit.disabled = true;
    this.el.btnSubmit.classList.remove("hidden");
    this.el.btnNext.classList.add("hidden");

    const isMultiTrait = sub.type === "multi-trait";
    const isSpellName = sub.type === "spell-name";
    const traitIconMap = {};
    if (isMultiTrait) {
      for (const t of DataStore.traits) {
        if (t.name && t.icon) traitIconMap[t.name.toLowerCase()] = t.icon;
      }
    }

    const champMetaHtml = isSpellName
      ? `<div class="flashcard-champ-meta" style="text-align:center;margin-bottom:10px;">
          <strong style="color:var(--text-primary);font-size:1.05rem;">${escapeHtml(champ.name)}</strong>
          <span style="color:var(--text-secondary);font-size:0.85rem;"> · ${champ.cost}g${(champ.traits || []).length ? " · " + escapeHtml(champ.traits.join(", ")) : ""}</span>
        </div>`
      : "";

    card.innerHTML = `
      <div class="sub-step-indicator">
        ${q.subs.map((_, i) => `<div class="sub-dot ${i < QuizEngine.subStep ? "done" : ""} ${i === QuizEngine.subStep ? "active" : ""}"></div>`).join("")}
      </div>
      <div class="champion-img-wrap">
        <img src="${champ.icon}" alt="${this._escapeAttr(champ.name)}" onerror="this.style.display='none'; const fb = this.nextElementSibling; fb.style.display='flex'; fb.textContent = this.alt;">
        <div class="img-fallback" style="display:none; font-size:0.95rem; font-weight:700; text-align:center; padding:8px; line-height:1.2; word-break:break-word; color:var(--text-primary);">${this._escapeAttr(champ.name)}</div>
      </div>
      ${champMetaHtml}
      <p class="question-label">Champion Flashcard — Step ${QuizEngine.subStep + 1}/${q.subs.length}</p>
      <p class="question-prompt">${sub.prompt}</p>
      <div class="${isMultiTrait ? "trait-options-grid" : "options-list"}">
        ${sub.options.map((opt, i) => {
          const tIcon = isMultiTrait ? traitIconMap[opt.toLowerCase()] : null;
          const iconHtml = tIcon ? `<img src="${tIcon}" alt="" class="trait-chip-icon" onerror="this.style.display='none'">` : "";
          return `<button class="option-btn${isMultiTrait ? " trait-chip-btn" : ""}" data-idx="${i}" data-value="${this._escapeAttr(opt)}">${iconHtml}<span>${escapeHtml(opt)}</span></button>`;
        }).join("")}
      </div>
    `;
    if (isMultiTrait) {
      QuizEngine.selectedAnswer = [];
      card.querySelectorAll(".option-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (QuizEngine.submitted) return;
          btn.classList.toggle("selected");
          const selected = [...card.querySelectorAll(".option-btn.selected")].map((b) => b.dataset.value);
          QuizEngine.selectedAnswer = selected;
          this.el.btnSubmit.disabled = selected.length === 0;
        });
      });
    } else {
      this._attachOptionListeners();
    }
  },

  _renderReverseRecall(q) {
    const card = this.el.quizCard;
    const icons = q.optionIcons || {};
    card.innerHTML = `
      <p class="question-label">Reverse Recall</p>
      <div class="spell-text-box">${q.spellText}</div>
      <p class="question-prompt">${q.promptQuestion || "Which champion has this ability?"}</p>
      <div class="options-list">
        ${q.options.map((opt, i) => {
          const ico = icons[opt]
            ? `<img src="${icons[opt]}" alt="" style="width:28px;height:28px;border-radius:6px;object-fit:cover;vertical-align:middle;margin-right:10px;" onerror="this.style.display='none'">`
            : "";
          return `<button class="option-btn" data-idx="${i}" data-value="${this._escapeAttr(opt)}" style="display:flex;align-items:center;">${ico}<span>${opt}</span></button>`;
        }).join("")}
      </div>
    `;
    this._attachOptionListeners();
  },

  _renderAugmentId(q) {
    const card = this.el.quizCard;
    card.innerHTML = `
      <p class="question-label">Augment Identifier</p>
      <p class="question-prompt" style="font-size:1.4rem;margin-bottom:28px;">${q.augmentName}</p>
      <p style="color:var(--text-secondary);font-size:0.9rem;margin-bottom:18px;">Which description matches this augment?</p>
      <div class="options-list">
        ${q.options.map((opt, i) => `<button class="option-btn" data-idx="${i}" data-value="${this._escapeAttr(opt)}">${this._truncate(opt, 160)}</button>`).join("")}
      </div>
    `;
    this._attachOptionListeners();
  },

  _renderReverseAugment(q) {
    const card = this.el.quizCard;
    card.innerHTML = `
      <p class="question-label">Reverse Augment</p>
      <div class="spell-text-box">${q.augmentDesc}</div>
      <p class="question-prompt">Which augment has this description?</p>
      <div class="options-list">
        ${q.options.map((opt, i) => `<button class="option-btn" data-idx="${i}" data-value="${this._escapeAttr(opt)}">${opt}</button>`).join("")}
      </div>
    `;
    this._attachOptionListeners();
  },

  _renderSpotError(q) {
    const champ = q.champion;
    const card = this.el.quizCard;

    card.innerHTML = `
      <p class="question-label">Spot the Error</p>
      <div class="champion-header" style="display:flex; align-items:center; gap:16px; margin-bottom:18px;">
        <div class="champion-img-wrap" style="width:68px; height:68px; margin:0; flex-shrink:0;">
          <img src="${champ.icon}" alt="${this._escapeAttr(champ.name)}" onerror="this.style.display='none'; const fb = this.nextElementSibling; fb.style.display='flex'; fb.textContent = this.alt;">
          <div class="img-fallback" style="display:none; font-size:0.8rem; font-weight:700; text-align:center; padding:4px; line-height:1.1; word-break:break-word; color:var(--text-primary);">${this._escapeAttr(champ.name)}</div>
        </div>
        <div>
          <h3 style="font-size:1.3rem; font-weight:700; color:var(--text-primary); margin-bottom:3px;">${escapeHtml(champ.name)}</h3>
          <p style="font-size:0.88rem; color:var(--accent-primary); font-weight:500;">${escapeHtml((champ.spell && champ.spell.name) || "Set 19 Augment")}</p>
        </div>
      </div>
      <div class="spell-text-box spot-error-box">${q.renderedHtml}</div>
      <p class="question-prompt">One of these sentences is wrong. Click the sentence that contains the error:</p>
    `;

    card.querySelectorAll(".spot-phrase").forEach((span) => {
      span.addEventListener("click", () => {
        if (QuizEngine.submitted) return;
        card.querySelectorAll(".spot-phrase.selected").forEach((s) => s.classList.remove("selected"));
        span.classList.add("selected");
        QuizEngine.selectedAnswer = span.dataset.id;
        this.el.btnSubmit.disabled = false;
      });
    });
  },

  _renderUnlockChallenge(q) {
    const champ = q.champion;
    const card = this.el.quizCard;
    card.innerHTML = `
      <p class="question-label">Unlock Challenge</p>
      <div class="champion-header" style="display:flex; align-items:center; gap:16px; margin-bottom:20px;">
        <div class="champion-img-wrap" style="width:84px; height:84px; margin:0; flex-shrink:0;">
          <img src="${champ.icon || ""}" alt="${this._escapeAttr(champ.name)}" onerror="this.style.display='none'; const fb = this.nextElementSibling; fb.style.display='flex'; fb.textContent = this.alt;">
          <div class="img-fallback" style="display:none; font-size:0.85rem; font-weight:700; text-align:center; padding:6px; line-height:1.15; word-break:break-word; color:var(--text-primary);">${this._escapeAttr(champ.name)}</div>
        </div>
        <div>
          <h3 style="font-size:1.35rem; font-weight:800; color:var(--text-primary); margin-bottom:6px;">${escapeHtml(champ.name)}</h3>
          <span class="cost-badge">${champ.cost}g</span>
        </div>
      </div>
      <p class="question-prompt">How do you obtain this champion?</p>
      <div class="options-list options-list--five">
        ${q.options.map((opt, i) => {
          const divider = i === 4 ? '<div class="unlock-shop-divider"></div>' : "";
          const pinnedCls = i === 4 ? " option-btn--shop-pinned" : "";
          return `${divider}<button class="option-btn${pinnedCls}" data-idx="${i}" data-value="${this._escapeAttr(opt)}">${escapeHtml(opt)}</button>`;
        }).join("")}
      </div>
    `;
    this._attachOptionListeners();
  },

  // ── Submit / Next handlers ───────────────────
  handleSubmit() {
    if (QuizEngine.submitted || QuizEngine.selectedAnswer === null) return;
    QuizEngine.submitted = true;

    const q = QuizEngine.currentQuestion();

    if (q.type === "flashcard") {
      this._submitFlashcardSub(q);
      return;
    }

    if (q.type === "spot-error") {
      this._submitSpotError(q);
      return;
    }

    // Standard 4-option question
    const correct = q.answer;
    const userPick = QuizEngine.selectedAnswer;
    const isCorrect = userPick === correct;
    if (isCorrect) QuizEngine.score++;
    this.el.scoreCurrent.textContent = QuizEngine.score;

    // Reveal
    this.el.quizCard.querySelectorAll(".option-btn").forEach((btn) => {
      btn.classList.add("locked");
      const val = btn.dataset.value;
      if (val === correct) {
        btn.classList.add("correct");
      } else if (val === userPick) {
        btn.classList.add("incorrect");
      } else {
        btn.classList.add("dimmed");
      }
    });

    let feedbackNote = isCorrect ? null : `Correct answer: ${this._truncate(correct, 100)}`;
    if (q.type === "unlock-challenge" && q.requiredPlayerLevel > 0) {
      const levelNote = `Unlock Requirement: Level ${q.requiredPlayerLevel}+`;
      feedbackNote = feedbackNote ? `${feedbackNote} · ${levelNote}` : levelNote;
    }
    this._showFeedback(isCorrect, feedbackNote);
    this.el.btnSubmit.classList.add("hidden");
    this.el.btnNext.classList.remove("hidden");
  },

  _submitFlashcardSub(q) {
    const sub = q.subs[QuizEngine.subStep];
    let isCorrect = false;
    let feedbackAnswer = "";

    if (sub.type === "multi-trait") {
      const answerSet = new Set(sub.answer);
      const pickedArr = Array.isArray(QuizEngine.selectedAnswer) ? QuizEngine.selectedAnswer : [];
      const pickedSet = new Set(pickedArr);
      isCorrect =
        pickedSet.size === answerSet.size && [...answerSet].every((t) => pickedSet.has(t));
      feedbackAnswer = sub.answer.join(", ");

      this.el.quizCard.querySelectorAll(".option-btn").forEach((btn) => {
        btn.classList.add("locked");
        const val = btn.dataset.value;
        if (answerSet.has(val)) btn.classList.add("correct");
        else if (pickedSet.has(val)) btn.classList.add("incorrect");
        else btn.classList.add("dimmed");
      });
    } else {
      const correct = sub.answer;
      const userPick = QuizEngine.selectedAnswer;
      isCorrect = userPick === correct;
      feedbackAnswer = correct;

      this.el.quizCard.querySelectorAll(".option-btn").forEach((btn) => {
        btn.classList.add("locked");
        const val = btn.dataset.value;
        if (val === correct) btn.classList.add("correct");
        else if (val === userPick) btn.classList.add("incorrect");
        else btn.classList.add("dimmed");
      });
    }

    if (isCorrect) QuizEngine.subScore++;
    this._showFeedback(isCorrect, isCorrect ? null : `Correct: ${feedbackAnswer}`);

    if (sub.type === "spell-name" && sub.spellDescription) {
      const descBox = document.createElement("div");
      descBox.className = "spell-text-box";
      descBox.style.marginTop = "12px";
      descBox.style.textAlign = "left";
      descBox.innerHTML = `<strong>${escapeHtml(sub.answer)}</strong>: ${escapeHtml(sub.spellDescription)}`;
      this.el.quizCard.appendChild(descBox);
    }

    // After short delay, move to next sub or finish
    this.el.btnSubmit.classList.add("hidden");

    if (QuizEngine.subStep < q.subs.length - 1) {
      // More sub-questions
      const nextBtn = document.createElement("button");
      nextBtn.className = "btn btn-next";
      nextBtn.textContent = `Next (Step ${QuizEngine.subStep + 2}/${q.subs.length})`;
      nextBtn.addEventListener("click", () => {
        QuizEngine.subStep++;
        QuizEngine.submitted = false;
        QuizEngine.selectedAnswer = null;
        this._renderFlashcardSub(q);
      });
      this.el.quizCard.appendChild(nextBtn);
    } else {
      // All subs done — award 1 point if all steps correct
      if (QuizEngine.subScore === q.subs.length) QuizEngine.score++;
      this.el.scoreCurrent.textContent = QuizEngine.score;
      this.el.btnNext.classList.remove("hidden");
    }
  },

  _submitSpotError(q) {
    const card = this.el.quizCard;
    const selectedSpan = card.querySelector(`.spot-phrase.selected`);
    if (!selectedSpan) return;

    const isCorrect = selectedSpan.dataset.isError === "true";
    if (isCorrect) QuizEngine.score++;
    this.el.scoreCurrent.textContent = QuizEngine.score;

    // Lock all spans: highlight correct, dim innocents
    card.querySelectorAll(".spot-phrase").forEach((span) => {
      span.classList.add("locked");
      if (span.dataset.isError === "true") {
        span.classList.add("correct");
      } else if (span !== selectedSpan) {
        span.classList.add("dimmed");
      }
    });

    if (!isCorrect) {
      selectedSpan.classList.add("incorrect");
    }

    this._showFeedback(isCorrect, q.explanation);
    this.el.btnSubmit.classList.add("hidden");
    this.el.btnNext.classList.remove("hidden");
  },

  handleNext() {
    QuizEngine.currentIndex++;
    if (QuizEngine.currentIndex >= QuizEngine.totalQuestions) {
      this.showResults();
    } else {
      this.renderQuestion();
    }
  },

  // ── Helpers ──────────────────────────────────
  _attachOptionListeners() {
    this.el.quizCard.querySelectorAll(".option-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (QuizEngine.submitted) return;
        // Deselect all
        this.el.quizCard.querySelectorAll(".option-btn.selected").forEach((b) => b.classList.remove("selected"));
        btn.classList.add("selected");
        QuizEngine.selectedAnswer = btn.dataset.value;
        this.el.btnSubmit.disabled = false;
      });
    });
  },

  _showFeedback(isCorrect, correction) {
    const label = document.createElement("div");
    label.className = `feedback-label ${isCorrect ? "correct-label" : "incorrect-label"}`;
    label.textContent = isCorrect ? "Correct!" : "Incorrect";
    if (correction) {
      const span = document.createElement("span");
      span.className = "correction-text";
      span.textContent = correction;
      label.appendChild(span);
    }
    this.el.quizCard.appendChild(label);
  },

  _escapeAttr(str) {
    return str.replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  },

  _truncate(str, max) {
    return str.length > max ? str.slice(0, max) + "..." : str;
  },

  hideLoading() {
    this.el.loading.classList.add("fade-out");
    setTimeout(() => {
      this.el.loading.style.display = "none";
      this.el.app.classList.remove("hidden");
    }, 500);
  },
};

// ──────────────────────────────────────────────
// Boot
// ──────────────────────────────────────────────
(async function boot() {
  try {
    await DataStore.load();
    UI.init();
    UI.hideLoading();
  } catch (err) {
    console.error("Boot failed:", err);
    document.getElementById("loading-screen").innerHTML = `
      <p style="color:#ef4444;font-family:var(--font);text-align:center;">
        Failed to load TFT data.<br>
        <small style="color:#8b92b3;">Make sure data.json exists in the same directory.</small>
      </p>`;
  }
})();
