/*
 * AFTERDARK BROTHERHOOD — Shared Code
 * Version: 0.1.1
 * Paste into the Chaturbate Developer Portal "Shared Code" editor.
 *
 * Chaturbate SDK access is injected by event handlers through LBC.runtime.
 */
var LBC = (function () {
  "use strict";

  var PREFIX = "lbc_v1_";
  var GAME_TIMEOUT_LABEL = "lbc_guess_number_timeout";
  var GAME_RECOVERY_LABEL = "lbc_guess_number_recovery";
  var GAME_SECONDS = 90;
  var MIN_GUESS = 1;
  var MAX_GUESS = 100;

  function readJson(key, fallback, requireReadable) {
    try {
      var raw = LBC.runtime.kvRead(PREFIX + key, "");
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (err) {
      if (requireReadable) throw err;
      return fallback;
    }
  }

  function writeJson(key, value) {
    try {
      return LBC.runtime.kvSet(PREFIX + key, JSON.stringify(value));
    } catch (err) {
      return false;
    }
  }

  function now() {
    return Math.floor(Date.now() / 1000);
  }

  function cleanName(value) {
    return String(value || "someone").replace(/[^a-zA-Z0-9_\-]/g, "").slice(0, 25) || "someone";
  }

  function notice(text, options) {
    try {
      LBC.runtime.sendNotice(String(text), options || {});
    } catch (err) {
      // A notice failure must never crash the app's event handler.
    }
  }

  function idleGame() {
    return {
      type: "idle",
      active: false,
      secret: null,
      guesses: {},
      startedAt: 0,
      endsAt: 0
    };
  }

  function getGame(requireReadable) {
    return readJson("game", idleGame(), requireReadable);
  }

  function saveGame(game) {
    return writeJson("game", game) === true;
  }

  function getRecords(requireReadable) {
    return readJson("records", { rounds: 0, wins: {}, recentWinners: [] }, requireReadable);
  }

  function saveRecords(records) {
    return writeJson("records", records) === true;
  }

  function getScoreboardLines(records, limit) {
    var rows = [];
    var wins = records && records.wins ? records.wins : {};
    Object.keys(wins).forEach(function (name) {
      rows.push({ name: name, wins: Number(wins[name]) || 0 });
    });
    rows.sort(function (a, b) {
      return b.wins - a.wins || a.name.localeCompare(b.name);
    });
    return rows.slice(0, limit || 5).map(function (row, index) {
      return (index + 1) + ". " + row.name + " — " + row.wins + " win" + (row.wins === 1 ? "" : "s");
    });
  }

  function helpText() {
    return [
      "🖤 AFTERDARK BROTHERHOOD — BROTHERHOOD",
      "No map. No supervision. Questionable decisions.",
      "",
      "FREE GAME: GUESS THE NUMBER",
      "When a round is active, type: !guess 42",
      "Pick a whole number from 1 to 100. One guess per person.",
      "",
      "Room commands:",
      "!ab — show this help",
      "!game — show the current game",
      "!scoreboard — show brotherhood records",
      "!supportstats — show room support totals",
      "!points / !rewards — free-play loyalty points and reward shelf",
      "!redeem 1 — request a reward using points",
      "!giveaway / !enter — view or enter a free room giveaway",
      "!profile — view your profile, game stats, loyalty balance, and VIP tier",
      "!vip — view your permanent room VIP tier",
      "!story — check the live One Word Story round; contribute with !addword <one word>",
      "!dare — view the live Afterdark Dare Deck prompt; respond with !dareanswer <your response>",
      "!leaderboard wins|games|points — room leaderboards",
      "!queue / !joinqueue / !leavequeue — view and join the viewer waitlist",
      "!slots / !book 1 / !cancelbooking — scheduled viewer slots",
      "",
      "Broadcaster controls:",
      "/ab start — start a 90-second round",
      "/ab stop — end the current round",
      "/ab giveaway start Prize — open a free-entry giveaway",
      "/ab rewards add 100 Reward — add a loyalty reward",
      "/ab admin — open the room control center"
    ].join("\n");
  }

  function statusText() {
    var game = getGame();
    if (!game.active) return "🎮 No game running. The brotherhood is unsupervised.";
    var count = Object.keys(game.guesses || {}).length;
    return "🎯 GUESS THE NUMBER is live! Pick 1–100 with !guess <number>. " +
      count + " player" + (count === 1 ? "" : "s") + " entered. " +
      "Time left: " + Math.max(0, game.endsAt - now()) + "s.";
  }

  function callbackLabel(game) {
    return game.callbackLabel || GAME_TIMEOUT_LABEL;
  }

  function roundId(game) {
    return String(game.roundId || game.startedAt);
  }

  function retryGuessResult() {
    LBC.runtime.createCallback(GAME_RECOVERY_LABEL, 15);
  }

  function unavailable(username) {
    notice("The game state could not be saved or loaded. Please try again.", { toUsername: username });
  }

  function readyGame(username) {
    try {
      var game = getGame(true);
      if (game.result || (game.active && game.endsAt <= now())) {
        if (!closeGuessRound(game, "timeout")) {
          notice("The previous number game is still finalizing. Please try again shortly.", { toUsername: username });
          return null;
        }
        return idleGame();
      }
      return game;
    } catch (err) {
      unavailable(username);
      return null;
    }
  }

  function startGuessGame(username) {
    var current = readyGame(username);
    if (!current) return;
    if (current.active) {
      notice("The current round is already running. Please don't make the brotherhood manage two disasters at once.");
      return;
    }

    var label = GAME_TIMEOUT_LABEL + "_" + Date.now() + "_" + Math.floor(Math.random() * 1000000);
    var startedAt = now();
    var secret = Math.floor(Math.random() * (MAX_GUESS - MIN_GUESS + 1)) + MIN_GUESS;
    var game = {
      type: "guess_number",
      active: true,
      secret: secret,
      guesses: {},
      startedAt: startedAt,
      endsAt: startedAt + GAME_SECONDS,
      callbackLabel: label,
      roundId: label
    };

    if (LBC.runtime.createCallback(label, GAME_SECONDS, false) === false) {
      unavailable(username);
      return;
    }
    if (!saveGame(game)) {
      LBC.runtime.cancelCallback(label);
      unavailable(username);
      return;
    }

    notice(
      "🖤 AFTERDARK BROTHERHOOD GAME TIME 🖤\n" +
      "GUESS THE NUMBER: I'm thinking of a number from 1 to 100.\n" +
      "Type !guess followed by your number. One guess each.\n" +
      "You have " + GAME_SECONDS + " seconds. No tips, entry fees, or purchases required.\n" +
      "Let's see who has at least one functioning brain cell."
    );
    LBC.runtime.reloadPanel();
  }

  function recordGuessResult(game) {
    var records = getRecords(true);
    var id = roundId(game);
    if (String(records.lastRoundId) === id) return true;
    var winner = game.result.winner;
    records.rounds = (Number(records.rounds) || 0) + 1;
    records.lastRoundId = id;
    if (winner) {
      var wins = Object.assign(Object.create(null), records.wins);
      wins[winner] = (Number(wins[winner]) || 0) + 1;
      records.wins = wins;
      records.recentWinners.unshift({ name: winner, at: game.result.at });
      records.recentWinners = records.recentWinners.slice(0, 10);
    }
    return saveRecords(records);
  }

  function closeGuessRound(game, reason) {
    if (!game.result) {
      if (!game.active || game.type !== "guess_number") return true;
      var guessers = Object.keys(game.guesses);
      var winner = guessers.find(function (name) {
        return Number(game.guesses[name]) === Number(game.secret);
      });
      game.active = false;
      game.result = { reason: reason, winner: winner || "", guessCount: guessers.length, at: now() };
      if (!saveGame(game)) {
        game.active = true;
        delete game.result;
        retryGuessResult();
        return false;
      }
      LBC.runtime.cancelCallback(callbackLabel(game));
    }
    return settleGuessResult(game);
  }

  function settleGuessResult(game) {
    var result = game.result;
    var winner = result.winner;
    try {
      if (!recordGuessResult(game) ||
          (winner && !LBC.rewards.awardGuessWin(winner, roundId(game))) ||
          !saveGame(idleGame())) {
        retryGuessResult();
        return false;
      }
    } catch (err) {
      retryGuessResult();
      return false;
    }

    LBC.runtime.cancelCallback(GAME_RECOVERY_LABEL);
    LBC.runtime.cancelCallback(callbackLabel(game));
    if (winner) {
      notice("🏆 BROTHERHOOD WINNER: " + winner + " got it. The number was " + game.secret + ". Enjoy your wildly temporary superiority.");
    } else {
      notice(
        (result.reason === "timeout" ? "⏰ Time's up." : "🛑 Round ended.") +
        " Nobody nailed it. The number was " + game.secret +
        ". " + result.guessCount + " guess" + (result.guessCount === 1 ? "" : "es") +
        " submitted. The brotherhood remains intellectually unsupervised."
      );
    }
    LBC.runtime.reloadPanel();
    return true;
  }

  function finishGuessGame(reason, username) {
    var game = readyGame(username);
    if (game && game.active && !closeGuessRound(game, reason)) unavailable(username);
  }

  function submitGuess(username, rawGuess) {
    var game = readyGame(username);
    if (!game) return;
    if (!game.active || game.type !== "guess_number") {
      notice("There's no number game running right now. The boys are currently making other questionable decisions.", { toUsername: username });
      return;
    }

    var guess = Number(rawGuess);
    if (!Number.isInteger(guess) || guess < MIN_GUESS || guess > MAX_GUESS) {
      notice("Your guess needs to be a whole number from 1 to 100.", { toUsername: username });
      return;
    }

    var key = cleanName(username).toLowerCase();
    if (Object.prototype.hasOwnProperty.call(game.guesses, key)) {
      notice("You've already used your guess this round. One brain cell, one shot.", { toUsername: username });
      return;
    }

    game.guesses = Object.assign(Object.create(null), game.guesses);
    game.guesses[key] = guess;
    if (guess === Number(game.secret)) {
      if (!closeGuessRound(game, "winner")) {
        if (game.result) {
          notice("Your winning answer is recorded. Your result is pending.", { toUsername: username });
        } else {
          unavailable(username);
        }
      }
      return;
    }

    if (!saveGame(game)) {
      unavailable(username);
      return;
    }
    if (LBC.rewards) LBC.rewards.award(username, 1, "Guess the Number participation", "play:guess:" + roundId(game) + ":" + key);
    var hint = guess < Number(game.secret) ? "higher" : "lower";
    notice("Guess locked for " + cleanName(username) + ". Try " + hint + ".", { toUsername: username });
  }

  function scoreboard() {
    var records = getRecords();
    var lines = getScoreboardLines(records, 5);
    notice(
      "🏚️ AFTERDARK BROTHERHOOD — HALL OF SHAME / FAME\n" +
      "Rounds played: " + (Number(records.rounds) || 0) + "\n" +
      (lines.length ? lines.join("\n") : "No winners yet. A clean slate of questionable potential.")
    );
  }

  function welcome(username) {
    var safe = cleanName(username);
    var key = "welcome_" + safe.toLowerCase();
    var last = Number(LBC.runtime.kvGet(PREFIX + key, "0")) || 0;
    var current = now();

    // One welcome per user per 6 hours, avoiding noisy repeat greetings.
    if (current - last < 21600) return;
    LBC.runtime.kvSet(PREFIX + key, String(current), 86400);

    var tagline = String(LBC.getSetting("roomTagline", "No map. No supervision. Questionable decisions.") || "No map. No supervision. Questionable decisions.").slice(0, 80);
    var welcomeMessage = String(LBC.getSetting("roomWelcomeMessage", "Make yourself comfortable.") || "Make yourself comfortable.").slice(0, 160);
    notice("🖤 " + safe + " wandered into AFTERDARK BROTHERHOOD. " + tagline + " " + welcomeMessage);
  }

  function onChatMessage(rawBody, rawUsername, isOwner) {
    var body = String(rawBody || "").trim();
    if (!body) return;

    var username = cleanName(rawUsername);
    var lower = body.toLowerCase();

    if (isOwner && lower === "/ab start") {
      startGuessGame(username);
      return;
    }
    if (isOwner && lower === "/ab stop") {
      finishGuessGame("manual", username);
      return;
    }

    if (lower === "!ab" || lower === "!ab help") {
      var help = LBC.getSetting("legacyArcadeEnabled", false) === true ? helpText() :
        "AFTERHOURS · Bad Influence, He Said / He Said, Make Him Break, and The Black Envelope. Type !game for the current prompt, !points for your balance, or !rewards for the shelf.";
      notice(help, { toUsername: username });
      return;
    }
    if (lower === "!game") {
      notice(statusText(), { toUsername: username });
      return;
    }
    if (lower === "!scoreboard") {
      scoreboard();
      return;
    }

    var match = lower.match(/^!guess\s+([0-9]{1,3})$/);
    if (match) {
      submitGuess(username, match[1]);
      return;
    }

    // Broadcaster-only command help. Do not react to ordinary conversation.
    if (isOwner && lower === "/ab help") {
      notice(helpText(), { toUsername: username });
    }
  }

  function recoverGuessGame(expectedLabel) {
    try {
      var game = getGame(true);
      if (expectedLabel && expectedLabel !== callbackLabel(game)) return;
      if (game.result || (game.active && game.endsAt <= now())) {
        closeGuessRound(game, "timeout");
        return;
      }
      if (game.active && LBC.runtime.createCallback(callbackLabel(game), game.endsAt - now(), false) === false) {
        retryGuessResult();
      }
    } catch (err) {
      retryGuessResult();
    }
  }

  function onCallback(label) {
    if (label === GAME_RECOVERY_LABEL) {
      recoverGuessGame();
      return;
    }
    if (label === GAME_TIMEOUT_LABEL || String(label || "").indexOf(GAME_TIMEOUT_LABEL + "_") === 0) {
      recoverGuessGame(label);
    }
  }

  function panelData() {
    var game = getGame();
    var records = getRecords();
    var leaders = getScoreboardLines(records, 1);
    return {
      game: game,
      rounds: Number(records.rounds) || 0,
      leader: leaders.length ? leaders[0] : "No champion yet"
    };
  }

  return {
    version: "0.1.1",
    helpText: helpText,
    statusText: statusText,
    startGuessGame: startGuessGame,
    finishGuessGame: finishGuessGame,
    onChatMessage: onChatMessage,
    onUserEnter: welcome,
    onCallback: onCallback,
    recoverGuessGame: recoverGuessGame,
    panelData: panelData,
    notice: notice
  };
}());

/*
 * AFTERDARK BROTHERHOOD — EVENT HANDLER BRIDGE
 * Shared Code never calls the Chaturbate SDK directly. Event handlers
 * inject platform methods through this runtime facade.
 */
(function () {
  "use strict";
  var runtime = {};
  LBC.setRuntime = function (api) { runtime = api || {}; };
  LBC.operatorNotice = function (message) {
    if (runtime.roomOwner) LBC.notice(message, { toUsername: runtime.roomOwner });
  };
  var CONTROL_SETTINGS_KEY = "lbc_ab_panel_control_settings_v1";
  var CUSTOMIZATION_KEY = "lbc_ab_customization_v1";
  var CUSTOMIZATION_LIMITS = { roomTagline: 80, roomWelcomeMessage: 160, tipMenuTitle: 70, tipMenuFooter: 180, profileHeading: 40 };
  function readCustomizations() {
    try { var raw = LBC.runtime.kvGet(CUSTOMIZATION_KEY, ""); var data = raw ? JSON.parse(raw) : {}; return data && typeof data === "object" && !Array.isArray(data) ? data : {}; }
    catch (err) { return {}; }
  }
  var CONTROL_SETTING_ALLOWLIST = {
    retentionEnabled: true, retentionPublicRecognition: true,
    retentionFirstVisitMessage: true, retentionReturnRecognition: true,
    retentionMilestoneRecognition: true, retentionAnniversaryRecognition: true,
    gameOneWordStoryEnabled: true, gameAfterdarkDareDeckEnabled: true, gameCaptionClashEnabled: true,
    tipMenuRequestsEnabled: true
  };
  function readControlSettings(strict) {
    try {
      var value = JSON.parse(LBC.runtime.kvRead(CONTROL_SETTINGS_KEY, "{}"));
      if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid control settings");
      return value;
    } catch (err) {
      if (strict) throw err;
      return {};
    }
  }
  LBC.getSetting = function (name, fallback) {
    if (Object.prototype.hasOwnProperty.call(CUSTOMIZATION_LIMITS, name)) {
      var custom = readCustomizations();
      if (Object.prototype.hasOwnProperty.call(custom, name)) return custom[name];
    }
    var overrides = readControlSettings();
    if (Object.prototype.hasOwnProperty.call(overrides, name)) return overrides[name];
    return LBC.runtime.getSetting(name, fallback);
  };
  LBC.setControlSetting = function (name, value) {
    if (!Object.prototype.hasOwnProperty.call(CONTROL_SETTING_ALLOWLIST, name) || typeof value !== "boolean") return false;
    var overrides;
    try { overrides = readControlSettings(true); } catch (err) { return false; }
    overrides[name] = value;
    if (LBC.runtime.kvSet(CONTROL_SETTINGS_KEY, JSON.stringify(overrides)) === false) return false;
    LBC.runtime.reloadPanel();
    return true;
  };
  LBC.setCustomization = function (name, value) {
    if (!Object.prototype.hasOwnProperty.call(CUSTOMIZATION_LIMITS, name) || typeof value !== "string") return false;
    var clean = value.replace(/[\r\n\t]/g, " ").replace(/\s+/g, " ").trim();
    if (clean.length > CUSTOMIZATION_LIMITS[name]) return false;
    var data = readCustomizations(); data[name] = clean;
    if (LBC.runtime.kvSet(CUSTOMIZATION_KEY, JSON.stringify(data)) === false) return false;
    LBC.runtime.reloadPanel();
    return true;
  };
  LBC.getCustomizations = readCustomizations;
  LBC.getControlSettings = readControlSettings;
  LBC.runtime = {
    kvRead: function (key, fallback) {
      var value = runtime.kvGet(key, fallback);
      return value === undefined || value === null || value === "" ? fallback : value;
    },
    kvGet: function (key, fallback) { try { return LBC.runtime.kvRead(key, fallback); } catch (err) { return fallback; } },
    kvSet: function (key, value, ttlSeconds) { try { return typeof runtime.kvSet === "function" ? runtime.kvSet(key, value, ttlSeconds) : false; } catch (err) { return false; } },
    sendNotice: function (message, options) { try { return typeof runtime.sendNotice === "function" ? runtime.sendNotice(String(message), options || {}) : false; } catch (err) { return false; } },
    createCallback: function (label, seconds, repeat) { try { return typeof runtime.createCallback === "function" ? runtime.createCallback(label, seconds, repeat) : false; } catch (err) { return false; } },
    cancelCallback: function (label) { try { return typeof runtime.cancelCallback === "function" ? runtime.cancelCallback(label) : false; } catch (err) { return false; } },
    reloadPanel: function () { try { return typeof runtime.reloadPanel === "function" ? runtime.reloadPanel() : false; } catch (err) { return false; } },
    setPanelTemplate: function (template) { try { return typeof runtime.setPanelTemplate === "function" ? runtime.setPanelTemplate(template) : false; } catch (err) { return false; } },
    emitOverlay: function (eventName, data) {
      try { if (typeof runtime.emitOverlay === "function") runtime.emitOverlay(eventName, data); }
      catch (err) { /* Overlay delivery does not change the game result. */ }
    },
    getSetting: function (name, fallback) { try { return typeof runtime.getSetting === "function" ? runtime.getSetting(name, fallback) : fallback; } catch (err) { return fallback; } }
  };
}());

/* Direct tips share the existing support totals, menu, room goal, and VIP storage. */
LBC.tipSupport = (function () {
  "use strict";

  var KEY = "lbc_m2_tip_stats";
  var ACK_COOLDOWN_SECONDS = 45;

  function read() {
    var stats = JSON.parse(LBC.runtime.kvRead(KEY, "{}"));
    if (!stats || typeof stats !== "object" || Array.isArray(stats)) throw new Error("Invalid support totals");
    return {
      totalTokens: Math.max(0, Number(stats.totalTokens) || 0),
      tipCount: Math.max(0, Number(stats.tipCount) || 0),
      largestTokens: Math.max(0, Number(stats.largestTokens) || 0),
      largestName: String(stats.largestName || "").replace(/[^a-zA-Z0-9_ -]/g, "").slice(0, 25)
    };
  }

  function record(tokens, name) {
    var stats;
    try { stats = read(); } catch (err) { return false; }
    stats.totalTokens += tokens;
    stats.tipCount++;
    if (tokens > stats.largestTokens) {
      stats.largestTokens = tokens;
      stats.largestName = name;
    }
    return LBC.runtime.kvSet(KEY, JSON.stringify(stats)) === true;
  }

  function show(username) {
    var stats;
    try { stats = read(); } catch (err) {
      LBC.notice("Room support totals are temporarily unavailable.", { toUsername: username });
      return;
    }
    LBC.notice("🖤 AFTERDARK BROTHERHOOD — ROOM SUPPORT\n" +
      "Total support: " + stats.totalTokens + " tokens\n" +
      "Tips received: " + stats.tipCount + "\n" +
      "Biggest single tip: " + stats.largestTokens + " tokens" +
      (stats.largestTokens && stats.largestName ? " — " + stats.largestName : ""));
  }

  function receive(username, tip) {
    var tokens = Number(tip.tokens);
    if (!Number.isSafeInteger(tokens) || tokens < 1) return;
    var anonymous = Boolean(tip.isAnon);
    var user = String(username || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 25);
    var name = anonymous ? "Anonymous supporter" : user || "A room supporter";
    if (record(tokens, name)) LBC.processRoomGoalTip(tokens);
    else LBC.operatorNotice("This tip could not be added to the app's support totals. Check the Chaturbate tip record before calling the goal.");
    if (LBC.analytics) LBC.analytics.recordTip(tokens, name, anonymous);
    if (LBC.vip && !anonymous && user) LBC.vip.recordTip(user, tokens, tip.id || tip.eventId || tip.event_id || "");
    LBC.tipMenu.notifyRequest(tokens, name);

    var ackKey = "lbc_m2_tip_ack_" + (anonymous ? "anonymous" : name.toLowerCase());
    var now = Math.floor(Date.now() / 1000);
    var last = Number(LBC.runtime.kvGet(ackKey, "0")) || 0;
    if (LBC.getSetting("tipAcknowledgmentEnabled", true) !== false && now - last >= ACK_COOLDOWN_SECONDS &&
        LBC.runtime.kvSet(ackKey, String(now), ACK_COOLDOWN_SECONDS) === true) {
      LBC.notice("🖤 " + (anonymous ? "A mystery supporter" : name) + " sent " + tokens + " tokens into the brotherhood. We feel that heat.");
    }
  }

  return { receive: receive, show: show };
}());

/*
 * AFTERDARK BROTHERHOOD — ADVANCED GOAL ENGINE
 * Multi-stage, timed, resumable goals with milestones and token carryover.
 * Shared Code uses only the injected runtime facade.
 */
(function () {
  "use strict";
  var KEY = "lbc_m2_room_goal";
  var STATS = "lbc_m2_tip_stats";
  var TIMER = "ab_goal_deadline";
  function milestoneDefaults() {
    var marks = [];
    if (LBC.getSetting("goalMilestone25Enabled", true) !== false) marks.push(25);
    if (LBC.getSetting("goalMilestone50Enabled", true) !== false) marks.push(50);
    if (LBC.getSetting("goalMilestone75Enabled", true) !== false) marks.push(75);
    marks.push(100);
    return marks;
  }
  function defaultGoalDuration() {
    var n = Math.floor(Number(LBC.getSetting("goalDefaultDurationMinutes", 0)) || 0);
    return n > 0 ? Math.max(1, Math.min(1440, n)) : null;
  }

  function json(key, fallback) {
    try { var raw = LBC.runtime.kvGet(key, ""); return raw ? JSON.parse(raw) : fallback; }
    catch (err) { return fallback; }
  }
  function total() { return Math.max(0, Number(json(STATS, {}).totalTokens) || 0); }
  function cleanTitle(value) {
    return String(value || "Brotherhood Goal").replace(/[\r\n\t]/g, " ").replace(/\s+/g, " ").trim().slice(0, 48) || "Brotherhood Goal";
  }
  function integer(value, min, max) {
    var n = Number(value);
    return Number.isInteger(n) && n >= min && n <= max ? n : null;
  }
  function read() {
    var g = json(KEY, {}) || {};
    return {
      version: 3,
      target: Math.max(0, Number(g.target) || 0),
      title: cleanTitle(g.title),
      startTotal: Math.max(0, Number(g.startTotal) || 0),
      active: g.active === true,
      paused: g.paused === true,
      pausedTotal: Math.max(0, Number(g.pausedTotal) || 0),
      endedTotal: Number.isFinite(g.endedTotal) ? Math.max(0, g.endedTotal) : null,
      completed: g.completed === true,
      milestones: Array.isArray(g.milestones) && g.milestones.length ? g.milestones : milestoneDefaults(),
      reached: g.reached && typeof g.reached === "object" ? g.reached : {},
      queue: Array.isArray(g.queue) ? g.queue.slice(0, 10) : [],
      lastCompleted: g.lastCompleted || null,
      durationMinutes: integer(g.durationMinutes, 1, 1440),
      deadlineAt: Math.max(0, Number(g.deadlineAt) || 0),
      remainingMs: Math.max(0, Number(g.remainingMs) || 0),
      carryover: typeof g.carryover === "boolean" ? g.carryover : LBC.getSetting("goalCarryoverDefault", true) !== false,
      repeat: typeof g.repeat === "boolean" ? g.repeat : LBC.getSetting("goalAutoRepeatDefault", false) === true,
      repeatCount: Math.max(0, Number(g.repeatCount) || 0)
    };
  }
  function save(g, reschedule) {
    g.version = 3;
    if (LBC.runtime.kvSet(KEY, JSON.stringify(g)) !== true) {
      LBC.operatorNotice("Could not save the room goal. Try again.");
      return false;
    }
    if (reschedule) scheduleTimer(g);
    LBC.runtime.reloadPanel();
    return true;
  }
  function cancelTimer() { LBC.runtime.cancelCallback(TIMER); }
  function scheduleTimer(g) {
    cancelTimer();
    if (!g.active || g.paused || !g.deadlineAt) return;
    var seconds = Math.max(1, Math.ceil((g.deadlineAt - Date.now()) / 1000));
    LBC.runtime.createCallback(TIMER, seconds, false);
  }
  function progress(g) {
    if (!g || !g.target) return null;
    var current = g.paused ? g.pausedTotal : !g.active && g.endedTotal !== null ? g.endedTotal : total();
    var earned = Math.max(0, current - g.startTotal);
    return { earned: earned, shown: Math.min(earned, g.target), percent: Math.min(100, Math.floor(earned / g.target * 100)), overflow: Math.max(0, earned - g.target) };
  }
  function activate(g, target, title, durationMinutes, carry) {
    g.target = target;
    g.title = cleanTitle(title);
    g.startTotal = Math.max(0, total() - Math.max(0, carry || 0));
    g.active = true;
    g.endedTotal = null;
    g.paused = false;
    g.pausedTotal = 0;
    g.completed = false;
    g.reached = {};
    g.durationMinutes = integer(durationMinutes, 1, 1440);
    g.remainingMs = g.durationMinutes ? g.durationMinutes * 60000 : 0;
    g.deadlineAt = g.durationMinutes ? Date.now() + g.remainingMs : 0;
  }
  function timerLabel(g) {
    if (!g.durationMinutes) return "UNTIMED";
    var ms = g.paused ? g.remainingMs : Math.max(0, g.deadlineAt - Date.now());
    var mins = Math.ceil(ms / 60000);
    return g.paused ? "PAUSED · " + mins + "m left" : mins + "m left";
  }
  function status() {
    var g = read(), p = progress(g);
    if (!p) { LBC.notice("No room goal is configured. Use /ab goal set 1000 Title or /ab goal timed 1000 30 Title."); return; }
    var state = g.paused ? "PAUSED" : g.active ? "LIVE" : g.completed ? "REACHED" : "OFF";
    var queueText = g.queue.length ? "\nUP NEXT: " + g.queue[0].title + " · " + g.queue[0].target + " tokens (" + g.queue.length + " queued)" : "";
    LBC.notice("🏁 " + g.title.toUpperCase() + "\n" + state + " · " + p.shown + " / " + g.target + " tokens · " + p.percent + "% · " + timerLabel(g) +
      "\nMilestones: " + g.milestones.join("% · ") + "% · Carryover " + (g.carryover ? "ON" : "OFF") + " · Repeat " + (g.repeat ? "ON" : "OFF") +
      queueText + "\nSupport is voluntary. Tipping does not award points or game advantages.");
  }
  function startNext(g, carry) {
    var next = g.queue.shift();
    if (next) {
      activate(g, Number(next.target), next.title, next.durationMinutes, g.carryover ? carry : 0);
      return "🏁 NEXT STAGE: " + g.title + " · " + g.target + " tokens" + (g.durationMinutes ? " · " + g.durationMinutes + "m" : "") +
        (carry && g.carryover ? " · " + carry + " overflow tokens carried forward." : "") + " Progress starts now.";
    }
    if (g.repeat) {
      var oldTarget = g.target, oldTitle = g.title, oldDuration = g.durationMinutes;
      g.repeatCount += 1;
      activate(g, oldTarget, oldTitle, oldDuration, g.carryover ? carry : 0);
      return "🔁 GOAL RESTARTED: " + g.title + " · round " + (g.repeatCount + 1) + (carry && g.carryover ? " · " + carry + " overflow carried forward." : "");
    }
    return "";
  }
  function complete(g, carry, reason, endTotal) {
    g.active = false;
    g.endedTotal = endTotal;
    g.paused = false;
    g.completed = reason === "reached";
    g.deadlineAt = 0;
    g.remainingMs = 0;
    g.pausedTotal = 0;
    g.lastCompleted = { title: g.title, target: g.target, at: Date.now(), reason: reason };
    var message = reason === "reached" ? "🏁 GOAL REACHED — " + g.title + " · " + g.target + " tokens. Thank you." :
      "⌛ GOAL TIME EXPIRED — " + g.title + ". The target was not reached.";
    var nextMessage = startNext(g, carry);
    if (!save(g, true)) {
      if (reason === "expired") LBC.runtime.createCallback(TIMER, 5, false);
      return;
    }
    LBC.notice(message);
    if (nextMessage) LBC.notice(nextMessage);
  }
  LBC.handleRoomGoalCommand = function (raw, isOwner) {
    var body = String(raw || "").trim(), low = body.toLowerCase(), match;
    if (low === "!goal") { status(); return; }
    if (!isOwner || !/^\/ab goal(?:\s|$)/.test(low)) return;
    var g = read();

    if ((match = body.match(/^\/ab goal\s+timed\s+([1-9][0-9]{0,6})\s+([1-9][0-9]{0,3})\s+(.+)$/i))) {
      var timedTarget = integer(match[1], 1, 9999999), minutes = integer(match[2], 1, 1440);
      if (!timedTarget || !minutes) { LBC.notice("Timed goals allow 1–9,999,999 tokens and 1–1,440 minutes."); return; }
      activate(g, timedTarget, match[3], minutes, 0);
      if (!save(g, true)) return;
      LBC.notice("⏱️ TIMED GOAL LIVE: " + g.title + " · " + g.target + " tokens · " + minutes + " minutes."); return;
    }
    if ((match = body.match(/^\/ab goal(?:\s+set)?\s+([1-9][0-9]{0,6})(?:\s+(.+))?$/i))) {
      activate(g, Number(match[1]), match[2], defaultGoalDuration(), 0);
      if (!save(g, true)) return;
      LBC.notice("🏁 Goal started: " + g.title + " · " + g.target + " tokens."); return;
    }
    if ((match = body.match(/^\/ab goal queue\s+timed\s+([1-9][0-9]{0,6})\s+([1-9][0-9]{0,3})\s+(.+)$/i))) {
      var qt = integer(match[1], 1, 9999999), qm = integer(match[2], 1, 1440);
      if (!qt || !qm || g.queue.length >= 10) { LBC.notice("Queued timed goal invalid or queue full (10 max)."); return; }
      g.queue.push({ target: qt, durationMinutes: qm, title: cleanTitle(match[3]) });
      if (!save(g)) return;
      LBC.notice("Queued timed stage #" + g.queue.length + ": " + cleanTitle(match[3]) + " · " + qt + " tokens · " + qm + "m."); return;
    }
    if ((match = body.match(/^\/ab goal queue\s+([1-9][0-9]{0,6})(?:\s+(.+))?$/i))) {
      if (g.queue.length >= 10) { LBC.notice("Goal queue is full (10)."); return; }
      g.queue.push({ target: Number(match[1]), durationMinutes: defaultGoalDuration(), title: cleanTitle(match[2]) });
      if (!save(g)) return;
      LBC.notice("Queued stage #" + g.queue.length + ": " + g.queue[g.queue.length - 1].title + "."); return;
    }
    if (low === "/ab goal queue list") {
      LBC.notice(g.queue.length ? "UPCOMING GOALS\n" + g.queue.map(function (item, i) {
        return (i + 1) + ". " + item.title + " — " + item.target + " tokens" + (item.durationMinutes ? " · " + item.durationMinutes + "m" : "");
      }).join("\n") : "No queued goals."); return;
    }
    if (low === "/ab goal queue clear") { g.queue = []; if (save(g)) LBC.notice("Goal queue cleared."); return; }
    if ((match = low.match(/^\/ab goal milestones\s+(.+)$/))) {
      var parts = match[1].split(/[,\s]+/), marks = [];
      for (var i = 0; i < parts.length; i++) {
        var mark = integer(parts[i], 1, 100);
        if (!mark) { LBC.notice("Use whole percentages from 1 to 100."); return; }
        if (marks.indexOf(mark) < 0) marks.push(mark);
      }
      if (marks.indexOf(100) < 0) marks.push(100);
      marks.sort(function (a, b) { return a - b; });
      if (marks.length > 10) { LBC.notice("Choose up to 10 milestone percentages."); return; }
      g.milestones = marks; g.reached = {};
      if (!save(g)) return;
      LBC.notice("Milestones set: " + marks.join("% · ") + "%."); return;
    }
    if ((match = low.match(/^\/ab goal extend\s+([1-9][0-9]{0,6})$/))) {
      if (!g.active) { LBC.notice("No active goal to extend."); return; }
      g.target += Number(match[1]);
      if (g.completed) g.completed = false;
      if (save(g)) LBC.notice("Goal extended. New target: " + g.target + " tokens.");
      return;
    }
    if (low === "/ab goal pause") {
      if (!g.active) { LBC.notice("No active goal to pause."); return; }
      if (g.paused) { LBC.notice("The room goal is already paused."); return; }
      g.paused = true; g.pausedTotal = total();
      if (g.deadlineAt) { g.remainingMs = Math.max(0, g.deadlineAt - Date.now()); g.deadlineAt = 0; }
      if (save(g, true)) LBC.notice("Goal paused. Tips and timer are frozen until resumed.");
      return;
    }
    if (low === "/ab goal resume") {
      if (!g.active) { LBC.notice("No active goal to resume."); return; }
      if (!g.paused) { LBC.notice("The goal is not paused."); return; }
      g.startTotal += Math.max(0, total() - g.pausedTotal);
      g.pausedTotal = 0; g.paused = false;
      if (g.durationMinutes) g.deadlineAt = Date.now() + Math.max(1000, g.remainingMs);
      if (save(g, true)) LBC.notice("Goal resumed. Tips received during the pause were excluded.");
      return;
    }
    if (low === "/ab goal reset") {
      if (!g.target) { LBC.notice("Set a goal first."); return; }
      activate(g, g.target, g.title, g.durationMinutes, 0);
      if (save(g, true)) LBC.notice("Goal reset to 0 / " + g.target + (g.durationMinutes ? " · timer restarted." : "."));
      return;
    }
    if (low === "/ab goal off") {
      if (g.active || g.endedTotal === null) g.endedTotal = g.paused ? g.pausedTotal : total();
      g.active = false; g.paused = false; g.pausedTotal = 0; g.deadlineAt = 0; g.remainingMs = 0; g.completed = false;
      if (save(g, true)) LBC.notice("Current goal switched off. Queued stages preserved.");
      return;
    }
    if ((match = low.match(/^\/ab goal carryover\s+(on|off)$/))) {
      g.carryover = match[1] === "on";
      if (save(g)) LBC.notice("Goal overflow carryover " + (g.carryover ? "enabled." : "disabled."));
      return;
    }
    if ((match = low.match(/^\/ab goal repeat\s+(on|off)$/))) {
      g.repeat = match[1] === "on";
      if (save(g)) LBC.notice("Automatic repeat " + (g.repeat ? "enabled." : "disabled.") + ".");
      return;
    }
    if (low === "/ab goal time") {
      LBC.notice(g.durationMinutes ? "Goal timer: " + timerLabel(g) + "." : "This goal has no time limit."); return;
    }
    if (low === "/ab goal status") { status(); return; }
    LBC.notice("GOAL CONTROLS: set 1000 Title · timed 1000 30 Title · queue 1500 Next · queue timed 2000 20 Final · pause · resume · extend 250 · reset · milestones 10 25 50 75 100 · carryover on|off · repeat on|off · time · queue list|clear · off. Viewer: !goal.");
  };

  LBC.processRoomGoalTip = function (tokens) {
    if (!(Number(tokens) > 0)) return;
    var g = read();
    if (!g.active || g.paused) return;
    if (g.deadlineAt && g.deadlineAt <= Date.now()) {
      complete(g, 0, "expired", Math.max(0, total() - Number(tokens)));
      return;
    }
    var p = progress(g);
    if (!p) return;
    if (p.percent >= 100) { complete(g, p.overflow, "reached", total()); return; }
    var milestone = 0;
    g.milestones.forEach(function (mark) {
      var key = String(mark);
      if (p.percent >= mark && !g.reached[key]) {
        g.reached[key] = true;
        milestone = Math.max(milestone, mark);
      }
    });
    if (!milestone) { LBC.runtime.reloadPanel(); return; }
    if (save(g)) LBC.notice(g.title + " reached " + milestone + "% · " + p.shown + " / " + g.target + " tokens.");
  };

  LBC.processRoomGoalCallback = function (label) {
    if (String(label || "") !== TIMER) return;
    var g = read();
    if (!g.active || g.paused || !g.deadlineAt) return;
    var remaining = g.deadlineAt - Date.now();
    if (remaining > 0) { scheduleTimer(g); return; }
    complete(g, 0, "expired", total());
  };

  LBC.resumeRoomGoalTimer = function () {
    var g = read();
    if (g.active && !g.paused && g.deadlineAt) {
      if (g.deadlineAt <= Date.now()) LBC.processRoomGoalCallback(TIMER);
      else scheduleTimer(g);
    }
  };

  LBC.updateGoalPanel = function (activity, data) {
    var g = read(), p = progress(g);
    if (!p) return false;
    data = data || LBC.panelData();
    LBC.runtime.setPanelTemplate({
      template: "3_rows_of_labels",
      row1_label: "AFTERDARK BROTHERHOOD",
      row1_value: activity ? activity.name + " · !game" : "BROTHERHOOD OPEN",
      row2_label: cleanTitle(g.title).toUpperCase().slice(0, 18),
      row2_value: (g.paused ? "PAUSED · " : g.active ? "" : g.completed ? "REACHED · " : "OFF · ") +
        p.shown + "/" + g.target + " · " + p.percent + "%" + (g.durationMinutes ? " · " + timerLabel(g) : ""),
      row3_label: "HALL OF FAME",
      row3_value: (data.leader || "No champion yet") + " · " + (Number(data.rounds) || 0) + " rounds"
    });
    return true;
  };
}());

/*
 * AFTERDARK BROTHERHOOD — LOYALTY & REWARDS
 * Points come from free game participation and wins, never from tips.
 * Redemption requests are broadcaster-reviewed; no cash value or random prizes.
 */
(function () {
  "use strict";
  var USER="lbc_ab_rewards_user_",CAT="lbc_ab_rewards_catalog",REQ="lbc_ab_rewards_requests",NEXT="lbc_ab_rewards_next_id";
  var MAX_REQUESTS = 50;
  var RECOVERY = "lbc_rewards_recovery";
  function clean(v){return String(v||"").replace(/[^A-Za-z0-9_-]/g,"").slice(0,25);}
  function read(k,d){try{var x=LBC.runtime.kvGet(k,"");return x?JSON.parse(x):d;}catch(e){return d;}}
  function write(k,v){return LBC.runtime.kvSet(k,JSON.stringify(v));}
  function getUser(name, requireReadable) {
    var username = clean(name);
    if (!username) return null;
    var key = USER + username.toLowerCase();
    var saved = requireReadable ? JSON.parse(LBC.runtime.kvRead(key, "{}")) : read(key, {});
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) return null;
    return {
      username: username,
      balance: Math.max(0, Number(saved.balance) || 0),
      earned: Math.max(0, Number(saved.earned) || 0),
      spent: Math.max(0, Number(saved.spent) || 0),
      ids: Array.isArray(saved.ids) ? saved.ids.slice(-30) : [],
      history: Array.isArray(saved.history) ? saved.history.slice(0, 8) : [],
      lastAfterHoursWin: String(saved.lastAfterHoursWin || ""),
      lastGuessWin: String(saved.lastGuessWin || ""),
      lastRedemption: String(saved.lastRedemption || "")
    };
  }
  function saveUser(p){return p?write(USER+p.username.toLowerCase(),p):false;}
  function catalog(requireReadable) {
    var items = requireReadable ? JSON.parse(LBC.runtime.kvRead(CAT, "[]")) : read(CAT, []);
    return Array.isArray(items) ? items.slice(0, 12) : [];
  }
  function addCredit(profile, points, reason, id) {
    if (id && profile.ids.indexOf(id) >= 0) return false;
    profile.balance = Math.min(1000000, profile.balance + points);
    profile.earned += points;
    profile.history.unshift({ kind: "earned", points: points, reason: reason.slice(0, 45), at: Date.now() });
    profile.history = profile.history.slice(0, 8);
    if (id) {
      profile.ids.push(id);
      profile.ids = profile.ids.slice(-30);
    }
    return true;
  }

  function observeAward(name, amount, reason) {
    try { if (LBC.members) LBC.members.trackAward(name, amount, reason); } catch (err) { /* Keep credit authoritative. */ }
    try { if (LBC.analytics) LBC.analytics.recordAward(name, amount, reason); } catch (err) { /* Keep credit authoritative. */ }
  }

  function award(name, amount, reason, id) {
    try {
      var points = Math.floor(Number(amount) || 0);
      if (points < 1 || points > 1000) return false;
      var profile = getUser(name, true);
      var label = String(reason || "Free game activity");
      if (!profile || !addCredit(profile, points, label, String(id || "")) || saveUser(profile) !== true) return false;
      observeAward(name, points, label);
      return true;
    } catch (err) {
      return false;
    }
  }

  function awardRoundWin(name, participationReason, participationId, winReason, winId, receiptField) {
    try {
      var profile = getUser(name, true);
      if (!profile) return false;
      // Each game has one pending result. Its receipt survives normal history rotation.
      if (profile[receiptField] === winId) return true;
      var participation = addCredit(profile, 1, participationReason, participationId);
      var win = addCredit(profile, 5, winReason, winId);
      profile[receiptField] = winId;
      if (saveUser(profile) !== true) return false;
      if (participation) observeAward(name, 1, participationReason);
      if (win) observeAward(name, 5, winReason);
      return true;
    } catch (err) {
      return false;
    }
  }

  function awardAfterHoursWin(name, roundId, gameId, gameName) {
    var player = clean(name).toLowerCase();
    return awardRoundWin(name, gameId + " participation", "play:afterhours:" + roundId + ":" + gameId + ":" + player,
      gameName + " win", "win:afterhours:" + roundId + ":" + player, "lastAfterHoursWin");
  }

  function awardGuessWin(name, roundId) {
    var player = clean(name).toLowerCase();
    return awardRoundWin(name, "Guess the Number participation", "play:guess:" + roundId + ":" + player,
      "Guess the Number win", "win:guess:" + roundId + ":" + player, "lastGuessWin");
  }

  function rewardKind(record) {
    return record.kind === "video" || record.kind === "album" ? record.kind : "perk";
  }

  function kindLabel(record) {
    var kind = rewardKind(record);
    return kind === "video" ? "Video" : kind === "album" ? "Photo album" : "Perk";
  }

  function statusLabel(status) {
    return ({
      reserving: "Processing", pending: "Awaiting review", approved: "Approved · awaiting delivery",
      fulfilled: "Delivered", denied: "Declined · points returned", refunded: "Refunded"
    })[status] || status;
  }

  function isOpen(request) {
    return request.status === "pending" || request.status === "reserving" ||
      (request.status === "approved" && rewardKind(request) !== "perk");
  }

  function showCatalog(username) {
    var items = catalog();
    var title = items.length ? "🖤 BROTHERHOOD REWARD SHELF\n" + items.map(function (item) {
      return "#" + item.id + " · " + kindLabel(item) + " · " + item.cost + " pts · " + item.name;
    }).join("\n") + "\nUse !redeem <number> to request a reward. Check progress with !claims."
      : "The reward shelf is empty.";
    LBC.notice(title, { toUsername: clean(username) });
  }

  function changeCatalog(action, value, name, kind, username) {
    var items;
    try { items = catalog(true); } catch (err) { queueFailure(username); return; }
    if (action === "add") {
      var label = String(name).replace(/\s+/g, " ").trim();
      if (kind !== "perk" && /(?:https?:|www\.|[<>]|\/)/i.test(label)) {
        LBC.notice("Use a title for the shelf. Delivery details stay with the host.", { toUsername: clean(username) });
        return;
      }
      if (items.length >= 12) {
        LBC.notice("Rewards shelf is full (12 items).", { toUsername: clean(username) });
        return;
      }
      var id = items.reduce(function (max, item) { return Math.max(max, Number(item.id) || 0); }, 0) + 1;
      items.push({ id: id, cost: value, name: label, kind: kind });
      if (write(CAT, items) === true) {
        LBC.notice("Added reward #" + id + " · " + kindLabel(items[items.length - 1]) + " · " + label + " · " + value + " pts.",
          { toUsername: clean(username) });
      } else queueFailure(username);
      return;
    }

    var remaining = items.filter(function (item) { return Number(item.id) !== value; });
    if (remaining.length === items.length) {
      LBC.notice("Reward not found.", { toUsername: clean(username) });
    } else if (write(CAT, remaining) === true) {
      LBC.notice("Reward #" + value + " removed. Existing requests are still in the queue.", { toUsername: clean(username) });
    } else queueFailure(username);
  }

  function readQueue() {
    var saved = JSON.parse(LBC.runtime.kvRead(REQ, "[]"));
    if (Array.isArray(saved)) {
      var previousNext = Number(LBC.runtime.kvRead(NEXT, "1"));
      var largest = saved.reduce(function (max, request) {
        return Math.max(max, Number(request.id));
      }, 0);
      saved = { nextId: Math.max(previousNext, largest + 1), requests: saved, operation: null };
    }
    if (!saved || !Array.isArray(saved.requests) ||
        !Number.isSafeInteger(saved.nextId) || saved.nextId < 1) {
      throw new Error("Invalid rewards queue");
    }
    return saved;
  }

  function requestById(queue, id) {
    var matches = queue.requests.filter(function (request) { return Number(request.id) === id; });
    return matches.length === 1 ? matches[0] : null;
  }

  function queueFailure(username) {
    LBC.notice("Rewards are temporarily unavailable. Please try again.", { toUsername: clean(username) });
  }

  function queueForCommand(username) {
    try {
      return readQueue();
    } catch (err) {
      queueFailure(username);
      return null;
    }
  }

  function announceReview(request, status) {
    var media = rewardKind(request) !== "perk";
    var hostMessage;
    var viewerMessage;
    if (status === "approved") {
      hostMessage = "Approved #" + request.id + ": " + request.user + " — " + request.name + ". Broadcaster fulfillment is now due.";
      viewerMessage = "Your reward request #" + request.id + " was approved: " + request.name + ". The hosts will arrange delivery.";
    } else if (status === "fulfilled") {
      hostMessage = "Request #" + request.id + " marked delivered.";
      viewerMessage = "The host marked reward #" + request.id + " delivered: " + request.name + ".";
    } else {
      hostMessage = (status === "denied" ? "Denied" : "Refunded") + " #" + request.id + "; " + request.cost + " points returned to " + request.user + ".";
      viewerMessage = "Your reward request #" + request.id + (status === "denied" ? " was declined; points refunded." : " was refunded. Your points were returned.");
    }
    if (media) LBC.operatorNotice(hostMessage);
    else LBC.notice(hostMessage);
    LBC.notice(viewerMessage, { toUsername: request.user });
  }

  function applyRedemption(request, kind) {
    var profile = getUser(request.user, true);
    var cost = Number(request.cost);
    if (!profile || !Number.isSafeInteger(cost) || cost < 1) return false;

    // A room has one in-flight redemption operation. Keep its receipt even
    // when regular awards rotate their bounded history.
    var receipt = kind + ":" + request.id;
    if (profile.lastRedemption === receipt) return true;

    var reserve = kind === "reserve";
    if (reserve && profile.balance < cost) return false;
    profile.balance += reserve ? -cost : cost;
    profile.spent = Math.max(0, profile.spent + (reserve ? cost : -cost));
    profile.history.unshift({
      kind: reserve ? "reserved" : "refund",
      points: cost,
      reason: "Request #" + request.id + (reserve ? "" : " refunded"),
      at: Date.now()
    });
    profile.history = profile.history.slice(0, 8);
    profile.lastRedemption = receipt;
    return saveUser(profile) === true;
  }

  function finishRedemption(queue) {
    var operation = queue.operation;
    if (!operation) return true;

    var request = requestById(queue, operation.id);
    var reserve = operation.kind === "reserve";
    var expectedStatus = reserve ? "reserving" : (operation.fromStatus || "pending");
    if (!request || (!reserve && operation.kind !== "refund") || request.status !== expectedStatus) return false;

    try {
      if (!applyRedemption(request, operation.kind)) return false;
    } catch (err) {
      return false;
    }
    request.status = reserve ? "pending" : expectedStatus === "approved" ? "refunded" : "denied";
    queue.operation = null;
    if (write(REQ, queue) !== true) {
      request.status = expectedStatus;
      queue.operation = operation;
      return false;
    }

    LBC.runtime.cancelCallback(RECOVERY);
    if (reserve) {
      LBC.notice("Reward request #" + request.id + " submitted: " + request.name + ". The broadcaster will review it.",
        { toUsername: request.user });
      var submission = request.user + " requested reward #" + request.id + ": " + request.name + " (" + request.cost + " points).";
      if (rewardKind(request) === "perk") LBC.notice(submission);
      else LBC.operatorNotice(submission);
    } else {
      announceReview(request, request.status);
    }
    return true;
  }

  function retryRewards() {
    LBC.runtime.createCallback(RECOVERY, 15);
  }

  function recoverRewards() {
    try {
      if (finishRedemption(readQueue())) return;
    } catch (err) {
      // Reads can fail without changing the journal.
    }
    retryRewards();
  }

  function finishForCommand(queue, username) {
    if (finishRedemption(queue)) return true;
    retryRewards();
    LBC.notice("A reward request is still being processed. Please check again shortly.", { toUsername: clean(username) });
    return false;
  }

  function beginRedemption(queue, request, kind, username) {
    queue.operation = { id: request.id, kind: kind, fromStatus: request.status };
    if (write(REQ, queue) !== true) {
      queueFailure(username);
      return;
    }
    finishForCommand(queue, username);
  }

  function review(id, action, username) {
    var queue = queueForCommand(username);
    if (!queue || !finishForCommand(queue, username)) return;
    var request = requestById(queue, id);
    var expectsPending = action === "approve" || action === "deny";
    if (!request || request.status !== (expectsPending ? "pending" : "approved") ||
        (!expectsPending && rewardKind(request) === "perk")) {
      LBC.notice(expectsPending ? "Pending reward request not found or ID is ambiguous." :
        "Only an approved, undelivered media reward can use that action.", { toUsername: clean(username) });
      return;
    }
    if (action === "deny" || action === "refund") {
      beginRedemption(queue, request, "refund", username);
      return;
    }
    var status = action === "approve" ? "approved" : "fulfilled";
    request.status = status;
    if (action === "fulfill") request.fulfilledAt = Date.now();
    if (write(REQ, queue) === true) announceReview(request, status);
    else queueFailure(username);
  }

  function redeem(user, itemId) {
    var name = clean(user);
    if (!name) return;
    var queue = queueForCommand(name);
    if (!queue) return;

    var inFlight = queue.operation && queue.operation.kind === "reserve"
      ? requestById(queue, queue.operation.id) : null;
    var resumingSameRequest = inFlight && clean(inFlight.user).toLowerCase() === name.toLowerCase() &&
      Number(inFlight.itemId) === itemId;
    if (!finishForCommand(queue, name) || resumingSameRequest) return;

    var item;
    var profile;
    try {
      item = catalog(true).find(function (candidate) { return Number(candidate.id) === itemId; });
      profile = getUser(name, true);
    } catch (err) {
      queueFailure(name);
      return;
    }
    var cost = item && Number(item.cost);
    if (!Number.isSafeInteger(cost) || cost < 1) {
      LBC.notice("That reward is not available.", { toUsername: name });
      return;
    }
    var pending = queue.requests.filter(isOpen);
    var player = name.toLowerCase();
    var kind = rewardKind(item);
    if (kind !== "perk" && queue.requests.some(function (request) {
      return clean(request.user).toLowerCase() === player && Number(request.itemId) === itemId &&
        request.name === item.name && rewardKind(request) === kind && (isOpen(request) || request.status === "fulfilled");
    })) {
      LBC.notice("You already have a request for that reward. Check !claims.", { toUsername: name });
      return;
    }
    var maxPending = Math.max(1, Math.min(10, Math.floor(Number(LBC.getSetting("rewardMaxPendingRequests", 3)) || 3)));
    if (pending.filter(function (request) { return clean(request.user).toLowerCase() === player; }).length >= maxPending) {
      LBC.notice("Pending request limit reached (" + maxPending + ").", { toUsername: name });
      return;
    }
    if (pending.length >= MAX_REQUESTS || !Number.isSafeInteger(queue.nextId + 1)) {
      LBC.notice("The reward queue is full. Please check again later.", { toUsername: name });
      return;
    }
    if (!profile || profile.balance < cost) {
      LBC.notice("You need " + cost + " points. Your balance is " + (profile ? profile.balance : 0) + ".", { toUsername: name });
      return;
    }

    // Keep every open request and use any remaining slots for recent history.
    var closedSlots = MAX_REQUESTS - pending.length - 1;
    var history = queue.requests.filter(function (request) { return !isOpen(request); });
    var keep = pending.concat(closedSlots ? history.slice(-closedSlots) : []);
    queue.requests = queue.requests.filter(function (request) { return keep.indexOf(request) !== -1; });

    var request = {
      id: queue.nextId++, user: name, itemId: itemId, name: item.name, kind: kind,
      cost: cost, status: "reserving", at: Date.now()
    };
    queue.requests.push(request);
    beginRedemption(queue, request, "reserve", name);
  }

  function showPending(username) {
    var queue = queueForCommand(username);
    if (!queue || !finishForCommand(queue, username)) return;
    var pending = queue.requests.filter(isOpen);
    LBC.notice(pending.length ? "PENDING REWARDS\n" + pending.map(function (request) {
      return "#" + request.id + " " + request.user + " — " + request.name + " (" + request.cost + " pts) · " + statusLabel(request.status);
    }).join("\n") : "No pending reward requests.", { toUsername: clean(username) });
  }

  function requestViews(username, operator) {
    var queue = readQueue();
    var key = clean(username).toLowerCase();
    var requests = queue.requests.filter(function (request) {
      return operator ? isOpen(request) : key && clean(request.user).toLowerCase() === key;
    }).map(function (request) {
      return {
        id: request.id, itemId: request.itemId, user: operator ? request.user : undefined, name: request.name,
        cost: request.cost, kind: rewardKind(request), status: request.status,
        statusLabel: statusLabel(request.status)
      };
    });
    return requests.reverse();
  }

  function claimView(username, operator) {
    return {
      enabled: LBC.getSetting("rewardRedemptionEnabled", true) !== false,
      requests: requestViews(username, operator),
      items: catalog(true).map(function (item) {
        return { id: item.id, name: item.name, cost: item.cost, kind: rewardKind(item), kindLabel: kindLabel(item) };
      })
    };
  }

  function showClaims(username) {
    try {
      var claims = requestViews(username, false).slice(0, 8);
      LBC.notice(claims.length ? "YOUR REWARD CLAIMS\n" + claims.map(function (request) {
        return "#" + request.id + " · " + request.name + " · " + request.statusLabel;
      }).join("\n") : "You have no recent reward claims.", { toUsername: clean(username) });
    } catch (err) { queueFailure(username); }
  }

  function pendingCount() {
    try {
      return readQueue().requests.filter(isOpen).length;
    } catch (err) {
      return null;
    }
  }

  LBC.recoverRewards = recoverRewards;
  LBC.onRewardsCallback = function (label) {
    if (label === RECOVERY) recoverRewards();
  };
  LBC.rewards={version:"1.3",award:award,awardAfterHoursWin:awardAfterHoursWin,awardGuessWin:awardGuessWin,pendingCount:pendingCount,claimView:claimView,balance:function(name){var p=getUser(name);return p?p.balance:0;}};
  LBC.handleRewardsCommand = function (raw, user, isOwner) {
    var body = String(raw || "").trim();
    var low = body.toLowerCase();
    if (low === "!points") {
      var profile = getUser(user);
      if (profile) LBC.notice(profile.username + " · " + profile.balance + " BROTHERHOOD POINTS\nEarned: " + profile.earned +
        " · Redeemed: " + profile.spent + "\nPoints have no cash value. Earn them by playing and participating.",
        { toUsername: profile.username });
      return;
    }
    if (low === "!claims") { showClaims(user); return; }
    var match = body.match(/^!redeem\s+([1-9][0-9]{0,3})$/i);
    if (low === "!rewards" || match) {
      if (LBC.getSetting("rewardRedemptionEnabled", true) === false) {
        LBC.notice("Reward redemptions are currently disabled.", { toUsername: clean(user) });
      } else if (match) redeem(user, Number(match[1]));
      else showCatalog(user);
      return;
    }
    if (!isOwner || (low.indexOf("/ab rewards") !== 0 && low.indexOf("/ab points") !== 0)) return;

    match = body.match(/^\/ab rewards add(?:\s+(video|album|perk))?\s+([1-9][0-9]{0,5})\s+(.{2,60})$/i);
    if (match) { changeCatalog("add", Number(match[2]), match[3], (match[1] || "perk").toLowerCase(), user); return; }
    match = low.match(/^\/ab rewards remove\s+([1-9][0-9]{0,3})$/);
    if (match) { changeCatalog("remove", Number(match[1]), "", "", user); return; }
    match = low.match(/^\/ab rewards (approve|deny|fulfill|refund)\s+([1-9][0-9]{0,15})$/);
    if (match) { review(Number(match[2]), match[1], user); return; }
    if (low === "/ab rewards pending") { showPending(user); return; }
    if (low === "/ab rewards" || low === "/ab rewards list") { showCatalog(user); return; }
    match = body.match(/^\/ab points grant\s+([A-Za-z0-9_-]{1,25})\s+([1-9][0-9]{0,2})$/i);
    if (match) {
      if (award(match[1], Number(match[2]), "Broadcaster bonus", "admin:" + Date.now() + ":" + Math.random())) {
        LBC.notice("Granted " + match[2] + " points to " + clean(match[1]) + ".", { toUsername: clean(user) });
      }
      return;
    }
    LBC.notice("REWARDS · add video 25 Title · add album 15 Title · pending · approve · deny · fulfill · refund. VIEWERS · !points · !rewards · !redeem 1 · !claims.",
      { toUsername: clean(user) });
  };
}());

