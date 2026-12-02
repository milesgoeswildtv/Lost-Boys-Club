export const viewers = ["moth", "rook", "static"];
export const roles = ["host", "cohost", ...viewers];

export const games = [
  { id: "codebreaker", title: "Codebreaker", start: "codebreaker", command: "!code", description: "Crack a four-digit lock.", prompt: "Four unique digits. Six attempts per player.", icon: "⌗", type: "Puzzle" },
  { id: "word-scramble", title: "Word Scramble", start: "scramble", command: "!word", description: "Untangle the hidden word.", icon: "Aa", type: "Puzzle" },
  { id: "would-you-rather", title: "Would You Rather", start: "wyr", command: "!a", description: "Put the room to a vote.", prompt: "Vote with !a or !b.", icon: "⇄", type: "Vote" },
  { id: "position-impossible", title: "Position Impossible", start: "position", command: "!position", description: "Solve the host’s clue.", icon: "◇", type: "Clues" },
  { id: "dirty-charades", title: "Dirty Charades", start: "charades", command: "!charade", description: "Decode an emoji clue.", icon: "✳", type: "Clues" },
  { id: "guess-number", title: "Guess the Number", start: "", command: "!guess", description: "One shot at a number from 1–100.", prompt: "Pick a whole number from 1 to 100.", icon: "#", type: "Classic", key: "lbc_v1_game" },
  { id: "higher-lower", title: "Higher or Lower", start: "higher", command: "!higher", description: "Call the next number.", icon: "↕", type: "Classic", key: "lbc_m3_higher_lower" },
  { id: "one-word-story", title: "One Word Story", start: "story", command: "!addword", description: "Each viewer writes one word.", icon: "¶", type: "Co-op", key: "lbc_ab_one_word_story_v1" },
  { id: "afterdark-dare-deck", title: "Afterdark Dare Deck", start: "dare", command: "!dareanswer", description: "Respond to a host's prompt.", icon: "!", type: "Prompt", key: "lbc_ab_afterdark_dare_deck_v1" },
  { id: "caption-clash", title: "Caption Clash", start: "caption", command: "!caption", description: "Write a line worth putting on screen.", icon: "“", type: "Prompt", key: "lbc_ab_caption_clash_v1" },
  { id: "trivia", title: "Couple Trivia", start: "trivia", command: "!answer", description: "Answer the hosts’ question.", icon: "?", type: "Trivia", key: "lbc_m3_trivia_state" }
];

const storageKey = "afterhours-preview-v1";
const packKey = "lbc_afterhours_game_state";
const vaultTarget = 3;
const relay = [
  { host: "host", clue: "I have teeth, but I never bite. I can open a door.", answer: "key" },
  { host: "cohost", clue: "You can keep me after giving me away. What am I?", answer: "promise" }
];
const describeRole = role => role === "host" ? "Host A" : role === "cohost" ? "Host B" : role;
const normalize = value => value.trim().toLowerCase().replace(/[^a-z0-9 ]/g, "");
const newProfile = () => ({ xp: 0, stamps: [], rounds: 0 });

