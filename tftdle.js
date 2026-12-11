/* ==========================================================
   TFTdle — Infinite Champion Guessing Game
   Completely independent of QuizEngine / DataStore in app.js
   ========================================================== */

"use strict";

// ----------------------------------------------------------
// TFTdle Engine
// ----------------------------------------------------------
const TFTdle = {
  champions: [],
  target: null,
  guesses: [],
  maxGuessesAll: 8,
  maxGuessesCurrent: 6,
  get maxGuesses() {
    if (this.poolMode === "current") return this.maxGuessesCurrent;
    if (this.poolMode === "set" && parseFloat(this.selectedSet) === parseFloat(this.currentSetNum)) {
      return this.maxGuessesCurrent;
    }
    return this.maxGuessesAll;
  },
  gameOver: false,
  won: false,
  streak: 0,
  poolMode: "all", // "all" (Hard: All Sets), "current" (Normal: Latest Set), or "set" (Specific Set / Half-Set)
  currentSetNum: 19,
  selectedSet: null,
  availableSets: [],

  async load() {
    const res = await fetch("tftdle_champions.json?v=6");
    if (!res.ok) throw new Error("Failed to load tftdle_champions.json");
    const raw = await res.json();
    this.champions = raw
      .map((c) => ({ ...c, set: parseFloat(c.set) }))
      .filter((c) => !Number.isNaN(c.set) && c.cost >= 1 && c.cost <= 10);

    // Find all available set / half-set numbers and highest set number
    this.availableSets = [...new Set(this.champions.map((c) => c.set))].sort((a, b) => a - b);
    if (this.availableSets.length > 0) {
      this.currentSetNum = Math.max(...this.availableSets);
    }

    this.streak = parseInt(localStorage.getItem("tftdle_streak") || "0", 10);
    this.newRound(this.poolMode);
  },

  activePool() {
    if (this.poolMode === "current") {
      const targetSet = parseFloat(this.currentSetNum);
      return this.champions.filter((c) => parseFloat(c.set) === targetSet);
    }
    if (this.poolMode === "set" && this.selectedSet !== null) {
      const targetSet = parseFloat(this.selectedSet);
      return this.champions.filter((c) => parseFloat(c.set) === targetSet);
    }
    return this.champions;
  },

  newRound(mode, setNum = null) {
    if (mode) this.poolMode = mode;
    if (mode === "set" && setNum !== null && !Number.isNaN(parseFloat(setNum))) {
      this.selectedSet = parseFloat(setNum);
    } else if (mode && mode !== "set") {
      this.selectedSet = null;
    }
    this.guesses = [];
    this.gameOver = false;
    this.won = false;

    const pool = this.activePool();
    if (!pool.length) {
      this.target = this.champions[0] || null;
      return;
    }

    // Pick a random champion from active pool (different from last if possible)
    let nextTarget = pool[Math.floor(Math.random() * pool.length)];
    if (
      this.target &&
      pool.length > 1 &&
      nextTarget.id === this.target.id &&
      parseFloat(nextTarget.set) === parseFloat(this.target.set)
    ) {
      nextTarget = pool[Math.floor(Math.random() * pool.length)];
    }
    this.target = nextTarget;
  },

  submitGuess(champion) {
    if (this.gameOver || !champion) return false;
    const gSet = parseFloat(champion.set);
    const tSet = parseFloat(this.target.set);
    const alreadyGuessed = this.guesses.some(
      (g) => g.id === champion.id && parseFloat(g.set) === gSet
    );
    if (alreadyGuessed) return false;

    this.guesses.push(champion);

    const isCorrect = champion.id === this.target.id && gSet === tSet;

    if (isCorrect) {
      this.won = true;
      this.gameOver = true;
      this.streak++;
      localStorage.setItem("tftdle_streak", String(this.streak));
    } else if (this.guesses.length >= this.maxGuesses) {
      this.gameOver = true;
      this.won = false;
      this.streak = 0;
      localStorage.setItem("tftdle_streak", "0");
    }

    return true;
  },

  compare(guess) {
    const t = this.target;
    const gSet = parseFloat(guess.set);
    const tSet = parseFloat(t.set);
    return {
      set:    _cmpNum(gSet, tSet, 0.5),
      cost:   _cmpNum(guess.cost, t.cost, 1),
      range:  _cmpNum(guess.range, t.range, 1),
      traits: _cmpTraits(guess.traits, t.traits),
      gender: guess.gender === t.gender ? "match" : "wrong",
    };
  },
};

