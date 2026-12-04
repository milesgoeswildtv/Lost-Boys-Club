import native from "./native.mjs";
import { prepareTourScene, tourScenes } from "./tour-scenes.mjs";

const get = id => document.getElementById(id);
const playButton = get("tour-play");
const actionButton = get("scene-action");
const sceneButtons = tourScenes.map((scene, position) => {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = scene.title;
  button.addEventListener("click", () => {
    stopTour();
    selectScene(position);
  });
  return button;
});

let index = 0;
let room;
let scene;
let interacted;
let autoplayTimer;
let playing = false;

function element(tag, content) {
  const node = document.createElement(tag);
  node.textContent = content;
  return node;
}

function render() {
  const state = room.snapshot();
  const rewardScene = scene.id === "rewards";
  const stageCard = rewardScene ? null : state.card;
  const remaining = state.live?.seconds;
  window.showTourOverlay(stageCard && {
    ...stageCard,
    endsAt: remaining ? Math.floor(Date.now() / 1000) + remaining : 0,
    dismissAt: stageCard.dismissAt ? stageCard.dismissAt + Date.now() - stageCard.at : 0
  });
  get("idle-stage").hidden = Boolean(stageCard);
  get("idle-stage-title").textContent = rewardScene ? "Reward shelf" : "Coming up";

  get("scene-title").textContent = state.live?.name || scene.game;
  get("cue-title").textContent = scene.title;
  get("scene-story").textContent = scene.description;
  get("host-cue").textContent = interacted ? scene.afterCue : scene.cue;
  actionButton.textContent = interacted ? scene.afterAction : scene.action;
  actionButton.disabled = interacted;

  const visibleChat = state.entries.filter(entry =>
    !entry.text.startsWith("/ab ") && !entry.text.startsWith("Room open."));
  const entries = visibleChat.slice(-4).map(entry => {
    const row = element("li", "");
    row.append(element("strong", entry.to ? entry.actor + " · Private to moth" : entry.actor),
      document.createTextNode(entry.text));
    return row;
  });
  get("tour-chat").replaceChildren(...entries);

  get("tour-lineup").replaceChildren(...state.lineup.map(entry => element("li", entry.title)));

  const rewards = state.rewards.items.map(item => {
    const row = element("li", "");
    row.append(element("strong", item.name), element("span", item.cost + " pts"));
    return row;
  });
  get("tour-rewards").replaceChildren(...rewards);
  get("tour-balance").textContent = "MOTH · " + state.points + " PTS";
  const request = state.rewards.requests[0];
  get("tour-claim").hidden = !request;
  get("tour-claim").textContent = request ? request.name + " · " + request.statusLabel : "";
  const progress = get("tour-progress");
  progress.hidden = !rewardScene;
  progress.textContent = "Passport · Level " + state.level + " · " + state.xp + " XP · " +
    state.stamps.length + " game stamp · Room Vault " + state.vault + "/" + state.vaultTarget;
}

function selectScene(position) {
  index = position;
  ({ room, scene } = prepareTourScene(native, position));
  interacted = false;
  sceneButtons.forEach((button, buttonIndex) => {
    button.setAttribute("aria-pressed", String(buttonIndex === position));
  });
  render();
}

function interact() {
  if (interacted) return;
  scene.interact(room);
  interacted = true;
  render();
}

function stopTour() {
  clearTimeout(autoplayTimer);
  playing = false;
  playButton.textContent = "Play the tour";
}

function playScene() {
  autoplayTimer = setTimeout(() => {
    interact();
    autoplayTimer = setTimeout(() => {
      if (index === tourScenes.length - 1) {
        stopTour();
        return;
      }
      selectScene(index + 1);
      playScene();
    }, 5500);
  }, 4500);
}

get("scenes").append(...sceneButtons);
actionButton.addEventListener("click", interact);
playButton.addEventListener("click", () => {
  if (playing) {
    stopTour();
    return;
  }
  playing = true;
  playButton.textContent = "Pause tour";
  selectScene(0);
  playScene();
});
selectScene(0);