/*
 * AFTERDARK BROTHERHOOD — Configurable Tip Menu
 * Viewer menu and opt-in owner notices for exact-price requests.
 */
(function () {
  "use strict";

  var MENU_KEY = "lbc_m2_tip_menu";
  var MAX_ITEMS = 12;
  var MAX_LABEL_LENGTH = 70;

  function readMenu() {
    var parsed = JSON.parse(LBC.runtime.kvRead(MENU_KEY, "[]"));
    if (!Array.isArray(parsed)) throw new Error("Invalid tip menu");
    return parsed.filter(function (item) {
      return item && Number.isSafeInteger(Number(item.amount)) && Number(item.amount) > 0 && cleanLabel(item.label);
    }).slice(0, MAX_ITEMS);
  }

  function cleanLabel(value) {
    return String(value || "")
      .replace(/[\r\n\t]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, MAX_LABEL_LENGTH);
  }

  function showMenu(items, to) {
    if (LBC.getSetting("tipMenuDisplayEnabled", true) === false) { LBC.notice("The tip menu is currently closed.", to); return; }

    if (!items.length) {
      LBC.notice("The AFTERDARK BROTHERHOOD tip menu is empty.", to);
      return;
    }

    var lines = items.map(function (item, index) {
      return (index + 1) + ". " + Number(item.amount) +
        " tokens — " + cleanLabel(item.label);
    });

    var menuTitle = String(LBC.getSetting("tipMenuTitle", "AFTERDARK BROTHERHOOD — TIP MENU") || "AFTERDARK BROTHERHOOD — TIP MENU").replace(/[\r\n]/g, " ").slice(0, 70);
    var menuFooter = String(LBC.getSetting("tipMenuFooter", "Tips are voluntary. Menu items are requests, not guaranteed outcomes. No game access or advantage is tied to tipping.") || "").replace(/[\r\n]/g, " ").slice(0, 180);
    LBC.notice("🖤 " + menuTitle + "\n" + lines.join("\n") + (menuFooter ? "\n\n" + menuFooter : ""), to);
  }

  function requestsEnabled() {
    return LBC.getSetting("tipMenuDisplayEnabled", true) !== false && LBC.getSetting("tipMenuRequestsEnabled", false) === true;
  }

  LBC.tipMenu = {
    dialog: function () {
      if (!requestsEnabled()) return null;
      var items;
      try { items = readMenu(); } catch (err) { return null; }
      return items.length ? {
        label: "AFTERHOURS requests · enter the listed amount",
        options: items.map(function (item) { return { label: Number(item.amount) + " tokens · " + cleanLabel(item.label) }; })
      } : null;
    },
    notifyRequest: function (tokens, name) {
      if (!requestsEnabled()) return;
      var matches;
      try { matches = readMenu().filter(function (item) { return Number(item.amount) === tokens; }); } catch (err) { return; }
      if (matches.length === 1) LBC.operatorNotice("TIP MENU MATCH · " + tokens + " tokens from " + name + " · " + cleanLabel(matches[0].label));
    }
  };

  LBC.handleTipMenuCommand = function (rawBody, isOwner, username) {
    var body = String(rawBody || "").trim();
    var lower = body.toLowerCase();
    var viewerMenu = lower === "!tipmenu" || lower === "!menu";
    if (!viewerMenu && (!isOwner || !/^\/ab menu(?:\s|$)/.test(lower))) return;

    var toggle = lower.match(/^\/ab menu requests (on|off)$/);
    if (toggle) {
      var enabled = toggle[1] === "on";
      if (LBC.setControlSetting("tipMenuRequestsEnabled", enabled)) {
        LBC.operatorNotice("Tip menu requests " + (enabled ? "enabled." : "disabled."));
      } else LBC.operatorNotice("Could not save the tip menu request setting.");
      return;
    }

    var items;
    try { items = readMenu(); } catch (err) {
      LBC.notice("The tip menu is temporarily unavailable.", { toUsername: username });
      return;
    }
    if (viewerMenu) { if (username) showMenu(items, { toUsername: username }); return; }

    function saveAndConfirm(next, message) {
      if (LBC.runtime.kvSet(MENU_KEY, JSON.stringify(next)) === true) LBC.operatorNotice(message);
      else LBC.operatorNotice("Could not save the tip menu. Try again.");
    }

    var addMatch = body.match(/^\/ab menu add ([1-9][0-9]{0,4}) (.{1,200})$/i);

    if (addMatch) {
      var amount = Number(addMatch[1]);
      var label = cleanLabel(addMatch[2]);

      if (!label) {
        LBC.notice("Give the menu item a short label.");
        return;
      }

      if (items.length >= MAX_ITEMS) {
        LBC.notice("The tip menu is full. Remove an item before adding another.");
        return;
      }

      if (items.some(function (item) {
        return Number(item.amount) === amount;
      })) {
        LBC.notice("That token amount is already in the menu.");
        return;
      }

      items.push({ amount: amount, label: label });
      items.sort(function (a, b) {
        return a.amount - b.amount;
      });

      saveAndConfirm(items, "Added: " + amount + " tokens — " + label + ". View with !tipmenu.");
      return;
    }

    var removeMatch = lower.match(/^\/ab menu remove ([1-9][0-9]?)$/);

    if (removeMatch) {
      var removeIndex = Number(removeMatch[1]) - 1;
      if (removeIndex < 0 || removeIndex >= items.length) {
        LBC.notice("That menu item number doesn't exist.");
        return;
      }

      var removed = items.splice(removeIndex, 1)[0];
      saveAndConfirm(items, "Removed: " + removed.amount + " tokens — " + cleanLabel(removed.label) + ".");
      return;
    }

    if (lower === "/ab menu clear") {
      saveAndConfirm([], "Tip menu cleared.");
      return;
    }

    if (lower === "/ab menu" || lower === "/ab menu show") {
      showMenu(items);
      return;
    }

    LBC.notice(
      "Tip menu controls: /ab menu add 50 Song request · " +
      "/ab menu remove 1 · /ab menu clear · /ab menu show · /ab menu requests on|off. " +
      "Viewers use !tipmenu."
    );
  };
}());

