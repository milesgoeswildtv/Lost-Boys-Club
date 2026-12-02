import native from "/native.mjs";
import { createRoom, games, viewers } from "/room.mjs";

let storage;
try { storage = window.localStorage; } catch {}
const room = createRoom(native, { storage });
const byId = id => document.getElementById(id);
const narrow = matchMedia("(max-width: 760px)");
const titles = Object.fromEntries(games.map(game => [game.id, game.title]));
const title = byId("hero-title");
const message = byId("message");
const log = byId("log");
let renderedRole;
let lastEntry;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function goToChat() {
  if (narrow.matches) document.querySelector(".chat").scrollIntoView({ block: "start", behavior: "instant" });
}

function showRoomChange(action, scroll = false) {
  action();
  render();
  if (scroll) goToChat();
}

function send(text) {
  showRoomChange(() => room.send(byId("role").value, text));
}

function addQuick(label, action) {
  const button = element("button", label);
  button.type = "button";
  button.addEventListener("click", action);
  byId("quick").append(button);
}

function renderQuick(state) {
  byId("quick").replaceChildren();
  if (viewers.includes(state.role) && state.live?.options.length) {
    addQuick("Vote A", () => send("!a"));
    addQuick("Vote B", () => send("!b"));
  } else if (viewers.includes(state.role) && state.live?.phase === "clues") {
    addQuick("!envelope", () => { message.value = "!envelope "; message.focus(); });
  }
  if (state.role === "host") {
    addQuick("Pending rewards", () => send("/ab rewards pending"));
    addQuick("Deny request", () => {
      message.value = "/ab rewards deny ";
      message.focus();
    });
  } else if (viewers.includes(state.role)) {
    addQuick("!points", () => send("!points"));
    addQuick("!rewards", () => send("!rewards"));
    if (state.points >= 5) addQuick("Redeem 5 pts", () => send("!redeem 1"));
  }
}

const gameButtons = games.map(game => {
  const button = element("button", undefined, "game");
  button.type = "button";
  button.setAttribute("aria-label", "Start " + game.title);
  const icon = element("span", game.icon, "symbol");
  icon.setAttribute("aria-hidden", "true");
  button.append(icon, element("em", game.type), element("b", game.title), element("span", game.description));
  button.addEventListener("click", () => showRoomChange(() => room.launch(game.id), true));
  byId("games").append(button);
  return button;
});

