import native from "/native.mjs";
import { createRoom, games, viewers } from "/room.mjs";

let storage;
try { storage = window.localStorage; } catch {}
const room = createRoom(native, { storage });
const byId = id => document.getElementById(id);
const narrow = matchMedia("(max-width: 760px)");
const titles = Object.fromEntries(games.map(game => [game.id, game.title]));
titles.vault = "Vaultkeeper";
titles.relay = "Relay Crew";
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
  if (narrow.matches) document.querySelector(".chat").scrollIntoView({ block: "start" });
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
  const command = state.live?.command;
  if (command === "!a") {
    addQuick("Vote A", () => send("!a"));
    addQuick("Vote B", () => send("!b"));
  } else if (command === "!higher") {
    addQuick("Higher", () => send("!higher"));
    addQuick("Lower", () => send("!lower"));
  } else if (command === "!key") {
    addQuick("Turn a key", () => send("!key"));
  } else if (command) {
    addQuick(command, () => { message.value = command + " "; message.focus(); });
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
    if (live) title.textContent = live.title;
    else title.replaceChildren(document.createTextNode("AFTER"), element("span", "HOURS"));
  }
  document.querySelector(".hero").classList.toggle("is-live", !!live);
  byId("status").replaceChildren(element("i"), document.createTextNode(live ? " ROUND LIVE" : " ROOM OPEN"));
  byId("hero-copy").textContent = live?.question || "Your late-night game room. Play a round, add to the Vault, and see what the room unlocks.";
  byId("start").hidden = !!live;
  byId("end").hidden = !live;
  byId("how").hidden = !live || !games.some(game => game.id === live.id && !game.key);
  byId("sample").disabled = !!live;
  gameButtons.forEach(button => { button.disabled = !!live; });
  renderClock(live);
  byId("role").value = state.role;
  byId("role-description").textContent = viewer ? "Public chat and your private notices" : "Public chat and host notices";
  byId("tip").disabled = !viewer;
  byId("grant").disabled = !viewer;
  byId("leave").disabled = !viewer;
  byId("stream-card").textContent = state.overlay?.phase === "live"
    ? "CODEBREAKER LIVE · Type !code and four unique digits in chat."
    : state.overlay?.phase === "result"
      ? "CODEBREAKER RESULT · " + state.overlay.message + " Code: " + state.overlay.answer
      : "Start Codebreaker to see the message sent to the broadcast overlay.";
  renderLog(state);
  renderQuick(state);

  byId("vault-meter").replaceChildren(...Array.from({ length: state.vaultTarget }, (_, index) =>
    element("i", undefined, index < state.vault ? "filled" : "")));
  byId("vault-count").textContent = state.vault + " / " + state.vaultTarget + " contributions";
  byId("vault-state").textContent = state.vaultCleared ? "CLEARED" : state.vault >= state.vaultTarget ? "UNLOCKED" : "LOCKED";
  byId("vault-open").disabled = !!live || state.vaultCleared || state.vault < state.vaultTarget;
  byId("vault-open").textContent = state.vaultCleared ? "Challenge complete" : "Open co-op";

  byId("passport-player").textContent = viewer ? state.role + " · Level " + state.level : "Switch to a viewer to see their passport";
  byId("points").hidden = !viewer;
  byId("points").textContent = state.points + " PTS";
  byId("xp").textContent = viewer ? state.xp + " XP" : "";
  byId("stamp-count").textContent = viewer ? state.stamps.length + (state.stamps.length === 1 ? " stamp" : " stamps") : "";
  byId("stamps").replaceChildren(...state.stamps.map(id => element("li", titles[id])));
  if (viewer && state.stamps.length >= 3) byId("stamps").append(element("li", "Floor Regular"));

  byId("relay-start").hidden = live?.id === "relay";
  byId("relay-start").disabled = !!live;
  byId("relay-start").textContent = state.relayCleared ? "Run relay again" : "Start relay";
  byId("reveal").hidden = !live?.revealRole;
  byId("reveal").disabled = live?.revealRole !== state.role;
  byId("relay-copy").textContent = live?.revealRole
    ? "Select " + (live.revealRole === "host" ? "Host A" : "Host B") + " in room chat to reveal the clue."
    : live?.id === "relay" ? "Switch to a viewer and send !solve <answer>." : "Two hosts. Two clues. One room.";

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
byId("start").addEventListener("click", () => showRoomChange(() => room.launch("codebreaker"), true));
byId("end").addEventListener("click", () => showRoomChange(() => room.end()));
byId("how").addEventListener("click", () => { send("!game"); goToChat(); });
byId("restart").addEventListener("click", () => showRoomChange(() => room.restart(), true));
byId("advance").addEventListener("click", () => showRoomChange(() => room.advance(120), true));
byId("tip").addEventListener("click", () => showRoomChange(() => room.tip(byId("role").value), true));
byId("grant").addEventListener("click", () => {
  const role = byId("role").value;
  if (viewers.includes(role)) showRoomChange(() => room.send("host", "/ab points grant " + role + " 10"), true);
});
byId("leave").addEventListener("click", () => showRoomChange(() => room.leave(byId("role").value), true));
byId("sample").addEventListener("click", () => showRoomChange(() => room.sampleNight(), true));
byId("vault-open").addEventListener("click", () => showRoomChange(() => room.startExperiment("vault", "host"), true));
byId("relay-start").addEventListener("click", () => showRoomChange(() => {
  if (room.startExperiment("relay", "host")) room.select("host");
}, true));
byId("reveal").addEventListener("click", () => showRoomChange(() => room.reveal(byId("role").value), true));

render();
setInterval(() => {
  if (room.pump()) render();
  else if (!byId("clock").hidden) renderClock(room.snapshot().live);
}, 1000);