/*
 * AFTERDARK BROTHERHOOD — Rotating Room Announcements
 * Broadcaster-controlled, low-frequency informational notices.
 * Starts disabled; one notice every 15 minutes while enabled.
 */
(function () {
  "use strict";

  var STATE_KEY = "lbc_m2_announcements";
  var CALLBACK_PREFIX = "lbc_m2_announce_";
  function intervalSeconds() { return Math.max(300, Math.min(86400, Math.floor(Number(LBC.getSetting("announcementIntervalMinutes", 15)) || 15) * 60)); }
  var MESSAGES = [
    "🖤 Welcome to AFTERDARK BROTHERHOOD. No map. No supervision. Questionable decisions. Type !ab for the brotherhood guide.",
    "🎮 The brotherhood game is free to join. Type !game to see whether a round is running.",
    "🏚️ New around here? Type !ab for the room guide, or !scoreboard to see the brotherhood records.",
    "🖤 Curious what's on the informational tip menu? Type !tipmenu. Requests are voluntary and aren't guaranteed.",
    "Make yourself comfortable, say hello, and enjoy the chaos. No purchase or tip is needed to join the games."
  ];

  function readState() {
    try {
      var raw = LBC.runtime.kvGet(STATE_KEY, "")
      var state = raw ? JSON.parse(raw) : {};
      return {
        enabled: state.enabled === true,
        index: Math.max(0, Number(state.index) || 0),
        callbackLabel: String(state.callbackLabel || "")
      };
    } catch (err) {
      return { enabled: false, index: 0, callbackLabel: "" };
    }
  }

  function saveState(state) {
    LBC.runtime.kvSet(STATE_KEY, JSON.stringify(state))
  }

  function scheduleNext(state) {
    var label = CALLBACK_PREFIX + Date.now() + "_" + Math.floor(Math.random() * 1000000);
    state.callbackLabel = label;
    saveState(state);
    LBC.runtime.createCallback(label, intervalSeconds());
  }

  LBC.startAnnouncements = function (restart) {
    var state = readState();
    if (!state.enabled) return;
    if (!restart && state.callbackLabel) return;
    scheduleNext(state);
  };

  LBC.handleAnnouncementCommand = function (rawBody, isOwner) {
    var body = String(rawBody || "").trim().toLowerCase();
    if (!isOwner || body.indexOf("/ab announcements") !== 0) return;

    var state = readState();

    if (body === "/ab announcements on") {
      if (state.enabled) {
        LBC.notice("Rotating announcements are already on. Current cadence: every " + Math.round(intervalSeconds() / 60) + " minutes.");
        return;
      }
      state.enabled = true;
      state.index = 0;
      state.callbackLabel = "";
      saveState(state);
      scheduleNext(state);
      LBC.notice("Rotating announcements enabled. The first short room notice will appear in " + Math.round(intervalSeconds() / 60) + " minutes.");
      return;
    }

    if (body === "/ab announcements off") {
      state.enabled = false;
      state.callbackLabel = "";
      saveState(state);
      LBC.notice("Rotating announcements disabled.");
      return;
    }

    if (body === "/ab announcements status") {
      LBC.notice("Rotating announcements are " + (state.enabled ? "ON" : "OFF") + ". Cadence: one notice every " + Math.round(intervalSeconds() / 60) + " minutes.");
      return;
    }

    LBC.notice("Announcement controls: /ab announcements on · /ab announcements off · /ab announcements status. Default: off.");
  };

  LBC.onAnnouncementsCallback = function (label) {
    var state = readState();
    if (!state.enabled || !label || label !== state.callbackLabel) return;

    var message = MESSAGES[state.index % MESSAGES.length];
    state.index = (state.index + 1) % MESSAGES.length;
    state.callbackLabel = "";
    saveState(state);
    LBC.notice(message);
    scheduleNext(state);
  };
}());

/*
 * AFTERDARK BROTHERHOOD — Custom Broadcaster Announcements
 * One-off broadcaster message; no scheduling or automatic repetition.
 */
