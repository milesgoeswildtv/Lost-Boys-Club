import assert from "node:assert/strict";
import test from "node:test";
import { createRoom, games } from "../preview/room.mjs";
import { readNativeSource } from "../preview/native-source.mjs";
import { prepareTourScene } from "../preview/tour-scenes.mjs";

const native = await readNativeSource();

test("the four show tour games reach their advertised overlay states", () => {
  const rounds = [
    ["vote", "result", /A: 1 · B: 2/],
    ["await-reveal", "result", /They split/],
    ["handoff", "host-b", /Host B has 20 seconds/],
    ["clues", "result", /1 correct/]
  ];
  for (const [index, [before, after, message]] of rounds.entries()) {
    const { room, scene } = prepareTourScene(native, index);
    assert.equal(room.snapshot().card.phase, before);
    scene.interact(room);
    const state = room.snapshot();
    assert.equal(state.card.phase, after);
    assert.match(state.card.result || state.card.howToPlay, message);
  }
});

test("show tour launches a queued round and approves a demo reward earned through play", () => {
  const lineup = prepareTourScene(native, 4);
  assert.equal(lineup.room.snapshot().lineup.length, 4);
  assert.equal(lineup.room.snapshot().live, null);
  assert.deepEqual(lineup.room.snapshot().card.upcoming, ["Bad Influence", "He Said / He Said"]);
  lineup.scene.interact(lineup.room);
  assert.equal(lineup.room.snapshot().live.name, "Bad Influence");
  assert.equal(lineup.room.snapshot().lineup.length, 3);

  const rewards = prepareTourScene(native, 5);
  const before = rewards.room.snapshot();
  assert.equal(before.xp, 50);
  assert.equal(before.points, 0);
  assert.equal(before.rewards.requests[0].status, "pending");
  rewards.scene.interact(rewards.room);
  assert.equal(rewards.room.snapshot().rewards.requests[0].status, "approved");
  assert.equal(prepareTourScene(native, 0).room.snapshot().rewards.requests.length, 0);
});

test("the site launches each of the four couple games through native handlers", () => {
  const room = createRoom(native);
  assert.equal(games.length, 4);
  for (const game of games) {
    room.launch(game.id);
    assert.equal(room.snapshot().live.id, game.id);
    room.control("stop");
    assert.equal(room.snapshot().live, null);
  }
});

test("private answers stay out of the public game card until both are revealed", () => {
  const room = createRoom(native);
  room.launch("he-said");
  room.select("host");
  room.lock("host", "a");
  room.select("cohost");
  assert.equal(room.snapshot().ownLock, "");
  room.lock("cohost", "b");
  room.select("moth");
  assert.equal(room.snapshot().ownLock, "");
  assert.doesNotMatch(JSON.stringify(room.snapshot().card), /picked/);
  room.control("close");
  room.reveal();
  assert.match(room.snapshot().card.result, /They split/);
});

test("the sample night survives a restart and saves the games and Vault in browser storage", () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  const room = createRoom(native, { storage });
  room.sampleNight();
  const restored = createRoom(native, { storage });
  assert.equal(restored.snapshot().live, null);
  assert.deepEqual(restored.snapshot().stamps, ["bad-influence"]);
  assert.equal(restored.snapshot().xp, 10);
  assert.equal(restored.snapshot().vault, 3);
  assert.match(restored.snapshot().card.result, /A: 2 · B: 1/);
});

test("the demo shelf uses native requests and keeps each viewer's claims separate", () => {
  const room = createRoom(native);
  const album = room.snapshot().rewards.items.find(item => item.kind === "album");
  room.send("host", "/ab points grant moth 5");
  room.redeem(album.id);
  assert.equal(room.snapshot().points, 0);
  assert.equal(room.snapshot().rewards.requests[0].status, "pending");
  room.select("rook");
  assert.equal(room.snapshot().rewards.requests.length, 0);
  room.select("host");
  const id = room.snapshot().rewards.requests[0].id;
  room.review("approve", id);
  assert.equal(room.snapshot().rewards.requests[0].status, "approved");
  room.review("fulfill", id);
  assert.equal(room.snapshot().rewards.requests.length, 0);
  room.select("moth");
  assert.equal(room.snapshot().rewards.requests[0].status, "fulfilled");
});