function renderLog(state) {
  const newest = state.entries.at(-1)?.id;
  if (renderedRole === state.role && lastEntry === newest) return;
  renderedRole = state.role;
  lastEntry = newest;
  const list = state.entries.slice(-80).map(entry => {
    const item = element("li", undefined, entry.to ? "private" : entry.kind === "chat" ? "member" : "");
    const time = element("time", new Date(entry.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    time.dateTime = new Date(entry.at).toISOString();
    item.append(time, element("strong", entry.to ? "PRIVATE · " + entry.actor : entry.actor), document.createTextNode(entry.text));
    return item;
  });
  log.replaceChildren(...list);
  log.scrollTop = log.scrollHeight;
}

function renderClock(live) {
  byId("clock").hidden = live?.seconds === undefined;
  if (live?.seconds === undefined) return;
  byId("clock").textContent = String(Math.floor(live.seconds / 60)).padStart(2, "0") + ":" +
    String(live.seconds % 60).padStart(2, "0") + " LEFT";
}

let lastLive = "";
function render() {
  const state = room.snapshot();
  const { live } = state;
  const viewer = viewers.includes(state.role);
  if (lastLive !== (live?.id || "idle")) {
    lastLive = live?.id || "idle";
    if (live) title.textContent = live.name;
    else title.replaceChildren(document.createTextNode("AFTER"), element("span", "HOURS"));
  }
  document.querySelector(".hero").classList.toggle("is-live", !!live);
  byId("status").replaceChildren(element("i"), document.createTextNode(live ? " ROUND LIVE" : " ROOM OPEN"));
  const content = live || (state.card?.phase === "result" ? state.card : null);
  byId("hero-copy").textContent = content ? [
    content.prompt,
    content.options.map((choice, i) => (i === 0 ? "A" : "B") + " · " + choice).join("\n"),
    content.result || content.howToPlay
  ].filter(Boolean).join("\n") : "Two hosts. Chat picks the trouble.";
  document.querySelector(".hero").classList.toggle("has-result", state.card?.phase === "result");
  byId("start").hidden = !!live;
  byId("end").hidden = !live;
  byId("how").hidden = !live;
  byId("sample").disabled = !!live;
  gameButtons.forEach(button => { button.disabled = !!live; });
  renderClock(live);
  byId("role").value = state.role;
  byId("role-description").textContent = viewer ? "Public chat and your private notices" : "Public chat and host notices";
  byId("tip").disabled = !viewer;
  byId("grant").disabled = !viewer;
  byId("leave").disabled = !viewer;
  const card = state.card;
  byId("stream-card").textContent = card && card.phase !== "cancelled"
    ? [card.name.toUpperCase(), card.prompt, card.result || card.howToPlay].filter(Boolean).join(" · ")
    : "Start a game to see its broadcast card.";
  renderLog(state);
  renderQuick(state);

  byId("vault-meter").replaceChildren(...Array.from({ length: state.vaultTarget }, (_, index) =>
    element("i", undefined, index < state.vault ? "filled" : "")));
  byId("vault-count").textContent = state.vault + " / " + state.vaultTarget + " contributions";
  byId("vault-state").textContent = state.vault >= state.vaultTarget ? "UNLOCKED" : "LOCKED";

  byId("passport-player").textContent = viewer ? state.role + " · Level " + state.level : "Switch to a viewer to see their passport";
  byId("points").hidden = !viewer;
  byId("points").textContent = state.points + " PTS";
  byId("xp").textContent = viewer ? state.xp + " XP" : "";
  byId("stamp-count").textContent = viewer ? state.stamps.length + (state.stamps.length === 1 ? " stamp" : " stamps") : "";
  byId("stamps").replaceChildren(...state.stamps.map(id => element("li", titles[id])));
  if (viewer && state.stamps.length >= 3) byId("stamps").append(element("li", "Floor Regular"));

  byId("host-actions").hidden = !live;
  const voting = live && ["vote", "final-vote", "clues"].includes(live.phase);
  const locksOpen = live?.id === "he-said" && ["vote", "await-reveal"].includes(live.phase);
  const canLock = locksOpen && !viewer && !state.ownLock;
  byId("close-vote").hidden = !voting;
  byId("close-vote").textContent = live?.phase === "clues" ? "Open envelope" : "Close voting";
  byId("close-vote").disabled = locksOpen && !state.bothLocked;
  byId("next-cue").hidden = !live || !["clues", "ready", "handoff"].includes(live.phase) || live.clueCount >= 3;
  byId("next-cue").textContent = live?.phase === "clues" ? "Next clue" : live?.phase === "ready" ? "Start Host A" : "Start Host B";
  byId("lock-a").hidden = !canLock;
  byId("lock-b").hidden = !canLock;
  byId("reveal").hidden = live?.phase !== "await-reveal";
  byId("reveal").disabled = !state.bothLocked;
  byId("host-cue").textContent = locksOpen
    ? (state.bothLocked ? (live.phase === "vote" ? "Both answers locked. Close the vote when ready." : "Both answers locked. Ready for the reveal.") : "Switch to Host A and Host B to lock each answer privately.")
    : live?.howToPlay || "";

  const panel = byId("panel");
  panel.replaceChildren();
  for (let i = 1; i <= 3; i++) {
    const label = state.panel?.["row" + i + "_label"];
    const value = state.panel?.["row" + i + "_value"];
    if (label) panel.append(element("dt", label), element("dd", value));
  }
}

byId("chat-form").addEventListener("submit", event => {
  event.preventDefault();
  const text = message.value.trim();
  if (!text) return;
  message.value = "";
  send(text);
});
byId("role").addEventListener("change", event => showRoomChange(() => room.select(event.target.value)));
byId("start").addEventListener("click", () => showRoomChange(() => room.launch("bad-influence"), true));
byId("end").addEventListener("click", () => showRoomChange(() => room.control("stop")));
byId("how").addEventListener("click", () => { send("!game"); goToChat(); });
byId("restart").addEventListener("click", () => showRoomChange(() => room.restart()));
byId("advance").addEventListener("click", () => showRoomChange(() => room.advance(120)));
byId("tip").addEventListener("click", () => showRoomChange(() => room.tip(byId("role").value), true));
byId("grant").addEventListener("click", () => {
  const role = byId("role").value;
  if (viewers.includes(role)) showRoomChange(() => room.send("host", "/ab points grant " + role + " 10"), true);
});
byId("leave").addEventListener("click", () => showRoomChange(() => room.leave(byId("role").value), true));
byId("sample").addEventListener("click", () => showRoomChange(() => room.sampleNight(), true));
byId("close-vote").addEventListener("click", () => showRoomChange(() => room.control("close")));
byId("next-cue").addEventListener("click", () => showRoomChange(() => room.control("next")));
byId("lock-a").addEventListener("click", () => showRoomChange(() => room.lock(byId("role").value, "a")));
byId("lock-b").addEventListener("click", () => showRoomChange(() => room.lock(byId("role").value, "b")));
byId("reveal").addEventListener("click", () => showRoomChange(() => room.reveal()));

render();
setInterval(() => {
  if (room.pump()) render();
  else if (!byId("clock").hidden) renderClock(room.snapshot().live);
}, 1000);