export function createRoom(native, { storage, clock = Date.now } = {}) {
  let data;
  try {
    data = JSON.parse(storage?.getItem(storageKey));
  } catch {
    // The preview also works when browser persistence is unavailable.
  }
  data ||= { kv: {}, timers: {}, offset: 0, entries: [], selected: "moth", book: {}, vault: 0, vaultCleared: false, relayCleared: false, watch: null, experiment: null };
  let panel;
  let sequence = Math.max(0, ...data.entries.map(entry => entry.id));
  const now = () => clock() + data.offset;
  const profile = role => data.book[role] || newProfile();

  function persist() {
    try {
      storage?.setItem(storageKey, JSON.stringify(data));
    } catch {
      // Keep the current room usable if the browser denies storage.
    }
  }

  function add(text, { actor = "AFTERHOURS", to = "", kind = "notice" } = {}) {
    data.entries.push({ id: ++sequence, at: now(), text: String(text), actor, to, kind });
    data.entries = data.entries.slice(-150);
  }

  const scripts = Object.fromEntries(Object.entries(native.handlers).map(([name, script]) => [
    name, new Function("$kv", "$room", "$callback", "$message", "$user", "$tip", "$settings", "$overlay", "Date", native.shared + "\n" + script)
  ]));
  const clockDate = class extends Date {
    constructor(...args) { super(...(args.length ? args : [now()])); }
    static now() { return now(); }
  };
  const kv = {
    get(key, fallback) { return Object.hasOwn(data.kv, key) ? data.kv[key] : fallback; },
    set(key, value) { data.kv[key] = value; return true; }
  };
  const sdkRoom = {
    owner: "host",
    sendNotice(message, options = {}) { add(message, { to: options.toUsername || "" }); },
    reloadPanel() {},
    setPanelTemplate(template) { panel = template; }
  };

  const overlay = {
    emit(name, card) {
      if (name === "afterhours.codebreaker") data.overlay = { ...card, at: now() };
    }
  };

  function run(event, { role = "host", message = "", label = "", tokens = 0 } = {}) {
    return scripts[event](kv, sdkRoom, {
      label,
      create(key, seconds, repeat = false) { data.timers[key] = { at: now() + seconds * 1000, seconds, repeat }; },
      cancel(key) { delete data.timers[key]; }
    }, { body: message }, { username: role, isOwner: role === "host" }, { tokens, isAnon: false }, {}, overlay, clockDate);
  }

  function read(key) {
    try { return JSON.parse(data.kv[key] || "null"); } catch { return null; }
  }

  function detectRound() {
    for (const game of games) {
      const state = read(game.key || packKey);
      if (state?.active && (game.key || state.id === game.id)) return { game, state };
    }
    return null;
  }

  function reward(role) {
    return read("lbc_ab_rewards_user_" + role) || { balance: 0, ids: [] };
  }

  function complete(id, people, qualifies = true) {
    for (const role of people) {
      if (!viewers.includes(role)) continue;
      const current = data.book[role] ||= newProfile();
      current.xp += 10;
      current.rounds += 1;
      if (!current.stamps.includes(id)) current.stamps.push(id);
    }
    if (qualifies && data.vault < vaultTarget) {
      const previous = data.vault;
      data.vault = Math.min(vaultTarget, data.vault + people.length);
      if (previous < vaultTarget && data.vault === vaultTarget) {
        add("The House Vault is unlocked. The host can open the co-op challenge.");
      }
    }
  }

  function watchRound(before, after, role, previousIds) {
    if (after && (!data.watch || data.watch.id !== after.game.id)) data.watch = { id: after.game.id, people: [] };
    if (!before || data.watch?.id !== before.game.id) return;
    if (viewers.includes(role)) {
      const current = read(before.game.key || packKey);
      const playerEntered = current && [current.guesses, current.attempts, current.votes]
        .some(entries => entries && Object.hasOwn(entries, role));
      const newAward = (reward(role).ids || []).some(id => !previousIds.includes(id) && /^(?:play|win):/.test(id));
      if ((playerEntered || newAward) && !data.watch.people.includes(role)) data.watch.people.push(role);
    }
    if (!after || after.game.id !== before.game.id) {
      complete(before.game.id, data.watch.people);
      data.watch = after ? { id: after.game.id, people: [] } : null;
    }
  }

  function startExperiment(id, role) {
    if (role !== "host" || detectRound() || data.experiment) return false;
    if (id === "vault" && (data.vault < vaultTarget || data.vaultCleared)) return false;
    data.experiment = id === "vault"
      ? { id, picks: [] }
      : { id, stage: 0, revealed: false, people: [] };
    add(id === "vault"
      ? "HOUSE VAULT • Pick up one key each. Two different viewers must type !key."
      : "DUO RELAY • Host A and Host B alternate clues. Host A can reveal the first clue.");
    persist();
    return true;
  }

  function reveal(role) {
    const state = data.experiment;
    if (state?.id !== "relay" || state.revealed || relay[state.stage].host !== role) return false;
    state.revealed = true;
    add(relay[state.stage].clue + " Use !solve <answer>.", { actor: describeRole(role), kind: "host" });
    persist();
    return true;
  }

  function playExperiment(role, message) {
    const experiment = data.experiment;
    if (!experiment || !viewers.includes(role)) return false;
    if (experiment.id === "vault" && message.toLowerCase() === "!key") {
      if (experiment.picks.includes(role)) {
        add("You already picked up a key.", { to: role });
        return true;
      }
      experiment.picks.push(role);
      if (experiment.picks.length === 2) {
        complete("vault", experiment.picks, false);
        data.vaultCleared = true;
        data.experiment = null;
        add("VAULT OPEN • Two players turned the keys. The Vaultkeeper stamp is yours.");
      } else {
        add("One key turned. Another viewer can type !key to open the Vault.");
      }
      return true;
    }
    if (experiment.id === "relay" && /^!solve\s+/i.test(message)) {
      if (!experiment.revealed) add("Wait until the host reveals the clue.", { to: role });
      else if (normalize(message.replace(/^!solve\s+/i, "")) !== relay[experiment.stage].answer) add("Keep guessing.", { to: role });
      else {
        if (!experiment.people.includes(role)) experiment.people.push(role);
        if (experiment.stage === relay.length - 1) {
          complete("relay", experiment.people, false);
          data.experiment = null;
          data.relayCleared = true;
          add("DUO RELAY COMPLETE • Both hosts handed off and the room solved both clues.");
        } else {
          experiment.stage++;
          experiment.revealed = false;
          add("First clue solved. Switch to Host B to reveal the next clue.");
        }
      }
      return true;
    }
    return false;
  }

  function send(role, message) {
    message = message.trim().slice(0, 400);
    if (!message || !roles.includes(role)) return;
    add(message, { actor: describeRole(role), kind: "chat" });
    if (playExperiment(role, message)) {
      persist();
      return;
    }
    const before = detectRound();
    const previousIds = reward(role).ids || [];
    // The preview coordinates one room activity at a time.
    const isStart = /^\/ab(?:\s+\S+)?\s+start$/i.test(message);
    if (isStart && role === "host" && (before || data.experiment)) {
      add("End the current activity before starting another.", { to: role });
    } else {
      run("chat_message", { role, message });
      watchRound(before, detectRound(), role, previousIds);
    }
    persist();
  }

  function pump() {
    let handled = false;
    for (let i = 0; i < 40; i++) {
      const due = Object.entries(data.timers).filter(([, timer]) => timer.at <= now()).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      const [label, timer] = due;
      const before = detectRound();
      delete data.timers[label];
      if (timer.repeat) data.timers[label] = { ...timer, at: now() + timer.seconds * 1000 };
      run("callback", { label });
      watchRound(before, detectRound());
      handled = true;
    }
    if (handled) persist();
    return handled;
  }

  function advance(seconds) {
    data.offset += seconds * 1000;
    pump();
    persist();
  }

  function restart() {
    const before = detectRound();
    run("app_stop");
    data.timers = {};
    run("app_start");
    watchRound(before, detectRound());
    add("Simulated app restarted. Saved room data is available.");
    persist();
  }

  function end() {
    if (data.experiment) {
      data.experiment = null;
      add("The host ended the activity.");
      persist();
      return;
    }
    const active = detectRound();
    if (active) send("host", ["/ab", active.game.start, "stop"].filter(Boolean).join(" "));
  }

  function launch(id) {
    const game = games.find(item => item.id === id);
    if (game) send("host", ["/ab", game.start, "start"].filter(Boolean).join(" "));
  }

  function snapshot() {
    run("broadcast_panel_update", { role: data.selected });
    const active = detectRound();
    let live = null;
    if (active) {
      const { game, state } = active;
      const question = game.id === "would-you-rather" ? "A  " + state.optionA + "\nB  " + state.optionB
        : game.id === "higher-lower" ? "The number is " + state.current + ". Will the next one be higher or lower?"
        : state.scrambled ? state.scrambled + " · " + state.hint
        : state.clue || state.question || state.prompt || game.prompt || game.description;
      live = { id: game.id, title: game.title, question, command: game.command, seconds: Math.max(0, state.endsAt - Math.floor(now() / 1000)) };
    } else if (data.experiment?.id === "vault") {
      live = { id: "vault", title: "The House Vault", question: "Two different viewers turn a key. " + data.experiment.picks.length + "/2 turned.", command: "!key" };
    } else if (data.experiment?.id === "relay") {
      const stage = relay[data.experiment.stage];
      live = {
        id: "relay", title: "Duo Relay", command: "!solve",
        question: data.experiment.revealed ? stage.clue : describeRole(stage.host) + " has the next clue.",
        revealRole: data.experiment.revealed ? "" : stage.host
      };
    }
    const myProfile = profile(data.selected);
    return {
      live, panel, overlay: data.overlay || null, role: data.selected, vault: data.vault, vaultTarget, vaultCleared: data.vaultCleared, relayCleared: data.relayCleared,
      points: reward(data.selected).balance, xp: myProfile.xp, stamps: [...myProfile.stamps], level: 1 + Math.floor(myProfile.xp / 30),
      entries: data.entries.filter(entry => !entry.to || entry.to === data.selected)
    };
  }

  function sampleNight() {
    if (detectRound() || data.experiment) return false;
    launch("would-you-rather");
    send("moth", "!a");
    send("rook", "!b");
    send("static", "!a");
    restart();
    advance(60);
    data.selected = "moth";
    persist();
    return true;
  }

  if (!data.entries.length) {
    run("app_start");
    run("chat_message", { message: "/ab trivia add Which planet is known as the Red Planet? :: Mars" });
    run("chat_message", { message: "/ab trivia add What is the longest side of a right triangle called? :: Hypotenuse" });
    run("chat_message", { message: "/ab rewards add 5 Pick the next round" });
    data.entries = [];
    add("Room open. Pick a game to begin, or run the sample night.");
    persist();
  }
  pump();

  return {
    snapshot, send, advance, pump, restart, end, launch, startExperiment, reveal, sampleNight,
    leave(role) {
      if (!viewers.includes(role)) return;
      run("user_exit", { role });
      add(role + " left the simulated room.");
      persist();
    },
    select(role) {
      if (!roles.includes(role) || role === data.selected) return;
      data.selected = role;
      if (viewers.includes(role)) run("user_enter", { role });
      persist();
    },
    tip(role, tokens = 10) {
      if (!viewers.includes(role)) return;
      run("tip_received", { role, tokens });
      persist();
    }
  };
}
