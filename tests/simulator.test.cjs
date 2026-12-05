const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const { runInNewContext } = require("node:vm");

const sourceRoot = join(__dirname, "..", "chaturbate");
const shared = readFileSync(join(sourceRoot, "shared_code.js"), "utf8");
const handlers = Object.fromEntries([
  "app_start", "app_stop", "broadcast_panel_update", "callback",
  "chat_message", "tip_dialog_open", "tip_received", "user_enter", "user_leave"
].map(name => [name, readFileSync(join(sourceRoot, "handlers", name + ".js"), "utf8")]));

const ROUND_KEY = "lbc_afterhours_game_state";
const CLAIM_KEY = "lbc_game_library_active";
const ALICE_POINTS = "lbc_ab_rewards_user_alice";

function room(initial = [], testModule = "", settings = {}) {
  const store = new Map(initial);
  const timers = new Map();
  const notices = [];
  const panels = [];
  const tipOptions = [];
  const overlay = [];
  let reloads = 0;
  let now = 1700000000000;
  let failKey = null;
  let failValue = () => true;
  let failReadKey = null;
  let rejectTimer = false;
  class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  }
  const random = Object.create(Math);
  random.random = () => 0;

  function event(name, data = {}) {
    const api = {
      Date: Clock,
      $settings: { dailyVisitPoints: 0, legacyArcadeEnabled: true, ...settings },
      $overlay: { emit(name, data) { overlay.push({ name, data }); } },
      Math: random,
      $kv: {
        get(key, fallback) {
          if (key === failReadKey) throw new Error("KV read failed");
          return store.has(key) ? store.get(key) : fallback;
        },
        set(key, value) {
          if (key === failKey && failValue(value)) return false;
          store.set(key, value);
          return true;
        }
      },
      $room: {
        owner: "host",
        sendNotice(message, options = {}) { notices.push({ message, to: options.toUsername }); },
        reloadPanel() { reloads++; },
        setPanelTemplate(template) { panels.push(template); },
        setTipOptions(options) { tipOptions.push(options); }
      },
      $callback: {
        label: data.label,
        create(label, seconds) {
          if (rejectTimer) return false;
          timers.set(label, now + seconds * 1000);
          return true;
        },
        cancel(label) { return timers.delete(label); }
      }
    };
    if (data.$user) api.$user = data.$user;
    if (data.$message) api.$message = data.$message;
    if (data.$tip) api.$tip = data.$tip;
    runInNewContext(shared + "\n" + testModule + "\n" + handlers[name], api, { filename: name + ".js" });
    return api.LBC;
  }

  return {
    store, notices, timers, panels, tipOptions, overlay, event,
    reloads: () => reloads,
    round: () => JSON.parse(store.get(ROUND_KEY) || "null"),
    chat(body, username = "host") {
      event("chat_message", { $message: { body }, $user: { username, isOwner: username === "host" } });
    },
    join(username) { event("user_enter", { $user: { username } }); },
    leave(username) { event("user_leave", { $user: { username } }); },
    tip(username, tokens, isAnon = false) {
      event("tip_received", { $user: { username }, $tip: { tokens, isAnon } });
    },
    advance(seconds) { now += seconds * 1000; },
    fire(label) {
      timers.delete(label);
      event("callback", { label });
    },
    restart() {
      event("app_stop");
      timers.clear();
      event("app_start");
    },
    failWrites(key, predicate = () => true) { failKey = key; failValue = predicate; },
    failReads(key) { failReadKey = key; },
    failTimers(value) { rejectTimer = value; },
    points(username) {
      return Number(event("broadcast_panel_update").rewards.balance(username));
    }
  };
}

test("Codebreaker loads the round on each event and settles once", () => {
  const sim = room();
  sim.chat("/ab codebreaker start");
  const { secret, callbackLabel } = sim.round();
  sim.chat("!code 9876", "alice");
  sim.chat("!code 6789", "bob");
  assert.equal(sim.round().attempts.alice, 1);
  assert.equal(sim.round().attempts.bob, 1);
  assert.equal(sim.notices.at(-1).to, "bob");
  sim.chat("!code " + secret, "alice");
  sim.fire(callbackLabel);
  sim.chat("!code " + secret, "bob");
  assert.equal(sim.round()?.active ?? false, false);
  assert.equal(sim.points("alice"), 6);
  assert.equal(sim.points("bob"), 1);
  assert.equal(sim.notices.filter(n => /got it first/.test(n.message)).length, 1);
});

test("Codebreaker rejects repeat digits and caps attempts per viewer", () => {
  const sim = room();
  sim.chat("/ab codebreaker start");
  sim.chat("!code 0000", "alice");
  assert.equal(sim.points("alice"), 0);
  for (let i = 0; i < 7; i++) sim.chat("!code 9876", "alice");
  assert.equal(sim.round().attempts.alice, 6);
  assert.equal(sim.points("alice"), 1);
  assert.match(sim.notices.at(-1).message, /used all six/);
});

test("host controls reject viewers and prevent overlapping games", () => {
  const sim = room();
  sim.chat("/ab codebreaker start", "alice");
  assert.equal(sim.round(), null);
  sim.chat("/ab codebreaker start");
  sim.chat("/ab scramble start");
  sim.chat("/ab start");
  sim.chat("/ab codebreaker stop", "alice");
  assert.equal(sim.round().id, "codebreaker");
  assert.equal(sim.store.has("lbc_v1_game"), false);
  sim.chat("/ab codebreaker stop");
  sim.chat("/ab start");
  assert.equal(JSON.parse(sim.store.get("lbc_v1_game")).active, true);
  sim.chat("/ab scramble start");
  assert.equal(sim.round()?.active ?? false, false);
});

test("game status and the native panel identify the current game without exposing the answer", () => {
  const sim = room();
  sim.chat("/ab codebreaker start");
  sim.chat("!game", "alice");
  assert.equal(sim.notices.at(-1).to, "alice");
  assert.match(sim.notices.at(-1).message, /Codebreaker.*!code/);
  sim.event("broadcast_panel_update");
  assert.match(JSON.stringify(sim.panels.at(-1)), /Codebreaker.*!code/);
  assert.equal(JSON.stringify(sim.panels.at(-1)).includes(sim.round().secret), false);
});

