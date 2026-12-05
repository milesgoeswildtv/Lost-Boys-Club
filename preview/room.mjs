export const viewers = ["moth", "rook", "static"];
const roles = ["host", "cohost", ...viewers];

export const games = [
  { id: "bad-influence", alias: "bad", title: "Bad Influence", description: "Give chat the casting vote on what you do next.", icon: "✧", type: "Room vote" },
  { id: "he-said", alias: "said", title: "He Said / He Said", description: "Lock in your answers. Chat predicts who agrees.", icon: "⇄", type: "Couple reveal" },
  { id: "make-him-break", alias: "break", title: "Make Him Break", description: "Twenty seconds each to make the other guy crack.", icon: "⏱", type: "Head to head" },
  { id: "black-envelope", alias: "envelope", title: "The Black Envelope", description: "Chat gets three clues before you open the envelope.", icon: "◇", type: "Secret prompt" }
];

export const overlayStorage = "afterhours-couple-overlay-v1";
const storageKey = "afterhours-couple-preview-v1";
const nativeRoundKey = "lbc_couple_round_v1";
const vaultTarget = 3;
const roleName = role => role === "host" ? "Host A" : role === "cohost" ? "Host B" : role;
const newProfile = () => ({ xp: 0, stamps: [] });

export function createRoom(native, { storage, clock = Date.now } = {}) {
  let data;
  try { data = JSON.parse(storage?.getItem(storageKey)); } catch {}
  data ||= { kv: {}, timers: {}, offset: 0, entries: [], selected: "moth", book: {}, vault: 0, locks: {}, card: null };
  let panel;
  let sequence = Math.max(0, ...data.entries.map(entry => entry.id));
  const now = () => clock() + data.offset;
  const persist = () => {
    try {
      storage?.setItem(storageKey, JSON.stringify(data));
      if (data.card) storage?.setItem(overlayStorage, JSON.stringify(data.card));
    } catch {}
  };

  function add(text, { actor = "AFTERHOURS", to = "", kind = "notice" } = {}) {
    data.entries.push({ id: ++sequence, at: now(), text: String(text), actor, to, kind });
    data.entries = data.entries.slice(-150);
  }

  const scripts = Object.fromEntries(Object.entries(native.handlers).map(([name, script]) => [
    name, new Function("$kv", "$room", "$callback", "$message", "$user", "$tip", "$settings", "$overlay", "Date", native.shared + "\n" + script + "\nreturn LBC;")
  ]));
  class ClockDate extends Date {
    constructor(...args) { super(...(args.length ? args : [now()])); }
    static now() { return now(); }
  }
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
      if (name === "afterhours.couple") data.card = { ...card, at: now(), localAt: clock() };
    }
  };

  function getRound() { return JSON.parse(data.kv[nativeRoundKey] || "null"); }

  function run(event, { role = "host", message = "", label = "", tokens = 0 } = {}) {
    const before = getRound();
    const app = scripts[event](kv, sdkRoom, {
      label,
      create(key, seconds, repeat = false) { data.timers[key] = { at: now() + seconds * 1000, seconds, repeat }; },
      cancel(key) { delete data.timers[key]; }
    }, { body: message }, { username: role, isOwner: role === "host" }, { tokens, isAnon: false }, {}, overlay, ClockDate);
    const after = getRound();
    if (after?.id !== before?.id) data.locks = {};
    if (before?.active && after?.phase === "result") {
      for (const player of viewers.filter(name => after.entered["user:" + name])) {
        const profile = data.book[player] ||= newProfile();
        profile.xp += 10;
        if (!profile.stamps.includes(after.game)) profile.stamps.push(after.game);
        data.vault = Math.min(vaultTarget, data.vault + 1);
      }
    }
    return app;
  }

  function send(role, message, { silent = false } = {}) {
    message = message.trim().slice(0, 400);
    if (!message || !roles.includes(role)) return;
    if (!silent) add(message, { actor: roleName(role), kind: "chat" });
    run("chat_message", { role, message });
    persist();
  }

  function pump() {
    let handled = false;
    for (let i = 0; i < 40; i++) {
      const due = Object.entries(data.timers).filter(([, timer]) => timer.at <= now()).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      const [label, timer] = due;
      delete data.timers[label];
      if (timer.repeat) data.timers[label] = { ...timer, at: now() + timer.seconds * 1000 };
      run("callback", { label });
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
    run("app_stop");
    data.timers = {};
    run("app_start");
    add("Simulated app restarted. Saved room data is available.");
    persist();
  }

  function launch(id, number) {
    const game = games.find(item => item.id === id);
    if (game) send("host", "/ab " + game.alias + " start" + (number ? " " + number : ""));
  }

  function snapshot() {
    const app = run("broadcast_panel_update", { role: data.selected });
    const profile = data.book[data.selected] || newProfile();
    const card = data.card;
    const live = card?.active ? { ...card, seconds: card.endsAt ? Math.max(0, card.endsAt - Math.floor(now() / 1000)) : undefined } : null;
    return {
      live, card, panel, lineup: app.coupleGames.lineup(), rewards: app.rewards.claimView(data.selected, data.selected === "host"), role: data.selected, vault: data.vault, vaultTarget,
      ownLock: data.locks[data.selected] || "",
      bothLocked: Boolean(data.locks.host && data.locks.cohost),
      points: JSON.parse(data.kv["lbc_ab_rewards_user_" + data.selected] || "{}").balance || 0,
      xp: profile.xp, stamps: [...profile.stamps], level: 1 + Math.floor(profile.xp / 30),
      entries: data.entries.filter(entry => !entry.to || entry.to === data.selected)
    };
  }

  function sampleNight() {
    if (getRound()?.active) return;
    launch("bad-influence", 1);
    send("moth", "!a");
    send("rook", "!b");
    send("static", "!a");
    restart();
    advance(35);
    data.selected = "moth";
    persist();
  }

  if (!data.entries.length) {
    run("app_start");
    run("chat_message", { message: "/ab rewards add 5 Pick the next game" });
    data.entries = [];
    add("Room open. Choose a game or run sample night.");
    persist();
  }
  if (!data.mediaShelfSeeded) {
    run("chat_message", { message: "/ab rewards add video 8 After the Lights (demo)" });
    run("chat_message", { message: "/ab rewards add album 5 Green Room Album (demo)" });
    data.mediaShelfSeeded = true;
    persist();
  }
  pump();

  return {
    snapshot, send, advance, pump, restart, launch, sampleNight,
    lineup(action, game, number) {
      if (data.selected !== "host") return;
      if (action === "add") {
        const definition = games.find(item => item.id === game);
        if (!definition || !Number.isInteger(number)) return;
        send("host", "/ab lineup add " + definition.alias + " " + number, { silent: true });
      } else if (["show", "start", "skip", "clear"].includes(action)) {
        send("host", "/ab lineup " + action, { silent: true });
      }
    },
    redeem(id) {
      if (viewers.includes(data.selected) && Number.isSafeInteger(id)) {
        send(data.selected, "!redeem " + id, { silent: true });
      }
    },
    review(action, id) {
      if (data.selected === "host" && ["approve", "deny", "fulfill", "refund"].includes(action) && Number.isSafeInteger(id)) {
        send("host", "/ab rewards " + action + " " + id, { silent: true });
      }
    },
    control(action) { send("host", "/ab couple " + action); },
    lock(role, choice) {
      if (!["host", "cohost"].includes(role) || !["a", "b"].includes(choice)) return;
      if (getRound()?.game !== "he-said" || !["vote", "await-reveal"].includes(getRound()?.phase) || data.locks[role]) return;
      data.locks[role] = choice;
      add("Your private answer is locked.", { to: role });
      persist();
    },
    reveal() {
      if (getRound()?.phase === "await-reveal" && data.locks.host && data.locks.cohost) {
        send("host", "/ab couple reveal " + data.locks.host + " " + data.locks.cohost);
      }
    },
    select(role) {
      if (!roles.includes(role) || role === data.selected) return;
      data.selected = role;
      if (viewers.includes(role)) run("user_enter", { role });
      persist();
    },
    leave(role) {
      if (!viewers.includes(role)) return;
      run("user_leave", { role });
      add(role + " left the simulated room.");
      persist();
    },
    tip(role, tokens = 10) {
      if (!viewers.includes(role)) return;
      run("tip_received", { role, tokens });
      persist();
    }
  };
}
