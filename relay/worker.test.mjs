import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("./worker.js", import.meta.url), "utf8");
const moduleUrl = "data:text/javascript;base64," + Buffer.from(source).toString("base64");
const { AfterdarkRelay, normalizeChaturbateEvent } = await import(moduleUrl);

const event = (method, object) => ({ method, object });
const chat = (message, username = "TestViewer") =>
  event("chatMessage", { user: { username }, message: { message } });

assert.equal(normalizeChaturbateEvent(null), null);
assert.equal(normalizeChaturbateEvent(event("unknown", {})), null);

const tip = normalizeChaturbateEvent(event("tip", {
  user: { username: "Supporter" }, tip: { tokens: 55, isAnon: false }
}));
assert.equal(tip.type, "tip");
assert.match(tip.data.title, /SUPPORTER/i);
assert.match(tip.data.message, /55 TOKENS/);

const anonTip = normalizeChaturbateEvent(event("tip", {
  user: { username: "Secret" }, tip: { tokens: 20, isAnon: true }
}));
assert.doesNotMatch(anonTip.data.title, /SECRET/i);

assert.equal(normalizeChaturbateEvent(event("userEnter", { user: { username: "Arrival" } })).type, "viewer");
assert.equal(normalizeChaturbateEvent(event("userEnter", {})), null);
assert.equal(normalizeChaturbateEvent(event("userLeave", { user: { username: "Exit" } })).type, "notification");
assert.equal(normalizeChaturbateEvent(event("follow", { user: { username: "Follower" } })).type, "notification");
assert.equal(normalizeChaturbateEvent(event("fanclubJoin", { user: { username: "Member" } })).type, "vip");
assert.equal(normalizeChaturbateEvent(event("mediaPurchase", { user: { username: "Buyer" }, media: { type: "photo" } })).type, "notification");
assert.equal(normalizeChaturbateEvent(event("broadcastStart", {})).data.status, "LIVE FROM AFTERDARK");
assert.equal(normalizeChaturbateEvent(event("broadcastStop", {})).data.status, "BROADCAST ENDED");
assert.equal(normalizeChaturbateEvent(event("roomSubjectChange", { subject: "Afterdark: open" })).data.mode, "Afterdark: open");

const commands = [
  ["!code 4821", "CODEBREAKER"],
  ["!word afterdark", "WORD SCRAMBLE"],
  ["!a", "ROOM VOTE"],
  ["!b", "ROOM VOTE"],
  ["!envelope dirty talk", "THE BLACK ENVELOPE"],
  ["!position missionary", "POSITION IMPOSSIBLE"],
  ["!charade answer", "DIRTY CHARADES"],
  ["!addword chaos", "ONE WORD STORY"],
  ["!dareanswer absolutely", "AFTERDARK DARE DECK"],
  ["!caption this is chaos", "CAPTION CLASH"],
  ["!guess 42", "GUESS THE NUMBER"],
  ["!answer correct", "COUPLE TRIVIA"],
  ["!higher", "HIGHER OR LOWER"],
  ["!lower", "HIGHER OR LOWER"]
];
for (const [message, game] of commands) {
  const result = normalizeChaturbateEvent(chat(message));
  assert.equal(result.type, "notification", message);
  assert.equal(result.data.eyebrow, game, message);
  assert.equal(result.data.kind, "game_entry", message);
  const submittedText = message.includes(" ") ? message.slice(message.indexOf(" ") + 1) : "";
  if (submittedText) {
    const publicCopy = (result.data.title + " " + result.data.message).toLowerCase();
    assert.equal(publicCopy.includes(submittedText.toLowerCase()), false,
      "viewer-submitted answer text must not be echoed to the overlay");
  }
}
assert.equal(normalizeChaturbateEvent(chat("!code 12")), null);
assert.equal(normalizeChaturbateEvent(chat("hello everyone")), null);
console.log("AFTERDARK relay normalization: PASS (14 game submission command variants + room events)");

const configured = "https://events.example.test/room/current/";
const originalFetch = globalThis.fetch;
async function simulatePolls(initial, replies) {
  const values = new Map(initial);
  const sent = [];
  const polls = [];
  const alarms = [];
  const socket = { send: message => sent.push(JSON.parse(message)) };
  const relay = new AfterdarkRelay({
    getWebSockets: () => [socket],
    storage: {
      get: async key => values.get(key),
      put: async (key, value) => values.set(key, value),
      delete: async key => values.delete(key),
      setAlarm: async time => alarms.push(time)
    }
  }, { CB_EVENTS_URL: configured });
  globalThis.fetch = async url => {
    polls.push(new URL(url));
    return replies[polls.length - 1];
  };
  try {
    for (let i = 0; i < replies.length; i++) await relay.alarm();
    return { values, sent, polls, alarms };
  } finally {
    globalThis.fetch = originalFetch;
  }
}

const past = "2026-11-30T12:00:00Z";
const storedStatus = ["pollStatus", { state: "connected", lastSuccessAt: past, lastAttemptAt: past }];
const follow = event("follow", { user: { username: "FreshViewer" } });

const recovered = await simulatePolls([
  storedStatus, ["nextUrl", configured + "?i=expired"]
], [
  new Response("", { status: 400 }),
  Response.json({ nextUrl: configured + "?i=fresh", events: [follow] }),
  Response.json({ nextUrl: configured + "?i=later", events: [follow] })
]);
assert.deepEqual(recovered.polls.map(url => url.searchParams.get("i")), ["expired", null, "fresh"]);
assert.equal(recovered.sent.filter(event => /FRESHVIEWER/i.test(event.data.title || "")).length, 1);
assert.equal(recovered.sent.filter(event => event.data.title === "CONNECTION RESTORED").length, 1);
assert.equal(recovered.values.get("pollStatus").state, "connected");
assert.notEqual(recovered.values.get("pollStatus").lastAttemptAt, past);
assert.equal(recovered.values.get("nextUrl"), configured + "?i=later");
assert.equal(recovered.alarms.length, 3);

const rotated = await simulatePolls([
  storedStatus, ["nextUrl", "https://events.example.test/room/old/?i=previous"]
], [Response.json({ nextUrl: configured + "?i=new", events: [follow] })]);
assert.equal(rotated.polls[0].pathname, "/room/current/");
assert.equal(rotated.sent.length, 0);

const foreign = await simulatePolls([], [
  Response.json({ nextUrl: "https://foreign.example.test/room/current/?i=unexpected", events: [follow] }),
  new Response("", { status: 400 })
]);
assert.deepEqual(foreign.polls.map(url => url.origin), ["https://events.example.test", "https://events.example.test"]);
assert.equal(foreign.values.has("nextUrl"), false);
assert.equal(foreign.values.get("pollStatus").lastError, "HTTP_400");
console.log("AFTERDARK relay recovery: PASS (expired cursor, feed rotation, and unexpected next URL)");