test("restart restores the persisted deadline and ignores stale callbacks", () => {
  const sim = room();
  sim.chat("/ab codebreaker start");
  const first = sim.round();
  sim.advance(30);
  sim.restart();
  const restored = sim.round();
  assert.equal(restored.endsAt, first.endsAt);
  assert.equal(sim.timers.get(restored.callbackLabel), first.endsAt * 1000);
  sim.fire(first.callbackLabel);
  assert.equal(sim.round().active, true);
  sim.advance(60);
  sim.fire(restored.callbackLabel);
  assert.equal(sim.round()?.active ?? false, false);
  assert.equal(sim.notices.filter(n => /Time's up/.test(n.message)).length, 1);
});

test("expired round rejects a late winning answer and settles only once", () => {
  const sim = room();
  sim.chat("/ab codebreaker start");
  const { secret, callbackLabel } = sim.round();
  sim.advance(91);
  sim.chat("!code " + secret, "alice");
  sim.fire(callbackLabel);
  assert.equal(sim.round()?.active ?? false, false);
  assert.equal(sim.points("alice"), 0);
  assert.equal(sim.notices.filter(n => /Time's up/.test(n.message)).length, 1);
});

test("an invalid stale pack claim cannot block a different game after upgrade", () => {
  const sim = room([[CLAIM_KEY, JSON.stringify({ active: true, id: "codebreaker", name: "Codebreaker" })]]);
  sim.chat("/ab scramble start");
  assert.equal(sim.round().id, "word-scramble");
  assert.equal(sim.notices.filter(n => /Unscramble this word/.test(n.message)).length, 1);
  sim.chat("!word " + sim.round().answer, "bob");
  assert.equal(sim.points("bob"), 6);
});

test("failed start never announces a live round and can be retried", () => {
  const sim = room();
  sim.failWrites(ROUND_KEY);
  sim.chat("/ab codebreaker start");
  assert.equal(sim.timers.size, 0);
  assert.equal(sim.round(), null);
  assert.equal(sim.notices.some(n => /Example: !code/.test(n.message)), false);
  sim.failWrites(null);
  sim.failTimers(true);
  sim.chat("/ab codebreaker start");
  assert.equal(sim.round(), null);
  sim.failTimers(false);
  sim.chat("/ab codebreaker start");
  assert.equal(sim.round().active, true);
});

test("failed closure can be retried without announcing or crediting a winner twice", () => {
  const sim = room();
  sim.chat("/ab codebreaker start");
  const command = "!code " + sim.round().secret;
  sim.failWrites(ROUND_KEY);
  sim.chat(command, "alice");
  assert.equal(sim.round().active, true);
  assert.equal(sim.points("alice"), 0);
  assert.equal(sim.notices.some(n => /got it first/.test(n.message)), false);
  sim.failWrites(null);
  sim.chat(command, "alice");
  assert.equal(sim.points("alice"), 6);
  assert.equal(sim.notices.filter(n => /got it first/.test(n.message)).length, 1);
});

test("voting persists one vote per viewer and reports aggregate totals", () => {
  const sim = room();
  sim.chat("/ab wyr start");
  const { callbackLabel } = sim.round();
  sim.chat("!a", "alice");
  sim.chat("!b", "alice");
  sim.chat("!b", "bob");
  sim.advance(45);
  sim.fire(callbackLabel);
  assert.match(sim.notices.at(-1).message, /A: 1 vote\nB: 1 vote/);
  assert.equal(sim.points("alice"), 1);
});

test("both clue games accept aliases in a fresh event context", () => {
  for (const [start, submit] of [["position", "position"], ["charades", "charade"]]) {
    const sim = room();
    sim.chat("/ab " + start + " start");
    sim.chat("!" + submit + " " + sim.round().aliases[0], "alice");
    assert.equal(sim.round()?.active ?? false, false);
    assert.equal(sim.points("alice"), 6);
  }
});

test("expired rounds settle at app startup", () => {
  const sim = room();
  sim.chat("/ab wyr start");
  sim.advance(50);
  sim.restart();
  assert.equal(sim.round()?.active ?? false, false);
  assert.equal(sim.timers.size, 0);
  assert.match(sim.notices.at(-1).message, /Total votes: 0/);
});

test("welcome cooldown and anonymous tip accounting work alongside a round", () => {
  const sim = room();
  sim.chat("/ab codebreaker start");
  sim.join("alice");
  sim.join("alice");
  sim.tip("alice", 10, true);
  sim.tip("alice", 10, true);
  assert.equal(sim.notices.filter(n => /wandered into/.test(n.message)).length, 1);
  assert.equal(sim.notices.filter(n => /mystery supporter/.test(n.message)).length, 1);
  assert.equal(JSON.parse(sim.store.get("lbc_m2_tip_stats")).totalTokens, 20);
  assert.equal(JSON.parse(sim.store.get("lbc_m2_tip_stats")).largestName, "Anonymous supporter");
  assert.equal(sim.points("alice"), 0);
  assert.equal(sim.round().active, true);
});

test("a room goal and an After Hours round share one panel update", () => {
  const sim = room();
  sim.chat("/ab goal set 100 The Vault");
  sim.chat("/ab scramble start");
  sim.event("broadcast_panel_update");
  assert.equal(sim.panels.length, 1);
  assert.match(sim.panels[0].row1_value, /Word Scramble.*!game/);
  assert.match(sim.panels[0].row2_label, /THE VAULT/);
  sim.chat("!game", "alice");
  assert.equal(sim.notices.at(-1).to, "alice");
  assert.equal(sim.notices.at(-1).message.includes(sim.round().scrambled), true);
});

test("the opt-in tip dialog and private requests share the saved price menu", () => {
  const sim = room();
  sim.chat("/ab menu add 50 Dirty pickup line");
  sim.event("tip_dialog_open");
  assert.equal(sim.tipOptions.length, 0);
  sim.chat("/ab menu requests on", "alice");
  sim.event("tip_dialog_open");
  assert.equal(sim.tipOptions.length, 0);

  sim.chat("/ab menu requests on");
  sim.event("tip_dialog_open");
  assert.equal(sim.tipOptions.at(-1).options[0].label, "50 tokens · Dirty pickup line");
  sim.chat("!tipmenu", "alice");
  assert.equal(sim.notices.at(-1).to, "alice");
  assert.match(sim.notices.at(-1).message, /Dirty pickup line/);

  sim.tip("alice", 49);
  assert.equal(sim.notices.filter(n => /TIP MENU MATCH/.test(n.message)).length, 0);
  sim.tip("alice", 50);
  sim.tip("bob", 50, true);
  const requests = sim.notices.filter(n => /TIP MENU MATCH/.test(n.message));
  assert.equal(requests.length, 2);
  assert.ok(requests.every(n => n.to === "host"));
  assert.match(requests[0].message, /alice.*Dirty pickup line/);
  assert.match(requests[1].message, /Anonymous supporter.*Dirty pickup line/);
  assert.doesNotMatch(requests[1].message, /bob/);
  assert.equal(sim.points("alice"), 0);

  sim.chat("/ab menu requests off");
  sim.event("tip_dialog_open");
  assert.equal(sim.tipOptions.length, 1);
  sim.tip("alice", 50);
  assert.equal(sim.notices.filter(n => /TIP MENU MATCH/.test(n.message)).length, 2);
});

test("tip and menu read failures preserve saved data and do not promise a write", () => {
  const sim = room();
  const supportKey = "lbc_m2_tip_stats";
  const menuKey = "lbc_m2_tip_menu";
  sim.tip("alice", 20);
  sim.failReads(supportKey);
  sim.tip("alice", 90);
  sim.failReads(null);
  assert.equal(JSON.parse(sim.store.get(supportKey)).totalTokens, 20);
  assert.ok(sim.notices.some(n => n.to === "host" && /could not be added/.test(n.message)));

  sim.chat("/ab menu add 50 Saved request");
  sim.failReads(menuKey);
  sim.chat("/ab menu add 75 New request");
  assert.match(sim.notices.at(-1).message, /temporarily unavailable/);
  sim.failReads(null);
  sim.failWrites(menuKey);
  sim.chat("/ab menu clear");
  assert.match(sim.notices.at(-1).message, /Could not save/);
  assert.equal(JSON.parse(sim.store.get(menuKey))[0].label, "Saved request");

  const settingsKey = "lbc_ab_panel_control_settings_v1";
  sim.chat("/ab menu requests on");
  sim.failReads(settingsKey);
  sim.chat("/ab menu requests off");
  assert.match(sim.notices.at(-1).message, /Could not save/);
  assert.equal(JSON.parse(sim.store.get(settingsKey)).tipMenuRequestsEnabled, true);
});

test("goals freeze while paused, advance only on saved completion, and reject late progress", () => {
  const sim = room();
  const key = "lbc_m2_room_goal";
  sim.chat("/ab goal timed 100 1 First stage");
  sim.chat("/ab goal queue 200 Second stage");
  const originalDeadline = sim.timers.get("ab_goal_deadline");
  sim.failWrites(key);
  sim.chat("/ab goal pause");
  assert.equal(sim.timers.get("ab_goal_deadline"), originalDeadline);
  assert.doesNotMatch(sim.notices.at(-1).message, /Goal paused/);
  sim.failWrites(null);
  sim.tip("alice", 10);
  sim.chat("/ab goal pause");
  sim.tip("alice", 90);
  sim.chat("!goal", "alice");
  assert.match(sim.notices.at(-1).message, /PAUSED · 10 \/ 100/);
  sim.chat("/ab goal resume");
  sim.advance(61);
  sim.tip("alice", 100);
  assert.equal(JSON.parse(sim.store.get(key)).lastCompleted.reason, "expired");
  sim.chat("!goal", "alice");
  assert.match(sim.notices.at(-1).message, /LIVE · 0 \/ 200/);

  sim.failWrites(key);
  sim.tip("alice", 200);
  assert.equal(sim.notices.filter(n => /GOAL REACHED/.test(n.message)).length, 0);
  sim.failWrites(null);
  sim.tip("alice", 1);
  assert.equal(sim.notices.filter(n => /GOAL REACHED/.test(n.message)).length, 1);
  assert.equal(JSON.parse(sim.store.get(key)).completed, true);
});

test("timeout retries the same round after a transient write failure", () => {
  const sim = room();
  sim.chat("/ab codebreaker start");
  const { callbackLabel } = sim.round();
  sim.advance(90);
  sim.failWrites(ROUND_KEY);
  sim.fire(callbackLabel);
  assert.equal(sim.round().active, true);
  assert.equal(sim.timers.has(callbackLabel), true);
  assert.equal(sim.notices.some(n => /Time's up/.test(n.message)), false);
  sim.advance(5);
  sim.failWrites(null);
  sim.fire(callbackLabel);
  assert.equal(sim.round()?.active ?? false, false);
  assert.equal(sim.notices.filter(n => /Time's up/.test(n.message)).length, 1);
});

test("one throwing game module does not prevent later modules or room controls from running", () => {
  const sim = room([], [
    'LBC.gameLibrary.register("broken", { onChatMessage: function () { throw new Error("broken"); } });',
    'LBC.gameLibrary.register("observer", { onChatMessage: function () { LBC.notice("Observed"); } });'
  ].join("\n"));
  sim.chat("/ab codebreaker start");
  assert.equal(sim.round().active, true);
  assert.match(sim.notices.at(-1).message, /Observed/);
  sim.chat("/ab codebreaker stop");
  assert.equal(sim.round()?.active ?? false, false);
});

test("a round written in the original format can finish and credit its winner", () => {
  const oldRound = {
    id: "codebreaker", name: "Codebreaker", active: true, startedAt: 1700000000,
    endsAt: 1700000090, callbackLabel: "lbc_afterhours_timeout_1700000000000_0",
    secret: "0123", answer: "0123", attempts: {}
  };
  const sim = room([[ROUND_KEY, JSON.stringify(oldRound)], [CLAIM_KEY, JSON.stringify(oldRound)]]);
  sim.chat("!code 0123", "alice");
  assert.equal(sim.round()?.active ?? false, false);
  assert.equal(sim.points("alice"), 6);
  sim.chat("/ab wyr start");
  assert.equal(sim.round().id, "would-you-rather");
});

test("winner credit resumes after a rejected profile write and app restart", () => {
  const sim = room();
  sim.chat("/ab codebreaker start");
  const { secret } = sim.round();
  sim.chat("!code 9876", "alice");
  sim.failWrites(ALICE_POINTS);
  sim.chat("!code " + secret, "alice");
  assert.equal(sim.round().active, false);
  assert.equal(sim.points("alice"), 1);

  sim.chat("!code " + secret, "bob");
  sim.chat("/ab scramble start");
  assert.equal(sim.round().id, "codebreaker");
  assert.equal(sim.points("bob"), 0);
  assert.equal(sim.notices.filter(n => /got it first/.test(n.message)).length, 0);

  sim.failWrites(null);
  sim.restart();
  assert.equal(sim.round(), null);
  assert.equal(sim.points("alice"), 6);
  assert.equal(sim.notices.filter(n => /got it first/.test(n.message)).length, 1);
});

test("retry after a successful credit and failed cleanup never credits twice", () => {
  const sim = room();
  sim.chat("/ab codebreaker start");
  const { secret, callbackLabel } = sim.round();
  sim.failWrites(ROUND_KEY, value => value === "");
  sim.chat("!code " + secret, "alice");
  assert.equal(sim.points("alice"), 6);
  assert.equal(sim.round().active, false);
  assert.equal(sim.timers.has(callbackLabel), true);

  // Exercise the dedicated credit marker beyond the rolling record of recent awards.
  for (let i = 0; i < 31; i++) {
    sim.advance(1);
    sim.chat("/ab points grant alice 1");
  }
  sim.failWrites(null);
  sim.fire(callbackLabel);
  sim.fire(callbackLabel);
  assert.equal(sim.round(), null);
  assert.equal(sim.points("alice"), 37);
  assert.equal(sim.notices.filter(n => /got it first/.test(n.message)).length, 1);
});

test("a failed winner-profile read preserves the existing balance for retry", () => {
  const sim = room();
  sim.chat("/ab points grant alice 10");
  sim.chat("/ab codebreaker start");
  const { secret, callbackLabel } = sim.round();
  sim.failReads(ALICE_POINTS);
  sim.chat("!code " + secret, "alice");
  assert.equal(JSON.parse(sim.store.get(ALICE_POINTS)).balance, 10);
  assert.equal(sim.round().active, false);
  sim.failReads(null);
  sim.advance(15);
  sim.fire(callbackLabel);
  assert.equal(sim.round(), null);
  assert.equal(sim.points("alice"), 16);
});

test("a failed round read cannot replace an existing round", () => {
  const sim = room();
  sim.chat("/ab codebreaker start");
  sim.failReads(ROUND_KEY);
  sim.chat("/ab scramble start");
  sim.chat("/ab start");
  assert.equal(sim.round().id, "codebreaker");
  assert.equal(sim.store.has("lbc_v1_game"), false);
  assert.equal(sim.timers.size, 1);
});

const REWARD_QUEUE = "lbc_ab_rewards_requests";

function rewardRoom(initial = []) {
  const sim = room(initial);
  sim.chat("/ab points grant alice 100");
  sim.chat("/ab rewards add 25 Choose a theme");
  return sim;
}

test("redemption cannot charge when recording the request fails", () => {
  const sim = rewardRoom();
  sim.failWrites(REWARD_QUEUE);
  sim.chat("!redeem 1", "alice");
  assert.equal(sim.points("alice"), 100);
  assert.equal(sim.notices.some(n => /request #1 submitted/.test(n.message)), false);
  sim.failWrites(null);
  sim.chat("!redeem 1", "alice");
  assert.equal(sim.points("alice"), 75);
  assert.match(JSON.stringify(sim.notices), /request #1 submitted/);
});

test("redemption resumes on restart when the initial debit fails", () => {
  const sim = rewardRoom();
  sim.failWrites(ALICE_POINTS);
  sim.chat("!redeem 1", "alice");
  assert.equal(sim.points("alice"), 100);
  assert.equal(sim.notices.some(n => /request #1 submitted/.test(n.message)), false);
  sim.failWrites(null);
  sim.restart();
  assert.equal(sim.points("alice"), 75);
  sim.chat("/ab rewards pending");
  assert.match(sim.notices.at(-1).message, /#1 alice/);
});

test("repeating a redemption during recovery does not debit twice", () => {
  const sim = rewardRoom();
  sim.failWrites(REWARD_QUEUE, value => JSON.parse(value).operation === null);
  sim.chat("!redeem 1", "alice");
  assert.equal(sim.points("alice"), 75);
  sim.failWrites(null);
  sim.chat("!redeem 1", "alice");
  assert.equal(sim.points("alice"), 75);
  sim.chat("/ab rewards pending");
  assert.match(sim.notices.at(-1).message, /#1 alice/);
  assert.doesNotMatch(sim.notices.at(-1).message, /#2/);
});

test("declining retries a failed refund without marking it complete", () => {
  const sim = rewardRoom();
  sim.chat("!redeem 1", "alice");
  sim.failWrites(ALICE_POINTS);
  sim.chat("/ab rewards deny 1");
  assert.equal(sim.points("alice"), 75);
  assert.equal(sim.notices.some(n => /points refunded/.test(n.message)), false);
  sim.failWrites(null);
  sim.advance(15);
  for (const label of sim.timers.keys()) sim.fire(label);
  sim.chat("/ab rewards deny 1");
  assert.equal(sim.points("alice"), 100);
  assert.equal(sim.notices.filter(n => /Your reward request #1 was declined/.test(n.message)).length, 1);
});

test("declining retries failed queue cleanup without refunding twice", () => {
  const sim = rewardRoom();
  sim.chat("!redeem 1", "alice");
  sim.failWrites(REWARD_QUEUE, value => JSON.parse(value).operation === null ||
    JSON.stringify(JSON.parse(value)).includes('"status":"denied"'));
  sim.chat("/ab rewards deny 1");
  assert.equal(sim.points("alice"), 100);
  sim.failWrites(null);
  sim.restart();
  sim.chat("/ab rewards deny 1");
  assert.equal(sim.points("alice"), 100);
  assert.equal(sim.notices.filter(n => /Your reward request #1 was declined/.test(n.message)).length, 1);
});

test("reward writes fail closed on queue read errors", () => {
  const sim = rewardRoom();
  sim.chat("!redeem 1", "alice");
  const before = sim.store.get(REWARD_QUEUE);
  sim.failReads(REWARD_QUEUE);
  sim.chat("!redeem 1", "alice");
  sim.chat("/ab rewards approve 1");
  assert.equal(sim.points("alice"), 75);
  assert.equal(sim.store.get(REWARD_QUEUE), before);
});

test("legacy requests stay reviewable and new IDs follow the old sequence", () => {
  const original = { id: 50, user: "alice", itemId: 1, name: "Old reward", cost: 25, status: "pending", at: 1 };
  const sim = rewardRoom([
    [REWARD_QUEUE, JSON.stringify([original])],
    ["lbc_ab_rewards_next_id", "100"]
  ]);
  sim.chat("/ab rewards approve 50");
  sim.chat("!redeem 1", "alice");
  sim.chat("/ab rewards pending");
  assert.match(sim.notices.at(-1).message, /#100 alice/);
  assert.equal(sim.points("alice"), 75);
  sim.chat("/ab rewards deny 50");
  assert.equal(sim.points("alice"), 75);
});

test("a full review queue preserves all pending requests and refuses a new debit", () => {
  const requests = Array.from({ length: 50 }, (_, index) => ({
    id: index + 1, user: "viewer" + index, itemId: 1,
    name: "Old reward", cost: 25, status: "pending", at: index
  }));
  const sim = rewardRoom([[REWARD_QUEUE, JSON.stringify(requests)]]);
  sim.chat("!redeem 1", "alice");
  assert.equal(sim.points("alice"), 100);
  sim.chat("/ab rewards pending");
  assert.match(sim.notices.at(-1).message, /#1 viewer0/);
  assert.match(sim.notices.at(-1).message, /#50 viewer49/);
});

test("an approval notice is sent only after the queue accepts the change", () => {
  const sim = rewardRoom();
  sim.chat("!redeem 1", "alice");
  sim.failWrites(REWARD_QUEUE);
  sim.chat("/ab rewards approve 1");
  assert.equal(sim.notices.some(n => /fulfillment is now due/.test(n.message)), false);
  sim.failWrites(null);
  sim.chat("/ab rewards approve 1");
  sim.chat("/ab rewards approve 1");
  assert.equal(sim.points("alice"), 75);
  assert.equal(sim.notices.filter(n => /fulfillment is now due/.test(n.message)).length, 1);
});

test("existing duplicate request IDs cannot refund the wrong viewer", () => {
  const pending = { id: 1, itemId: 1, name: "Old reward", cost: 25, status: "pending", at: 1 };
  const sim = rewardRoom([[REWARD_QUEUE, JSON.stringify([
    { ...pending, user: "alice" }, { ...pending, user: "bob" }
  ])]]);
  sim.chat("/ab rewards deny 1");
  assert.equal(sim.points("alice"), 100);
  assert.equal(sim.points("bob"), 0);
  assert.match(sim.notices.at(-1).message, /ambiguous/);
});

const GUESS_ROUND = "lbc_v1_game";
const GUESS_RECORDS = "lbc_v1_records";
const OLD_GUESS_TIMER = "lbc_guess_number_timeout";

function guessRound(sim) {
  return JSON.parse(sim.store.get(GUESS_ROUND));
}

function guessRecords(sim) {
  return JSON.parse(sim.store.get(GUESS_RECORDS) || '{"rounds":0,"wins":{}}');
}

test("Guess the Number recovers its original deadline on restart", () => {
  const sim = room();
  sim.chat("/ab start");
  const first = guessRound(sim);
  sim.advance(30);
  sim.restart();
  assert.equal(guessRound(sim).endsAt, first.endsAt);
  const timers = [...sim.timers.entries()];
  assert.equal(timers.length, 1);
  const [label, deadline] = timers[0];
  assert.equal(deadline, first.endsAt * 1000);
  sim.advance(60);
  sim.fire(label);
  assert.equal(guessRound(sim).active, false);
  assert.equal(guessRecords(sim).rounds, 1);
});

test("an old Guess the Number callback cannot close the next round", () => {
  const sim = room();
  sim.chat("/ab start");
  const [stale] = sim.timers.keys();
  sim.chat("/ab stop");
  sim.advance(1);
  sim.chat("/ab start");
  const [current] = sim.timers.keys();
  assert.notEqual(stale, current);
  sim.fire(stale);
  assert.equal(guessRound(sim).active, true);
  assert.equal(guessRecords(sim).rounds, 1);
});

test("a late Guess the Number answer cannot win", () => {
  const sim = room();
  sim.chat("/ab start");
  const { secret } = guessRound(sim);
  sim.advance(91);
  sim.chat("!guess " + secret, "alice");
  assert.equal(sim.points("alice"), 0);
  assert.equal(guessRound(sim).active, false);
  assert.equal(guessRecords(sim).rounds, 1);
});

test("a legacy Guess the Number round preserves its existing scores and points", () => {
  const sim = room([
    [GUESS_ROUND, JSON.stringify({
      type: "guess_number", active: true, secret: 42, guesses: {},
      startedAt: 1700000000, endsAt: 1700000090
    })],
    [GUESS_RECORDS, JSON.stringify({ rounds: 4, wins: { bob: 2 }, recentWinners: [] })],
    [ALICE_POINTS, JSON.stringify({ balance: 1, earned: 1, ids: ["play:guess:1700000000:alice"] })]
  ]);
  sim.restart();
  sim.fire(OLD_GUESS_TIMER);
  sim.chat("!guess 42", "alice");
  assert.equal(sim.points("alice"), 6);
  assert.equal(guessRecords(sim).rounds, 5);
  assert.deepEqual(guessRecords(sim).wins, { bob: 2, alice: 1 });
});

test("a failed Guess the Number score write resumes without reopening the round", () => {
  const sim = room();
  sim.chat("/ab start");
  const command = "!guess " + guessRound(sim).secret;
  sim.failWrites(GUESS_RECORDS);
  sim.chat(command, "alice");
  assert.equal(guessRound(sim).active, false);
  assert.equal(guessRecords(sim).rounds, 0);
  sim.chat(command, "bob");
  assert.equal(sim.points("bob"), 0);
  sim.failWrites(null);
  sim.restart();
  assert.equal(guessRecords(sim).wins.alice, 1);
  assert.equal(sim.points("alice"), 6);
  assert.equal(sim.notices.filter(n => /BROTHERHOOD WINNER:/.test(n.message)).length, 1);
});

test("a failed Guess the Number reward write retries without scoring the win twice", () => {
  const sim = room();
  sim.chat("/ab start");
  sim.failWrites(ALICE_POINTS);
  sim.chat("!guess " + guessRound(sim).secret, "alice");
  assert.equal(guessRecords(sim).wins.alice, 1);
  assert.equal(sim.points("alice"), 0);
  sim.failWrites(null);
  sim.restart();
  assert.equal(guessRecords(sim).rounds, 1);
  assert.equal(guessRecords(sim).wins.alice, 1);
  assert.equal(sim.points("alice"), 6);
});

test("a failed Guess the Number cleanup cannot increment stored scores or balance twice", () => {
  const sim = room();
  sim.chat("/ab start");
  sim.failWrites(GUESS_ROUND, value => JSON.parse(value).type === "idle");
  sim.chat("!guess " + guessRound(sim).secret, "alice");
  assert.equal(guessRecords(sim).wins.alice, 1);
  assert.equal(sim.points("alice"), 6);
  assert.equal(sim.notices.some(n => /BROTHERHOOD WINNER:/.test(n.message)), false);
  sim.failWrites(null);
  sim.restart();
  assert.equal(guessRecords(sim).rounds, 1);
  assert.equal(guessRecords(sim).wins.alice, 1);
  assert.equal(sim.points("alice"), 6);
  assert.equal(sim.notices.filter(n => /BROTHERHOOD WINNER:/.test(n.message)).length, 1);
});

test("a failed Guess the Number submission write does not use the viewer's attempt", () => {
  const sim = room();
  sim.chat("/ab start");
  sim.failWrites(GUESS_ROUND);
  sim.chat("!guess 50", "alice");
  assert.equal(sim.points("alice"), 0);
  assert.equal(sim.notices.some(n => /Guess locked/.test(n.message)), false);
  sim.failWrites(null);
  sim.chat("!guess 50", "alice");
  sim.chat("!guess 10", "alice");
  assert.equal(guessRound(sim).guesses.alice, 50);
  assert.equal(sim.points("alice"), 1);
});

test("a rejected Guess the Number timer or snapshot never announces a live round", () => {
  const sim = room();
  sim.failTimers(true);
  sim.chat("/ab start");
  assert.equal(sim.store.has(GUESS_ROUND), false);
  sim.failTimers(false);
  sim.failWrites(GUESS_ROUND);
  sim.chat("/ab start");
  assert.equal(sim.store.has(GUESS_ROUND), false);
  assert.equal(sim.timers.size, 0);
  assert.equal(sim.notices.some(n => /BROTHERHOOD GAME TIME/.test(n.message)), false);
});

test("a failed Guess the Number scoreboard read cannot replace existing scores", () => {
  const records = { rounds: 4, wins: { bob: 2 }, recentWinners: [] };
  const sim = room([[GUESS_RECORDS, JSON.stringify(records)]]);
  sim.chat("/ab start");
  sim.failReads(GUESS_RECORDS);
  sim.chat("!guess " + guessRound(sim).secret, "alice");
  assert.deepEqual(guessRecords(sim), records);
  assert.equal(sim.points("alice"), 0);
  sim.failReads(null);
  sim.advance(15);
  for (const label of [...sim.timers.keys()]) sim.fire(label);
  assert.deepEqual(guessRecords(sim).wins, { bob: 2, alice: 1 });
  assert.equal(guessRecords(sim).rounds, 5);
  assert.equal(sim.points("alice"), 6);
});

test("the owner menu stops a saved game and keeps its navigation private", () => {
  const sim = room();
  sim.chat("/ab");
  assert.match(sim.notices.at(-1).message, /CONTROL CENTER/);
  assert.equal(sim.notices.at(-1).to, "host");
  sim.chat("/ab 1");
  sim.chat("/ab 7");
  sim.chat("!addword Afterdark", "alice");
  sim.chat("/ab 12", "alice");
  assert.equal(JSON.parse(sim.store.get("lbc_ab_one_word_story_v1")).active, true);
  sim.chat("/ab 12");
  assert.match(sim.notices.at(-1).message, /THE ROOM WROTE THIS/);
  assert.match(sim.notices.at(-1).message, /Afterdark/);
});

test("an active legacy game owns the room and provides a private late-join prompt", () => {
  const sim = room();
  sim.chat("/ab story start");
  sim.chat("/ab start");
  assert.equal(sim.store.has(GUESS_ROUND), false);
  sim.chat("!game", "alice");
  assert.equal(sim.notices.at(-1).to, "alice");
  assert.match(sim.notices.at(-1).message, /One Word Story.*!addword/);
  sim.event("broadcast_panel_update");
  assert.equal(sim.panels.at(-1).row1_value, "One Word Story");
});

test("disabling future starts never blocks a viewer from finishing an open game", () => {
  const settings = { gameCodebreakerEnabled: false };
  const disabled = room([], "", settings);
  disabled.chat("/ab codebreaker start");
  assert.equal(disabled.round(), null);

  const sim = room();
  sim.chat("/ab codebreaker start");
  const { secret } = sim.round();
  const restored = room([...sim.store], "", settings);
  restored.chat("!code " + secret, "alice");
  assert.equal(restored.round(), null);
  assert.equal(restored.points("alice"), 6);
});

test("the control center reads migrated pending rewards and honors settings", () => {
  const sim = room([], "", { rewardMaxPendingRequests: 1 });
  sim.chat("/ab points grant alice 100");
  sim.chat("/ab rewards add 25 Choose a theme");
  sim.chat("!redeem 1", "alice");
  sim.chat("!redeem 1", "alice");
  assert.equal(sim.points("alice"), 75);
  sim.chat("/ab admin rewards");
  assert.match(sim.notices.at(-1).message, /Pending: 1/);
  assert.equal(sim.notices.at(-1).to, "host");

  const disabled = room([...sim.store], "", { rewardRedemptionEnabled: false });
  disabled.chat("!redeem 1", "alice");
  assert.equal(disabled.points("alice"), 75);
  assert.match(disabled.notices.at(-1).message, /disabled/);
  disabled.chat("/ab rewards deny 1");
  assert.equal(disabled.points("alice"), 100);
});

test("Codebreaker emits a public-safe start and only a confirmed result", () => {
  const sim = room();
  sim.chat("/ab codebreaker start");
  const { secret, callbackLabel } = sim.round();
  assert.equal(sim.overlay[0].name, "afterhours.codebreaker");
  assert.deepEqual(Object.keys(sim.overlay[0].data).sort(), ["endsAt", "phase"]);
  sim.chat("/ab codebreaker overlay", "alice");
  assert.equal(sim.overlay.length, 1);
  sim.failWrites(ALICE_POINTS);
  sim.chat("!code " + secret, "alice");
  assert.equal(sim.overlay.length, 1);
  sim.failWrites(null);
  sim.fire(callbackLabel);
  sim.fire(callbackLabel);
  assert.equal(sim.overlay.length, 2);
  assert.equal(sim.overlay[1].data.phase, "result");
  assert.match(sim.overlay[1].data.message, /alice/);
  assert.equal(sim.overlay[1].data.answer, secret);
  sim.chat("!profile", "alice");
  assert.match(sim.notices.at(-1).message, /Games entered: 1 · Wins: 1/);
});

test("User Leave awards a completed watch interval once", () => {
  const sim = room();
  sim.restart();
  sim.join("alice");
  sim.advance(301);
  sim.leave("alice");
  sim.leave("alice");
  assert.equal(sim.points("alice"), 1);
});

function coupleRoom() {
  return room([], "", { legacyArcadeEnabled: false });
}

const coupleOverlay = sim => sim.overlay.filter(packet => packet.name === "afterhours.couple").at(-1)?.data;
const coupleState = sim => JSON.parse(sim.store.get("lbc_couple_round_v1") || "null");

test("the default Games menu exposes the couple lineup and retires arcade starts", () => {
  const sim = coupleRoom();
  sim.chat("/ab codebreaker start");
  assert.equal(sim.round(), null);
  sim.chat("/ab 1");
  assert.match(sim.notices.at(-1).message, /Bad Influence[\s\S]*He Said[\s\S]*Make Him Break[\s\S]*The Black Envelope/);
  sim.chat("/ab 1", "alice");
  assert.equal(coupleState(sim), null);
  sim.chat("/ab 1");
  assert.equal(coupleState(sim).game, "bad-influence");
  sim.chat("/ab 5");
  assert.equal(coupleState(sim).phase, "cancelled");
});

test("Bad Influence counts each viewer once and keeps a round across App Start", () => {
  const sim = coupleRoom();
  sim.chat("/ab bad start 2");
  const deadline = coupleState(sim).endsAt;
  const opening = coupleOverlay(sim);
  assert.equal(opening.durationSeconds, 30);
  sim.chat("!a", "alice");
  sim.chat("!b", "alice");
  sim.chat("!b", "bob");
  sim.advance(10);
  sim.restart();
  assert.equal(coupleOverlay(sim).endsAt, deadline);
  assert.equal(coupleOverlay(sim).roundId, opening.roundId);
  assert.equal(coupleOverlay(sim).step, opening.step);
  sim.chat("!a", "moth");
  sim.advance(20);
  for (const label of [...sim.timers.keys()]) sim.fire(label);
  assert.equal(coupleOverlay(sim).phase, "result");
  assert.equal(coupleOverlay(sim).step, opening.step + 1);
  assert.equal(coupleOverlay(sim).durationSeconds, 0);
  assert.match(coupleOverlay(sim).result, /A: 2 · B: 1/);
  assert.equal(sim.points("alice"), 1);
});

test("He Said waits for a closed vote and an owner reveal", () => {
  const sim = coupleRoom();
  sim.chat("/ab said start 3");
  sim.chat("/ab couple reveal a b");
  assert.equal(coupleOverlay(sim).phase, "vote");
  sim.chat("!b", "alice");
  sim.chat("/ab couple close");
  sim.chat("/ab couple reveal a b", "alice");
  assert.equal(coupleOverlay(sim).phase, "await-reveal");
  assert.equal(coupleOverlay(sim).result, "");
  sim.chat("/ab couple reveal a b");
  assert.match(coupleOverlay(sim).result, /Host A picked Host A · Host B picked Host B.*They split.*1 split/);
});

test("Make Him Break uses two timed turns and a separate final ballot", () => {
  const sim = coupleRoom();
  sim.chat("/ab break start");
  sim.chat("!a", "alice");
  sim.chat("/ab couple close");
  assert.equal(coupleOverlay(sim).phase, "ready");
  sim.chat("/ab couple next");
  assert.equal(coupleOverlay(sim).phase, "host-a");
  sim.chat("/ab couple next");
  assert.equal(coupleOverlay(sim).phase, "host-a");
  sim.advance(20);
  for (const label of [...sim.timers.keys()]) sim.fire(label);
  assert.equal(coupleOverlay(sim).phase, "handoff");
  sim.chat("/ab couple next");
  assert.equal(coupleOverlay(sim).phase, "host-b");
  assert.equal(coupleOverlay(sim).durationSeconds, 20);
  sim.advance(20);
  for (const label of [...sim.timers.keys()]) sim.fire(label);
  assert.equal(coupleOverlay(sim).phase, "final-vote");
  sim.chat("!b", "alice");
  sim.chat("/ab couple close");
  assert.match(coupleOverlay(sim).result, /Host B wins.*A: 0 · B: 1/);
  assert.equal(sim.points("alice"), 1);
});

test("The Black Envelope holds the host prompt and answer until reveal", () => {
  const sim = coupleRoom();
  sim.chat("/ab envelope start 2");
  assert.match(coupleOverlay(sim).prompt, /Clue 1/);
  const opening = coupleOverlay(sim);
  assert.equal(opening.durationSeconds, 45);
  assert.doesNotMatch(JSON.stringify(coupleOverlay(sim)), /you'd actually use|Chat guessed/);
  sim.chat("/ab couple next");
  sim.chat("/ab couple next");
  assert.match(coupleOverlay(sim).prompt, /Clue 3/);
  assert.equal(coupleOverlay(sim).endsAt, opening.endsAt);
  assert.equal(coupleOverlay(sim).clueCount, 3);
  sim.chat("!envelope talk dirty", "alice");
  sim.chat("!envelope wrong", "bob");
  sim.chat("/ab couple close");
  assert.match(coupleOverlay(sim).result, /dirty talk · 1 correct/);
  assert.match(coupleOverlay(sim).prompt, /you'd actually use/);
});

test("rejected writes neither publish an apparent start nor confirm a vote", () => {
  const sim = coupleRoom();
  sim.failWrites("lbc_couple_round_v1");
  sim.chat("/ab bad start");
  assert.equal(coupleOverlay(sim), undefined);
  sim.failWrites(null);
  sim.chat("/ab bad start");
  sim.failWrites("lbc_couple_round_v1");
  sim.chat("!a", "alice");
  assert.equal(sim.points("alice"), 0);
  assert.match(sim.notices.at(-1).message, /could not be saved/);
});

test("free game participation funds a private media claim from request through delivery", () => {
  const sim = coupleRoom();
  sim.chat("/ab rewards add video 1 After the Lights");
  sim.chat("/ab bad start");
  sim.chat("!a", "alice");
  sim.chat("!b", "alice");
  assert.equal(sim.points("alice"), 1);
  sim.tip("alice", 10);
  assert.equal(sim.points("alice"), 1);
  sim.chat("!redeem 1", "alice");
  assert.equal(sim.points("alice"), 0);
  const submission = sim.notices.filter(entry => /After the Lights/.test(entry.message));
  assert.ok(submission.every(entry => ["host", "alice"].includes(entry.to)));

  sim.chat("/ab rewards approve 1", "bob");
  assert.equal(JSON.parse(sim.store.get(REWARD_QUEUE)).requests[0].status, "pending");
  sim.chat("/ab rewards approve 1");
  sim.chat("!claims", "alice");
  assert.equal(sim.notices.at(-1).to, "alice");
  assert.match(sim.notices.at(-1).message, /awaiting delivery/);
  sim.chat("!claims", "bob");
  assert.doesNotMatch(sim.notices.at(-1).message, /After the Lights|alice/);

  sim.chat("/ab rewards fulfill 1");
  sim.chat("/ab rewards fulfill 1");
  sim.chat("/ab rewards refund 1");
  assert.equal(sim.points("alice"), 0);
  assert.equal(JSON.parse(sim.store.get(REWARD_QUEUE)).requests[0].status, "fulfilled");
  assert.equal(sim.notices.filter(entry => /marked reward #1 delivered/.test(entry.message)).length, 1);
});

test("approved media stays in the host queue and refund recovery is idempotent", () => {
  const sim = coupleRoom();
  sim.chat("/ab rewards add album 5 Green Room Album");
  sim.chat("/ab points grant alice 10");
  sim.chat("!redeem 1", "alice");
  sim.chat("/ab rewards approve 1");
  sim.chat("!redeem 1", "alice");
  assert.equal(sim.points("alice"), 5);
  sim.chat("/ab rewards pending");
  assert.match(sim.notices.at(-1).message, /awaiting delivery/);
  assert.equal(sim.notices.at(-1).to, "host");

  sim.failWrites(REWARD_QUEUE, value => JSON.parse(value).operation === null);
  sim.chat("/ab rewards refund 1");
  assert.equal(sim.points("alice"), 10);
  assert.equal(JSON.parse(sim.store.get(REWARD_QUEUE)).requests[0].status, "approved");
  sim.failWrites(null);
  sim.restart();
  sim.chat("/ab rewards refund 1");
  assert.equal(sim.points("alice"), 10);
  assert.equal(JSON.parse(sim.store.get(REWARD_QUEUE)).requests[0].status, "refunded");
});

test("media shelf entries carry titles only and a removed entry keeps its request", () => {
  const sim = coupleRoom();
  sim.chat("/ab rewards add video 1 https://example.test/file");
  sim.chat("!rewards", "alice");
  assert.match(sim.notices.at(-1).message, /empty/);
  sim.chat("/ab rewards add album 5 Green Room Album");
  sim.chat("/ab points grant alice 5");
  sim.chat("!redeem 1", "alice");
  sim.chat("/ab rewards remove 1");
  sim.chat("/ab rewards approve 1");
  sim.chat("!claims", "alice");
  assert.match(sim.notices.at(-1).message, /Green Room Album.*awaiting delivery/);
});

test("a saved tonight lineup starts the exact prompt, one at a time, and gives viewers only titles", () => {
  const sim = coupleRoom();
  sim.chat("/ab lineup add black-envelope 2", "alice");
  assert.equal(coupleState(sim), null);
  sim.chat("/ab lineup add envelope 2");
  sim.chat("/ab lineup add break 4");
  sim.chat("!lineup", "alice");
  assert.equal(sim.notices.at(-1).to, "alice");
  assert.match(sim.notices.at(-1).message, /The Black Envelope · Make Him Break/);
  assert.doesNotMatch(sim.notices.at(-1).message, /prompt 2|dirty talk/);

  sim.restart();
  sim.chat("/ab lineup start");
  assert.equal(coupleState(sim).game, "black-envelope");
  assert.equal(coupleState(sim).index, 1);
  assert.equal(coupleState(sim).lineup.length, 1);
  sim.chat("/ab lineup start");
  assert.equal(coupleState(sim).game, "black-envelope");
  assert.equal(coupleState(sim).lineup.length, 1);
  sim.chat("/ab couple stop");
  sim.chat("/ab lineup start");
  assert.equal(coupleState(sim).game, "make-him-break");
  assert.equal(coupleState(sim).index, 3);
  assert.equal(coupleState(sim).lineup.length, 0);
});

test("failed writes preserve queued rounds and a manual round leaves the queue in place", () => {
  const sim = coupleRoom();
  sim.chat("/ab lineup add said 3");
  sim.failWrites("lbc_couple_round_v1");
  sim.chat("/ab lineup start");
  assert.equal(coupleState(sim).lineup.length, 1);
  assert.equal(coupleOverlay(sim), undefined);

  sim.failWrites(null);
  sim.chat("/ab bad start");
  assert.equal(coupleState(sim).lineup.length, 1);
  sim.chat("/ab couple stop");
  sim.chat("/ab lineup skip");
  assert.equal(coupleState(sim).lineup.length, 0);
});

test("the broadcaster can show only the next two titles between rounds without changing the lineup", () => {
  const sim = coupleRoom();
  sim.chat("/ab lineup show");
  assert.match(sim.notices.at(-1).message, /Queue a round/);
  sim.chat("/ab lineup add envelope 2");
  sim.chat("/ab lineup add break 4");
  sim.chat("/ab lineup add said 3");
  sim.chat("/ab lineup show", "alice");
  assert.equal(coupleOverlay(sim), undefined);
  const saved = sim.store.get("lbc_couple_round_v1");

  sim.chat("/ab lineup show");
  const slate = coupleOverlay(sim);
  assert.equal(slate.phase, "lineup");
  assert.deepEqual(Array.from(slate.upcoming), ["The Black Envelope", "Make Him Break"]);
  assert.equal(slate.dismissAt, 1700000010000);
  assert.doesNotMatch(JSON.stringify(slate), /dirty talk|prompt|He Said/);
  assert.equal(sim.store.get("lbc_couple_round_v1"), saved);
  assert.equal(sim.timers.size, 0);

  sim.chat("/ab lineup start");
  assert.equal(coupleOverlay(sim).phase, "clues");
  assert.equal(coupleState(sim).index, 1);
  const packetCount = sim.overlay.length;
  sim.chat("/ab lineup show");
  assert.equal(sim.overlay.length, packetCount);
  assert.match(sim.notices.at(-1).message, /Finish the current round/);
});