(function () {
  "use strict";

  var MAX_MESSAGE_LENGTH = 200;

  function cleanAnnouncement(value) {
    return String(value || "")
      .replace(/[\r\n\t]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  LBC.handleCustomAnnouncementCommand = function (rawBody, isOwner, username) {
    if (!isOwner) return;

    var body = String(rawBody || "").trim();
    var match = body.match(/^\/ab\s+say(?:\s+([\s\S]*))?$/i);
    if (!match) return;

    var message = cleanAnnouncement(match[1] || "");

    if (!message) {
      LBC.notice("Usage: /ab say Your announcement goes here.", {
        toUsername: String(username || "")
      });
      return;
    }

    if (message.length > MAX_MESSAGE_LENGTH) {
      LBC.notice("That announcement is too long. Keep it to " + MAX_MESSAGE_LENGTH + " characters or fewer.", {
        toUsername: String(username || "")
      });
      return;
    }

    LBC.notice("📣 AFTERDARK BROTHERHOOD — " + message);

    LBC.notice("Your announcement was posted.", {
      toUsername: String(username || "")
    });
  };
}());

/*
 * AFTERDARK BROTHERHOOD — Guess the Number Player Guidance
 * Clear private instructions and recovery guidance for malformed commands.
 */
(function () {
  "use strict";

  function sendPrivateGuide(username) {
    LBC.notice(
      "🎯 GUESS THE NUMBER — QUICK GUIDE\n" +
      "The game is free. No tip or purchase is needed.\n" +
      "When a round is live, send one whole number from 1 to 100.\n" +
      "Example: !guess 42\n" +
      "You get one guess per round. Your higher/lower hint is sent privately.\n" +
      "A correct guess wins the round. Type !game to check whether a round is live.",
      { toUsername: String(username || "") }
    );
  }

  LBC.handleGuessNumberGuidance = function (rawBody, username) {
    var body = String(rawBody || "").trim();

    if (/^!(howtoplay|gamehelp)$/i.test(body)) {
      sendPrivateGuide(username);
      return;
    }

    if (!/^!guess(?:\s+.*)?$/i.test(body)) return;

    if (/^!guess\s+[0-9]{1,3}$/i.test(body)) return;

    LBC.notice(
      "Try !guess followed by one whole number from 1 to 100. Example: !guess 42. " +
      "Type !howtoplay for the full game guide.",
      { toUsername: String(username || "") }
    );
  };
}());

/*
 * AFTERDARK BROTHERHOOD — Higher or Lower
 * Free prediction game. One prediction per viewer; no voting or paid entry.
 */
(function () {
  "use strict";

  var STATE_KEY = "lbc_m3_higher_lower";
  var ROUND_SECONDS = 90;
  var CALLBACK_PREFIX = "lbc_m3_hl_timeout_";

  function readState() {
    try {
      var raw = LBC.runtime.kvGet(STATE_KEY, "")
      var state = raw ? JSON.parse(raw) : {};
      return {
        active: state.active === true,
        current: Number(state.current) || 0,
        target: Number(state.target) || 0,
        guesses: state.guesses && typeof state.guesses === "object" ? state.guesses : {},
        endsAt: Number(state.endsAt) || 0,
        callbackLabel: String(state.callbackLabel || "")
      };
    } catch (err) {
      return { active: false, current: 0, target: 0, guesses: {}, endsAt: 0, callbackLabel: "" };
    }
  }

  function saveState(state) {
    LBC.runtime.kvSet(STATE_KEY, JSON.stringify(state))
  }

  function cleanName(value) {
    return String(value || "someone").replace(/[^a-zA-Z0-9_\-]/g, "").slice(0, 25) || "someone";
  }

  function coreGameIsActive() {
    try {
      var raw = LBC.runtime.kvGet("lbc_v1_game", "");
      var game = raw ? JSON.parse(raw) : null;
      if (game && game.active === true) return true;
      var triviaRaw = LBC.runtime.kvGet("lbc_m3_trivia_state", "");
      var trivia = triviaRaw ? JSON.parse(triviaRaw) : null;
      return !!(trivia && trivia.active === true);
    } catch (err) {
      return false;
    }
  }

  function schedule(state, seconds) {
    var label = CALLBACK_PREFIX + Date.now() + "_" + Math.floor(Math.random() * 1000000);
    state.callbackLabel = label;
    saveState(state);
    LBC.runtime.createCallback(label, Math.max(1, seconds));
  }

  function finish(reason, expectedLabel) {
    var state = readState();
    if (!state.active) return;
    if (expectedLabel && expectedLabel !== state.callbackLabel) return;

    state.active = false;
    state.callbackLabel = "";
    saveState(state);

    var correctDirection = state.target > state.current ? "higher" : "lower";
    var winners = [];
    var players = Object.keys(state.guesses);
    players.forEach(function (name) {
      if (state.guesses[name] === correctDirection) winners.push(name);
    });

    if (LBC.rewards) winners.forEach(function (name) { LBC.rewards.award(name, 5, "Higher or Lower win", "win:higher:" + state.endsAt + ":" + name.toLowerCase()); });
    var outcome = "The next number was " + state.target + " — " + correctDirection.toUpperCase() + ". ";
    if (winners.length) {
      LBC.notice(
        "🏆 HIGHER OR LOWER — " + outcome +
        "Correct call" + (winners.length === 1 ? "" : "s") + ": " + winners.join(", ") +
        ". Apparently someone here can read numbers. 🖤"
      );
    } else {
      LBC.notice(
        (reason === "timeout" ? "⏰ Time's up. " : "🛑 Round stopped. ") +
        "HIGHER OR LOWER — " + outcome +
        "No correct calls. " + players.length + " prediction" +
        (players.length === 1 ? "" : "s") + " locked in."
      );
    }
  }

  function startRound() {
    var state = readState();
    if (state.active) {
      LBC.notice("Higher or Lower is already running. One brotherhood disaster at a time.");
      return;
    }
    if (coreGameIsActive()) {
      LBC.notice("Guess the Number is already running. Finish that round before starting another game.");
      return;
    }

    var current = Math.floor(Math.random() * 99) + 1;
    var target = Math.floor(Math.random() * 100) + 1;
    while (target === current) target = Math.floor(Math.random() * 100) + 1;

    state = {
      active: true,
      current: current,
      target: target,
      guesses: {},
      endsAt: Math.floor(Date.now() / 1000) + ROUND_SECONDS,
      callbackLabel: ""
    };
    schedule(state, ROUND_SECONDS);

    LBC.notice(
      "🎲 AFTERDARK BROTHERHOOD — HIGHER OR LOWER\n" +
      "The number is " + current + ". The next number is hidden.\n" +
      "Will it be HIGHER or LOWER? Type !higher or !lower.\n" +
      "One prediction per person. " + ROUND_SECONDS + " seconds. Free to play — no tips or purchases."
    );
  }

  LBC.handleHigherLowerCommand = function (rawBody, isOwner, username) {
    var body = String(rawBody || "").trim().toLowerCase();
    var name = cleanName(username);
    var state = readState();

    // If the broadcaster starts the core game, close this round first.
    // Chat Message invokes the core handler before this additive module.
    if (isOwner && body === "/ab start" && state.active) {
      finish("manual");
      return;
    }

    if (body === "!higherhelp") {
      LBC.notice(
        "🎲 HIGHER OR LOWER: When a round is live, look at the displayed number and predict the next one. " +
        "Type !higher or !lower. One free prediction per round. No tip required.",
        { toUsername: name }
      );
      return;
    }

    if (body === "!higherstatus") {
      LBC.notice(
        state.active
          ? "HIGHER OR LOWER is live. Current number: " + state.current + ". " +
          Object.keys(state.guesses).length + " prediction" +
          (Object.keys(state.guesses).length === 1 ? "" : "s") + " locked. Use !higher or !lower."
          : "Higher or Lower is not running. Type !higherhelp for the rules.",
        { toUsername: name }
      );
      return;
    }

    if (isOwner && body === "/ab higher start") {
      startRound();
      return;
    }

    if (isOwner && body === "/ab higher stop") {
      finish("manual");
      return;
    }

    if (isOwner && body === "/ab higher status") {
      LBC.notice("Higher or Lower is " + (state.active ? "ON" : "OFF") + ".");
      return;
    }

    if (body !== "!higher" && body !== "!lower") return;

    if (!state.active) {
      LBC.notice("No Higher or Lower round is running. Type !higherhelp for the rules.", { toUsername: name });
      return;
    }

    var key = name.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(state.guesses, key)) {
      LBC.notice("Your prediction is already locked for this round. One shot, troublemaker.", { toUsername: name });
      return;
    }

    state.guesses[key] = body === "!higher" ? "higher" : "lower";
    saveState(state);
    if (LBC.rewards) LBC.rewards.award(name, 1, "Higher or Lower participation", "play:higher:" + state.endsAt + ":" + key);
    LBC.notice("Your " + (body === "!higher" ? "HIGHER" : "LOWER") + " prediction is locked in. 🖤", { toUsername: name });
  };

  LBC.onHigherLowerCallback = function (label) {
    finish("timeout", String(label || ""));
  };

  LBC.resumeHigherLower = function () {
    var state = readState();
    if (!state.active) return;

    var remaining = state.endsAt - Math.floor(Date.now() / 1000);
    if (remaining <= 0) {
      finish("timeout");
      return;
    }

    // Rotate the callback label so any pre-restart callback becomes stale.
    schedule(state, remaining);
  };
}());

/*
 * AFTERDARK BROTHERHOOD — Couple Trivia
 * Broadcaster-managed questions; free, first-correct-answer wins.
 */
(function () {
  "use strict";

  var QUESTIONS_KEY = "lbc_m3_trivia_questions";
  var STATE_KEY = "lbc_m3_trivia_state";
  var LAST_KEY = "lbc_m3_trivia_last_question";
  var ROUND_SECONDS = 120;
  var CALLBACK_PREFIX = "lbc_m3_trivia_timeout_";
  var MAX_QUESTIONS = 50;
  var MAX_QUESTION_LENGTH = 140;
  var MAX_ANSWER_LENGTH = 80;

  function cleanText(value) {
    return String(value || "")
      .replace(/[\r\n\t]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function normalizeAnswer(value) {
    return String(value || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function readQuestions() {
    try {
      var raw = LBC.runtime.kvGet(QUESTIONS_KEY, "");
      var list = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(list)) return [];
      return list.filter(function (item) {
        return item && cleanText(item.question) && cleanText(item.answer) &&
          cleanText(item.question).length <= MAX_QUESTION_LENGTH &&
          cleanText(item.answer).length <= MAX_ANSWER_LENGTH;
      }).slice(0, MAX_QUESTIONS);
    } catch (err) {
      return [];
    }
  }

  function saveQuestions(list) {
    LBC.runtime.kvSet(QUESTIONS_KEY, JSON.stringify(list));
  }

  function readState() {
    try {
      var raw = LBC.runtime.kvGet(STATE_KEY, "")
      var state = raw ? JSON.parse(raw) : {};
      return {
        active: state.active === true,
        question: String(state.question || ""),
        answer: String(state.answer || ""),
        guesses: state.guesses && typeof state.guesses === "object" ? state.guesses : {},
        endsAt: Number(state.endsAt) || 0,
        callbackLabel: String(state.callbackLabel || "")
      };
    } catch (err) {
      return { active: false, question: "", answer: "", guesses: {}, endsAt: 0, callbackLabel: "" };
    }
  }

  function saveState(state) {
    LBC.runtime.kvSet(STATE_KEY, JSON.stringify(state))
  }

  function cleanName(value) {
    return String(value || "someone").replace(/[^a-zA-Z0-9_\-]/g, "").slice(0, 25) || "someone";
  }

  function otherGameIsActive() {
    try {
      var coreRaw = LBC.runtime.kvGet("lbc_v1_game", "");
      var core = coreRaw ? JSON.parse(coreRaw) : null;
      if (core && core.active === true) return true;

      var higherRaw = LBC.runtime.kvGet("lbc_m3_higher_lower", "");
      var higher = higherRaw ? JSON.parse(higherRaw) : null;
      return !!(higher && higher.active === true);
    } catch (err) {
      return false;
    }
  }

  function schedule(state, seconds) {
    var label = CALLBACK_PREFIX + Date.now() + "_" + Math.floor(Math.random() * 1000000);
    state.callbackLabel = label;
    saveState(state);
    LBC.runtime.createCallback(label, Math.max(1, seconds));
  }

  function finish(reason, expectedLabel, winner) {
    var state = readState();
    if (!state.active) return;
    if (expectedLabel && expectedLabel !== state.callbackLabel) return;

    state.active = false;
    state.callbackLabel = "";
    saveState(state);

    if (winner) {
      if (LBC.rewards) LBC.rewards.award(winner, 5, "Couple Trivia win", "win:trivia:" + state.endsAt + ":" + String(winner).toLowerCase());
      LBC.notice(
        "🏆 COUPLE TRIVIA — " + cleanName(winner) + " got it first!\n" +
        "Answer: " + state.answer + ". Apparently somebody was paying attention. 🖤"
      );
      return;
    }

    LBC.notice(
      (reason === "timeout" ? "⏰ Time's up. " : "🛑 Trivia round stopped. ") +
      "COUPLE TRIVIA — The answer was: " + state.answer + ". " +
      Object.keys(state.guesses).length + " answer" +
      (Object.keys(state.guesses).length === 1 ? "" : "s") + " submitted."
    );
  }

  function startRound() {
    var state = readState();
    if (state.active) {
      LBC.notice("Couple Trivia is already running. One brotherhood disaster at a time.");
      return;
    }
    if (otherGameIsActive()) {
      LBC.notice("Another brotherhood game is already running. Finish it before starting Couple Trivia.");
      return;
    }

    var questions = readQuestions();
    if (!questions.length) {
      LBC.notice("The trivia deck is empty. Add a question first: /ab trivia add Question :: Answer");
      return;
    }

    var last = Number(LBC.runtime.kvGet(LAST_KEY, "-1"));
    var index = Math.floor(Math.random() * questions.length);
    if (questions.length > 1 && index === last) index = (index + 1) % questions.length;
    LBC.runtime.kvSet(LAST_KEY, String(index));

    var selected = questions[index];
    state = {
      active: true,
      question: selected.question,
      answer: selected.answer,
      guesses: {},
      endsAt: Math.floor(Date.now() / 1000) + ROUND_SECONDS,
      callbackLabel: ""
    };
    schedule(state, ROUND_SECONDS);

    LBC.notice(
      "🧠 AFTERDARK BROTHERHOOD — COUPLE TRIVIA\n" +
      selected.question + "\n" +
      "Type !answer followed by your answer. One attempt each. " +
      ROUND_SECONDS + " seconds. Free to play — no tips or purchases."
    );
  }

  LBC.handleCoupleTriviaCommand = function (rawBody, isOwner, username) {
    var body = String(rawBody || "").trim();
    var lower = body.toLowerCase();
    var name = cleanName(username);
    var state = readState();

    // Other game-start handlers run before this appended module.
    if (isOwner && (lower === "/ab start" || lower === "/ab higher start") && state.active) {
      finish("manual");
      return;
    }

    if (lower === "!triviahelp") {
      LBC.notice(
        "🧠 COUPLE TRIVIA: When a round is live, read the question and send !answer followed by your answer. " +
        "One attempt per person. First correct answer wins. Free to play; no tip required.",
        { toUsername: name }
      );
      return;
    }

    if (lower === "!triviastatus") {
      LBC.notice(
        state.active
          ? "Couple Trivia is live. " + Object.keys(state.guesses).length +
          " answer" + (Object.keys(state.guesses).length === 1 ? "" : "s") +
          " submitted. Send !answer <your answer>."
          : "Couple Trivia is not running. Type !triviahelp for the rules.",
        { toUsername: name }
      );
      return;
    }

    if (isOwner && lower === "/ab trivia start") {
      startRound();
      return;
    }

    if (isOwner && lower === "/ab trivia stop") {
      finish("manual");
      return;
    }

    if (isOwner && lower === "/ab trivia status") {
      LBC.notice("Couple Trivia is " + (state.active ? "ON" : "OFF") + ". " +
        readQuestions().length + " question(s) saved.");
      return;
    }

    if (isOwner && lower === "/ab trivia list") {
      var listed = readQuestions();
      if (!listed.length) {
        LBC.notice("No trivia questions saved yet.");
      } else {
        LBC.notice("COUPLE TRIVIA QUESTIONS (answers hidden):\n" +
          listed.map(function (item, index) {
            return (index + 1) + ". " + item.question;
          }).join("\n"), { toUsername: name });
      }
      return;
    }

    if (isOwner && lower === "/ab trivia clear") {
      if (state.active) {
        LBC.notice("Stop the active trivia round before clearing the question deck.");
        return;
      }
      saveQuestions([]);
      LBC.notice("Couple Trivia question deck cleared.");
      return;
    }

    if (isOwner && lower.indexOf("/ab trivia add") === 0) {
      var addMatch = body.match(/^\/ab trivia add\s+([\s\S]+?)\s+::\s+([\s\S]+)$/i);
      if (!addMatch) {
        LBC.notice("Use: /ab trivia add Your question? :: Correct answer");
        return;
      }
      var question = cleanText(addMatch[1]);
      var answer = cleanText(addMatch[2]);
      if (!question || !answer || question.length > MAX_QUESTION_LENGTH || answer.length > MAX_ANSWER_LENGTH) {
        LBC.notice("Question limit: " + MAX_QUESTION_LENGTH + " characters. Answer limit: " +
          MAX_ANSWER_LENGTH + " characters. Both are required.");
        return;
      }
      var deck = readQuestions();
      if (deck.length >= MAX_QUESTIONS) {
        LBC.notice("The trivia deck is full (" + MAX_QUESTIONS + " questions). Remove one before adding another.");
        return;
      }
      deck.push({ question: question, answer: answer });
      saveQuestions(deck);
      LBC.notice("Trivia question added (" + deck.length + "/" + MAX_QUESTIONS + "). Use /ab trivia list to review the deck.");
      return;
    }

    if (isOwner && lower.indexOf("/ab trivia remove") === 0) {
      var removeMatch = lower.match(/^\/ab trivia remove ([1-9][0-9]?)$/);
      if (!removeMatch) {
        LBC.notice("Use: /ab trivia remove <number>. Check positions with /ab trivia list.");
        return;
      }
      if (state.active) {
        LBC.notice("Stop the active trivia round before editing the question deck.");
        return;
      }
      var removeIndex = Number(removeMatch[1]) - 1;
      var currentDeck = readQuestions();
      if (removeIndex < 0 || removeIndex >= currentDeck.length) {
        LBC.notice("That question number does not exist.");
        return;
      }
      currentDeck.splice(removeIndex, 1);
      saveQuestions(currentDeck);
      LBC.notice("Trivia question removed. " + currentDeck.length + " question(s) remain.");
      return;
    }

    if (isOwner && lower.indexOf("/ab trivia") === 0) {
      LBC.notice(
        "TRIVIA CONTROLS: /ab trivia add Question :: Answer · " +
        "/ab trivia remove 1 · /ab trivia list · /ab trivia clear · " +
        "/ab trivia start · /ab trivia stop · /ab trivia status"
      );
      return;
    }

    var answerMatch = body.match(/^!answer\s+([\s\S]+)$/i);
    if (!answerMatch) return;

    if (!state.active) {
      LBC.notice("No Couple Trivia round is running. Type !triviahelp for the rules.", { toUsername: name });
      return;
    }

    var key = name.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(state.guesses, key)) {
      LBC.notice("Your answer is already locked in for this round. One attempt each.", { toUsername: name });
      return;
    }

    var submitted = cleanText(answerMatch[1]);
    if (!submitted || submitted.length > MAX_ANSWER_LENGTH) {
      LBC.notice("Keep your answer to " + MAX_ANSWER_LENGTH + " characters or fewer.", { toUsername: name });
      return;
    }
    state.guesses[key] = submitted;
    saveState(state);

    if (normalizeAnswer(submitted) === normalizeAnswer(state.answer)) {
      finish("winner", "", name);
    } else {
      LBC.notice("Your answer is locked in. We'll reveal the answer when the round ends. 🖤", { toUsername: name });
    }
  };

  LBC.onCoupleTriviaCallback = function (label) {
    finish("timeout", String(label || ""));
  };

  LBC.resumeCoupleTrivia = function () {
    var state = readState();
    if (!state.active) return;

    var remaining = state.endsAt - Math.floor(Date.now() / 1000);
    if (remaining <= 0) {
      finish("timeout");
      return;
    }
    schedule(state, remaining);
  };
}());

/*
 * AFTERDARK BROTHERHOOD — UNIFIED GAME LIBRARY
 * Version 1.0
 *
 * Central event routing for all LBC games.
 * Existing handlers remain compatible.
 * New games register through LBC.gameLibrary.register().
 */

(function () {
  "use strict";

  if (LBC.gameLibrary) return;

  var modules = {};
  var activeDispatch = "";
  var activeGameKey = "lbc_game_library_active";
  var nativeGameStates = [
    { id: "guess-number", name: "Guess the Number", command: "/ab start", key: "lbc_v1_game", howToPlay: "!guess <1–100>" },
    { id: "higher-or-lower", name: "Higher or Lower", command: "/ab higher start", key: "lbc_m3_higher_lower", howToPlay: "!higher or !lower" },
    { id: "couple-trivia", name: "Couple Trivia", command: "/ab trivia start", key: "lbc_m3_trivia_state", howToPlay: "!answer <answer>" },
    { id: "one-word-story", name: "One Word Story", command: "/ab story start", key: "lbc_ab_one_word_story_v1", howToPlay: "!addword <one word>" },
    { id: "afterdark-dare-deck", name: "Afterdark Dare Deck", command: "/ab dare start", key: "lbc_ab_afterdark_dare_deck_v1", howToPlay: "!dareanswer <response>" },
    { id: "caption-clash", name: "Caption Clash", command: "/ab caption start", key: "lbc_ab_caption_clash_v1", howToPlay: "!caption <caption>" }
  ];
  var viewerGameSettings = {
    "one-word-story": "gameOneWordStoryEnabled",
    "afterdark-dare-deck": "gameAfterdarkDareDeckEnabled",
    "caption-clash": "gameCaptionClashEnabled"
  };

  function safeCall(fn, args, label) {
    if (typeof fn !== "function") return;

    try {
      return fn.apply(null, args || []);
    } catch (err) {
      LBC.notice(
        "The brotherhood had a small technical issue while processing " +
        label + ". The rest of the room is still running."
      );
    }
  }

  function runModules(eventName, args) {
    Object.keys(modules).forEach(function (name) {
      var module = modules[name];

      if (module && typeof module[eventName] === "function") {
        safeCall(module[eventName], args, name);
      }
    });
  }

  function readClaim() {
    var raw = LBC.runtime.kvGet(activeGameKey, "");
    return raw ? JSON.parse(raw) : null;
  }

  function readActiveGame() {
    try {
      var couple = LBC.coupleGames && LBC.coupleGames.active();
      if (couple) return couple;
    } catch (err) { /* Other game state remains available. */ }
    var pack = LBC.afterHours && LBC.afterHours.status();
    if (pack) return pack;
    for (var i = 0; i < nativeGameStates.length; i++) {
      var definition = nativeGameStates[i];
      try {
        var raw = LBC.runtime.kvGet(definition.key, "");
        var state = raw && JSON.parse(raw);
        if (state && state.active) {
          return {
            id: definition.id, name: definition.name, active: true,
            endsAt: state.endsAt, howToPlay: definition.howToPlay,
            prompt: state.question || state.prompt || (definition.id === "higher-or-lower" ? "Current number: " + state.current : "")
          };
        }
      } catch (err) {
        // Continue checking other games if one old snapshot is malformed.
      }
    }
    try {
      var claim = readClaim();
      if (!claim) return null;
      var known = nativeGameStates.some(function (game) { return game.id === claim.id; });
      return known || (LBC.afterHours && LBC.afterHours.hasGame(claim.id)) ? null : claim;
    } catch (err) {
      return null;
    }
  }

  function saveActiveGame(game) {
    try {
      return LBC.runtime.kvSet(activeGameKey, game ? JSON.stringify(game) : "") !== false;
    } catch (err) {
      LBC.notice("The game controller couldn't save its current state.");
      return false;
    }
  }

  function claimGame(gameId, displayName) {
    if (LBC.afterHours && LBC.afterHours.hasGame(gameId)) return false;
    var current = readActiveGame();

    if (current && current.active && current.id !== gameId) {
      LBC.notice(
        current.name + " is already running. " +
        "Finish that round before starting another game."
      );
      return false;
    }

    return saveActiveGame({
      id: String(gameId),
      name: String(displayName || gameId),
      active: true,
      startedAt: Math.floor(Date.now() / 1000)
    });
  }

  function releaseGame(gameId) {
    var current;
    try { current = readClaim(); } catch (err) { return false; }

    if (!current || !current.active) return false;
    if (gameId && current.id !== String(gameId)) return false;
    if (LBC.afterHours && LBC.afterHours.hasGame(current.id)) return false;

    return saveActiveGame(null);
  }

  function dispatchChat(body, username, isOwner) {
    activeDispatch = "chat";

    // The unified menu is the primary owner interface. It may consume a menu
    // selection or translate it into one existing subsystem command.
    if (isOwner && LBC.controlMenu && typeof LBC.controlMenu.route === "function") {
      var menuResult = LBC.controlMenu.route(body, username);
      if (menuResult && menuResult.handled) {
        if (!menuResult.command) { activeDispatch = ""; return; }
        body = menuResult.command;
      }
    }

    // The Control Center accepts one consistent /ab admin <section> ... syntax
    // and routes the action into the existing subsystem handler exactly once.
    var routedBody = body;
    var adminRoute = String(body || "").trim().match(/^\/ab admin (goal|goals|rewards|menu|announcements|giveaway|queue)\s+(.+)$/i);
    if (isOwner && adminRoute) {
      var section = adminRoute[1].toLowerCase();
      var command = section === "goals" ? "goal" : section;
      routedBody = "/ab " + command + " " + adminRoute[2];
    }

    var args = [routedBody, username, isOwner];
    if (LBC.coupleGames && safeCall(LBC.coupleGames.handle, args, "Couple Games")) {
      activeDispatch = "";
      return;
    }
    var archivedStart = /^\/ab(?: (?:codebreaker|scramble|wyr|position|charades|story|dare|caption|higher|trivia))? start$/i;
    if (isOwner && LBC.getSetting("legacyArcadeEnabled", false) !== true && archivedStart.test(String(routedBody).trim())) {
      LBC.operatorNotice("The arcade is archived. Open /ab 1 for the four couple games.");
      activeDispatch = "";
      return;
    }
    if (LBC.afterHours && safeCall(LBC.afterHours.handleRoomGameCommand, args, "After Hours")) {
      activeDispatch = "";
      return;
    }

    var command = String(routedBody || "").trim().toLowerCase();
    if (isOwner) {
      var next = nativeGameStates.find(function (game) { return game.command === command; });
      if (next) {
        var active = readActiveGame();
        if (active && active.id !== next.id) {
          LBC.notice(active.name + " is already running. End it before starting another game.", { toUsername: username });
          activeDispatch = "";
          return;
        }
        var enabledSetting = viewerGameSettings[next.id];
        if (enabledSetting && LBC.getSetting(enabledSetting, true) === false) {
          LBC.notice(next.name + " is disabled in the game settings.", { toUsername: username });
          activeDispatch = "";
          return;
        }
      }
    }
    if (command === "!game") {
      var running = readActiveGame();
      if (running && running.id !== "guess-number" && running.howToPlay) {
        var remaining = Math.max(0, running.endsAt - Math.floor(Date.now() / 1000));
        LBC.notice(running.name + " · " + remaining + "s left · " + running.howToPlay +
          (running.prompt ? "\n" + running.prompt : ""), { toUsername: username });
        activeDispatch = "";
        return;
      }
    }

    // Original Guess the Number engine sees the user's literal command.
    safeCall(originals.coreChat, [body, username, isOwner], "Guess the Number");

    // Existing room systems receive the routed command, without new dispatchers.
    safeCall(originals.roomGoal, [routedBody, isOwner], "Room Goal");
    safeCall(originals.rewards, [routedBody, username, isOwner], "Rewards");
    safeCall(originals.tipMenu, [routedBody, isOwner, username], "Tip Menu");
    if (command === "!supportstats") safeCall(LBC.tipSupport.show, [username], "Room Support");
    safeCall(originals.announcements, [routedBody, isOwner], "Announcements");
    safeCall(originals.customAnnouncement, [routedBody, isOwner, username], "Custom Announcements");
    safeCall(originals.guidance, [routedBody, username], "Player Guidance");

    // Existing games.
    safeCall(originals.higherLower, [routedBody, isOwner, username], "Higher or Lower");
    safeCall(originals.trivia, [routedBody, isOwner, username], "Couple Trivia");

    // Registered modules (including viewer queue) receive the same routed action.
    runModules("onChatMessage", args);
    activeDispatch = "";
  }

  function dispatchCallback(label) {
    activeDispatch = "callback";

    safeCall(originals.coreCallback, [label], "Guess the Number");
    safeCall(originals.announcementCallback, [label], "Announcements");
    safeCall(originals.higherCallback, [label], "Higher or Lower");
    safeCall(originals.triviaCallback, [label], "Couple Trivia");
    safeCall(LBC.processRoomGoalCallback, [label], "Advanced Goal Timer");

    safeCall(LBC.onRewardsCallback, [label], "Rewards Recovery");
    if (LBC.coupleGames) safeCall(LBC.coupleGames.callback, [label], "Couple Games");
    if (LBC.afterHours) safeCall(LBC.afterHours.onCallback, [label], "After Hours");
    runModules("onCallback", [label]);
    activeDispatch = "";
  }

  function dispatchAppStart() {
    activeDispatch = "appstart";

    safeCall(originals.startAnnouncements, [true], "Announcements Recovery");
    safeCall(originals.resumeHigherLower, [], "Higher or Lower Recovery");
    safeCall(originals.resumeTrivia, [], "Couple Trivia Recovery");

    safeCall(LBC.resumeRoomGoalTimer, [], "Advanced Goal Timer Recovery");
    safeCall(LBC.recoverRewards, [], "Rewards Recovery");
    if (LBC.coupleGames) safeCall(LBC.coupleGames.resume, [], "Couple Game Recovery");
    safeCall(LBC.recoverGuessGame, [], "Guess the Number Recovery");
    if (LBC.afterHours) safeCall(LBC.afterHours.onAppStart, [], "After Hours Recovery");
    runModules("onAppStart", []);
    activeDispatch = "";
  }

  /*
   * Preserve the original functions before installing the controller.
   */
  var originals = {
    coreChat: LBC.onChatMessage,
    coreCallback: LBC.onCallback,

    roomGoal: LBC.handleRoomGoalCommand,
    rewards: LBC.handleRewardsCommand,
    tipMenu: LBC.handleTipMenuCommand,
    announcements: LBC.handleAnnouncementCommand,
    customAnnouncement: LBC.handleCustomAnnouncementCommand,
    guidance: LBC.handleGuessNumberGuidance,

    higherLower: LBC.handleHigherLowerCommand,
    trivia: LBC.handleCoupleTriviaCommand,

    announcementCallback: LBC.onAnnouncementsCallback,
    higherCallback: LBC.onHigherLowerCallback,
    triviaCallback: LBC.onCoupleTriviaCallback,

    startAnnouncements: LBC.startAnnouncements,
    resumeHigherLower: LBC.resumeHigherLower,
    resumeTrivia: LBC.resumeCoupleTrivia
  };

  /*
   * The first existing Chat Message call becomes the central dispatcher.
   */
  LBC.onChatMessage = function (body, username, isOwner) {
    dispatchChat(body, username, isOwner);
  };

  /*
   * Existing individual handler calls become compatibility no-ops.
   * The controller has already invoked their original functions.
   */
  [
    "handleRoomGoalCommand",
    "handleRewardsCommand",
    "handleTipMenuCommand",
    "handleAnnouncementCommand",
    "handleCustomAnnouncementCommand",
    "handleGuessNumberGuidance",
    "handleHigherLowerCommand",
    "handleCoupleTriviaCommand"
  ].forEach(function (method) {
    if (typeof LBC[method] !== "function") return;

    LBC[method] = function () {
      if (activeDispatch === "chat") return;
      return originals[method] &&
        originals[method].apply(null, arguments);
    };
  });

  /*
   * Callback routing.
   */
  LBC.onCallback = function (label) {
    dispatchCallback(label);
  };

  [
    "onAnnouncementsCallback",
    "onHigherLowerCallback",
    "onCoupleTriviaCallback"
  ].forEach(function (method) {
    if (typeof LBC[method] !== "function") return;

    LBC[method] = function () {
      if (activeDispatch === "callback") return;
      return originals[method] &&
        originals[method].apply(null, arguments);
    };
  });

  /*
   * App Start routing.
   * The existing first recovery call triggers all recovery systems.
   */
  [
    "startAnnouncements",
    "resumeHigherLower",
    "resumeCoupleTrivia"
  ].forEach(function (method) {
    if (typeof LBC[method] !== "function") return;

    LBC[method] = function () {
      if (activeDispatch === "appstart") return;
      return originals[method] &&
        originals[method].apply(null, arguments);
    };
  });

  LBC.startAnnouncements = function () {
    dispatchAppStart();
  };

  /*
   * Public Game Library API.
   */
  LBC.gameLibrary = {

    version: "1.0",

    register: function (name, gameModule) {
      var id = String(name || "").toLowerCase().replace(/[^a-z0-9_-]/g, "");

      if (!id || !gameModule || typeof gameModule !== "object") {
        return false;
      }

      modules[id] = gameModule;
      return true;
    },

    unregister: function (name) {
      var id = String(name || "").toLowerCase();
      if (!modules[id]) return false;

      delete modules[id];
      return true;
    },

    list: function () {
      return Object.keys(modules);
    },

    claim: claimGame,

    release: releaseGame,

    active: readActiveGame,

    isBusy: function () {
      var game = readActiveGame();
      return !!(game && game.active);
    },

    notice: function (message, options) {
      LBC.notice(message, options);
    },

    reloadPanel: function () {
      LBC.runtime.reloadPanel();
    }
  };

}());

/*
 * AFTERDARK BROTHERHOOD — AFTER HOURS GAME PACK
 * Version 1.0
 *
 * Games:
 * 1. Codebreaker
 * 2. Word Scramble
 * 3. Dirty Would You Rather
 * 4. Position Impossible
 * 5. Dirty Charades
 *
 * All games use the central LBC Game Library.
 * One active game at a time.
 */

(function () {
  "use strict";

  if (LBC.__afterHoursPackInstalled) return;
  if (!LBC.gameLibrary) {
    LBC.notice("Game Library not found. After Hours Pack was not loaded.");
    return;
  }

  LBC.__afterHoursPackInstalled = true;

  var STATE_KEY = "lbc_afterhours_game_state";
  var ROUND_SECONDS = 75;
  var WYR_SECONDS = 45;
  var CALLBACK_PREFIX = "lbc_afterhours_timeout_";
  var RECOVERY_LABEL = "lbc_afterhours_recovery";
  var REWARD_RETRY_SECONDS = 15;

  var state = null;

  function cleanName(value) {
    return String(value || "someone")
      .replace(/[^a-zA-Z0-9_-]/g, "")
      .slice(0, 25) || "someone";
  }

  function normalize(value) {
    return String(value || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function readState() {
    var raw = LBC.runtime.kvRead(STATE_KEY, "");
    var round = raw ? JSON.parse(raw) : null;

    if (!round || !Object.prototype.hasOwnProperty.call(games, round.id)) return null;
    if (round.pendingWinner) return round;
    return round.active === true && Number.isFinite(round.endsAt) ? round : null;
  }

  function loadStateForChat(username) {
    try {
      state = readState();
    } catch (err) {
      LBC.notice("The game state is temporarily unavailable. Please try again.", { toUsername: cleanName(username) });
      return false;
    }
    if (state && state.pendingWinner && !settleWinner()) {
      LBC.notice("The previous round is finalizing its reward. Please try again shortly.", { toUsername: cleanName(username) });
      return false;
    }
    return true;
  }

  function saveState() {
    return LBC.runtime.kvSet(STATE_KEY, JSON.stringify(state)) !== false;
  }

  function tellWriteFailure(username) {
    LBC.notice("Could not save the round. Please try again.", { toUsername: cleanName(username) });
  }

  function awardParticipation(username) {
    if (!LBC.rewards) return;
    var roundId = state.roundId || state.startedAt;
    LBC.rewards.award(username, 1, state.id + " participation",
      "play:afterhours:" + roundId + ":" + state.id + ":" + cleanName(username).toLowerCase());
  }

  function randomItem(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function shuffleWord(word) {
    var letters = String(word).split("");
    var result = String(word);

    for (var attempt = 0; attempt < 10 && result === word; attempt++) {
      for (var i = letters.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var temp = letters[i];
        letters[i] = letters[j];
        letters[j] = temp;
      }
      result = letters.join("");
    }

    return result;
  }

  function legacyGameIsActive() {
    var keys = [
      "lbc_v1_game",
      "lbc_m3_higher_lower",
      "lbc_m3_trivia_state"
    ];

    for (var i = 0; i < keys.length; i++) {
      try {
        var raw = LBC.runtime.kvGet(keys[i], "");
        if (!raw) continue;

        var parsed = JSON.parse(raw);
        if (parsed && parsed.active === true) return true;
      } catch (err) {
        // Ignore malformed legacy state and continue checking.
      }
    }

    return false;
  }

  function finish(reason, winner) {
    if (!state || !state.active) return false;
    if (!winner) return finalize(reason);

    // Persist the outcome before changing a viewer's balance. A rejected
    // credit leaves the winner fixed and can be retried across restarts.
    var result = {
      id: state.id,
      name: state.name,
      answer: state.answer,
      active: false,
      pendingWinner: cleanName(winner),
      roundId: state.roundId || state.startedAt,
      callbackLabel: state.callbackLabel || RECOVERY_LABEL
    };
    if (LBC.runtime.kvSet(STATE_KEY, JSON.stringify(result)) !== true) return false;
    state = result;
    if (!settleWinner()) {
      LBC.notice("Your winning answer is recorded. Your points are pending.", { toUsername: result.pendingWinner });
      LBC.runtime.reloadPanel();
    }
    return true;
  }

  function settleWinner() {
    var result = state;
    if (LBC.rewards.awardAfterHoursWin(result.pendingWinner, result.roundId, result.id, result.name) &&
        finalize("winner", result.pendingWinner)) return true;

    LBC.runtime.cancelCallback(result.callbackLabel);
    LBC.runtime.createCallback(result.callbackLabel, REWARD_RETRY_SECONDS);
    return false;
  }

  function finalize(reason, winner) {
    if (LBC.runtime.kvSet(STATE_KEY, "") !== true) return false;
    var finished = state;
    state = null;
    if (finished.callbackLabel) LBC.runtime.cancelCallback(finished.callbackLabel);
    if (finished.id === "codebreaker") {
      LBC.runtime.emitOverlay("afterhours.codebreaker", {
        phase: "result",
        message: winner ? cleanName(winner) + " cracked the code." : (reason === "timeout" ? "Time is up." : "Round ended."),
        answer: finished.answer
      });
    }


    if (finished.id === "would-you-rather") {
      var a = Object.keys(finished.votes || {}).filter(function (name) {
        return finished.votes[name] === "a";
      }).length;

      var b = Object.keys(finished.votes || {}).filter(function (name) {
        return finished.votes[name] === "b";
      }).length;

      var total = a + b;

      LBC.notice(
        "🖤 WOULD YOU RATHER — RESULTS\n" +
        "A: " + a + " vote" + (a === 1 ? "" : "s") + "\n" +
        "B: " + b + " vote" + (b === 1 ? "" : "s") + "\n" +
        "Total votes: " + total + "\n" +
        (a === b ? "A perfect tie. Nobody can make a decision." :
          (a > b ? "Option A takes it." : "Option B takes it."))
      );
    } else if (winner) {
      LBC.notice(
        "🏆 " + finished.name.toUpperCase() + "\n" +
        cleanName(winner) + " got it first. Nicely done. 🖤\n" +
        (finished.answer ? "Answer: " + finished.answer : "")
      );
    } else {
      var message = reason === "timeout"
        ? "⏰ Time's up."
        : "🛑 Round ended.";

      LBC.notice(
        message + " " + finished.name.toUpperCase() + "\n" +
        (finished.answer ? "The answer was: " + finished.answer : "The round is over.")
      );
    }

    LBC.runtime.reloadPanel();
    return true;
  }

  function makeCallbackLabel() {
    return CALLBACK_PREFIX + Date.now() + "_" + Math.floor(Math.random() * 1000000);
  }

  function remainingSeconds() {
    return state.endsAt - Math.floor(Date.now() / 1000);
  }

  function schedule(seconds, label) {
    if (LBC.runtime.createCallback(label, seconds) === false) return false;
    state.callbackLabel = label;
    if (saveState()) return true;
    LBC.runtime.cancelCallback(label);
    return false;
  }

  function startGame(id, name, data, seconds) {
    if (state) {
      LBC.notice(
        state.name + " is already running. Finish that round first."
      );
      return false;
    }

    if (legacyGameIsActive() || LBC.gameLibrary.isBusy()) {
      LBC.notice(
        "Another brotherhood game is already running. Finish it before starting " +
        name + "."
      );
      return false;
    }

    var duration = seconds || ROUND_SECONDS;
    var roundId = makeCallbackLabel();
    state = {
      id: id,
      name: name,
      active: true,
      callbackLabel: "",
      endsAt: Math.floor(Date.now() / 1000) + duration,
      startedAt: Math.floor(Date.now() / 1000),
      roundId: roundId
    };

    Object.keys(data || {}).forEach(function (key) {
      state[key] = data[key];
    });

    if (schedule(duration, roundId)) return true;
    state = null;
    LBC.notice("Could not start the round. Please try again.");
    return false;
  }

  function startNotice(text) {
    LBC.notice(text);
    LBC.runtime.reloadPanel();
  }

  function stopGame(id, username, inactiveMessage) {
    if (!state || state.id !== id) LBC.notice(inactiveMessage, { toUsername: cleanName(username) });
    else if (!finish("manual")) tellWriteFailure(username);
  }

  /*
   * GAME 1 — CODEBREAKER
   */

  var codebreakerPrompts = [
    "Four digits. Crack the combination.",
    "The lock is set. Find the four-digit code.",
    "Four unique digits stand between you and victory."
  ];

  function createCode() {
    var digits = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];
    var result = "";

    while (result.length < 4) {
      var index = Math.floor(Math.random() * digits.length);
      result += digits.splice(index, 1)[0];
    }

    return result;
  }

  function codeFeedback(secret, guess) {
    var exact = 0;
    var misplaced = 0;

    for (var i = 0; i < 4; i++) {
      if (guess.charAt(i) === secret.charAt(i)) {
        exact++;
      } else if (secret.indexOf(guess.charAt(i)) !== -1) {
        misplaced++;
      }
    }

    return exact + " correct position · " +
      misplaced + " correct digit, wrong position";
  }

  function showCodebreakerOverlay(round) {
    if (!round || round.id !== "codebreaker") return;
    LBC.runtime.emitOverlay("afterhours.codebreaker", { phase: "live", endsAt: round.endsAt });
  }

  function handleCodebreaker(body, username, isOwner) {
    var lower = body.toLowerCase();

    if (isOwner && lower === "/ab codebreaker overlay") {
      if (state && state.id === "codebreaker") showCodebreakerOverlay(state);
      else LBC.notice("Start Codebreaker before refreshing its broadcast card.", { toUsername: cleanName(username) });
      return true;
    }

    if (isOwner && lower === "/ab codebreaker start") {
      var secret = createCode();

      if (startGame("codebreaker", "Codebreaker", {
        secret: secret,
        attempts: {},
        answer: secret
      }, 90)) {
        showCodebreakerOverlay(state);
        startNotice(
          "🔐 AFTERDARK BROTHERHOOD — CODEBREAKER\n" +
          randomItem(codebreakerPrompts) + "\n" +
          "Send !code followed by four unique digits.\n" +
          "Example: !code 4821\n" +
          "Each player gets up to six attempts. 90 seconds."
        );
      }
      return true;
    }

    if (isOwner && lower === "/ab codebreaker stop") {
      stopGame("codebreaker", username, "Codebreaker isn't running.");
      return true;
    }

    if (lower === "!codehelp") {
      LBC.notice(
        "🔐 CODEBREAKER: Send !code followed by four unique digits. " +
        "You'll receive private feedback. Up to six attempts per player.",
        { toUsername: cleanName(username) }
      );
      return true;
    }

    var match = body.match(/^!code\s+([0-9]{4})$/i);
    if (!match) return false;

    if (!state || state.id !== "codebreaker" || !state.active) {
      LBC.notice("No Codebreaker round is running.", {
        toUsername: cleanName(username)
      });
      return true;
    }

    var guess = match[1];
    if (new Set(guess.split("")).size !== 4) {
      LBC.notice("Use four different digits. No repeats.", {
        toUsername: cleanName(username)
      });
      return true;
    }

    var player = cleanName(username).toLowerCase();
    var attempts = Number(state.attempts[player]) || 0;

    if (attempts >= 6) {
      LBC.notice("You've used all six attempts this round.", {
        toUsername: cleanName(username)
      });
      return true;
    }

    if (guess === state.secret) {
      if (!finish("winner", username)) tellWriteFailure(username);
      return true;
    }

    attempts++;
    state.attempts[player] = attempts;
    if (!saveState()) {
      tellWriteFailure(username);
      return true;
    }
    awardParticipation(username);
    LBC.notice(
      "Attempt " + attempts + "/6 — " +
      codeFeedback(state.secret, guess),
      { toUsername: cleanName(username) }
    );

    return true;
  }

  /*
   * GAME 2 — WORD SCRAMBLE
   */

  var wordDeck = [
    { word: "MIDNIGHT", hint: "When the trouble usually starts." },
    { word: "WHISPER", hint: "A very quiet way to communicate." },
    { word: "DANGEROUS", hint: "Proceed at your own risk." },
    { word: "CHEMISTRY", hint: "You either have it or you don't." },
    { word: "TEASE", hint: "A little anticipation never hurt." },
    { word: "AFTERHOURS", hint: "The night doesn't end." },
    { word: "MYSTERY", hint: "Nobody knows what's coming." },
    { word: "TEMPTATION", hint: "The questionable decision." },
    { word: "SECRET", hint: "Keep this between us." },
    { word: "ELECTRIC", hint: "The feeling in the room." },
    { word: "MISCHIEF", hint: "A little trouble." },
    { word: "UNFILTERED", hint: "No holding back." }
  ];

  function handleWordScramble(body, username, isOwner) {
    var lower = body.toLowerCase();

    if (isOwner && lower === "/ab scramble start") {
      var selected = randomItem(wordDeck);

      var started = startGame("word-scramble", "Word Scramble", {
        answer: selected.word,
        scrambled: shuffleWord(selected.word),
        hint: selected.hint
      }, 75);

      if (started) {
        startNotice(
          "🔤 AFTERDARK BROTHERHOOD — WORD SCRAMBLE\n" +
          "Unscramble this word:\n\n" +
          state.scrambled + "\nHint: " + state.hint +
          "\nFirst correct answer wins. Send !word <answer>."
        );
      }

      return true;
    }

    if (isOwner && lower === "/ab scramble stop") {
      stopGame("word-scramble", username, "Word Scramble isn't running.");
      return true;
    }

    if (lower === "!wordhelp") {
      LBC.notice(
        "🔤 WORD SCRAMBLE: Unscramble the displayed word. " +
        "Send !word followed by your answer. First correct answer wins.",
        { toUsername: cleanName(username) }
      );
      return true;
    }

    var match = body.match(/^!word\s+(.+)$/i);
    if (!match) return false;

    if (!state || state.id !== "word-scramble" || !state.active) {
      LBC.notice("No Word Scramble round is running.", {
        toUsername: cleanName(username)
      });
      return true;
    }

    respondToAnswer(username, normalize(match[1]), "Not quite. Keep trying.");

    return true;
  }

  /*
   * GAME 3 — DIRTY WOULD YOU RATHER
   */

  var wyrDeck = [
    ["A slow, teasing kiss that lasts forever", "A sudden kiss that catches you completely off guard"],
    ["A secret admirer who leaves clues", "A confident flirt who says exactly what they want"],
    ["A weekend away with no plans", "A night out that turns into an adventure"],
    ["Being the one who makes the first move", "Having someone else make the first move"],
    ["A long late-night conversation", "A look across the room that says everything"],
    ["A playful challenge", "A dangerously charming compliment"],
    ["A private rooftop date", "A hidden little bar after midnight"],
    ["Someone who makes you laugh", "Someone who makes you blush"],
    ["A slow dance in an empty room", "A spontaneous midnight road trip"],
    ["A little mystery", "A little mischief"],
    ["A partner who is unpredictable", "A partner who always has a plan"],
    ["A flirty text at 2 AM", "A surprise visit at midnight"]
  ];

  function handleWouldYouRather(body, username, isOwner) {
    var lower = body.toLowerCase();

    if (isOwner && lower === "/ab wyr start") {
      var options = randomItem(wyrDeck);

      if (startGame("would-you-rather", "Dirty Would You Rather", {
        optionA: options[0],
        optionB: options[1],
        votes: {}
      }, WYR_SECONDS)) {
        startNotice(
          "😈 DIRTY WOULD YOU RATHER\n" +
          "A: " + options[0] + "\n" +
          "B: " + options[1] + "\n\n" +
          "Vote with !a or !b. One vote per person. " +
          WYR_SECONDS + " seconds."
        );
      }
      return true;
    }

    if (isOwner && lower === "/ab wyr stop") {
      stopGame("would-you-rather", username, "Would You Rather isn't running.");
      return true;
    }

    if (lower === "!wyrhelp") {
      LBC.notice(
        "😈 WOULD YOU RATHER: Read options A and B. Vote !a or !b. " +
        "One vote per person. Results appear when time runs out.",
        { toUsername: cleanName(username) }
      );
      return true;
    }

    if (lower !== "!a" && lower !== "!b") return false;

    if (!state || state.id !== "would-you-rather" || !state.active) {
      LBC.notice("No Would You Rather round is running.", {
        toUsername: cleanName(username)
      });
      return true;
    }

    var player = cleanName(username).toLowerCase();

    if (Object.prototype.hasOwnProperty.call(state.votes, player)) {
      LBC.notice("Your vote is already locked in.", {
        toUsername: cleanName(username)
      });
      return true;
    }

    state.votes[player] = lower === "!a" ? "a" : "b";
    if (!saveState()) {
      tellWriteFailure(username);
      return true;
    }
    awardParticipation(username);

    LBC.notice("Your vote is locked in. 😈", {
      toUsername: cleanName(username)
    });

    return true;
  }

  /*
   * GAME 4 — POSITION IMPOSSIBLE
   */

  var positionDeck = [
    {
      clue: "The name sounds like a piece of furniture. You're definitely not assembling it.",
      answer: "couch",
      aliases: ["the couch", "couch position"]
    },
    {
      clue: "A classic name involving a piece of furniture and a very questionable angle.",
      answer: "reverse cowgirl",
      aliases: ["reverse cowgirl position"]
    },
    {
      clue: "A position named after a common household exercise.",
      answer: "standing",
      aliases: ["standing position", "standing up"]
    },
    {
      clue: "The name suggests a person who spends a lot of time behind a desk.",
      answer: "desk",
      aliases: ["the desk", "desk position"]
    },
    {
      clue: "A position named after a piece of furniture you might find in a bedroom.",
      answer: "bed",
      aliases: ["the bed", "bed position"]
    },
    {
      clue: "The name sounds like a dance move, but nobody is keeping rhythm.",
      answer: "spooning",
      aliases: ["spoon"]
    },
    {
      clue: "A position that suggests someone is taking a seat.",
      answer: "sitting",
      aliases: ["sitting down", "seated"]
    },
    {
      clue: "A name that sounds like a yoga pose after a very long night.",
      answer: "lotus",
      aliases: ["lotus position"]
    }
  ];

  function handlePosition(body, username, isOwner) {
    var lower = body.toLowerCase();

    if (isOwner && lower === "/ab position start") {
      var selected = randomItem(positionDeck);

      if (startGame("position-impossible", "Position Impossible", {
        clue: selected.clue,
        answer: selected.answer,
        aliases: selected.aliases
      }, 75)) {
        startNotice(
          "🧩 POSITION IMPOSSIBLE\n" +
          selected.clue + "\n\n" +
          "Name the position. Send !position <answer>.\n" +
          "First correct answer wins."
        );
      }
      return true;
    }

    if (isOwner && lower === "/ab position stop") {
      stopGame("position-impossible", username, "Position Impossible isn't running.");
      return true;
    }

    if (lower === "!positionhelp") {
      LBC.notice(
        "🧩 POSITION IMPOSSIBLE: Solve the clue and send !position followed by your answer. First correct answer wins.",
        { toUsername: cleanName(username) }
      );
      return true;
    }

    var match = body.match(/^!position\s+(.+)$/i);
    if (!match) return false;

    if (!state || state.id !== "position-impossible" || !state.active) {
      LBC.notice("No Position Impossible round is running.", {
        toUsername: cleanName(username)
      });
      return true;
    }

    respondToAnswer(username, normalize(match[1]), "Not that one. Try again.");

    return true;
  }

  /*
   * GAME 5 — DIRTY CHARADES
   */

  var charadesDeck = [
    { clue: "🍑 🔥 👀", answer: "hot seat", aliases: ["the hot seat"] },
    { clue: "💋 🌙 🕯️", answer: "midnight kiss", aliases: ["a midnight kiss"] },
    { clue: "😈 🎲 🛏️", answer: "bedroom games", aliases: ["bedroom game"] },
    { clue: "🍸 💬 ❤️", answer: "flirting", aliases: ["flirt"] },
    { clue: "🚪 🌙 🤫", answer: "sneaking out", aliases: ["sneak out"] },
    { clue: "🕺 💃 🔥", answer: "dirty dancing", aliases: ["dancing"] },
    { clue: "📱 🌙 💌", answer: "late night text", aliases: ["late night texting"] },
    { clue: "🙈 💋 😳", answer: "stolen kiss", aliases: ["a stolen kiss"] },
    { clue: "🛋️ 🍿 😉", answer: "movie night", aliases: ["movies"] },
    { clue: "🕶️ 🚗 🌃", answer: "night drive", aliases: ["midnight drive"] },
    { clue: "🤫 ❤️ 🔥", answer: "secret crush", aliases: ["a secret crush"] },
    { clue: "🍓 🍫 😘", answer: "sweet talk", aliases: ["sweet talking"] }
  ];

  function handleCharades(body, username, isOwner) {
    var lower = body.toLowerCase();

    if (isOwner && lower === "/ab charades start") {
      var selected = randomItem(charadesDeck);

      if (startGame("dirty-charades", "Dirty Charades", {
        clue: selected.clue,
        answer: selected.answer,
        aliases: selected.aliases
      }, 75)) {
        startNotice(
          "🎭 DIRTY CHARADES\n" +
          selected.clue + "\n\n" +
          "What does it mean? Send !charade <answer>.\n" +
          "First correct answer wins."
        );
      }
      return true;
    }

    if (isOwner && lower === "/ab charades stop") {
      stopGame("dirty-charades", username, "Dirty Charades isn't running.");
      return true;
    }

    if (lower === "!charadeshelp") {
      LBC.notice(
        "🎭 DIRTY CHARADES: Decode the emoji clue. Send !charade followed by your answer. First correct answer wins.",
        { toUsername: cleanName(username) }
      );
      return true;
    }

    var match = body.match(/^!charade\s+(.+)$/i);
    if (!match) return false;

    if (!state || state.id !== "dirty-charades" || !state.active) {
      LBC.notice("No Dirty Charades round is running.", {
        toUsername: cleanName(username)
      });
      return true;
    }

    respondToAnswer(username, normalize(match[1]), "Not quite. Decode those emojis again.");

    return true;
  }

  /*
   * CENTRAL ROUTING
   */

  function respondToAnswer(username, submitted, incorrectMessage) {
    var correct = [state.answer].concat(state.aliases || []).some(function (answer) {
      return submitted && submitted === normalize(answer);
    });

    if (correct) {
      if (!finish("winner", username)) tellWriteFailure(username);
      return;
    }
    if (submitted) awardParticipation(username);
    LBC.notice(incorrectMessage, { toUsername: cleanName(username) });
  }

  function onCallback(label) {
    if (label === RECOVERY_LABEL) {
      onAppStart();
      return;
    }
    if (String(label || "").indexOf(CALLBACK_PREFIX) !== 0) return;
    try {
      state = readState();
    } catch (err) {
      LBC.runtime.createCallback(label, REWARD_RETRY_SECONDS);
      return;
    }
    if (!state || label !== state.callbackLabel) return;
    if (state.pendingWinner) {
      settleWinner();
      return;
    }
    if (remainingSeconds() <= 0 && !finish("timeout")) {
      // A transient write failure can be retried by the timer or the next game command.
      LBC.runtime.createCallback(label, 5);
    }
  }

  function onAppStart() {
    try {
      state = readState();
    } catch (err) {
      LBC.runtime.createCallback(RECOVERY_LABEL, REWARD_RETRY_SECONDS);
      return;
    }
    if (!state) return;
    if (state.pendingWinner) {
      settleWinner();
      return;
    }

    var remaining = remainingSeconds();
    if (remaining <= 0) {
      if (!finish("timeout") && state.callbackLabel) {
        LBC.runtime.createCallback(state.callbackLabel, 5);
      }
      return;
    }

    if (schedule(remaining, makeCallbackLabel())) {
      showCodebreakerOverlay(state);
      LBC.notice("🖤 " + state.name + " resumed after the brotherhood restart.");
    } else if (state.callbackLabel) {
      // Restore the existing persisted callback label if a replacement could not be saved.
      var persisted = readState();
      if (persisted && persisted.callbackLabel) {
        LBC.runtime.createCallback(persisted.callbackLabel, remaining);
      }
    }
  }

  var games = {
    "codebreaker": { setting: "gameCodebreakerEnabled", name: "Codebreaker", host: "codebreaker", entry: "!code", help: "!codehelp", howToPlay: "!code <4 unique digits>", chat: handleCodebreaker },
    "word-scramble": { setting: "gameWordScrambleEnabled", name: "Word Scramble", host: "scramble", entry: "!word", help: "!wordhelp", howToPlay: "!word <answer>", chat: handleWordScramble },
    "would-you-rather": { setting: "gameWouldYouRatherEnabled", name: "Dirty Would You Rather", host: "wyr", entry: "!a", alternate: "!b", help: "!wyrhelp", howToPlay: "!a or !b", chat: handleWouldYouRather },
    "position-impossible": { setting: "gamePositionImpossibleEnabled", name: "Position Impossible", host: "position", entry: "!position", help: "!positionhelp", howToPlay: "!position <answer>", chat: handlePosition },
    "dirty-charades": { setting: "gameDirtyCharadesEnabled", name: "Dirty Charades", host: "charades", entry: "!charade", help: "!charadeshelp", howToPlay: "!charade <answer>", chat: handleCharades }
  };

  function currentGame() {
    var round;
    try {
      round = readState();
    } catch (err) {
      return null;
    }
    if (!round || !round.active) return null;
    var game = games[round.id];
    return { id: round.id, name: game.name, active: true, endsAt: round.endsAt, howToPlay: game.howToPlay };
  }

  function handleRoomGameCommand(raw, username, isOwner) {
    var body = String(raw || "").trim().toLowerCase();
    var beginsLegacyGame = isOwner && ["/ab start", "/ab higher start", "/ab trivia start"].indexOf(body) !== -1;
    if (body !== "!game" && !beginsLegacyGame) return false;

    if (!loadStateForChat(username)) return true;
    if (!state) return false;
    if (remainingSeconds() <= 0) {
      if (finish("timeout")) return false;
      tellWriteFailure(username);
      return true;
    }

    var game = games[state.id];
    if (beginsLegacyGame) {
      LBC.notice(state.name + " is already running. Stop that round before starting another.",
        { toUsername: cleanName(username) });
    } else if (game) {
      var lines = [game.name + " · " + remainingSeconds() + "s left · " + game.howToPlay];
      if (state.scrambled) lines.push(state.scrambled + " · Hint: " + state.hint);
      if (state.clue) lines.push(state.clue);
      if (state.optionA && state.optionB) lines.push("A: " + state.optionA, "B: " + state.optionB);
      LBC.notice(lines.join("\n"), { toUsername: cleanName(username) });
    }
    return true;
  }

  Object.keys(games).forEach(function (id) {
    var game = games[id];
    LBC.gameLibrary.register(id, {
      onChatMessage: function (raw, username, isOwner) {
        var body = String(raw || "").trim();
        var tokens = body.toLowerCase().split(/\s+/, 3);
        var command = tokens[0];
        var hostCommand = isOwner && command === "/ab" && tokens[1] === game.host;
        if (hostCommand && tokens[2] === "start" && LBC.getSetting(game.setting, true) === false) {
          LBC.notice(game.name + " is disabled in the game settings.", { toUsername: cleanName(username) });
          return;
        }
        if (!hostCommand && command !== game.entry && command !== game.help && command !== game.alternate) return;

        if (!loadStateForChat(username)) return;
        if (state && remainingSeconds() <= 0 && !finish("timeout")) {
          tellWriteFailure(username);
          return;
        }
        game.chat(body, username, isOwner);
      }
    });
  });

  LBC.afterHours = {
    version: "1.2",
    games: function () {
      return Object.keys(games).map(function (id) { return games[id].name; });
    },
    hasGame: function (id) { return Object.prototype.hasOwnProperty.call(games, id); },
    status: currentGame,
    onAppStart: onAppStart,
    onCallback: onCallback,
    handleRoomGameCommand: handleRoomGameCommand
  };
}());


/* AFTERDARK BROTHERHOOD — MEMBER PROFILES + ADMIN CONTROL CENTER */
(function () {
  "use strict";

  var INDEX_KEY = "lbc_ab_member_index";
  var PROFILE_PREFIX = "lbc_ab_member_";
  var MAX_INDEX = 250;

  function cleanName(value) {
    return String(value || "").replace(/^@/, "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 25);
  }

  function readJson(key, fallback) {
    try {
      var raw = LBC.runtime.kvGet(key, "");
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try {
      return LBC.runtime.kvSet(key, JSON.stringify(value));
    } catch (err) {
      return false;
    }
  }

  function profileKey(username) {
    return PROFILE_PREFIX + cleanName(username).toLowerCase();
  }

  function readProfile(username) {
    var name = cleanName(username);
    if (!name) return null;
    var stored = readJson(profileKey(name), {});
    return {
      username: name,
      gamesPlayed: Math.max(0, Number(stored.gamesPlayed) || 0),
      wins: Math.max(0, Number(stored.wins) || 0),
      pointsEarned: Math.max(0, Number(stored.pointsEarned) || 0),
      firstTrackedAt: Math.max(0, Number(stored.firstTrackedAt) || 0),
      lastGameAt: Math.max(0, Number(stored.lastGameAt) || 0)
    };
  }

  function rememberMember(username) {
    var name = cleanName(username);
    if (!name) return;
    var index = readJson(INDEX_KEY, []);
    if (!Array.isArray(index)) index = [];
    var lower = name.toLowerCase();
    if (!index.some(function (item) { return String(item).toLowerCase() === lower; })) {
      index.push(name);
      if (index.length > MAX_INDEX) index = index.slice(index.length - MAX_INDEX);
      writeJson(INDEX_KEY, index);
    }
  }

  function trackAward(username, amount, reason) {
    var name = cleanName(username);
    if (!name) return;
    var p = readProfile(name);
    if (!p) return;
    var points = Math.max(0, Math.floor(Number(amount) || 0));
    var why = String(reason || "");
    p.pointsEarned += points;
    if (/participation/i.test(why)) {
      p.gamesPlayed += 1;
      p.lastGameAt = Date.now();
    } else if (/\bwin\b/i.test(why)) {
      p.wins += 1;
      p.lastGameAt = Date.now();
    }
    if (!p.firstTrackedAt) p.firstTrackedAt = Date.now();
    writeJson(profileKey(name), p);
    rememberMember(name);
  }

  function showProfile(requestedName, viewerName) {
    var target = cleanName(requestedName || viewerName);
    if (!target) return;
    var p = readProfile(target);
    var balance = LBC.rewards && typeof LBC.rewards.balance === "function" ?
      LBC.rewards.balance(target) : 0;
    if (!p || (!p.firstTrackedAt && !balance)) {
      LBC.notice("🖤 " + target + " has no tracked Brotherhood activity yet.", { toUsername: cleanName(viewerName) });
      return;
    }
    LBC.notice(
      "🖤 " + String(LBC.getSetting("profileHeading", "BROTHERHOOD PROFILE") || "BROTHERHOOD PROFILE").slice(0, 40) + " — " + p.username + "\n" +
      "Points: " + balance + " · Earned: " + p.pointsEarned + "\n" +
      "Games entered: " + p.gamesPlayed + " · Wins: " + p.wins + "\n" +
      "Win rate: " + (p.gamesPlayed ? Math.floor((p.wins / p.gamesPlayed) * 100) + "%" : "—") +
      (LBC.vip ? "\nVIP: " + LBC.vip.summary(target).tier + " · Room tips: $" + LBC.vip.summary(target).usd.toFixed(2) : ""),
      (LBC.retention ? "\nVisits: " + LBC.retention.summary(target).visits + " · Member since: " + LBC.retention.summary(target).memberSince : ""),
      { toUsername: cleanName(viewerName) }
    );
  }

  function showLeaderboard(kind) {
    var index = readJson(INDEX_KEY, []);
    if (!Array.isArray(index)) index = [];
    var rows = index.map(function (name) {
      var p = readProfile(name);
      if (!p) return null;
      var points = LBC.rewards && typeof LBC.rewards.balance === "function" ?
        LBC.rewards.balance(name) : 0;
      return { name: p.username, games: p.gamesPlayed, wins: p.wins, points: points };
    }).filter(Boolean);
    var mode = String(kind || "wins").toLowerCase();
    var label = "WINS";
    if (mode === "games" || mode === "participation") {
      mode = "games";
      label = "GAME PARTICIPATION";
      rows.sort(function (a, b) { return b.games - a.games || b.wins - a.wins; });
    } else if (mode === "points") {
      label = "LOYALTY POINTS";
      rows.sort(function (a, b) { return b.points - a.points || b.wins - a.wins; });
    } else {
      mode = "wins";
      rows.sort(function (a, b) { return b.wins - a.wins || b.games - a.games; });
    }
    rows = rows.filter(function (row) {
      return mode === "points" ? row.points > 0 : mode === "games" ? row.games > 0 : row.wins > 0;
    }).slice(0, 5);
    LBC.notice("🏆 AFTERDARK BROTHERHOOD — " + label + "\n" +
      (rows.length ? rows.map(function (row, i) {
        var score = mode === "points" ? row.points + " pts" : mode === "games" ? row.games + " games" : row.wins + " wins";
        return (i + 1) + ". " + row.name + " — " + score;
      }).join("\n") : "No tracked records yet."));
  }

  function adminStatus() {
    var game = LBC.gameLibrary && typeof LBC.gameLibrary.active === "function" ? LBC.gameLibrary.active() : null;
    var goal = readJson("lbc_m2_room_goal", {});
    var tipStats = readJson("lbc_m2_tip_stats", {});
    var catalog = readJson("lbc_ab_rewards_catalog", []);
    var menu = readJson("lbc_m2_tip_menu", []);
    var announcements = readJson("lbc_m2_announcements", {});
    var goalTarget = Math.max(0, Number(goal.target) || 0);
    var goalProgress = Math.max(0, (Number(tipStats.totalTokens) || 0) - (Number(goal.startTotal) || 0));
    var goalTimer = Number(goal.durationMinutes) > 0 ?
      (goal.paused ? " · timer paused" : goal.deadlineAt ? " · " + Math.max(0, Math.ceil((Number(goal.deadlineAt) - Date.now()) / 60000)) + "m left" : "") : "";
    var goalLine = goalTarget ? (goal.paused ? "PAUSED " : goal.active ? "LIVE " : goal.completed ? "REACHED " : "OFF ") +
      String(goal.title || "Room Goal") + " (" + Math.min(goalProgress, goalTarget) + "/" + goalTarget + ")" + goalTimer +
      (Array.isArray(goal.queue) && goal.queue.length ? " · " + goal.queue.length + " stages queued" : "") : "not configured";
    var pending = LBC.rewards.pendingCount();
    var activeName = game && game.active ? String(game.name || game.id || "Unknown game") : "none";
    var giveaway = readJson("lbc_ab_giveaway_current", null);
    var queue = readJson("lbc_ab_viewer_queue_v1", {});
    var queueLine = (queue.paused ? "PAUSED · " : "OPEN · ") +
      (queue.current && queue.current.user ? "active " + queue.current.user + " · " : "") +
      (Array.isArray(queue.waiting) ? queue.waiting.length : 0) + "/" + (Number(queue.limit) || 50) + " waiting";
    var vip = LBC.vip ? LBC.vip.adminStatus() : { members: 0, totalUsd: 0 };
    var supportTokens = Math.max(0, Number(tipStats.totalTokens) || 0);
    LBC.operatorNotice(
      "🖤 AFTERDARK BROTHERHOOD — STREAM CONTROL CENTER\n" +
      "LIVE: Game " + activeName + " · Room support " + supportTokens + " tokens\n" +
      "GOAL: " + goalLine + "\n" +
      "QUEUE: " + queueLine + "\n" +
      "GIVEAWAY: " + (giveaway && giveaway.status === "open" ? "OPEN · " + Object.keys(giveaway.entries || {}).length + " entered" : giveaway && giveaway.status === "closed" ? "CLOSED · awaiting draw" : "OFF") + "\n" +
      "ENGAGEMENT: Announcements " + (announcements.enabled === true ? "ON" : "OFF") +
      " · Tip menu " + (Array.isArray(menu) ? menu.length : 0) + " · Rewards " + (Array.isArray(catalog) ? catalog.length : 0) + " (" + (pending === null ? "unavailable" : pending) + " pending)\n" +
      "COMMUNITY: " + vip.members + " permanent VIP members · " + (LBC.gameLibrary ? LBC.gameLibrary.list().length : 0) + " game modules\n" +
      "ACTIONS: /ab admin goal pause|resume · /ab admin queue pause|resume · /ab admin announcements on|off\n" +
      "MORE: /ab admin games|goal|rewards|menu|giveaway|queue|vip · /ab admin help"
    );
  }

  function adminDetail(section) {
    var value = String(section || "").toLowerCase();
    if (value === "games") {
      var active = LBC.gameLibrary && LBC.gameLibrary.active ? LBC.gameLibrary.active() : null;
      var names = LBC.getSetting("legacyArcadeEnabled", false) === true ? LBC.gameLibrary.list() : LBC.coupleGames.names();
      LBC.operatorNotice("🎮 GAME CONTROL\nActive: " + (active && active.active ? active.name : "none") +
        "\nRegistered: " + (names.length ? names.join(", ") : "none") +
        "\nOpen /ab 1 to start a game or stop the current round.");
      return;
    }
    if (value === "goal" || value === "goals") {
      var g = readJson("lbc_m2_room_goal", {});
      var stats = readJson("lbc_m2_tip_stats", {});
      var target = Math.max(0, Number(g.target) || 0);
      var progress = Math.max(0, (Number(stats.totalTokens) || 0) - (Number(g.startTotal) || 0));
      var timerText = Number(g.durationMinutes) > 0 ?
        (g.paused ? " · timer paused" : g.deadlineAt ? " · " + Math.max(0, Math.ceil((Number(g.deadlineAt) - Date.now()) / 60000)) + "m left" : "") : " · untimed";
      LBC.operatorNotice("🏁 GOAL CONTROL\n" + (target ? String(g.title || "Room Goal") + " · " +
        (g.paused ? "PAUSED" : g.active ? "LIVE" : g.completed ? "REACHED" : "OFF") +
        " · " + Math.min(progress, target) + "/" + target + timerText + " · queue " +
        (Array.isArray(g.queue) ? g.queue.length : 0) + " · carryover " + (g.carryover === false ? "OFF" : "ON") +
        " · repeat " + (g.repeat === true ? "ON" : "OFF") : "No goal configured.") +
        "\nCommands: /ab admin goal timed 1000 30 Title · queue timed 2000 20 Next · milestones · pause · resume · extend · carryover on|off · repeat on|off · reset · off.");
      return;
    }
    if (value === "rewards") {
      var rewards = readJson("lbc_ab_rewards_catalog", []);
      var waiting = LBC.rewards.pendingCount();
      LBC.operatorNotice("🎁 REWARD CONTROL\nCatalogue: " + (Array.isArray(rewards) ? rewards.length : 0) +
        " / 12 · Pending: " + (waiting === null ? "unavailable" : waiting) +
        "\nCommands: /ab rewards add · remove · list · pending · approve · deny.");
      return;
    }
    if (value === "menu") {
      var items = readJson("lbc_m2_tip_menu", []);
      LBC.operatorNotice("📋 TIP MENU CONTROL\nConfigured items: " + (Array.isArray(items) ? items.length : 0) +
        "\nCommands: /ab menu add · remove · clear · show.");
      return;
    }
    if (value === "giveaway") {
      var giveaway = readJson("lbc_ab_giveaway_current", null);
      var giveawayStatus = giveaway && giveaway.status === "open" ?
        "OPEN · " + giveaway.prize + " · " + Object.keys(giveaway.entries || {}).length + " entries" :
        giveaway && giveaway.status === "closed" ? "CLOSED · " + giveaway.prize + " · awaiting draw" :
        "No active giveaway.";
      LBC.operatorNotice("🎟️ GIVEAWAY CONTROL\n" + giveawayStatus +
        "\nCommands: /ab giveaway start Prize · end · draw · cancel · history.");
      return;
    }
    if (value === "queue") {
      var queue = readJson("lbc_ab_viewer_queue_v1", {});
      LBC.operatorNotice("🎤 VIEWER QUEUE CONTROL\n" +
        "Status: " + (queue.paused ? "PAUSED" : "OPEN") +
        "\nActive: " + (queue.current && queue.current.user ? queue.current.user : "none") +
        "\nWaiting: " + (Array.isArray(queue.waiting) ? queue.waiting.length : 0) + " / " + (Number(queue.limit) || 50) +
        "\nBooked slots: " + (Array.isArray(queue.slots) ? queue.slots.filter(function (x) { return x && x.user; }).length : 0) +
        "\nCommands: /ab queue next · done · skip · pause · resume · clear · limit · slot add/list/remove.");
      return;
    }
    if (value === "vip") {
      var vipStats = LBC.vip ? LBC.vip.adminStatus() : { members: 0, totalUsd: 0 };
      LBC.operatorNotice("🖤 VIP STATUS\nMembers: " + vipStats.members + "\nCumulative room tips: $" + vipStats.totalUsd.toFixed(2) + "\nThresholds are permanent and count only direct room tips.");
      return;
    }
    if (value === "announcements") {
      var state = readJson("lbc_m2_announcements", {});
      LBC.operatorNotice("📣 ANNOUNCEMENTS\nRotating notices: " + (state.enabled === true ? "ON" : "OFF") +
        "\nCommands: /ab announcements on · off · status.");
      return;
    }
    adminHelp();
  }

  function adminHelp() {
    LBC.operatorNotice(
      "🖤 AFTERDARK BROTHERHOOD — ADMIN CONTROL MAP\n" +
      "/ab admin — dashboard · /ab admin status — refresh dashboard\n" +
      "/ab admin games|goal|rewards|menu|announcements|giveaway|queue|vip — subsystem status\n" +
      "/ab admin panel — refresh the native room panel · /ab admin members — member summary\n" +
      "QUICK CONTROL: /ab admin goal pause|resume|status · /ab admin queue next|pause|resume\n" +
      "GOALS: set 1000 Title · timed 1000 30 Title · queue 1500 Next · queue timed 2000 20 Final\n" +
      "GOAL TOOLS: milestones 10 25 50 75 100 · pause · resume · extend 250 · carryover on|off · repeat on|off · time · reset · off · queue list|clear\n" +
      "REWARDS: /ab admin rewards add 100 Reward · pending · approve 1 · deny 1\n" +
      "TIP MENU: /ab admin menu add 50 Request · remove 1 · clear · show\n" +
      "ANNOUNCEMENTS: /ab admin announcements on|off\n" +
      "GIVEAWAY: /ab admin giveaway start Prize · end · draw · cancel · history (free entry)\n" +
      "VIEWER QUEUE: /ab admin queue next|done|skip|pause|resume|clear · !joinqueue · !slots · !book 1\n" +
      "GAMES: use /ab <game> start|stop; Guess the Number uses /ab start|stop."
    );
  }

  function onChatMessage(body, username, isOwner) {
    var raw = String(body || "").trim();
    var lower = raw.toLowerCase();
    var match;
    if ((match = lower.match(/^!profile(?:\s+@?([a-z0-9_-]{1,25}))?$/i))) {
      showProfile(match[1] || username, username);
      return;
    }
    if ((match = lower.match(/^!(?:leaderboard|top)(?:\s+(wins|games|participation|points))?$/i))) {
      showLeaderboard(match[1] || "wins");
      return;
    }
    if (!isOwner || lower.indexOf("/ab admin") !== 0) return;
    if (lower === "/ab admin" || lower === "/ab admin status") {
      adminStatus();
      return;
    }
    if (lower === "/ab admin help") {
      adminHelp();
      return;
    }
    if (lower === "/ab admin panel") {
      var refreshed = LBC.runtime.reloadPanel();
      LBC.operatorNotice(refreshed === false ? "The native room panel could not be refreshed by this runtime." : "Native room panel refresh requested.");
      return;
    }
    if (lower === "/ab admin members") {
      var index = readJson(INDEX_KEY, []);
      LBC.operatorNotice("👥 MEMBER TRACKING\nTracked members: " + (Array.isArray(index) ? index.length : 0) +
        " / " + MAX_INDEX + "\nViewer commands: !profile · !profile username · !leaderboard wins|games|points.");
      return;
    }
    if ((match = lower.match(/^\/ab admin (games|goal|goals|rewards|menu|announcements|giveaway|queue|vip)$/))) {
      adminDetail(match[1]);
      return;
    }
    adminHelp();
  }

  LBC.controlCenter = {
    version: "1.0",
    status: adminStatus,
    detail: adminDetail,
    help: adminHelp,
    refreshPanel: function () { return LBC.runtime.reloadPanel(); }
  };

  LBC.members = {
    version: "1.0",
    profile: readProfile,
    trackAward: trackAward,
    leaderboard: showLeaderboard
  };

  LBC.gameLibrary.register("member-admin-center", {
    onChatMessage: onChatMessage
  });
}());



/*
 * AFTERDARK BROTHERHOOD — UNIFIED OWNER CONTROL MENU
 * One entry point, numbered navigation, and short guided inputs.
 * All actions are translated into existing subsystem commands; this module
 * owns no game, goal, reward, queue, giveaway, or announcement business state.
 */
(function () {
  "use strict";
  var STATE_KEY = "lbc_ab_control_menu_state_v1";
  var MENU_TTL = 10 * 60 * 1000;

  function readState() {
    try {
      var raw = LBC.runtime.kvGet(STATE_KEY, "");
      var state = raw ? JSON.parse(raw) : null;
      if (!state || typeof state !== "object" || Number(state.expiresAt) < Date.now()) return { section: "home", wizard: "", expiresAt: 0 };
      return state;
    } catch (err) {
      return { section: "home", wizard: "", expiresAt: 0 };
    }
  }
  function saveState(state) {
    state.expiresAt = Date.now() + MENU_TTL;
    LBC.runtime.kvSet(STATE_KEY, JSON.stringify(state));
  }
  function readJson(key, fallback) {
    try { var raw = LBC.runtime.kvGet(key, ""); return raw ? JSON.parse(raw) : fallback; }
    catch (err) { return fallback; }
  }
  function say(message) { LBC.operatorNotice(message); }
  function home(state) {
    state.section = "home";
    state.wizard = "";
    saveState(state);
    say("🖤 AFTERDARK BROTHERHOOD — CONTROL CENTER\n" +
      "Choose a section by sending /ab followed by its number.\n" +
      "1. Games\n2. Goals\n3. Tip Menu\n4. Rewards\n5. Brotherhood / VIP\n" +
      "6. Giveaways\n7. Viewer Queue\n8. Announcements\n9. Live Dashboard\n10. Settings\n11. Engagement Controls\n12. Customization\n13. Analytics\n\n" +
      "Use /ab anytime to return here. /ab back returns one level.");
  }
  function section(state, name) {
    state.section = name;
    state.wizard = "";
    saveState(state);
    if (name === "games") {
      var activeGame = LBC.gameLibrary && LBC.gameLibrary.active ? LBC.gameLibrary.active() : null;
      var baseGame = readJson("lbc_v1_game", {});
      if (LBC.getSetting("legacyArcadeEnabled", false) !== true) {
        say("AFTERHOURS · COUPLE GAMES" + (activeGame ? "\nActive: " + activeGame.name : "") +
          "\n1. Bad Influence\n2. He Said / He Said\n3. Make Him Break\n4. The Black Envelope\n5. Stop current round\n6. Tonight's lineup\n0. Main menu");
        return;
      }
      say("GAMES" + (activeGame && activeGame.active ? "\nActive: " + activeGame.name : baseGame && baseGame.active ? "\nActive: Guess the Number" : "\nNo game running") +
        "\n1. Codebreaker\n2. Word Scramble\n3. Dirty Would You Rather\n4. Position Impossible\n5. Dirty Charades\n6. Guess the Number\n7. One Word Story\n8. Afterdark Dare Deck\n9. Caption Clash\n10. Higher or Lower\n11. Couple Trivia\n12. Stop active game\n13. Return to main menu");
    } else if (name === "goals") {
      if (LBC.controlCenter) LBC.controlCenter.detail("goal");
      say("GOALS — choose an action\n1. View goal status\n2. Create an untimed goal\n3. Create a timed goal\n4. Queue a goal stage\n5. Pause / resume current goal\n6. View goal queue\n7. Return to main menu");
    } else if (name === "menu") {
      if (LBC.controlCenter) LBC.controlCenter.detail("menu");
      say("TIP MENU — choose an action\n1. Show current menu\n2. Add a menu item\n3. Remove an item by number\n4. Return to main menu");
    } else if (name === "rewards") {
      if (LBC.controlCenter) LBC.controlCenter.detail("rewards");
      say("REWARDS — choose an action\n1. View reward catalogue\n2. View pending requests\n3. Add a reward\n4. Approve a request by number\n5. Deny a request by number\n6. Return to main menu");
    } else if (name === "brotherhood") {
      if (LBC.controlCenter) LBC.controlCenter.detail("vip");
      say("BROTHERHOOD\nPermanent VIP is tracked from direct room tips. Member profiles and leaderboards remain available to viewers with !profile and !leaderboard.\nSend /ab 0 to return.");
    } else if (name === "giveaway") {
      if (LBC.controlCenter) LBC.controlCenter.detail("giveaway");
      say("GIVEAWAYS — choose an action\n1. View giveaway status\n2. Start a free-entry giveaway\n3. Close entries\n4. Draw a winner\n5. Cancel giveaway\n6. Return to main menu");
    } else if (name === "queue") {
      if (LBC.controlCenter) LBC.controlCenter.detail("queue");
      say("VIEWER QUEUE — choose an action\n1. View queue status\n2. Call next viewer\n3. Mark current turn done\n4. Skip current viewer\n5. Pause / resume queue\n6. View scheduled slots\n7. Return to main menu");
    } else if (name === "announcements") {
      var a = readJson("lbc_m2_announcements", {});
      say("ANNOUNCEMENTS\nCurrent status: " + (a.enabled === true ? "ON" : "OFF") + "\n1. Toggle announcements\n2. Return to main menu");
    } else if (name === "dashboard") {
      if (LBC.controlCenter) LBC.controlCenter.status();
      say("Live room overview refreshed. Send /ab 0 to return.");
    } else if (name === "settings") {
      say("ROOM SETTINGS\n1. Refresh native room panel\n2. Return to main menu\nThe native Chaturbate panel is a status display, not an interactive button menu.");
    } else if (name === "customization") {
      var c = LBC.getCustomizations ? LBC.getCustomizations() : {};
      say("CUSTOMIZATION CENTER\nEdit room and profile text. Changes save immediately.\n" +
        "1. Room tagline: " + (c.roomTagline || "Default") + "\n" +
        "2. Welcome message: " + (c.roomWelcomeMessage || "Default") + "\n" +
        "3. Tip-menu heading: " + (c.tipMenuTitle || "Default") + "\n" +
        "4. Tip-menu footer: " + (c.tipMenuFooter || "Default") + "\n" +
        "5. Member-profile heading: " + (c.profileHeading || "Default") + "\n" +
        "6. Reset all customization text\n7. Return to main menu");
    } else if (name === "analytics") {
      say("ROOM ANALYTICS\nHistorical tracking begins when Analytics is installed.\n1. Last 7 days\n2. Last 30 days\n3. All-time tracked totals\n4. Top room supporters\n5. Return to main menu");
    } else if (name === "engagement") {
      var retentionOn = LBC.getSetting("retentionEnabled", true) !== false;
      var publicRecognition = LBC.getSetting("retentionPublicRecognition", false) === true;
      var storyOn = LBC.getSetting("gameOneWordStoryEnabled", true) !== false;
      var dareOn = LBC.getSetting("gameAfterdarkDareDeckEnabled", true) !== false;
      var captionOn = LBC.getSetting("gameCaptionClashEnabled", true) !== false;
      var firstGreeting = LBC.getSetting("retentionFirstVisitMessage", true) !== false;
      var returnGreeting = LBC.getSetting("retentionReturnRecognition", true) !== false;
      var milestones = LBC.getSetting("retentionMilestoneRecognition", true) !== false;
      var anniversaries = LBC.getSetting("retentionAnniversaryRecognition", true) !== false;
      say("ENGAGEMENT CONTROLS\n" +
        "Viewer Retention: " + (retentionOn ? "ON" : "OFF") + "\n" +
        "Recognition: " + (publicRecognition ? "PUBLIC" : "PRIVATE") + "\n" +
        "First-visit greeting: " + (firstGreeting ? "ON" : "OFF") + "\n" +
        "Return recognition: " + (returnGreeting ? "ON" : "OFF") + "\n" +
        "Visit milestones: " + (milestones ? "ON" : "OFF") + "\n" +
        "Anniversary recognition: " + (anniversaries ? "ON" : "OFF") + "\n" +
        "One Word Story: " + (storyOn ? "ENABLED" : "DISABLED") + "\n" +
        "Afterdark Dare Deck: " + (dareOn ? "ENABLED" : "DISABLED") + "\n" +
        "Caption Clash: " + (captionOn ? "ENABLED" : "DISABLED") + "\n\n" +
        "1. Toggle Viewer Retention\n2. Toggle Public / Private Recognition\n" +
        "3. Toggle First-Visit Greeting\n4. Toggle Return Recognition\n" +
        "5. Toggle Visit Milestones\n6. Toggle Anniversary Recognition\n" +
        "7. Enable / Disable One Word Story\n8. Enable / Disable Dare Deck\n" +
        "9. Enable / Disable Caption Clash\n10. Return to main menu");

    }
  }
  function prompt(state, wizard, message) {
    state.wizard = wizard;
    saveState(state);
    say(message + "\nWhen ready, send: /ab value <your answer>\nSend /ab cancel to stop.");
  }
  function action(state, number) {
    var s = state.section;
    if (number === 0) { home(state); return { handled: true }; }
    if (s === "home") {
      var sections = {1:"games",2:"goals",3:"menu",4:"rewards",5:"brotherhood",6:"giveaway",7:"queue",8:"announcements",9:"dashboard",10:"settings",11:"engagement",12:"customization",13:"analytics"};
      if (sections[number]) { section(state, sections[number]); return { handled: true }; }
    }
    if (s === "games") {
      if (LBC.getSetting("legacyArcadeEnabled", false) !== true) {
        var coupleCommands = {1:"/ab bad start",2:"/ab said start",3:"/ab break start",4:"/ab envelope start"};
        if (coupleCommands[number]) return {handled:true,command:coupleCommands[number]};
        if (number === 5) {
          if (LBC.coupleGames.active()) return {handled:true,command:"/ab couple stop"};
          var archived = LBC.gameLibrary.active();
          var archivedStops = {
            "guess-number":"/ab stop","codebreaker":"/ab codebreaker stop","word-scramble":"/ab scramble stop",
            "would-you-rather":"/ab wyr stop","position-impossible":"/ab position stop","dirty-charades":"/ab charades stop",
            "one-word-story":"/ab story stop","afterdark-dare-deck":"/ab dare stop","caption-clash":"/ab caption stop",
            "higher-or-lower":"/ab higher stop","couple-trivia":"/ab trivia stop"
          };
          if (archived && archivedStops[archived.id]) return {handled:true,command:archivedStops[archived.id]};
          say("There is no active game to stop.");
          return {handled:true};
        }
        if (number === 6) return {handled:true,command:"/ab lineup"};
        say("Choose a couple game from 1–4, 5 to stop, or 6 for the lineup.");
        return {handled:true};
      }
      var gameCommands = {1:"/ab codebreaker start",2:"/ab scramble start",3:"/ab wyr start",4:"/ab position start",5:"/ab charades start",6:"/ab start",7:"/ab story start",8:"/ab dare start",9:"/ab caption start",10:"/ab higher start",11:"/ab trivia start"};
      if (gameCommands[number]) return {handled:true,command:gameCommands[number]};
      if (number === 12) {
        var running = LBC.gameLibrary && LBC.gameLibrary.active ? LBC.gameLibrary.active() : null;
        var stops = {"codebreaker":"/ab codebreaker stop","word-scramble":"/ab scramble stop","would-you-rather":"/ab wyr stop","position-impossible":"/ab position stop","dirty-charades":"/ab charades stop","one-word-story":"/ab story stop","afterdark-dare-deck":"/ab dare stop","caption-clash":"/ab caption stop","higher-or-lower":"/ab higher stop","couple-trivia":"/ab trivia stop"};
        if (running && running.active && stops[running.id]) return {handled:true,command:stops[running.id]};
        var higher = readJson("lbc_m3_higher_lower",{});
        if (higher && higher.active) return {handled:true,command:"/ab higher stop"};
        var trivia = readJson("lbc_m3_trivia_state",{});
        if (trivia && trivia.active) return {handled:true,command:"/ab trivia stop"};
        var base = readJson("lbc_v1_game",{});
        if (base && base.active) return {handled:true,command:"/ab stop"};
        say("There is no active game to stop."); return {handled:true};
      }
      if (number === 13) { home(state); return {handled:true}; }
    }
    if (s === "customization") {
      var fields = {1:["roomTagline","Room tagline",80],2:["roomWelcomeMessage","Welcome message",160],3:["tipMenuTitle","Tip-menu heading",70],4:["tipMenuFooter","Tip-menu footer",180],5:["profileHeading","Member-profile heading",40]};
      if (fields[number]) {
        var field = fields[number];
        prompt(state, "custom_" + field[0], "Enter the new " + field[1].toLowerCase() + " (maximum " + field[2] + " characters).");
        return {handled:true};
      }
      if (number === 6) {
        ["roomTagline","roomWelcomeMessage","tipMenuTitle","tipMenuFooter","profileHeading"].forEach(function(k){LBC.setCustomization(k,"");});
        say("Customization text reset to defaults.");
        section(state,"customization");
        return {handled:true};
      }
      if (number === 7) { home(state); return {handled:true}; }
    }
    if (s === "analytics") {
      if (number === 1) { if (LBC.analytics) LBC.analytics.report(7); return {handled:true}; }
      if (number === 2) { if (LBC.analytics) LBC.analytics.report(30); return {handled:true}; }
      if (number === 3) { if (LBC.analytics) LBC.analytics.report("all"); return {handled:true}; }
      if (number === 4) { if (LBC.analytics) LBC.analytics.topSupporters(); return {handled:true}; }
      if (number === 5) { home(state); return {handled:true}; }
    }
    if (s === "engagement") {
      var settingMap = {
        1: ["retentionEnabled", true, "Viewer Retention"],
        2: ["retentionPublicRecognition", false, "Recognition visibility"],
        3: ["retentionFirstVisitMessage", true, "First-visit greeting"],
        4: ["retentionReturnRecognition", true, "Return recognition"],
        5: ["retentionMilestoneRecognition", true, "Visit milestone recognition"],
        6: ["retentionAnniversaryRecognition", true, "Anniversary recognition"],
        7: ["gameOneWordStoryEnabled", true, "One Word Story"],
        8: ["gameAfterdarkDareDeckEnabled", true, "Afterdark Dare Deck"],
        9: ["gameCaptionClashEnabled", true, "Caption Clash"]
      };
      if (settingMap[number]) {
        var setting = settingMap[number];
        var nextValue = LBC.getSetting(setting[0], setting[1]) === false;
        if (LBC.setControlSetting(setting[0], nextValue)) {
          say(setting[2] + ": " + (nextValue ? "ON" : "OFF") + ". Saved to persistent bot-panel controls.");
          section(state, "engagement");
        } else {
          say("Couldn't save that control. No setting was changed.");
        }
        return {handled:true};
      }
      if (number === 10) { home(state); return {handled:true}; }
    }
    if (s === "goals") {
      if (number === 1) return {handled:true,command:"/ab goal status"};
      if (number === 2) { prompt(state,"goal_set","Create goal. Enter target and title, for example: 1000 Main Goal."); return {handled:true}; }
      if (number === 3) { prompt(state,"goal_timed","Create timed goal. Enter target, minutes, and title, for example: 1000 30 Main Goal."); return {handled:true}; }
      if (number === 4) { prompt(state,"goal_queue","Queue a goal. Enter target and title, for example: 1500 Next Stage."); return {handled:true}; }
      if (number === 5) {
        var g=readJson("lbc_m2_room_goal",{});
        if (!g.active) { say("There is no active goal. Choose 2 to create an untimed goal or 3 to create a timed goal."); return {handled:true}; }
        return {handled:true,command:g.paused ? "/ab goal resume" : "/ab goal pause"};
      }
      if (number === 6) return {handled:true,command:"/ab goal queue list"};
      if (number === 7) { home(state); return {handled:true}; }
    }
    if (s === "menu") {
      if (number === 1) return {handled:true,command:"/ab menu show"};
      if (number === 2) { prompt(state,"menu_add","Add a tip-menu item. Enter token price and item name, for example: 50 Song request."); return {handled:true}; }
      if (number === 3) { prompt(state,"menu_remove","Remove an item. Enter its item number."); return {handled:true}; }
      if (number === 4) { home(state); return {handled:true}; }
    }
    if (s === "rewards") {
      if (number === 1) return {handled:true,command:"/ab rewards list"};
      if (number === 2) return {handled:true,command:"/ab rewards pending"};
      if (number === 3) { prompt(state,"reward_add","Add a loyalty reward. Enter point cost and reward name, for example: 100 Choose a song."); return {handled:true}; }
      if (number === 4) { prompt(state,"reward_approve","Approve a pending request. Enter its request number."); return {handled:true}; }
      if (number === 5) { prompt(state,"reward_deny","Deny a pending request. Enter its request number."); return {handled:true}; }
      if (number === 6) { home(state); return {handled:true}; }
    }
    if (s === "giveaway") {
      if (number === 1) return {handled:true,command:"/ab giveaway status"};
      if (number === 2) { prompt(state,"giveaway_start","Start a free-entry giveaway. Enter the prize description."); return {handled:true}; }
      if (number === 3) return {handled:true,command:"/ab giveaway end"};
      if (number === 4) return {handled:true,command:"/ab giveaway draw"};
      if (number === 5) return {handled:true,command:"/ab giveaway cancel"};
      if (number === 6) { home(state); return {handled:true}; }
    }
    if (s === "queue") {
      if (number === 1) return {handled:true,command:"/ab queue status"};
      if (number === 2) return {handled:true,command:"/ab queue next"};
      if (number === 3) return {handled:true,command:"/ab queue done"};
      if (number === 4) return {handled:true,command:"/ab queue skip"};
      if (number === 5) {
        var q=readJson("lbc_ab_viewer_queue_v1",{});
        return {handled:true,command:q.paused ? "/ab queue resume" : "/ab queue pause"};
      }
      if (number === 6) return {handled:true,command:"/ab queue slot list"};
      if (number === 7) { home(state); return {handled:true}; }
    }
    if (s === "announcements") {
      if (number === 1) {
        var a=readJson("lbc_m2_announcements",{});
        return {handled:true,command:"/ab announcements " + (a.enabled === true ? "off" : "on")};
      }
      if (number === 2) { home(state); return {handled:true}; }
    }
    if (s === "settings") {
      if (number === 1) return {handled:true,command:"/ab admin panel"};
      if (number === 2) { home(state); return {handled:true}; }
    }
    say("That selection isn't available here. Choose one of the displayed numbers, or send /ab 0 to return.");
    return {handled:true};
  }
  function value(state, raw) {
    var v=String(raw||"").replace(/^\/ab value\s*/i,"").trim(), cmd="";
    if (!v) { say("Please include a value after /ab value."); return {handled:true}; }
    if (state.wizard.indexOf("custom_") === 0) {
      var customName = state.wizard.slice(7);
      var limits = {roomTagline:80,roomWelcomeMessage:160,tipMenuTitle:70,tipMenuFooter:180,profileHeading:40};
      if (!Object.prototype.hasOwnProperty.call(limits,customName) || v.length > limits[customName]) {
        say("That text is too long or this field is unavailable. Maximum: " + (limits[customName] || 0) + " characters.");
        return {handled:true};
      }
      if (!LBC.setCustomization(customName, v)) { say("Couldn't save that customization. No change was made."); return {handled:true}; }
      state.wizard="";
      saveState(state);
      say("Saved " + customName + ". The updated text will be used automatically.");
      section(state,"customization");
      return {handled:true};
    }
    if (state.wizard === "goal_set" && /^[1-9][0-9]{0,6}\\s+.{1,48}$/.test(v)) cmd="/ab goal set " + v;
    else if (state.wizard === "goal_timed" && /^[1-9][0-9]{0,6}\s+[1-9][0-9]{0,3}\s+.{1,48}$/.test(v)) cmd="/ab goal timed " + v;
    else if (state.wizard === "goal_queue" && /^[1-9][0-9]{0,6}\s+.{1,48}$/.test(v)) cmd="/ab goal queue " + v;
    else if (state.wizard === "menu_add" && /^[1-9][0-9]{0,5}\s+.{1,60}$/.test(v)) cmd="/ab menu add " + v;
    else if (state.wizard === "menu_remove" && /^[1-9][0-9]{0,2}$/.test(v)) cmd="/ab menu remove " + v;
    else if (state.wizard === "reward_add" && /^[1-9][0-9]{0,5}\s+.{1,60}$/.test(v)) cmd="/ab rewards add " + v;
    else if (state.wizard === "reward_approve" && /^[1-9][0-9]{0,4}$/.test(v)) cmd="/ab rewards approve " + v;
    else if (state.wizard === "reward_deny" && /^[1-9][0-9]{0,4}$/.test(v)) cmd="/ab rewards deny " + v;
    else if (state.wizard === "giveaway_start" && v.length <= 80) cmd="/ab giveaway start " + v;
    else { say("That doesn't match the requested format. Please try /ab value again, or /ab cancel."); return {handled:true}; }
    state.wizard="";
    saveState(state);
    return {handled:true,command:cmd};
  }
  function route(body, username) {
    var raw=String(body||"").trim(), lower=raw.toLowerCase(), state=readState(), m;
    if (lower === "/ab" || lower === "/ab admin" || lower === "/ab admin status") { home(state); return {handled:true}; }
    if (lower === "/ab home" || lower === "/ab back" || lower === "/ab 0") { home(state); return {handled:true}; }
    if (lower === "/ab cancel") {
      state.wizard=""; saveState(state); say("Control Center action cancelled."); return {handled:true};
    }
    if ((m=raw.match(/^\/ab value\s*(.*)$/i))) {
      if (!state.wizard) { say("No guided action is waiting. Open /ab and choose an action first."); return {handled:true}; }
      return value(state, raw);
    }
    if ((m=lower.match(/^\/ab\s+(13|12|11|10|[1-9])$/))) return action(state,Number(m[1]));
    return null;
  }
  LBC.controlMenu = { version:"1.0", route:route, open:function(){home(readState());} };
}());

/* AFTERDARK BROTHERHOOD — FREE-ENTRY GIVEAWAY ENGINE */
(function () {
  "use strict";

  var STATE_KEY = "lbc_ab_giveaway_current";
  var HISTORY_KEY = "lbc_ab_giveaway_history";
  var MAX_ENTRIES = 500;

  function cleanName(value) {
    return String(value || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 25);
  }

  function cleanPrize(value) {
    return String(value || "").replace(/[\r\n\t]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  }

  function read(key, fallback) {
    try {
      var raw = LBC.runtime.kvGet(key, "");
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      return fallback;
    }
  }

  function save(state) {
    try {
      LBC.runtime.kvSet(STATE_KEY, JSON.stringify(state));
      LBC.runtime.reloadPanel();
      return true;
    } catch (err) {
      return false;
    }
  }

  function current() {
    var state = read(STATE_KEY, null);
    if (!state || typeof state !== "object") return null;
    if (!state.entries || typeof state.entries !== "object") state.entries = {};
    return state;
  }

  function entryCount(state) {
    return Object.keys(state && state.entries ? state.entries : {}).length;
  }

  function showStatus(username) {
    var state = current();
    if (!state || (state.status !== "open" && state.status !== "closed")) {
      LBC.notice("🎟️ No free giveaway is running right now.", { toUsername: cleanName(username) });
      return;
    }
    LBC.notice(
      "🎟️ AFTERDARK BROTHERHOOD — FREE GIVEAWAY\n" +
      "Prize: " + state.prize + "\n" +
      "Status: " + state.status.toUpperCase() + "\n" +
      "Entries: " + entryCount(state) + " / " + MAX_ENTRIES + "\n" +
      (state.status === "open" ? "Type !enter to join. Free entry; no tip or purchase required." : "Entries are closed. The broadcaster will draw the winner."),
      username ? { toUsername: cleanName(username) } : {}
    );
  }

  function enter(username) {
    var name = cleanName(username);
    var state = current();
    if (!name) return;
    if (!state || state.status !== "open") {
      LBC.notice("There isn't an open giveaway to enter. Type !giveaway for status.", { toUsername: name });
      return;
    }
    var key = name.toLowerCase();
    if (state.entries[key]) {
      LBC.notice("You're already entered in this giveaway.", { toUsername: name });
      return;
    }
    if (entryCount(state) >= MAX_ENTRIES) {
      LBC.notice("This giveaway has reached its entry limit.", { toUsername: name });
      return;
    }
    state.entries[key] = name;
    if (!save(state)) {
      delete state.entries[key];
      LBC.notice("Your entry couldn't be saved. Please try again.", { toUsername: name });
      return;
    }
    LBC.notice("You're entered for " + state.prize + ". Good luck. 🖤", { toUsername: name });
  }

  function history() {
    var list = read(HISTORY_KEY, []);
    if (!Array.isArray(list) || !list.length) {
      LBC.notice("No completed giveaways recorded yet.");
      return;
    }
    LBC.notice("🎟️ GIVEAWAY HISTORY\n" + list.slice(-5).reverse().map(function (item) {
      return item.prize + " — " + (item.winner || "No winner");
    }).join("\n"));
  }

  function command(body, username, isOwner) {
    var raw = String(body || "").trim();
    var lower = raw.toLowerCase();
    var match;
    if (!isOwner && LBC.getSetting("giveawayEnabled", true) === false) { LBC.notice("Free giveaways are currently disabled.", { toUsername: cleanName(username) }); return; }
    if (lower === "!giveaway") {
      showStatus(username);
      return;
    }
    if (lower === "!enter") {
      enter(username);
      return;
    }
    if (!isOwner || lower.indexOf("/ab giveaway") !== 0) return;

    if ((match = raw.match(/^\/ab giveaway start\s+(.+)$/i))) {
      var prize = cleanPrize(match[1]);
      if (!prize) {
        LBC.notice("Usage: /ab giveaway start Prize description.");
        return;
      }
      var existing = current();
      if (existing && (existing.status === "open" || existing.status === "closed")) {
        LBC.notice("A giveaway is already open or awaiting its draw. Finish or cancel it first.");
        return;
      }
      var state = {
        id: Date.now(),
        prize: prize,
        status: "open",
        entries: {},
        startedAt: Date.now(),
        endedAt: 0,
        winner: ""
      };
      if (!save(state)) {
        LBC.notice("The giveaway could not be saved.");
        return;
      }
      LBC.notice("🎟️ FREE GIVEAWAY OPEN: " + prize + "\nType !giveaway for details and !enter to join. No tip or purchase required.");
      return;
    }

    if (lower === "/ab giveaway status") {
      showStatus("");
      return;
    }

    if (lower === "/ab giveaway end") {
      var ending = current();
      if (!ending || ending.status !== "open") {
        LBC.notice("There is no open giveaway to close.");
        return;
      }
      ending.status = "closed";
      ending.endedAt = Date.now();
      save(ending);
      LBC.notice("🎟️ Entries closed for " + ending.prize + ". " + entryCount(ending) + " entries. Use /ab giveaway draw.");
      return;
    }

    if (lower === "/ab giveaway draw") {
      var drawing = current();
      if (!drawing || drawing.status !== "closed") {
        LBC.notice("Close the giveaway before drawing: /ab giveaway end.");
        return;
      }
      var entries = Object.keys(drawing.entries || {}).map(function (key) { return drawing.entries[key]; });
      if (!entries.length) {
        drawing.status = "completed";
        drawing.winner = "";
        save(drawing);
        LBC.notice("No entries were received for " + drawing.prize + ". Giveaway closed without a winner.");
        return;
      }
      var winner = entries[Math.floor(Math.random() * entries.length)];
      drawing.status = "completed";
      drawing.winner = winner;
      drawing.drawnAt = Date.now();
      save(drawing);
      var records = read(HISTORY_KEY, []);
      if (!Array.isArray(records)) records = [];
      records.push({ id: drawing.id, prize: drawing.prize, winner: winner, entries: entries.length, drawnAt: drawing.drawnAt });
      writeHistory(records.slice(-20));
      LBC.notice("🏆 GIVEAWAY WINNER: " + winner + " won " + drawing.prize + ". Congratulations!");
      return;
    }

    if (lower === "/ab giveaway cancel") {
      var cancelling = current();
      if (!cancelling || (cancelling.status !== "open" && cancelling.status !== "closed")) {
        LBC.notice("There is no active giveaway to cancel.");
        return;
      }
      cancelling.status = "cancelled";
      cancelling.endedAt = Date.now();
      save(cancelling);
      LBC.notice("Giveaway cancelled. No winner was selected.");
      return;
    }

    if (lower === "/ab giveaway history") {
      history();
      return;
    }

    LBC.notice("GIVEAWAY: /ab giveaway start Prize · status · end · draw · cancel · history. VIEWERS: !giveaway · !enter. Free entry only; no tips or purchases for entry.");
  }

  function writeHistory(list) {
    try {
      LBC.runtime.kvSet(HISTORY_KEY, JSON.stringify(list));
      return true;
    } catch (err) {
      return false;
    }
  }

  LBC.giveaway = {
    version: "1.0",
    status: function () {
      var state = current();
      return state ? { status: state.status, prize: state.prize, entries: entryCount(state), winner: state.winner || "" } : null;
    }
  };

  LBC.gameLibrary.register("free-giveaway", {
    onChatMessage: command
  });
}());


/*
 * AFTERDARK BROTHERHOOD — ADVANCED VIEWER QUEUE
 * Persistent FIFO waitlist, active turn controls, and bookable scheduled slots.
 * Reservations are free and never affect loyalty points or game odds.
 */
(function () {
  "use strict";

  var KEY = "lbc_ab_viewer_queue_v1";
  var TICK = "lbc_ab_queue_slot_tick";
  var MAX_WAIT = 50;
  var MAX_SLOTS = 30;
  var HISTORY = 20;

  function cleanName(value) {
    return String(value || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 25);
  }
  function cleanLabel(value) {
    return String(value || "").replace(/[\r\n\t]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  }
  function read() {
    try {
      var raw = LBC.runtime.kvGet(KEY, "");
      var s = raw ? JSON.parse(raw) : {};
      return {
        version: 1,
        paused: s.paused === true,
        limit: Math.max(1, Math.min(MAX_WAIT, Math.floor(Number(LBC.getSetting("viewerQueueMaxWaitlist", MAX_WAIT)) || MAX_WAIT), Number(s.limit) || MAX_WAIT)),
        nextId: Math.max(1, Number(s.nextId) || 1),
        waiting: Array.isArray(s.waiting) ? s.waiting.slice(0, MAX_WAIT) : [],
        current: s.current && typeof s.current === "object" ? s.current : null,
        slots: Array.isArray(s.slots) ? s.slots.slice(0, MAX_SLOTS) : [],
        history: Array.isArray(s.history) ? s.history.slice(0, HISTORY) : []
      };
    } catch (err) {
      return { version: 1, paused: false, limit: MAX_WAIT, nextId: 1, waiting: [], current: null, slots: [], history: [] };
    }
  }
  function save(s) {
    try {
      LBC.runtime.kvSet(KEY, JSON.stringify(s));
      LBC.runtime.reloadPanel();
      return true;
    } catch (err) { return false; }
  }
  function findUser(list, name) {
    var key = cleanName(name).toLowerCase();
    return list.some(function (x) { return x && cleanName(x.user).toLowerCase() === key; });
  }
  function slotTickNeeded(s) {
    return s.slots.some(function (x) { return x && x.user && !x.announced && Number(x.at) > Date.now(); });
  }
  function syncTick(s) {
    try {
      if (slotTickNeeded(s)) LBC.runtime.createCallback(TICK, 60, true);
      else LBC.runtime.cancelCallback(TICK);
    } catch (err) {
      // Callback scheduling is best-effort; queue state remains saved.
      return;
    }
  }
  function position(name, s) {
    var key = cleanName(name).toLowerCase();
    for (var i = 0; i < s.waiting.length; i++) {
      if (cleanName(s.waiting[i].user).toLowerCase() === key) return i + 1;
    }
    return 0;
  }
  function publicStatus() {
    var s = read();
    var lines = [];
    if (s.current) lines.push("NOW UP: " + s.current.user);
    if (s.paused) lines.push("WAITLIST PAUSED");
    lines.push("WAITING: " + s.waiting.length + " / " + s.limit);
    s.waiting.slice(0, 8).forEach(function (x, i) { lines.push((i + 1) + ". " + x.user); });
    if (s.waiting.length > 8) lines.push("+" + (s.waiting.length - 8) + " more waiting");
    LBC.notice("🖤 AFTERDARK — VIEWER QUEUE\n" + lines.join("\n") +
      "\nJoin: !joinqueue · Leave: !leavequeue · Book a slot: !slots");
  }
  function slotsText() {
    var s = read(), now = Date.now();
    var rows = s.slots.filter(function (x) { return x && Number(x.at) > now; })
      .sort(function (a, b) { return a.at - b.at; }).slice(0, 10);
    if (!rows.length) {
      LBC.notice("No scheduled slots are currently available. Check back later.", { toUsername: "" });
      return;
    }
    LBC.notice("🗓️ AFTERDARK — AVAILABLE SLOTS\n" + rows.map(function (x) {
      return "#" + x.id + " · " + new Date(x.at).toISOString() + " · " +
        (x.user ? "BOOKED: " + x.user : "AVAILABLE") + (x.label ? " · " + x.label : "");
    }).join("\n") + "\nBook: !book 1 · Times are shown in ISO format with timezone offset.");
  }
  function join(name) {
    var s = read(), user = cleanName(name);
    if (!user) return;
    if (s.paused) { LBC.notice("The viewer queue is paused right now.", { toUsername: user }); return; }
    if (s.current && cleanName(s.current.user).toLowerCase() === user.toLowerCase()) {
      LBC.notice("You're already the active turn.", { toUsername: user }); return;
    }
    if (findUser(s.waiting, user)) {
      LBC.notice("You're already in the queue at position #" + position(user, s) + ".", { toUsername: user }); return;
    }
    if (s.waiting.length >= s.limit) {
      LBC.notice("The viewer queue is full (" + s.limit + ").", { toUsername: user }); return;
    }
    s.waiting.push({ id: s.nextId++, user: user, joinedAt: Date.now() });
    save(s);
    LBC.notice("You're in. Queue position: #" + s.waiting.length + ".", { toUsername: user });
    LBC.notice("🖤 " + user + " joined the viewer queue · " + s.waiting.length + " waiting.");
  }
  function leave(name) {
    var s = read(), user = cleanName(name), before = s.waiting.length;
    s.waiting = s.waiting.filter(function (x) { return cleanName(x.user).toLowerCase() !== user.toLowerCase(); });
    if (s.waiting.length === before) {
      LBC.notice("You're not currently waiting in the queue.", { toUsername: user }); return;
    }
    save(s);
    LBC.notice("You've left the viewer queue.", { toUsername: user });
  }
  function nextTurn() {
    var s = read();
    if (s.current) { LBC.notice(s.current.user + " is still the active turn. Use /ab queue done or skip first."); return; }
    if (!s.waiting.length) { LBC.notice("The viewer queue is empty."); return; }
    var item = s.waiting.shift();
    s.current = { id: item.id, user: item.user, startedAt: Date.now() };
    save(s);
    LBC.notice("🎤 YOU'RE UP: " + item.user + " — your turn starts now. Everyone else, hold your place.");
  }
  function closeTurn(skipped) {
    var s = read();
    if (!s.current) { LBC.notice("There isn't an active viewer turn."); return; }
    var item = s.current;
    s.history.unshift({ user: item.user, startedAt: item.startedAt, endedAt: Date.now(), result: skipped ? "skipped" : "completed" });
    s.history = s.history.slice(0, HISTORY);
    s.current = null;
    if (skipped) s.waiting.push({ id: item.id, user: item.user, joinedAt: Date.now() });
    save(s);
    LBC.notice((skipped ? "⏭️ " : "✅ ") + item.user + (skipped ? " was moved to the back of the queue." : " finished their turn."));
  }
  function addSlot(match) {
    var s = read(), iso = match[1], label = cleanLabel(match[2]);
    var at = Date.parse(iso);
    if (!isFinite(at) || at <= Date.now()) { LBC.notice("Use a future ISO date/time with timezone, e.g. /ab queue slot add 2026-11-21T20:30:00-05:00 Late slot."); return; }
    if (s.slots.length >= MAX_SLOTS) { LBC.notice("Scheduled slot list is full (" + MAX_SLOTS + ")."); return; }
    if (s.slots.some(function (x) { return x && x.at === at; })) { LBC.notice("That time slot already exists."); return; }
    var id = s.slots.reduce(function (n, x) { return Math.max(n, Number(x.id) || 0); }, 0) + 1;
    s.slots.push({ id: id, at: at, label: label, user: "", announced: false, createdAt: Date.now() });
    s.slots.sort(function (a, b) { return a.at - b.at; });
    save(s); syncTick(s);
    LBC.notice("🗓️ Slot #" + id + " added: " + new Date(at).toISOString() + (label ? " · " + label : ""));
  }
  function book(name, id) {
    var s = read(), user = cleanName(name), slot = null;
    s.slots.forEach(function (x) { if (Number(x.id) === Number(id)) slot = x; });
    if (!slot || slot.at <= Date.now()) { LBC.notice("That slot isn't available.", { toUsername: user }); return; }
    if (slot.user) { LBC.notice("That slot has already been booked.", { toUsername: user }); return; }
    if (s.slots.some(function (x) { return x.user && cleanName(x.user).toLowerCase() === user.toLowerCase(); })) {
      LBC.notice("You already have a scheduled slot. Cancel it before booking another.", { toUsername: user }); return;
    }
    slot.user = user;
    save(s); syncTick(s);
    LBC.notice("Your slot is booked for " + new Date(slot.at).toISOString() + ".", { toUsername: user });
    LBC.notice("🗓️ " + user + " booked a scheduled viewer slot.");
  }
  function cancelBooking(name) {
    var s = read(), user = cleanName(name), found = false;
    s.slots.forEach(function (x) {
      if (x.user && cleanName(x.user).toLowerCase() === user.toLowerCase()) { x.user = ""; x.announced = false; found = true; }
    });
    if (!found) { LBC.notice("You don't have a scheduled slot to cancel.", { toUsername: user }); return; }
    save(s); syncTick(s);
    LBC.notice("Your scheduled slot was cancelled.", { toUsername: user });
  }
  function adminHelp() {
    LBC.notice("QUEUE CONTROLS\n/ab queue status · next · done · skip · pause · resume · clear · announce · limit 25\n/ab queue slot add 2026-11-21T20:30:00-05:00 Label · slot remove 1 · slot list");
  }
  function adminCommand(body) {
    var s = read(), low = body.toLowerCase(), m;
    if (low === "/ab queue" || low === "/ab queue status") { publicStatus(); return; }
    if (low === "/ab queue next") { nextTurn(); return; }
    if (low === "/ab queue done") { closeTurn(false); return; }
    if (low === "/ab queue skip") { closeTurn(true); return; }
    if (low === "/ab queue pause") { s.paused = true; save(s); LBC.notice("Viewer queue paused. Current turn is unchanged."); return; }
    if (low === "/ab queue resume") { s.paused = false; save(s); LBC.notice("Viewer queue resumed."); return; }
    if (low === "/ab queue clear") { s.waiting = []; s.current = null; save(s); LBC.notice("Waitlist cleared and active turn closed. Scheduled bookings were preserved."); return; }
    if (low === "/ab queue announce") { publicStatus(); return; }
    if ((m = low.match(/^\/ab queue limit\s+([1-9][0-9]?)$/))) {
      var n = Number(m[1]);
      if (n > MAX_WAIT) { LBC.notice("Queue limit cannot exceed " + MAX_WAIT + "."); return; }
      s.limit = n; s.waiting = s.waiting.slice(0, n); save(s);
      LBC.notice("Queue capacity set to " + n + "."); return;
    }
    if ((m = body.match(/^\/ab queue slot add\s+(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2}))(?:\s+(.+))?$/i))) { addSlot(m); return; }
    if ((m = low.match(/^\/ab queue slot remove\s+([1-9][0-9]{0,3})$/))) {
      var id = Number(m[1]), old = s.slots.length;
      s.slots = s.slots.filter(function (x) { return Number(x.id) !== id; });
      if (s.slots.length === old) { LBC.notice("Slot not found."); return; }
      save(s); syncTick(s); LBC.notice("Scheduled slot #" + id + " removed."); return;
    }
    if (low === "/ab queue slot list") { slotsText(); return; }
    adminHelp();
  }
  function onChatMessage(body, username, isOwner) {
    var text = String(body || "").trim(), low = text.toLowerCase(), m;
    if (isOwner && low.indexOf("/ab queue") === 0) { adminCommand(text); return; }
    if (LBC.getSetting("viewerQueueEnabled", true) === false) { if (/^(!queue|!joinqueue|!leavequeue|!slots|!book\s|!cancelbooking)/i.test(low)) LBC.notice("The viewer queue is currently disabled.", { toUsername: cleanName(username) }); return; }
    if (low === "!queue") { publicStatus(); return; }
    if (low === "!joinqueue") { join(username); return; }
    if (low === "!leavequeue") { leave(username); return; }
    if (low === "!slots") { slotsText(); return; }
    if ((m = low.match(/^!book\s+([1-9][0-9]{0,3})$/))) { book(username, Number(m[1])); return; }
    if (low === "!cancelbooking") { cancelBooking(username); return; }
  }
  function onCallback(label) {
    if (label !== TICK) return;
    var s = read(), now = Date.now(), changed = false;
    s.slots.forEach(function (x) {
      if (x && x.user && !x.announced && x.at > now && x.at - now <= 5 * 60 * 1000) {
        x.announced = true; changed = true;
        LBC.notice("⏰ SCHEDULED TURN IN 5 MINUTES: " + x.user + (x.label ? " · " + x.label : "") + ".");
        LBC.notice(x.user + ", your booked slot is coming up. Be ready.");
      }
    });
    if (changed) save(s);
    if (!slotTickNeeded(s)) LBC.runtime.cancelCallback(TICK);
  }
  function onAppStart() { syncTick(read()); }

  LBC.viewerQueue = {
    version: "1.0",
    status: function () {
      var s = read();
      return { paused: s.paused, waiting: s.waiting.length, limit: s.limit,
        current: s.current ? s.current.user : null,
        bookedSlots: s.slots.filter(function (x) { return !!x.user; }).length };
    }
  };
  LBC.gameLibrary.register("advanced-viewer-queue", {
    onChatMessage: onChatMessage,
    onCallback: onCallback,
    onAppStart: onAppStart
  });
}());




/* AFTERDARK BROTHERHOOD — UNIFIED LOYALTY + PERMANENT ROOM VIP */
(function () {
  "use strict";
  var LOYALTY_KEY = "lbc_ab_loyalty_activity_v1";
  var SESSION_PREFIX = "lbc_ab_watch_session_";
  var VIP_KEY = "lbc_ab_vip_members_v1";
  var WATCH_INTERVAL_SECONDS = 300;
  var CHAT_COOLDOWN_SECONDS = 600;
  var DAILY_VISIT_POINTS = 2;
  var WATCH_POINTS_PER_INTERVAL = 1;
  var CHAT_POINTS = 1;
  function tiers() {
    var curious = Math.max(1, Math.floor(Number(LBC.getSetting("vipCuriousThresholdUsd", 50)) || 50));
    var tease = Math.max(curious + 1, Math.floor(Number(LBC.getSetting("vipLittleTeaseThresholdUsd", 100)) || 100));
    var habit = Math.max(tease + 1, Math.floor(Number(LBC.getSetting("vipBadHabitThresholdUsd", 250)) || 250));
    var favorite = Math.max(habit + 1, Math.floor(Number(LBC.getSetting("vipHouseFavoriteThresholdUsd", 500)) || 500));
    var obsession = Math.max(favorite + 1, Math.floor(Number(LBC.getSetting("vipObsessionThresholdUsd", 1000)) || 1000));
    var royalty = Math.max(obsession + 1, Math.floor(Number(LBC.getSetting("vipRoyaltyThresholdUsd", 5000)) || 5000));
    return [
      { usd: royalty, name: "Brotherhood Royalty" },
      { usd: obsession, name: "The Obsession" },
      { usd: favorite, name: "House Favorite" },
      { usd: habit, name: "Bad Habit" },
      { usd: tease, name: "Little Tease" },
      { usd: curious, name: "The Curious" }
    ];
  }
  function clean(value) { return String(value || "").replace(/^@/, "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0,25); }
  function keyName(value) { return clean(value).toLowerCase(); }
  function read(key, fallback) {
    try { var raw=LBC.runtime.kvGet(key,""); return raw ? JSON.parse(raw) : fallback; } catch(e) { return fallback; }
  }
  function write(key, value) { try { return LBC.runtime.kvSet(key,JSON.stringify(value)); } catch(e) { return false; } }
  function activity() {
    var s=read(LOYALTY_KEY,{chat:{},daily:{},sessions:[]});
    if(!s||typeof s!=="object") s={chat:{},daily:{}};
    if(!s.chat) s.chat={}; if(!s.daily) s.daily={}; if(!Array.isArray(s.sessions)) s.sessions=[]; return s;
  }
  function award(name, points, reason, id) {
    return !!(LBC.rewards && LBC.rewards.award && LBC.rewards.award(name,points,reason,id));
  }
  function dayKey() { return new Date().toISOString().slice(0,10); }
  function enter(username) {
    if (LBC.getSetting("loyaltyEnabled", true) === false) return;
    var name=clean(username), k=keyName(username), now=Math.floor(Date.now()/1000);
    if(!name || k===keyName(LBC.runtime.kvGet("lbc_room_owner",""))) return;
    var sessionKey=SESSION_PREFIX+k;
    var existing=Number(LBC.runtime.kvGet(sessionKey,"0"))||0;
    var s=activity();
    if(!existing) { LBC.runtime.kvSet(sessionKey,String(now)); if(s.sessions.indexOf(k)<0) s.sessions.push(k); write(LOYALTY_KEY,s); }
    var today=dayKey();
    if(s.daily[k]!==today) {
      var dailyPoints=Math.max(0,Math.min(20,Math.floor(Number(LBC.getSetting("dailyVisitPoints", DAILY_VISIT_POINTS))||0)));
      if(dailyPoints>0 && award(name,dailyPoints,"Daily room visit","loyalty:daily:"+k+":"+today)) {
        s.daily[k]=today; write(LOYALTY_KEY,s);
      }
    }
  }
  function exit(username) {
    if (LBC.getSetting("loyaltyEnabled", true) === false) return;
    var name=clean(username), k=keyName(username);
    if(!name) return;
    var sessionKey=SESSION_PREFIX+k;
    var started=Number(LBC.runtime.kvGet(sessionKey,"0"))||0;
    if(!started) return;
    LBC.runtime.kvSet(sessionKey,"");
    var sessionState=activity(); sessionState.sessions=sessionState.sessions.filter(function(x){return x!==k;}); write(LOYALTY_KEY,sessionState);
    var elapsed=Math.max(0,Math.min(86400,Math.floor(Date.now()/1000)-started));
    var intervals=Math.floor(elapsed/WATCH_INTERVAL_SECONDS);
    if(intervals>0) {
      var watchPoints=Math.max(0,Math.min(20,Math.floor(Number(LBC.getSetting("watchPointsPerFiveMinutes", WATCH_POINTS_PER_INTERVAL))||0)));
      var points=Math.min(5760,intervals*watchPoints);
      award(name,points,"Verified room viewing time","loyalty:watch:"+k+":"+started);
    }
  }
  function resetSessions() {
    var s=activity();
    s.sessions.forEach(function(k){ LBC.runtime.kvSet(SESSION_PREFIX+k,""); });
    s.sessions=[]; write(LOYALTY_KEY,s);
  }
  function chat(username, body) {
    var name=clean(username), k=keyName(username), text=String(body||"").trim();
    if(LBC.getSetting("loyaltyEnabled", true) === false) return;
    if(!name || text.length<12 || text.split(/\s+/).length<3 || /^(!|\/)/.test(text)) return;
    var chatPoints=Math.max(0,Math.min(20,Math.floor(Number(LBC.getSetting("meaningfulChatPoints", CHAT_POINTS))||0)));
    var cooldown=Math.max(1,Math.min(1440,Math.floor(Number(LBC.getSetting("meaningfulChatCooldownMinutes", 10))||10)))*60;
    if(chatPoints<1) return;
    var s=activity(), now=Math.floor(Date.now()/1000), last=Number(s.chat[k])||0;
    if(now-last<cooldown) return;
    if(award(name,chatPoints,"Meaningful chat engagement","loyalty:chat:"+k+":"+now)) {
      s.chat[k]=now; write(LOYALTY_KEY,s);
    }
  }
  function vipState() {
    var v=read(VIP_KEY,{members:{},events:[]});
    if(!v||typeof v!=="object") v={members:{},events:[]};
    if(!v.members) v.members={}; if(!Array.isArray(v.events)) v.events=[];
    return v;
  }
  function tierFor(usd) {
    var list=tiers(); for(var i=0;i<list.length;i++) if(usd>=list[i].usd) return list[i].name;
    return "Not yet VIP";
  }
  function summary(username) {
    var v=vipState(), p=v.members[keyName(username)]||{username:clean(username),tokens:0,usd:0,firstTipAt:0,lastTipAt:0};
    return {username:p.username||clean(username),tokens:Number(p.tokens)||0,usd:Number(p.usd)||0,tier:tierFor(Number(p.usd)||0)};
  }
  function recordTip(username,tokens,eventId) {
    var name=clean(username), amount=Math.floor(Number(tokens)||0);
    if(!name || amount<1) return false;
    var v=vipState(), now=Math.floor(Date.now()/1000);
    var id=String(eventId||"").slice(0,100);
    if(!id) id="fallback:"+keyName(name)+":"+amount+":"+now;
    if(v.events.indexOf(id)>=0) return false;
    var k=keyName(name), p=v.members[k]||{username:name,tokens:0,usd:0,firstTipAt:now,lastTipAt:0};
    p.username=name; p.tokens=(Number(p.tokens)||0)+amount;
    p.usd=Math.round((Number(p.tokens)*0.05)*100)/100;
    p.lastTipAt=now;
    v.members[k]=p; v.events.push(id);
    if(v.events.length>500) v.events=v.events.slice(-500);
    return write(VIP_KEY,v)!==false;
  }
  function showVip(username,viewer) {
    var s=summary(username);
    LBC.notice("🖤 ROOM VIP — "+s.username+"\nTier: "+s.tier+"\nLifetime room tips: $"+s.usd.toFixed(2)+" ("+s.tokens+" tokens)\nVIP status is permanent.",{toUsername:clean(viewer)});
  }
  function adminStatus() {
    var v=vipState(), names=Object.keys(v.members), total=0;
    names.forEach(function(k){total+=Number(v.members[k].usd)||0;});
    return {members:names.filter(function(k){return (Number(v.members[k].usd)||0)>=tiers()[tiers().length-1].usd;}).length,totalUsd:Math.round(total*100)/100};
  }
  function onChatMessage(body,username,isOwner) {
    var text=String(body||"").trim(), lower=text.toLowerCase(), m;
    if((m=lower.match(/^!vip(?:\s+@?([a-z0-9_-]{1,25}))?$/))) { showVip(m[1]||username,username); return; }
    if(!isOwner && !/^\//.test(text)) chat(username,text);
  }
  LBC.loyalty={version:"2.0",enter:enter,exit:exit,chat:chat,resetSessions:resetSessions,settings:{
    watchPointsPerFiveMinutes:WATCH_POINTS_PER_INTERVAL,chatPoints:CHAT_POINTS,chatCooldownSeconds:CHAT_COOLDOWN_SECONDS,dailyVisitPoints:DAILY_VISIT_POINTS
  }};
  LBC.vip={version:"1.0",summary:summary,recordTip:recordTip,tiers:function(){return tiers();},adminStatus:adminStatus};
  LBC.gameLibrary.register("unified-loyalty-vip",{onChatMessage:onChatMessage});
}());


/*
 * AFTERDARK BROTHERHOOD — VIEWER RETENTION
 * Persistent visit recognition, milestone notices, and membership anniversaries.
 * Uses a separate KV namespace; does not alter loyalty points or VIP totals.
 */
(function () {
  "use strict";
  var PREFIX = "lbc_ab_retention_v1_";
  var MILESTONES = [5, 10, 25, 50, 100];
  var REJOIN_COOLDOWN = 1800;
  function clean(value) {
    return String(value || "").replace(/^@/, "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 25);
  }
  function key(value) { return PREFIX + clean(value).toLowerCase(); }
  function read(value) {
    try {
      var raw = LBC.runtime.kvGet(key(value), "");
      var p = raw ? JSON.parse(raw) : {};
      return {
        username: clean(value),
        visits: Math.max(0, Math.floor(Number(p.visits) || 0)),
        firstVisitAt: Math.max(0, Math.floor(Number(p.firstVisitAt) || 0)),
        lastVisitAt: Math.max(0, Math.floor(Number(p.lastVisitAt) || 0)),
        lastMilestone: Math.max(0, Math.floor(Number(p.lastMilestone) || 0)),
        lastAnniversaryYear: Math.max(0, Math.floor(Number(p.lastAnniversaryYear) || 0))
      };
    } catch (err) {
      return { username: clean(value), visits: 0, firstVisitAt: 0, lastVisitAt: 0, lastMilestone: 0, lastAnniversaryYear: 0 };
    }
  }
  function save(p) {
    try { return LBC.runtime.kvSet(key(p.username), JSON.stringify(p)) !== false; }
    catch (err) { return false; }
  }
  function dateLabel(timestamp) {
    if (!timestamp) return "Unknown";
    return new Date(timestamp * 1000).toISOString().slice(0, 10);
  }
  function notify(message, username) {
    var publicMode = LBC.getSetting("retentionPublicRecognition", false) === true;
    if (publicMode) LBC.notice(message);
    else LBC.notice(message, { toUsername: clean(username) });
  }
  function enter(username) {
    if (LBC.getSetting("retentionEnabled", true) === false) return;
    var name = clean(username);
    if (!name || name.toLowerCase() === clean(LBC.runtime.kvGet("lbc_room_owner", "")).toLowerCase()) return;
    var now = Math.floor(Date.now() / 1000);
    var p = read(name);
    if (p.lastVisitAt && now - p.lastVisitAt < REJOIN_COOLDOWN) return;
    var isFirst = p.visits === 0;
    var gapDays = p.lastVisitAt ? Math.floor((now - p.lastVisitAt) / 86400) : 0;
    p.visits += 1;
    if (!p.firstVisitAt) p.firstVisitAt = now;
    p.lastVisitAt = now;
    save(p);

    if (isFirst && LBC.getSetting("retentionFirstVisitMessage", true) !== false) {
      notify("🖤 First time in the AFTERDARK BROTHERHOOD, " + name + "? Welcome in. Make yourself comfortable.", name);
    } else if (!isFirst && gapDays >= 7 && LBC.getSetting("retentionReturnRecognition", true) !== false) {
      notify("🖤 Look who crawled back in. Welcome home, " + name + ".", name);
    }

    if (MILESTONES.indexOf(p.visits) >= 0 && p.lastMilestone < p.visits &&
        LBC.getSetting("retentionMilestoneRecognition", true) !== false) {
      p.lastMilestone = p.visits;
      save(p);
      notify("🖤 " + name + " just hit " + p.visits + " visits with the AFTERDARK BROTHERHOOD. A familiar face.", name);
    }

    if (p.firstVisitAt && !isFirst && LBC.getSetting("retentionAnniversaryRecognition", true) !== false) {
      var first = new Date(p.firstVisitAt * 1000);
      var today = new Date(now * 1000);
      var anniversary = first.getUTCMonth() === today.getUTCMonth() && first.getUTCDate() === today.getUTCDate();
      var year = today.getUTCFullYear();
      if (anniversary && year > p.lastAnniversaryYear) {
        p.lastAnniversaryYear = year;
        save(p);
        notify("🖤 " + name + " has been part of the AFTERDARK BROTHERHOOD for another year. Respect.", name);
      }
    }
  }
  function summary(username) {
    var p = read(username);
    return {
      username: p.username,
      visits: p.visits,
      firstVisitAt: p.firstVisitAt,
      lastVisitAt: p.lastVisitAt,
      memberSince: dateLabel(p.firstVisitAt),
      daysSinceLastVisit: p.lastVisitAt ? Math.max(0, Math.floor((Date.now() / 1000 - p.lastVisitAt) / 86400)) : null
    };
  }
  function onChatMessage(body, username, isOwner) {
    var text = String(body || "").trim().toLowerCase();
    var match = text.match(/^!visits(?:\s+@?([a-z0-9_-]{1,25}))?$/);
    if (match) {
      var target = clean(match[1] || username);
      var s = summary(target);
      LBC.notice("🖤 BROTHERHOOD VISITS — " + s.username + "\nRecorded visits: " + s.visits +
        "\nMember since: " + s.memberSince, { toUsername: clean(username) });
      return;
    }
    if (isOwner && text === "/ab retention status") {
      LBC.notice("VIEWER RETENTION: " + (LBC.getSetting("retentionEnabled", true) === false ? "OFF" : "ON") +
        "\nPublic recognition: " + (LBC.getSetting("retentionPublicRecognition", false) === true ? "ON" : "OFF") +
        "\nMilestones: " + MILESTONES.join(", ") + " visits.");
    }
  }
  var originalEnter = LBC.loyalty && LBC.loyalty.enter;
  if (typeof originalEnter === "function" && !originalEnter.__retentionWrapped) {
    var wrappedEnter = function (username) {
      originalEnter(username);
      enter(username);
    };
    wrappedEnter.__retentionWrapped = true;
    LBC.loyalty.enter = wrappedEnter;
  }
  LBC.retention = { version: "1.0", enter: enter, summary: summary, milestones: MILESTONES.slice() };
  if (LBC.gameLibrary) LBC.gameLibrary.register("viewer-retention", { onChatMessage: onChatMessage });
}());


/* AFTERDARK BROTHERHOOD — ONE WORD STORY
 * Cooperative room game; each viewer contributes one word to a shared story.
 * Uses the existing Game Library, timer callbacks, and loyalty participation award.
 */
(function () {
  "use strict";
  if (!LBC.gameLibrary || LBC.__oneWordStoryInstalled) return;
  LBC.__oneWordStoryInstalled = true;
  var KEY = "lbc_ab_one_word_story_v1";
  var TIMER = "lbc_ab_one_word_story_timeout";
  var DURATION = 120, MAX_WORDS = 15, state = null;
  function cleanName(v) { return String(v || "someone").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 25) || "someone"; }
  function cleanWord(v) { var w = String(v || "").trim(); return /^[A-Za-z][A-Za-z'-]{0,19}$/.test(w) ? w : ""; }
  function read() {
    try { var raw = LBC.runtime.kvGet(KEY, ""), p = raw ? JSON.parse(raw) : null; return p && p.active === true && Array.isArray(p.words) ? p : null; }
    catch (err) { return null; }
  }
  function save() { LBC.runtime.kvSet(KEY, JSON.stringify(state)); }
  function finish(reason) {
    if (!state || !state.active) return;
    var done = state; done.active = false; save();
    LBC.runtime.cancelCallback(TIMER);
    LBC.gameLibrary.release("one-word-story");
    var story = done.words.map(function (x) { return x.word; }).join(" ");
    LBC.notice("📖 AFTERDARK BROTHERHOOD — THE ROOM WROTE THIS\n" +
      (story || "The room collectively chose silence. Honestly, fair.") +
      "\n\nContributors: " + done.words.length + "/" + MAX_WORDS +
      (reason === "full" ? "\nThe story filled up." : reason === "timeout" ? "\nTime ran out." : "\nThe round was closed."));
    state = null; LBC.runtime.kvSet(KEY, ""); LBC.runtime.reloadPanel();
  }
  function schedule(seconds) {
    state.endsAt = Math.floor(Date.now() / 1000) + seconds; save();
    LBC.runtime.cancelCallback(TIMER); LBC.runtime.createCallback(TIMER, seconds, false);
  }
  function legacyBusy() {
    var keys=["lbc_v1_game","lbc_m3_higher_lower","lbc_m3_trivia_state"];
    for(var i=0;i<keys.length;i++) {
      try { var raw=LBC.runtime.kvGet(keys[i],""); if(raw && JSON.parse(raw).active===true) return true; }
      catch(err) { /* Ignore malformed legacy state. */ }
    }
    return false;
  }
  function start() {
    if (LBC.gameLibrary.isBusy() || legacyBusy()) { LBC.notice("Another game is already running. Finish it before starting One Word Story."); return; }
    if (!LBC.gameLibrary.claim("one-word-story", "One Word Story")) return;
    state = {active:true,words:[],contributors:{},startedAt:Math.floor(Date.now()/1000),endsAt:0};
    schedule(DURATION);
    LBC.notice("📖 ONE WORD STORY IS LIVE\nThe room writes one ridiculous story together. Each viewer gets ONE word.\nSend !addword followed by a single word. 15 contributors maximum · 2 minutes.\nNo tips, purchases, or points are needed to join.");
    LBC.runtime.reloadPanel();
  }
  function contribute(username, raw) {
    if (!state || !state.active) { LBC.notice("There isn't a One Word Story round running.",{toUsername:cleanName(username)}); return; }
    var word=cleanWord(raw), name=cleanName(username), key=name.toLowerCase();
    if (!word) { LBC.notice("Use one word containing letters only (up to 20 characters).",{toUsername:name}); return; }
    if (state.contributors[key]) { LBC.notice("You already added your word. Let someone else steer this disaster.",{toUsername:name}); return; }
    state.contributors[key]=true; state.words.push({username:name,word:word}); save();
    if (LBC.rewards) LBC.rewards.award(name,1,"One Word Story participation","play:one-word-story:"+state.startedAt+":"+key);
    LBC.notice("🖤 "+name+" added word "+state.words.length+"/"+MAX_WORDS+".");
    if(state.words.length>=MAX_WORDS) finish("full"); else LBC.runtime.reloadPanel();
  }
  function onChatMessage(body, username, isOwner) {
    var t=String(body||"").trim(), lower=t.toLowerCase(), m;
    if(isOwner && lower==="/ab story start"){start();return;}
    if(isOwner && lower==="/ab story stop"){state=read(); if(state&&state.active)finish("manual");else LBC.notice("One Word Story isn't running.");return;}
    if(lower==="!story"){
      var current=state||read();
      if(!current) LBC.notice("No One Word Story is running. The room is waiting for its opening sentence.",{toUsername:cleanName(username)});
      else LBC.notice("📖 ONE WORD STORY · "+current.words.length+"/"+MAX_WORDS+" words · "+Math.max(0,current.endsAt-Math.floor(Date.now()/1000))+"s left. Add yours with !addword <one word>.",{toUsername:cleanName(username)});
      return;
    }
    if((m=t.match(/^!addword\s+(.+)$/i))){if(!state)state=read();contribute(username,m[1]);}
  }
  function onCallback(label){if(label!==TIMER)return;if(!state)state=read();if(state&&state.active)finish("timeout");}
  var recovered=false;
  function onAppStart(){
    if(recovered)return;recovered=true;state=read();if(!state)return;
    var remaining=state.endsAt-Math.floor(Date.now()/1000);
    if(remaining<=0){finish("timeout");return;}
    if(!LBC.gameLibrary.claim("one-word-story","One Word Story")){finish("manual");return;}
    LBC.runtime.cancelCallback(TIMER);LBC.runtime.createCallback(TIMER,remaining,false);
  }
  LBC.gameLibrary.register("one-word-story",{onChatMessage:onChatMessage,onCallback:onCallback,onAppStart:onAppStart});
  LBC.oneWordStory={version:"1.0",status:function(){return state||read();}};
}());


/* AFTERDARK BROTHERHOOD — AFTERDARK DARE DECK
 * Opt-in room prompt activity. One short response per viewer, timed reveal.
 * No paid entry, tips, or purchases; existing game lock prevents overlap.
 */
(function () {
  "use strict";
  if (!LBC.gameLibrary || LBC.__afterdarkDareDeckInstalled) return;
  LBC.__afterdarkDareDeckInstalled = true;
  var KEY="lbc_ab_afterdark_dare_deck_v1";
  var TIMER="lbc_ab_afterdark_dare_deck_timeout";
  var DURATION=75, MAX_ENTRIES=12, MAX_RESPONSE=120, state=null;
  var PROMPTS=[
    "Give the room your best dangerously charming one-line introduction.",
    "Describe your most questionable green flag in one sentence.",
    "Write a six-word scene that belongs in a very bad decision.",
    "What tiny thing instantly makes someone more attractive?",
    "Give us the title of your imaginary after-hours memoir.",
    "Describe your ideal troublemaker in three words.",
    "What's the smoothest terrible pickup line you can invent?",
    "Name a song that would play during your dramatic entrance.",
    "Confess a harmless guilty pleasure in one sentence.",
    "Give the room a fictional warning label for your personality.",
    "What is your most impressive useless talent?",
    "Write the opening line of a scandalous fictional mystery.",
    "Name the character each host would play in a late-night heist.",
    "Give the hosts one ridiculous thing to argue over like it matters.",
    "Write the stage directions for the moment both hosts realize chat was right."
  ];
  function cleanName(v){return String(v||"someone").replace(/[^A-Za-z0-9_-]/g,"").slice(0,25)||"someone";}
  function cleanResponse(v){return String(v||"").replace(/[\r\n\t]/g," ").replace(/\s+/g," ").trim().slice(0,MAX_RESPONSE);}
  function read(){
    try{var raw=LBC.runtime.kvGet(KEY,""),p=raw?JSON.parse(raw):null;return p&&p.active===true&&Array.isArray(p.entries)?p:null;}
    catch(err){return null;}
  }
  function save(){LBC.runtime.kvSet(KEY,JSON.stringify(state));}
  function legacyBusy(){
    var keys=["lbc_v1_game","lbc_m3_higher_lower","lbc_m3_trivia_state","lbc_ab_one_word_story_v1","lbc_afterhours_game_state"];
    for(var i=0;i<keys.length;i++){
      try{var raw=LBC.runtime.kvGet(keys[i],"");if(raw&&JSON.parse(raw).active===true)return true;}
      catch(err){/* Ignore malformed legacy state. */}
    }
    return false;
  }
  function finish(reason){
    if(!state||!state.active)return;
    var done=state;done.active=false;save();
    LBC.runtime.cancelCallback(TIMER);
    LBC.gameLibrary.release("afterdark-dare-deck");
    var lines=done.entries.map(function(e,i){return (i+1)+". "+e.username+": "+e.response;});
    LBC.notice("🖤 AFTERDARK DARE DECK — THE ROOM ANSWERED\n"+
      done.prompt+"\n\n"+(lines.length?lines.join("\n"):"Nobody took the dare this round.")+
      "\n\n"+lines.length+"/"+MAX_ENTRIES+" responses"+
      (reason==="full"?" · Deck filled":reason==="timeout"?" · Time's up":" · Round closed"));
    state=null;LBC.runtime.kvSet(KEY,"");LBC.runtime.reloadPanel();
  }
  function start(){
    if(LBC.gameLibrary.isBusy()||legacyBusy()){LBC.notice("Another game is already running. Finish that round before opening the Dare Deck.");return;}
    if(!LBC.gameLibrary.claim("afterdark-dare-deck","Afterdark Dare Deck"))return;
    state={active:true,prompt:PROMPTS[Math.floor(Math.random()*PROMPTS.length)],entries:[],players:{},startedAt:Math.floor(Date.now()/1000),endsAt:0};
    state.endsAt=Math.floor(Date.now()/1000)+DURATION;save();
    LBC.runtime.cancelCallback(TIMER);LBC.runtime.createCallback(TIMER,DURATION,false);
    LBC.notice("🖤 AFTERDARK DARE DECK IS OPEN\n"+state.prompt+
      "\nYou have 75 seconds. Drop one short response with !dareanswer <your response>. One entry per viewer, first 12 only. Participation is free.");
    LBC.runtime.reloadPanel();
  }
  function submit(username,raw){
    if(!state||!state.active){LBC.notice("The Dare Deck isn't open right now. Type !dare to check.",{toUsername:cleanName(username)});return;}
    var name=cleanName(username),key=name.toLowerCase(),response=cleanResponse(raw);
    if(!response){LBC.notice("Add a response after !dareanswer.",{toUsername:name});return;}
    if(state.players[key]){LBC.notice("You've already taken this dare. Let someone else have the spotlight.",{toUsername:name});return;}
    if(state.entries.length>=MAX_ENTRIES){LBC.notice("This round has reached its 12-response limit.",{toUsername:name});return;}
    state.players[key]=true;state.entries.push({username:name,response:response});save();
    if(LBC.rewards)LBC.rewards.award(name,1,"Afterdark Dare Deck participation","play:afterdark-dare:"+state.startedAt+":"+key);
    LBC.notice("🖤 "+name+" took the dare · "+state.entries.length+"/"+MAX_ENTRIES+".");
    if(state.entries.length>=MAX_ENTRIES)finish("full");else LBC.runtime.reloadPanel();
  }
  function onChatMessage(body,username,isOwner){
    var t=String(body||"").trim(),low=t.toLowerCase(),m;
    if(isOwner&&low==="/ab dare start"){start();return;}
    if(isOwner&&low==="/ab dare stop"){state=read(); if(state&&state.active)finish("manual");else LBC.notice("The Dare Deck isn't running.");return;}
    if(low==="!dare"){
      var current=state||read();
      if(!current)LBC.notice("The Afterdark Dare Deck is closed. Wait for the next round.",{toUsername:cleanName(username)});
      else LBC.notice("🖤 AFTERDARK DARE DECK · "+current.entries.length+"/"+MAX_ENTRIES+" responses · "+Math.max(0,current.endsAt-Math.floor(Date.now()/1000))+"s left\n"+current.prompt+"\nRespond with !dareanswer <your response>.",{toUsername:cleanName(username)});
      return;
    }
    if((m=t.match(/^!dareanswer\s+(.+)$/i))){if(!state)state=read();submit(username,m[1]);}
  }
  function onCallback(label){if(label!==TIMER)return;if(!state)state=read();if(state&&state.active)finish("timeout");}
  var recovered=false;
  function onAppStart(){
    if(recovered)return;recovered=true;state=read();if(!state)return;
    var remaining=state.endsAt-Math.floor(Date.now()/1000);
    if(remaining<=0){finish("timeout");return;}
    if(!LBC.gameLibrary.claim("afterdark-dare-deck","Afterdark Dare Deck")){finish("manual");return;}
    LBC.runtime.cancelCallback(TIMER);LBC.runtime.createCallback(TIMER,remaining,false);
  }
  LBC.afterdarkDareDeck={version:"1.0",status:function(){return state||read();},prompts:PROMPTS.slice()};
  LBC.gameLibrary.register("afterdark-dare-deck",{onChatMessage:onChatMessage,onCallback:onCallback,onAppStart:onAppStart});
}());


/* AFTERDARK BROTHERHOOD — CAPTION CLASH
 * Free-entry room caption contest. Viewers submit one caption; the owner
 * selects the winner. Uses the shared game lock, timer, rewards and recovery.
 */
(function () {
  "use strict";
  if (!LBC.gameLibrary || LBC.__captionClashInstalled) return;
  LBC.__captionClashInstalled = true;
  var KEY = "lbc_ab_caption_clash_v1";
  var TIMER = "lbc_ab_caption_clash_timeout";
  var DURATION = 90, MAX_ENTRIES = 12, MAX_CAPTION = 140, state = null;
  var PROMPTS = [
    "The group chat after someone says: 'I have an idea.'",
    "A sign you absolutely should not ignore at 2 AM.",
    "The official slogan for a spectacularly bad decision.",
    "The first line of a reality show nobody asked for.",
    "What the bouncer says when the night gets interesting.",
    "The caption under a photo that should have stayed private.",
    "The name of a club with a very questionable reputation.",
    "The one sentence that guarantees the night gets chaotic."
  ];
  function cleanName(v) { return String(v || "someone").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 25) || "someone"; }
  function cleanCaption(v) { return String(v || "").replace(/[\r\n\t]/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_CAPTION); }
  function read() {
    try {
      var raw = LBC.runtime.kvGet(KEY, ""), p = raw ? JSON.parse(raw) : null;
      return p && p.active === true && Array.isArray(p.entries) && p.players && typeof p.players === "object" ? p : null;
    } catch (err) { return null; }
  }
  function save() { LBC.runtime.kvSet(KEY, JSON.stringify(state)); }
  function finish(reason, winner) {
    if (!state || !state.active) return;
    var done = state;
    done.active = false;
    if (winner) done.winner = cleanName(winner);
    save();
    LBC.runtime.cancelCallback(TIMER);
    LBC.gameLibrary.release("caption-clash");
    if (winner && LBC.rewards) {
      LBC.rewards.award(done.winner, 5, "Caption Clash win", "play:caption-clash-win:" + done.startedAt + ":" + done.winner.toLowerCase());
    }
    var entries = done.entries.map(function (e, i) {
      return (i + 1) + ". " + e.username + ": " + e.caption + (winner && e.username.toLowerCase() === done.winner.toLowerCase() ? "  ★ WINNER" : "");
    });
    LBC.notice("🖤 AFTERDARK BROTHERHOOD — CAPTION CLASH\n" + done.prompt + "\n\n" +
      (entries.length ? entries.join("\n") : "Nobody entered this round.") +
      (winner ? "\n\n🏆 " + done.winner + " wins 5 loyalty points." : "\n\nRound closed · " + entries.length + "/" + MAX_ENTRIES + " entries."));
    state = null;
    LBC.runtime.kvSet(KEY, "");
    LBC.runtime.reloadPanel();
  }
  function legacyBusy() {
    var keys = ["lbc_v1_game", "lbc_m3_higher_lower", "lbc_m3_trivia_state", "lbc_ab_one_word_story_v1", "lbc_ab_afterdark_dare_deck_v1", "lbc_afterhours_game_state"];
    for (var i = 0; i < keys.length; i++) {
      try { var raw = LBC.runtime.kvGet(keys[i], ""); if (raw && JSON.parse(raw).active === true) return true; }
      catch (err) { /* Ignore malformed legacy state. */ }
    }
    return false;
  }
  function start() {
    if (LBC.gameLibrary.isBusy() || legacyBusy()) { LBC.notice("Another game is already running. Finish that round before starting Caption Clash."); return; }
    if (!LBC.gameLibrary.claim("caption-clash", "Caption Clash")) return;
    state = { active: true, prompt: PROMPTS[Math.floor(Math.random() * PROMPTS.length)], entries: [], players: {}, startedAt: Math.floor(Date.now() / 1000), endsAt: 0 };
    state.endsAt = Math.floor(Date.now() / 1000) + DURATION;
    save();
    LBC.runtime.cancelCallback(TIMER);
    LBC.runtime.createCallback(TIMER, DURATION, false);
    LBC.notice("🖤 CAPTION CLASH IS LIVE\n" + state.prompt +
      "\nYou have 90 seconds. Submit one caption with !caption <your caption>. First 12 entries only. The host picks the winner.");
    LBC.runtime.reloadPanel();
  }
  function submit(username, raw) {
    if (!state || !state.active) { LBC.notice("Caption Clash is closed. Wait for the next round.", { toUsername: cleanName(username) }); return; }
    var name = cleanName(username), key = name.toLowerCase(), caption = cleanCaption(raw);
    if (!caption) { LBC.notice("Add your caption after !caption.", { toUsername: name }); return; }
    if (state.players[key]) { LBC.notice("You already entered this Caption Clash round.", { toUsername: name }); return; }
    if (state.entries.length >= MAX_ENTRIES) { LBC.notice("This round has reached its 12-entry limit.", { toUsername: name }); return; }
    state.players[key] = true;
    state.entries.push({ username: name, caption: caption });
    save();
    if (LBC.rewards) LBC.rewards.award(name, 1, "Caption Clash participation", "play:caption-clash:" + state.startedAt + ":" + key);
    LBC.notice("🖤 " + name + " entered Caption Clash · " + state.entries.length + "/" + MAX_ENTRIES + ".");
    LBC.runtime.reloadPanel();
  }
  function onChatMessage(body, username, isOwner) {
    var t = String(body || "").trim(), low = t.toLowerCase(), m;
    if (isOwner && low === "/ab caption start") { start(); return; }
    if (isOwner && low === "/ab caption stop") {
      state = read();
      if (state && state.active) finish("manual");
      else LBC.notice("Caption Clash isn't running.");
      return;
    }
    if (isOwner && (m = t.match(/^\/ab caption winner\s+([A-Za-z0-9_-]{1,25})$/i))) {
      if (!state) state = read();
      if (!state || !state.active) { LBC.notice("Caption Clash isn't running."); return; }
      var target = m[1].toLowerCase(), entry = state.entries.filter(function (e) { return e.username.toLowerCase() === target; })[0];
      if (!entry) { LBC.notice("That viewer has not entered this Caption Clash round."); return; }
      finish("winner", entry.username);
      return;
    }
    if (low === "!caption") {
      var current = state || read();
      LBC.notice(current ? "🖤 CAPTION CLASH · " + current.entries.length + "/" + MAX_ENTRIES + " entries · " + Math.max(0, current.endsAt - Math.floor(Date.now() / 1000)) + "s left\n" + current.prompt + "\nEnter with !caption <your caption>." : "Caption Clash is not running right now.", { toUsername: cleanName(username) });
      return;
    }
    if ((m = t.match(/^!caption\s+([\s\S]+)$/i))) {
      if (!state) state = read();
      submit(username, m[1]);
    }
  }
  function onCallback(label) { if (label !== TIMER) return; if (!state) state = read(); if (state && state.active) finish("timeout"); }
  var recovered = false;
  function onAppStart() {
    if (recovered) return;
    recovered = true;
    state = read();
    if (!state) return;
    var remaining = state.endsAt - Math.floor(Date.now() / 1000);
    if (remaining <= 0) { finish("timeout"); return; }
    if (!LBC.gameLibrary.claim("caption-clash", "Caption Clash")) { finish("interrupted"); return; }
    LBC.runtime.cancelCallback(TIMER);
    LBC.runtime.createCallback(TIMER, remaining, false);
  }
  LBC.captionClash = { version: "1.0", status: function () { return state || read(); }, prompts: PROMPTS.slice() };
  LBC.gameLibrary.register("caption-clash", { onChatMessage: onChatMessage, onCallback: onCallback, onAppStart: onAppStart });
}());


/*
 * AFTERDARK BROTHERHOOD — ROOM ANALYTICS
 * Aggregates existing successful events; does not create another points system.
 * Daily history is retained for 90 days. Lifetime totals remain available.
 */
(function () {
  "use strict";
  if (LBC.analytics) return;
  var KEY = "lbc_ab_room_analytics_v1";
  var VIP_KEY = "lbc_ab_vip_members_v1";
  var MEMBER_INDEX_KEY = "lbc_ab_member_index";
  var DAY_LIMIT = 90;
  function clean(value) { return String(value || "").replace(/^@/, "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 25); }
  function dayKey(at) {
    var d = new Date(at || Date.now());
    return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0") + "-" + String(d.getUTCDate()).padStart(2, "0");
  }
  function read() {
    try {
      var raw = LBC.runtime.kvGet(KEY, ""), value = raw ? JSON.parse(raw) : {};
      if (!value || typeof value !== "object" || Array.isArray(value)) value = {};
      value.totals = value.totals && typeof value.totals === "object" ? value.totals : {};
      value.days = value.days && typeof value.days === "object" ? value.days : {};
      value.members = Array.isArray(value.members) ? value.members : [];
      return value;
    } catch (err) { return { totals: {}, days: {}, members: [] }; }
  }
  function number(value) { return Math.max(0, Number(value) || 0); }
  function bucket(state, key) {
    var d = state.days[key];
    if (!d || typeof d !== "object") d = state.days[key] = {
      visits: 0, visitors: [], returningVisits: 0, tips: 0, tipTokens: 0, supporters: [],
      gameParticipations: 0, gameWins: 0, meaningfulChats: 0, viewingPoints: 0, loyaltyPoints: 0
    };
    ["visitors", "supporters"].forEach(function (field) { if (!Array.isArray(d[field])) d[field] = []; });
    ["visits", "returningVisits", "tips", "tipTokens", "gameParticipations", "gameWins", "meaningfulChats", "viewingPoints", "loyaltyPoints"].forEach(function (field) { d[field] = number(d[field]); });
    return d;
  }
  function save(state) {
    var keys = Object.keys(state.days).sort();
    while (keys.length > DAY_LIMIT) delete state.days[keys.shift()];
    state.updatedAt = Date.now();
    return LBC.runtime.kvSet(KEY, JSON.stringify(state)) !== false;
  }
  function addUnique(list, value, cap) {
    if (!value) return;
    var key = String(value).toLowerCase();
    if (list.indexOf(key) < 0 && list.length < cap) list.push(key);
  }
  function total(state, field, amount) { state.totals[field] = number(state.totals[field]) + amount; }
  function recordVisit(username) {
    var name = clean(username), key = name.toLowerCase();
    if (!name) return false;
    var state = read(), d = bucket(state, dayKey()), returning = state.members.indexOf(key) >= 0;
    d.visits += 1; total(state, "visits", 1);
    if (returning) { d.returningVisits += 1; total(state, "returningVisits", 1); }
    addUnique(d.visitors, key, 500);
    if (!returning) { addUnique(state.members, key, 2000); total(state, "uniqueVisitors", 1); }
    return save(state);
  }
  function recordTip(tokens, username, anonymous) {
    var amount = Math.floor(Number(tokens) || 0);
    if (amount < 1) return false;
    var name = anonymous ? "" : clean(username), key = dayKey(), state = read(), d = bucket(state, key);
    d.tips += 1; d.tipTokens += amount;
    total(state, "tips", 1); total(state, "tipTokens", amount);
    if (name) addUnique(d.supporters, name.toLowerCase(), 500);
    return save(state);
  }
  function recordAward(username, amount, reason) {
    var points = Math.max(0, Math.floor(Number(amount) || 0)), why = String(reason || "").toLowerCase();
    if (!points) return false;
    var state = read(), d = bucket(state, dayKey());
    total(state, "loyaltyPoints", points); d.loyaltyPoints += points;
    if (/participation/.test(why)) { total(state, "gameParticipations", 1); d.gameParticipations += 1; }
    if (/\bwin\b/.test(why)) { total(state, "gameWins", 1); d.gameWins += 1; }
    if (/meaningful chat/.test(why)) { total(state, "meaningfulChats", 1); d.meaningfulChats += 1; }
    if (/viewing time/.test(why)) { total(state, "viewingPoints", points); d.viewingPoints += points; }
    if (/daily room visit/.test(why)) { total(state, "dailyVisitAwards", 1); }
    if (username) addUnique(d.visitors, clean(username).toLowerCase(), 500);
    return save(state);
  }
  function aggregate(period) {
    var state = read(), days = Object.keys(state.days).sort(), cutoff = period === "all" ? "" : dayKey(Date.now() - Math.max(1, Number(period) || 7) * 86400000);
    var out = { visits: 0, returningVisits: 0, tips: 0, tipTokens: 0, gameParticipations: 0, gameWins: 0, meaningfulChats: 0, viewingPoints: 0, loyaltyPoints: 0 };
    var visitors = [];
    days.forEach(function (key) {
      if (cutoff && key < cutoff) return;
      var d = bucket(state, key);
      Object.keys(out).forEach(function (field) { out[field] += number(d[field]); });
      d.visitors.forEach(function (name) { addUnique(visitors, name, 10000); });
    });
    out.uniqueVisitors = visitors.length;
    out.uniqueVisitorsAllTime = number(state.totals.uniqueVisitors);
    out.trackedDays = days.filter(function (key) { return !cutoff || key >= cutoff; }).length;
    if (period === "all") {
      Object.keys(out).forEach(function (field) { if (field !== "uniqueVisitors" && field !== "trackedDays") out[field] = number(state.totals[field]); });
      out.uniqueVisitors = number(state.totals.uniqueVisitors);
    }
    return out;
  }
  function report(period) {
    var label = period === "all" ? "ALL-TIME" : "LAST " + period + " DAYS";
    var a = aggregate(period), tipAverage = a.tips ? (a.tipTokens / a.tips).toFixed(1) : "0";
    var stats = {};
    try { stats = JSON.parse(LBC.runtime.kvGet("lbc_m2_tip_stats", "") || "{}"); } catch (err) { stats = {}; }
    var vip = LBC.vip ? LBC.vip.adminStatus() : { members: 0, totalUsd: 0 };
    var members = [];
    try { members = JSON.parse(LBC.runtime.kvGet(MEMBER_INDEX_KEY, "") || "[]"); } catch (err) { members = []; }
    LBC.operatorNotice("🖤 AFTERDARK BROTHERHOOD — ANALYTICS · " + label + "\n" +
      "VISITORS: " + a.uniqueVisitors + " unique · " + a.visits + " visits · " + a.returningVisits + " returning visits\n" +
      "SUPPORT: " + a.tips + " tips · " + a.tipTokens + " tokens · " + tipAverage + " tokens/tip\n" +
      "GAMES: " + a.gameParticipations + " participations · " + a.gameWins + " wins\n" +
      "ENGAGEMENT: " + a.meaningfulChats + " meaningful-chat awards · " + a.viewingPoints + " viewing points\n" +
      "COMMUNITY: " + (Array.isArray(members) ? members.length : 0) + " tracked profiles · " + vip.members + " top-tier VIPs\n" +
      "ROOM LIFETIME SUPPORT: " + number(stats.totalTokens) + " tokens · VIP tracked: $" + number(vip.totalUsd).toFixed(2) + "\n" +
      "HISTORY: " + a.trackedDays + " daily records available. Analytics starts collecting from installation; earlier daily history is not reconstructed.");
    return a;
  }
  function topSupporters() {
    var state = {};
    try { state = JSON.parse(LBC.runtime.kvGet(VIP_KEY, "") || "{}"); } catch (err) { state = {}; }
    var members = state && state.members && typeof state.members === "object" ? state.members : {};
    var rows = Object.keys(members).map(function (key) {
      var p = members[key] || {};
      return { name: clean(p.username || key), usd: number(p.usd), tokens: number(p.tokens) };
    }).filter(function (p) { return p.name && p.tokens > 0; });
    rows.sort(function (a, b) { return b.usd - a.usd || b.tokens - a.tokens; });
    LBC.operatorNotice("🖤 AFTERDARK BROTHERHOOD — TOP ROOM SUPPORTERS\n" +
      (rows.length ? rows.slice(0, 5).map(function (p, i) { return (i + 1) + ". " + p.name + " — $" + p.usd.toFixed(2) + " (" + p.tokens + " tokens)"; }).join("\n") : "No named supporters recorded yet.") +
      "\nLifetime VIP totals are based on direct, non-anonymous room tips.");
    return rows.slice(0, 5);
  }
  LBC.analytics = { version: "1.0", recordVisit: recordVisit, recordTip: recordTip, recordAward: recordAward, aggregate: aggregate, report: report, topSupporters: topSupporters };
  LBC.gameLibrary.register("room-analytics", {
    onChatMessage: function (body, username, isOwner) {
      var match = String(body || "").trim().toLowerCase().match(/^\/ab analytics(?:\s+(7|30|all|supporters))?$/);
      if (!isOwner || !match) return;
      if (match[1] === "supporters") topSupporters();
      else report(match[1] === "all" ? "all" : Number(match[1] || 7));
    }
  });
}());

/* AFTERHOURS — COUPLE GAMES */
(function () {
  "use strict";
  var decks = {
  "bad-influence": {
    "name": "Bad Influence",
    "alias": "bad",
    "rounds": [
      {"prompt":"Who gets 30 seconds to make the other guy blush?","a":"Host A goes first","b":"Host B goes first"},
      {"prompt":"Which line gets delivered straight into his ear?","a":"Take your time. I like watching you try.","b":"Get on your knees. You can argue from there."},
      {"prompt":"Who should give the other guy an obscenely specific compliment?","a":"Host A gives it","b":"Host B gives it"},
      {"prompt":"Chat picks the opening move. Which one gets him squirming first?","a":"A painfully slow striptease","b":"Talk filthy while holding eye contact"},
      {"prompt":"Who has to tell the room exactly where he wants the other guy's mouth?","a":"Host A answers first","b":"Host B answers first"},
      {"prompt":"Which line should he say with a completely straight face?","a":"You look better with your mouth full.","b":"I was going to behave. Then you took your shirt off."}
    ]
  },
  "he-said": {
    "name": "He Said / He Said",
    "alias": "said",
    "rounds": [
      {"prompt":"Who starts the teasing and then claims he was just sitting there?"},
      {"prompt":"Who takes longer to get undressed when he knows the other one is watching?"},
      {"prompt":"Who is more likely to say 'on your knees' first?"},
      {"prompt":"Who says 'fuck me harder' louder?"},
      {"prompt":"Who has the dirtier search history and the more innocent face?"},
      {"prompt":"Who is more likely to turn 'we're going to bed early' into a very late night?"}
    ]
  },
  "make-him-break": {
    "name": "Make Him Break",
    "alias": "break",
    "rounds": [
      {"prompt":"Pick their opener. They each get 20 seconds to make the other lose it.","a":"A filthy compliment with a straight face","b":"Say 'make me' without breaking eye contact"},
      {"prompt":"What's more likely to make him crack?","a":"The dirtiest thing you'd whisper in his ear","b":"A slow striptease face with zero touching"},
      {"prompt":"Pick the line they both have to sell.","a":"I can tell exactly what you're thinking.","b":"If you keep looking at me like that, we're going to be here a while."},
      {"prompt":"Who can deliver shameless lines without cracking up?","a":"Pitch yourself like the world's filthiest dating ad","b":"Describe his ass like you're reviewing a five-star hotel"},
      {"prompt":"Which opening bit breaks his composure first?","a":"Give him a pet name so filthy he has to repeat it","b":"Say his name like he just got caught doing something dirty"},
      {"prompt":"Pick the rematch setup.","a":"Trade the worst dirty pickup line you can invent","b":"Tell him what he does with his mouth that turns your legs to jelly"}
    ]
  },
  "black-envelope": {
    "name": "The Black Envelope",
    "alias": "envelope",
    "rounds": [
      {"answer":"first flirt","aliases":["first move","flirting","first time flirting"],"clues":["It started before anyone took a shirt off.","One of you thought he was being subtle.","Somebody made the first move."],"prompt":"Tell us what you were actually thinking the first time he flirted with you. Let him give his version after."},
      {"answer":"dirty talk","aliases":["filthy talk","talk dirty"],"clues":["It's something you do with your mouth.","It works from the other side of the room.","A single sentence can ruin his ability to think."],"prompt":"Tell him the filthiest compliment you'd actually use when his pants are off. He gets to rate it out loud."},
      {"answer":"striptease","aliases":["strip tease","undressing"],"clues":["There are layers to this one.","Speed is rarely the point.","He knows you're watching every button."],"prompt":"Tell us which of you puts on more of a show getting undressed. Give him your best impression for ten seconds."},
      {"answer":"bad pickup line","aliases":["pickup line","pick up line","cheesy pickup"],"clues":["It usually starts with a question.","It's embarrassing before it's sexy.","Somehow it still worked on him."],"prompt":"Give him the worst pickup line that would honestly still work on you. He has one chance to sell it back."},
      {"answer":"morning after","aliases":["the morning after","next morning"],"clues":["You don't usually plan this part.","The evidence might still be on the floor.","Somebody has to get up and make coffee."],"prompt":"Describe the face he makes the morning after you both know you stayed up too late. Let him do yours."},
      {"answer":"tell","aliases":["his tell","the tell","giveaway"],"clues":["He thinks he's hiding it.","It's in his face before he says a word.","You know exactly when he wants you."],"prompt":"Tell chat his dead giveaway when he's horny. He gets to say yours, and you both have to keep a straight face."}
    ]
  }
};

  var KEY = "lbc_couple_round_v1";
  var TIMER = "lbc_couple_timer_";
  var RECOVER = "lbc_couple_recover";
  var OVERLAY = "afterhours.couple";
  var phaseSeconds = { vote: 30, clues: 45, "host-a": 20, "host-b": 20, "final-vote": 20 };
  var order = Object.keys(decks);

  function read() {
    return JSON.parse(LBC.runtime.kvRead(KEY, "null"));
  }
  function save(round) {
    return LBC.runtime.kvSet(KEY, JSON.stringify(round)) === true;
  }
  function now() {
    return Math.floor(Date.now() / 1000);
  }
  function clean(value) {
    return String(value || "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 25);
  }
  function normalize(value) {
    return value.toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
  }
  function currentCard(round) {
    return decks[round.game].rounds[round.index];
  }
  function votes(round) {
    var ballots = Object.keys(round.ballots).map(function (key) { return round.ballots[key]; });
    return [ballots.filter(function (v) { return v === "a"; }).length,
      ballots.filter(function (v) { return v === "b"; }).length];
  }
  function outcome(round, first, second) {
    var count = votes(round);
    if (!count[0] && !count[1]) return "No votes. Hosts choose or pass.";
    var winner = count[0] === count[1] ? "Tie. Hosts choose or pass."
      : (count[0] > count[1] ? first : second) + " wins.";
    return winner + " A: " + count[0] + " · B: " + count[1];
  }

  // This is the only projection sent to chat, the room panel, or the overlay.
  function view(round) {
    if (!round) return null;
    var card = currentCard(round);
    var result = {
      game: round.game, id: round.game, name: decks[round.game].name, active: round.active,
      phase: round.phase, endsAt: round.endsAt, prompt: card.prompt,
      options: [], howToPlay: "", result: round.result || ""
    };
    if (round.phase === "cancelled") {
      result.prompt = "";
      return result;
    }
    if (round.game === "black-envelope" && round.phase !== "result") {
      result.prompt = card.clues.slice(0, round.clues).map(function (clue, i) {
        return "Clue " + (i + 1) + ": " + clue;
      }).join("\n");
      result.howToPlay = "!envelope <guess>";
      result.clueCount = round.clues;
    } else if (round.phase === "vote" || round.phase === "final-vote") {
      result.options = round.phase === "final-vote" ? ["Host A", "Host B"] :
        round.game === "he-said" ? ["They agree", "They split"] : [card.a, card.b];
      result.howToPlay = "Vote !a or !b. One vote each.";
      if (round.phase === "final-vote") result.prompt = "Who held his composure better?";
    } else if (round.phase === "await-reveal") {
      result.howToPlay = "Votes are locked. The hosts are about to reveal.";
    } else if (round.game === "make-him-break" && round.phase === "result") {
      result.prompt = "Who held his composure better?";
    } else if (round.game === "make-him-break") {
      result.prompt = round.opener || "Hosts choose an opener.";
      result.howToPlay = {
        ready: "Host A is up first.", "host-a": "Host A has 20 seconds.",
        handoff: "Switch to Host B.", "host-b": "Host B has 20 seconds."
      }[round.phase];
    }
    return result;
  }

  function text(display) {
    var lines = [display.name.toUpperCase(), display.prompt];
    if (display.options.length) lines.push("A: " + display.options[0], "B: " + display.options[1]);
    lines.push(display.howToPlay, display.result);
    return lines.filter(Boolean).join("\n");
  }
  function publish(round, announce) {
    var display = view(round);
    LBC.runtime.emitOverlay(OVERLAY, Object.assign({}, display, {
      roundId: round.id, step: round.step, durationSeconds: phaseSeconds[round.phase] || 0
    }));
    if (announce && round.phase !== "cancelled") LBC.notice(text(display));
    LBC.runtime.reloadPanel();
  }
  function timer(round) {
    return TIMER + round.id + "_" + round.step;
  }
  function schedule(round) {
    if (!round.active || !round.endsAt) return;
    if (LBC.runtime.createCallback(timer(round), Math.max(1, round.endsAt - now())) === false) {
      LBC.runtime.createCallback(RECOVER, 5);
    }
  }
  function change(round, phase, seconds, message) {
    var oldTimer = timer(round);
    round.phase = phase;
    round.step++;
    round.endsAt = seconds ? now() + seconds : 0;
    round.active = phase !== "result" && phase !== "cancelled";
    round.result = message || "";
    if (!save(round)) {
      LBC.runtime.createCallback(RECOVER, 5);
      return false;
    }
    LBC.runtime.cancelCallback(oldTimer);
    schedule(round);
    publish(round, true);
    return true;
  }

  function tally(round) {
    var card = currentCard(round);
    if (round.game === "bad-influence") return change(round, "result", 0, outcome(round, card.a, card.b));
    if (round.game === "black-envelope") {
      var correct = Object.keys(round.ballots).filter(function (key) { return round.ballots[key] === "correct"; }).length;
      return change(round, "result", 0, "Chat guessed: " + card.answer + " · " + correct + " correct. Open the envelope on camera.");
    }
    if (round.phase === "final-vote") return change(round, "result", 0, outcome(round, "Host A", "Host B"));
    if (round.game === "he-said") return change(round, "await-reveal", 0);
    var count = votes(round);
    round.opener = count[0] === count[1] ? "" : count[0] > count[1] ? card.a : card.b;
    return change(round, "ready", 0, outcome(round, card.a, card.b));
  }

  function expire(round) {
    if (round.phase === "host-a") return change(round, "handoff", 0);
    if (round.phase === "host-b") {
      round.ballots = {};
      return change(round, "final-vote", phaseSeconds["final-vote"]);
    }
    return tally(round);
  }
  function recover(label) {
    var round;
    try { round = read(); } catch (err) {
      LBC.runtime.createCallback(RECOVER, 5);
      return;
    }
    if (!round || !round.active || (label && label !== RECOVER && label !== timer(round))) return;
    if (round.endsAt && round.endsAt <= now()) expire(round);
    else if (!label || label === RECOVER) { schedule(round); publish(round, false); }
  }

  function start(previous, id, number, useLineup) {
    var deck = decks[id];
    var active = LBC.gameLibrary.active();
    if (active) { LBC.operatorNotice(active.name + " is already running. Stop it before starting another round."); return; }
    var cursor = previous && previous.cursors || {};
    var index = number ? Number(number) - 1 : Number(cursor[id] || 0);
    if (!Number.isInteger(index) || index < 0 || index >= deck.rounds.length) {
      LBC.operatorNotice("Choose a round from 1–" + deck.rounds.length + ".");
      return;
    }
    cursor[id] = (index + 1) % deck.rounds.length;
    var idStamp = Date.now() + "_" + Math.floor(Math.random() * 1000000);
    var round = {
      id: idStamp, game: id, index: index, cursors: cursor, step: 0,
      active: true, phase: id === "black-envelope" ? "clues" : "vote",
      endsAt: now() + (id === "black-envelope" ? phaseSeconds.clues : phaseSeconds.vote),
      clues: 1, entered: {}, ballots: {},
      lineup: readLineup(previous).slice(useLineup ? 1 : 0)
    };
    if (!save(round)) { LBC.operatorNotice("The round could not be saved. Try again."); return; }
    schedule(round);
    publish(round, true);
  }

  function enter(round, username, value) {
    var name = clean(username);
    if (!name) return;
    var key = "user:" + name;
    if (Object.prototype.hasOwnProperty.call(round.ballots, key)) {
      LBC.notice("Your entry is already locked.", { toUsername: name });
      return;
    }
    round.ballots[key] = value;
    var first = !round.entered[key];
    round.entered[key] = true;
    if (!save(round)) { LBC.notice("Your entry could not be saved. Try again.", { toUsername: name }); return; }
    if (first && LBC.rewards) LBC.rewards.award(name, 1, decks[round.game].name + " participation", "play:couple:" + round.id + ":" + name);
    LBC.notice("Entry locked.", { toUsername: name });
  }

  function operator(round, action, first, second) {
    if (!round || !round.active) { LBC.operatorNotice("There is no active couple game."); return; }
    if (action === "stop") {
      if (!change(round, "cancelled", 0)) LBC.operatorNotice("Could not stop the round. Try again.");
    } else if (action === "overlay") publish(round, false);
    else if (action === "close" && (round.phase === "vote" || round.phase === "clues" || round.phase === "final-vote")) tally(round);
    else if (action === "reveal" && round.phase === "await-reveal" && /^[ab]$/.test(first) && /^[ab]$/.test(second)) {
      var pick = function (letter) { return letter === "a" ? "Host A" : "Host B"; };
      var count = votes(round);
      change(round, "result", 0, "Host A picked " + pick(first) + " · Host B picked " + pick(second) + ". " +
        (first === second ? "They agree." : "They split.") + " Chat: " + count[0] + " agree · " + count[1] + " split.");
    } else if (action === "next" && round.phase === "clues" && round.clues < 3) {
      round.clues++;
      if (save(round)) publish(round, true);
    } else if (action === "next" && (round.phase === "ready" || round.phase === "handoff")) {
      var nextPhase = round.phase === "ready" ? "host-a" : "host-b";
      change(round, nextPhase, phaseSeconds[nextPhase]);
    } else LBC.operatorNotice("That action is unavailable in this phase. Use !game to check the current round.");
  }

  function readLineup(round) {
    return round && Array.isArray(round.lineup) ? round.lineup : [];
  }

  function lineupView(round) {
    return readLineup(round).map(function (entry) {
      return { id: entry.id, number: entry.number, title: decks[entry.id].name };
    });
  }

  function lineupCommand(round, action, alias, number) {
    var queue = readLineup(round).slice();
    if (!action) {
      LBC.operatorNotice(queue.length ? "TONIGHT'S LINEUP\n" + lineupView(round).map(function (entry, i) {
        return (i + 1) + ". " + entry.title + " · prompt " + entry.number;
      }).join("\n") + "\n/ab lineup show · start · skip · clear" :
        "The lineup is empty. Add a prompt with /ab lineup add bad|said|break|envelope <1–6>.");
      return;
    }
    if (action === "start") {
      if (!queue.length) LBC.operatorNotice("The lineup is empty.");
      else start(round, queue[0].id, queue[0].number, true);
      return;
    }
    if (action === "show") {
      if (LBC.gameLibrary.active()) { LBC.operatorNotice("Finish the current round before showing Coming Up."); return; }
      if (!queue.length) { LBC.operatorNotice("Queue a round before showing Coming Up."); return; }
      var upcoming = lineupView(round).slice(0, 2).map(function (entry) { return entry.title; });
      LBC.runtime.emitOverlay(OVERLAY, { phase: "lineup", name: "Coming Up", upcoming: upcoming, dismissAt: Date.now() + 10000 });
      LBC.operatorNotice("Coming Up sent to the broadcast overlay.");
      return;
    }
    if (action === "add") {
      var id = order.find(function (key) { return decks[key].alias === alias; });
      var pick = Number(number);
      if (!id || !Number.isInteger(pick) || pick < 1 || pick > decks[id].rounds.length) {
        LBC.operatorNotice("Pick bad, said, break, or envelope and a prompt from 1–6.");
        return;
      }
      if (queue.length >= 8) { LBC.operatorNotice("The lineup holds up to eight rounds."); return; }
      queue.push({ id: id, number: pick });
    } else if (action === "skip") {
      if (!queue.length) { LBC.operatorNotice("The lineup is empty."); return; }
      queue.shift();
    } else if (action === "clear") queue = [];
    else return;

    round = round || {};
    round.lineup = queue;
    if (save(round)) LBC.operatorNotice("Lineup saved · " + queue.length + (queue.length === 1 ? " round." : " rounds."));
    else LBC.operatorNotice("The lineup could not be saved. Try again.");
  }

  function handle(body, username, owner) {
    var message = String(body || "").trim();
    var command = message.toLowerCase();
    var lineup = command.match(/^\/ab lineup(?: (show|start|skip|clear|add)(?: (\S+) (\S+))?)?$/);
    var begin = command.match(/^\/ab (bad|said|break|envelope) start(?: (\d{1,2}))?$/);
    var control = command.match(/^\/ab couple (stop|close|reveal|next|overlay)(?: ([ab]) ([ab]))?$/);
    var ballot = command.match(/^!([ab])$/);
    var guess = message.match(/^!envelope\s+(.{1,80})$/i);
    if (!lineup && !begin && !control && !ballot && !guess && command !== "!game" && command !== "!lineup") return false;
    if ((lineup || begin || control) && !owner) return true;
    var round;
    try { round = read(); } catch (err) {
      LBC.notice("The couple game is temporarily unavailable.", { toUsername: clean(username) });
      return true;
    }
    if (round && round.active && round.endsAt && round.endsAt <= now()) {
      if (!expire(round)) return true;
      round = read();
      // The message belonged to the expired round, never the next phase.
      if (ballot || guess) return true;
    }
    if (lineup) lineupCommand(round, lineup[1], lineup[2], lineup[3]);
    else if (command === "!lineup") {
      var titles = lineupView(round).map(function (entry) { return entry.title; });
      LBC.notice(titles.length ? "COMING UP · " + titles.join(" · ") : "The hosts are picking the next round.", { toUsername: clean(username) });
    } else if (begin) {
      var id = order.find(function (key) { return decks[key].alias === begin[1]; });
      start(round, id, begin[2]);
    } else if (control) operator(round, control[1], control[2], control[3]);
    else if (!round || !round.active) return false;
    else if ((ballot || guess) && owner) LBC.operatorNotice("This entry is reserved for the audience.");
    else if (command === "!game") LBC.notice(text(view(round)), { toUsername: clean(username) });
    else if (ballot && (round.phase === "vote" || round.phase === "final-vote")) enter(round, username, ballot[1]);
    else if (guess && round.phase === "clues") {
      var card = currentCard(round);
      var proposed = normalize(guess[1]);
      enter(round, username, [card.answer].concat(card.aliases).indexOf(proposed) >= 0 ? "correct" : "other");
    } else LBC.notice("This phase is closed to entries. Use !game for the current cue.", { toUsername: clean(username) });
    return true;
  }

  LBC.coupleGames = {
    names: function () { return order.map(function (id) { return decks[id].name; }); },
    lineup: function () { return lineupView(read()); },
    active: function () {
      var round = read();
      return round && round.active ? view(round) : null;
    },
    handle: handle,
    callback: function (label) {
      if (label === RECOVER || String(label || "").indexOf(TIMER) === 0) recover(label);
    },
    resume: recover
  };
}());
