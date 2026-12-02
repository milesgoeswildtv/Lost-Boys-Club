import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createRoom, games } from "../preview/room.mjs";

const root = new URL("../chaturbate/", import.meta.url);
const native = {
  shared: readFileSync(new URL("shared_code.js", root), "utf8"),
  handlers: Object.fromEntries([
    "app_start", "app_stop", "broadcast_panel_update", "callback", "chat_message", "tip_received", "user_enter"
  ].map(name => [name, readFileSync(new URL("handlers/" + name + ".js", root), "utf8")]))
};

test("every game in the preview launches and closes through the native chat scripts", () => {
  const room = createRoom(native);
  for (const game of games) {
    room.launch(game.id);
    assert.equal(room.snapshot().live.id, game.id);
    assert.equal(room.snapshot().live.command, game.command);
    room.end();
    assert.equal(room.snapshot().live, null);
  }
});

test("native chat replies are private and native timer expiry survives a simulated restart", () => {
  const room = createRoom(native, { clock: () => 1700000000000 });
  room.launch("codebreaker");
  room.send("moth", "!game");
  assert.ok(room.snapshot().entries.some(entry => entry.to === "moth" && /Codebreaker/.test(entry.text)));
  room.select("rook");
  assert.ok(room.snapshot().entries.every(entry => entry.to !== "moth"));
  room.advance(30);
  room.restart();
  assert.equal(room.snapshot().live.seconds, 60);
  room.advance(60);
  assert.equal(room.snapshot().live, null);
});

test("sample night unlocks a cooperative Vault challenge and saves viewer passports", () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  let room = createRoom(native, { storage });
  assert.equal(room.startExperiment("vault", "host"), false);
  assert.equal(room.sampleNight(), true);
  assert.equal(room.snapshot().vault, 3);
  assert.equal(room.snapshot().xp, 10);
  assert.equal(room.startExperiment("vault", "host"), true);
  room.send("moth", "!key");
  room.send("moth", "!key");
  assert.equal(room.snapshot().vaultCleared, false);
  room.send("rook", "!key");
  room = createRoom(native, { storage });
  assert.equal(room.snapshot().vaultCleared, true);
  assert.deepEqual(room.snapshot().stamps, ["would-you-rather", "vault"]);
});

test("Duo Relay requires a real role handoff inside the simulation", () => {
  const room = createRoom(native);
  assert.equal(room.startExperiment("relay", "host"), true);
  assert.equal(room.reveal("cohost"), false);
  assert.equal(room.reveal("host"), true);
  room.send("moth", "!solve key");
  assert.equal(room.snapshot().live.revealRole, "cohost");
  assert.equal(room.reveal("host"), false);
  assert.equal(room.reveal("cohost"), true);
  room.send("rook", "!solve promise");
  assert.equal(room.snapshot().relayCleared, true);
  assert.deepEqual(room.snapshot().stamps, ["relay"]);
});