function _cmpNum(a, b, tol) {
  if (a === b) return "match";
  if (Math.abs(a - b) <= tol) return "close";
  return "wrong";
}

function _cmpTraits(gTraits, tTraits) {
  const gSet = new Set(gTraits);
  const tSet = new Set(tTraits);
  const overlap = [...gSet].filter((x) => tSet.has(x)).length;
  if (overlap === tSet.size && gSet.size === tSet.size) return "match";
  if (overlap > 0) return "close";
  return "wrong";
}

// ----------------------------------------------------------
// TFTdle UI
// ----------------------------------------------------------
const TFTdleUI = {
  _selected: null, // champion object of autocomplete selection
  _acHits: [],
  _acIndex: -1,
  _suppressFocusAC: false,

  init() {
    // Mode card click
    document.querySelectorAll(".mode-card[data-mode='tftdle']").forEach((btn) => {
      btn.addEventListener("click", () => TFTdleUI.show());
    });

    // Home button
    const btnHome = document.getElementById("btn-home");
    if (btnHome) {
      btnHome.addEventListener("click", () => {
        const s = document.getElementById("screen-tftdle");
        if (s) s.classList.add("hidden");
      });
    }

    // Toggle buttons (All Sets vs Current Set)
    const toggleContainer = document.getElementById("tftdle-mode-toggle");
    const setSelect = document.getElementById("tftdle-set-select");
    if (toggleContainer) {
      toggleContainer.querySelectorAll(".tftdle-toggle-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          const pool = btn.dataset.pool;
          if (pool === TFTdle.poolMode && !TFTdle.gameOver) return;
          toggleContainer.querySelectorAll(".tftdle-toggle-btn").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          if (setSelect) {
            setSelect.value = "";
            setSelect.classList.remove("active");
          }
          TFTdle.newRound(pool);
          TFTdleUI._selected = null;
          const input = document.getElementById("tftdle-guess-input");
          if (input) input.value = "";
          TFTdleUI._render();
        });
      });
    }

    // Specific Set / Half-Set dropdown
    if (setSelect) {
      TFTdle.availableSets.forEach((s) => {
        const opt = document.createElement("option");
        opt.value = String(s);
        opt.textContent = "Set " + _fmtSet(s) + (parseFloat(s) === parseFloat(TFTdle.currentSetNum) ? " (Current)" : "");
        setSelect.appendChild(opt);
      });
      setSelect.addEventListener("change", () => {
        const val = setSelect.value;
        if (toggleContainer) {
          toggleContainer.querySelectorAll(".tftdle-toggle-btn").forEach((b) => b.classList.remove("active"));
        }
        if (!val) {
          setSelect.classList.remove("active");
          const allBtn = toggleContainer && toggleContainer.querySelector('[data-pool="all"]');
          if (allBtn) allBtn.classList.add("active");
          TFTdle.newRound("all");
        } else if (parseFloat(val) === parseFloat(TFTdle.currentSetNum)) {
          setSelect.classList.add("active");
          const curBtn = toggleContainer && toggleContainer.querySelector('[data-pool="current"]');
          if (curBtn) curBtn.classList.add("active");
          TFTdle.newRound("current");
        } else {
          setSelect.classList.add("active");
          TFTdle.newRound("set", parseFloat(val));
        }
        TFTdleUI._selected = null;
        const input = document.getElementById("tftdle-guess-input");
        if (input) input.value = "";
        TFTdleUI._render();
      });
    }

    // Colorblind Mode toggle (persisted in localStorage)
    const cbOn = localStorage.getItem("tftdle_colorblind") === "1";
    TFTdleUI._applyColorblind(cbOn);
    const cbBtn = document.getElementById("tftdle-cb-toggle");
    if (cbBtn) {
      cbBtn.addEventListener("click", () => {
        const next = localStorage.getItem("tftdle_colorblind") !== "1";
        localStorage.setItem("tftdle_colorblind", next ? "1" : "0");
        TFTdleUI._applyColorblind(next);
      });
    }

    // Hint Arrows toggle (default ON, persisted in localStorage)
    const arrowsOn = localStorage.getItem("tftdle_hint_arrows") !== "0";
    TFTdleUI._applyHintArrows(arrowsOn);
    const arrowsBtn = document.getElementById("tftdle-arrows-toggle");
    if (arrowsBtn) {
      arrowsBtn.addEventListener("click", () => {
        const next = localStorage.getItem("tftdle_hint_arrows") === "0";
        localStorage.setItem("tftdle_hint_arrows", next ? "1" : "0");
        TFTdleUI._applyHintArrows(next);
      });
    }

    // Guess input events
    const input = document.getElementById("tftdle-guess-input");
    if (input) {
      input.addEventListener("input", () => TFTdleUI._updateAC());
      input.addEventListener("focus", () => {
        if (!TFTdleUI._suppressFocusAC) TFTdleUI._updateAC();
      });
      input.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
          TFTdleUI._closeAC();
        } else if (e.key === "ArrowDown") {
          e.preventDefault();
          if (!TFTdleUI._acHits.length) TFTdleUI._updateAC();
          if (!TFTdleUI._acHits.length) return;
          TFTdleUI._acIndex = (TFTdleUI._acIndex + 1) % TFTdleUI._acHits.length;
          TFTdleUI._highlightAC();
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          if (!TFTdleUI._acHits.length) return;
          TFTdleUI._acIndex =
            TFTdleUI._acIndex <= 0 ? TFTdleUI._acHits.length - 1 : TFTdleUI._acIndex - 1;
          TFTdleUI._highlightAC();
        } else if (e.key === "Enter") {
          e.preventDefault();
          TFTdleUI._handleEnter();
        }
      });
    }

    // Submit button
    const submitBtn = document.getElementById("tftdle-submit");
    if (submitBtn) {
      submitBtn.addEventListener("click", () => TFTdleUI._submitSelected());
    }

    // Close autocomplete on outside click
    document.addEventListener("click", (e) => {
      if (!e.target.closest("#tftdle-input-wrap")) TFTdleUI._closeAC();
    });
  },

  show() {
    // Hide other screens
    ["screen-home", "screen-quiz", "screen-results"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.classList.add("hidden");
    });
    const screen = document.getElementById("screen-tftdle");
    if (screen) screen.classList.remove("hidden");

    // Header state
    const btnHome = document.getElementById("btn-home");
    if (btnHome) btnHome.style.display = "flex";
    const scoreDisplay = document.getElementById("score-display");
    if (scoreDisplay) scoreDisplay.style.display = "none";

    this._render();
  },

  _render() {
    this._renderStreak();
    this._renderMeta();
    this._renderGrid();
    this._renderResult();
    this._setInputState();
  },

  _renderStreak() {
    const el = document.getElementById("tftdle-streak");
    if (!el) return;
    if (TFTdle.streak > 1) {
      el.textContent = "\uD83D\uDD25 " + TFTdle.streak + " streak";
      el.style.display = "inline-block";
    } else {
      el.style.display = "none";
    }
  },

  _applyColorblind(on) {
    const screen = document.getElementById("screen-tftdle");
    if (screen) screen.classList.toggle("tftdle-cb", !!on);
    const btn = document.getElementById("tftdle-cb-toggle");
    if (btn) {
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      btn.classList.toggle("on", !!on);
      btn.textContent = on ? "Colorblind Mode: On" : "Colorblind Mode: Off";
    }
  },

  _applyHintArrows(on) {
    const screen = document.getElementById("screen-tftdle");
    if (screen) screen.classList.toggle("tftdle-hide-arrows", !on);
    const btn = document.getElementById("tftdle-arrows-toggle");
    if (btn) {
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      btn.classList.toggle("on", !!on);
      btn.textContent = on ? "Hint Arrows: On" : "Hint Arrows: Off";
    }
  },

  _renderMeta() {
    const used = TFTdle.guesses.length;
    const max = TFTdle.maxGuesses;
    const left = max - used;
    const el = document.getElementById("tftdle-meta");
    if (el) {
      const poolLabel = TFTdle.poolMode === "current"
        ? "Set " + _fmtSet(TFTdle.currentSetNum)
        : TFTdle.poolMode === "set" && TFTdle.selectedSet !== null
          ? "Set " + _fmtSet(TFTdle.selectedSet)
          : "All Sets";
      el.textContent = TFTdle.gameOver
        ? "Round finished — " + used + " / " + max + " (" + poolLabel + ")"
        : "Guess " + used + " / " + max + " — " + left + " remaining (" + poolLabel + ")";
    }
  },

  _renderGrid() {
    const tbody = document.getElementById("tftdle-grid-body");
    if (!tbody) return;
    tbody.innerHTML = "";
    TFTdle.guesses.forEach((g) => {
      tbody.prepend(this._buildRow(g)); // newest on top
    });
  },

  _buildRow(champion) {
    const result = TFTdle.compare(champion);
    const isWin =
      champion.id === TFTdle.target.id && parseFloat(champion.set) === parseFloat(TFTdle.target.set);

    const tr = document.createElement("tr");
    tr.className = "tftdle-row" + (isWin ? " tftdle-row--win" : "");

    // Portrait
    const tdImg = document.createElement("td");
    tdImg.className = "tftdle-cell tftdle-cell--portrait";
    const img = document.createElement("img");
    img.src = champion.image;
    img.alt = champion.name;
    img.className = "tftdle-portrait-img";
    img.addEventListener("error", () => {
      img.style.display = "none";
      tdImg.textContent = champion.name[0];
    });
    tdImg.appendChild(img);
    tr.appendChild(tdImg);

    // Name
    const tdName = document.createElement("td");
    tdName.className = "tftdle-cell";
    tdName.textContent = champion.name;
    tr.appendChild(tdName);

    // Set (float comparison arrow in All Sets mode; controlled by Hint Arrows toggle)
    const setArrow = TFTdle.poolMode === "all"
      ? _arrow(parseFloat(champion.set), parseFloat(TFTdle.target.set), result.set)
      : "";
    tr.appendChild(_makeCell("Set " + _fmtSet(champion.set), result.set, setArrow, "tftdle-hint-arrow"));

    // Cost (with Hint Arrow)
    const costArrow = _arrow(champion.cost, TFTdle.target.cost, result.cost);
    tr.appendChild(_makeCell(champion.cost + "g", result.cost, costArrow, "tftdle-hint-arrow"));

    // Range (with Hint Arrow)
    const rangeArrow = _arrow(champion.range, TFTdle.target.range, result.range);
    tr.appendChild(_makeCell(String(champion.range), result.range, rangeArrow, "tftdle-hint-arrow"));

    // Traits
    const tdTraits = document.createElement("td");
    tdTraits.className = "tftdle-cell tftdle-cell--traits " + result.traits;
    tdTraits.dataset.state = result.traits;
    tdTraits.innerHTML = champion.traits
      .map((t) => '<span class="trait-chip">' + _esc(t) + "</span>")
      .join(" ");
    tr.appendChild(tdTraits);

    // Gender
    tr.appendChild(_makeCell(champion.gender, result.gender));

    return tr;
  },

  _renderResult() {
    const el = document.getElementById("tftdle-result");
    if (!el) return;
    if (!TFTdle.gameOver) { el.innerHTML = ""; return; }

    const t = TFTdle.target;
    const guessInfo = TFTdle.guesses.length + " / " + TFTdle.maxGuesses;
    const title = TFTdle.won ? "You got it!" : "Out of guesses!";
    const summary = TFTdle.won
      ? "Solved in <strong>" + guessInfo + "</strong> — <strong>" + _esc(t.name) + "</strong> (Set " + _fmtSet(t.set) +
        ", " + t.cost + "g, " + _esc(t.traits.join(", ")) + ")"
      : guessInfo + " guesses used — The answer was <strong>" + _esc(t.name) + "</strong> (Set " +
        _fmtSet(t.set) + ", " + t.cost + "g, " + _esc(t.traits.join(", ")) + ")";

    const streakLine =
      TFTdle.won && TFTdle.streak > 0
        ? '<p class="tftdle-streak-line">\uD83D\uDD25 Current streak: ' + TFTdle.streak + "!</p>"
        : "";

    el.innerHTML =
      '<div class="tftdle-result-card ' +
      (TFTdle.won ? "tftdle-result--win" : "tftdle-result--loss") +
      '">' +
      '<img src="' + _esc(t.image) + '" alt="' + _esc(t.name) + '" ' +
      'class="tftdle-reveal-img" onerror="this.style.display=\'none\'">' +
      "<h3>" + title + "</h3>" +
      "<p>" + summary + "</p>" +
      streakLine +
      '<button id="tftdle-play-again" class="btn btn-primary tftdle-play-again-btn">Play Again / Next Champion</button>' +
      "</div>";

    const playAgainBtn = document.getElementById("tftdle-play-again");
    if (playAgainBtn) {
      playAgainBtn.addEventListener("click", () => {
        TFTdle.newRound();
        TFTdleUI._selected = null;
        const input = document.getElementById("tftdle-guess-input");
        if (input) input.value = "";
        TFTdleUI._render();
      });
    }
  },

  _setInputState() {
    const input = document.getElementById("tftdle-guess-input");
    const btn = document.getElementById("tftdle-submit");
    if (!input || !btn) return;

    if (TFTdle.gameOver) {
      input.disabled = true;
      btn.disabled = true;
      input.placeholder = "Round finished! Click 'Play Again' above.";
    } else {
      input.disabled = false;
      btn.disabled = true;
      input.placeholder = "Type a champion name (or scroll all matches)...";
      this._suppressFocusAC = true;
      input.focus();
      this._suppressFocusAC = false;
    }
  },

  // ---- Autocomplete ----

  _updateAC() {
    if (TFTdle.gameOver) {
      this._closeAC();
      return;
    }

    this._selected = null;
    const btn = document.getElementById("tftdle-submit");
    if (btn) btn.disabled = true;

    const input = document.getElementById("tftdle-guess-input");
    const q = (input ? input.value : "").trim().toLowerCase();
    const ac = document.getElementById("tftdle-ac");
    if (!ac) return;

    const guessedKeys = new Set(TFTdle.guesses.map((g) => g.id + "|" + g.set));
    const pool = TFTdle.activePool();

    // Show all matching unguessed champions without slicing (exact > prefix > substring)
    const hits = pool
      .filter((c) => {
        if (guessedKeys.has(c.id + "|" + c.set)) return false;
        if (!q) return true; // if input is focused without query, allow browsing all pool champions
        return c.name.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        if (q) {
          const al = a.name.toLowerCase();
          const bl = b.name.toLowerCase();
          const aRank = al === q ? 0 : al.startsWith(q) ? 1 : 2;
          const bRank = bl === q ? 0 : bl.startsWith(q) ? 1 : 2;
          if (aRank !== bRank) return aRank - bRank;
        }
        const cmp = a.name.localeCompare(b.name);
        return cmp !== 0 ? cmp : parseFloat(a.set) - parseFloat(b.set);
      });

    if (!hits.length) {
      this._closeAC();
      return;
    }

    this._acHits = hits;
    this._acIndex = q ? 0 : -1;

    ac.innerHTML = "";
    hits.forEach((c, idx) => {
      const li = document.createElement("li");
      li.className = "tftdle-ac-item";
      const imgHtml =
        '<img src="' + _esc(c.image) + '" alt="" ' +
        'onerror="this.style.display=\'none\'" class="tftdle-ac-img">';
      li.innerHTML =
        imgHtml +
        '<span class="tftdle-ac-name">' + _esc(c.name) + "</span>" +
        '<span class="tftdle-ac-set">Set ' + _fmtSet(c.set) + "</span>";
      li.addEventListener("mouseenter", () => {
        TFTdleUI._acIndex = idx;
        TFTdleUI._highlightAC();
      });
      li.addEventListener("click", () => TFTdleUI._pickChamp(c));
      ac.appendChild(li);
    });
    ac.classList.remove("hidden");
    this._highlightAC();
  },

  _highlightAC() {
    const ac = document.getElementById("tftdle-ac");
    if (!ac) return;
    const items = ac.querySelectorAll(".tftdle-ac-item");
    items.forEach((el, i) => {
      const active = i === this._acIndex;
      el.classList.toggle("active", active);
      if (active) el.scrollIntoView({ block: "nearest" });
    });
  },

  _handleEnter() {
    if (TFTdle.gameOver) return;
    if (this._selected) {
      this._submitSelected();
      return;
    }
    if (!this._acHits.length) return;
    const input = document.getElementById("tftdle-guess-input");
    const hasQuery = ((input ? input.value : "") || "").trim().length > 0;
    let idx = -1;
    if (this._acIndex >= 0 && this._acIndex < this._acHits.length) {
      idx = this._acIndex;
    } else if (hasQuery) {
      idx = 0;
    }
    if (idx < 0) return;
    this._selected = this._acHits[idx];
    this._submitSelected();
  },

  _pickChamp(c) {
    this._selected = c;
    const input = document.getElementById("tftdle-guess-input");
    if (input) input.value = c.name + " (Set " + _fmtSet(c.set) + ")";
    const btn = document.getElementById("tftdle-submit");
    if (btn) btn.disabled = false;
    this._closeAC();
  },

  _closeAC() {
    this._acHits = [];
    this._acIndex = -1;
    const ac = document.getElementById("tftdle-ac");
    if (ac) {
      ac.classList.add("hidden");
      ac.innerHTML = "";
    }
  },

  _submitSelected() {
    if (!this._selected || TFTdle.gameOver) return;
    TFTdle.submitGuess(this._selected);
    this._selected = null;
    const input = document.getElementById("tftdle-guess-input");
    if (input) {
      input.value = "";
    }
    this._closeAC();
    this._render();
  },
};

// ------ tiny helpers ------

function _fmtSet(s) {
  const n = parseFloat(s);
  return Number.isNaN(n) ? String(s) : String(n);
}

function _makeCell(text, cls, arrow, arrowClass) {
  const td = document.createElement("td");
  td.className = "tftdle-cell " + cls;
  td.dataset.state = cls;
  td.textContent = text;
  if (arrow) {
    const span = document.createElement("span");
    span.className = "tftdle-arrow" + (arrowClass ? " " + arrowClass : "");
    span.textContent = arrow;
    td.appendChild(span);
  }
  return td;
}

function _arrow(guess, target, cls) {
  if (cls === "match") return "";
  return guess < target ? "\u25B2" : "\u25BC";
}

function _esc(s) {
  if (!s) return "";
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// ----------------------------------------------------------
// Boot — runs after app.js has already booted
// ----------------------------------------------------------
(async function bootTFTdle() {
  try {
    await TFTdle.load();
    TFTdleUI.init();
  } catch (err) {
    console.error("TFTdle boot failed:", err);
  }
})();
