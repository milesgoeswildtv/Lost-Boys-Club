import { createRoom } from "./room.mjs";

export const tourScenes = [
  {
    id: "vote", title: "Live vote", game: "Bad Influence",
    description: "The stream card gives chat both choices and the command. The winning line lands in the same corner after voting closes.",
    cue: "Host A closes voting. The two of you play the winning bit.",
    action: "Show the tally",
    afterAction: "Tally on screen",
    afterCue: "Option B took it. Give the room the line they picked.",
    prepare(room) {
      room.launch("bad-influence", 2);
      room.send("moth", "!a");
      room.send("rook", "!b");
      room.send("static", "!b");
      room.advance(8);
    },
    interact(room) { room.control("close"); }
  },
  {
    id: "reveal", title: "Couple reveal", game: "He Said / He Said",
    description: "Chat predicts whether you’ll agree. The camera card shows both answers together when the host reveals them.",
    cue: "Both answers are locked privately. Reveal them together, then let each guy defend his pick.",
    action: "Reveal both answers",
    afterAction: "Both answers revealed",
    afterCue: "You both picked yourselves. Let chat hear the case for each answer.",
    prepare(room) {
      room.launch("he-said", 3);
      room.lock("host", "a");
      room.lock("cohost", "b");
      room.send("moth", "!b");
      room.send("rook", "!a");
      room.send("static", "!b");
      room.control("close");
    },
    interact(room) { room.reveal(); }
  },
  {
    id: "handoff", title: "Host handoff", game: "Make Him Break",
    description: "The card tells viewers whose turn it is. The second clock waits until you’re ready to start it.",
    cue: "Host A just finished. Start Host B when the camera and both of you are ready.",
    action: "Start Host B",
    afterAction: "Host B is on the clock",
    afterCue: "Host B has 20 seconds to make Host A crack with the same opener.",
    prepare(room) {
      room.launch("make-him-break", 4);
      room.send("moth", "!b");
      room.send("rook", "!b");
      room.control("close");
      room.control("next");
      room.advance(20);
    },
    interact(room) { room.control("next"); }
  },
  {
    id: "envelope", title: "Open the envelope", game: "The Black Envelope",
    description: "Chat sees the clues and sends a guess. The answer and the host’s line appear only when the envelope opens.",
    cue: "Take one last guess, then open the envelope and read the prompt to him.",
    action: "Open the envelope",
    afterAction: "Envelope opened",
    afterCue: "Tell your side of the first flirt. Hand it over so he can tell his.",
    prepare(room) {
      room.launch("black-envelope", 1);
      room.control("next");
      room.control("next");
      room.send("moth", "!envelope first flirt");
      room.send("rook", "!envelope pickup line");
      room.advance(12);
    },
    interact(room) { room.control("close"); }
  },
  {
    id: "lineup", title: "Tonight’s lineup", game: "Host controls",
    description: "The Coming Up card shows the next two games. Each prompt stays backstage until its round starts.",
    cue: "Let Coming Up give you a beat to reset. Start the next queued round when you’re ready.",
    action: "Start next round",
    afterAction: "Queued round started",
    afterCue: "Bad Influence is on screen. The other three rounds stay queued.",
    prepare(room) {
      room.send("moth", "!lineup");
      room.send("host", "/ab lineup show", { silent: true });
    },
    interact(room) { room.send("host", "/ab lineup start", { silent: true }); }
  },
  {
    id: "rewards", title: "Reward claim", game: "Brotherhood Points",
    description: "Playing earns points. Viewers can request an album or video and check its status privately. The hosts review the claim.",
    cue: "This album request is ready to approve. The preview uses demo titles and tracks delivery status.",
    action: "Approve the demo claim",
    afterAction: "Demo claim approved",
    afterCue: "Moth has a private confirmation. The claim stays open until the hosts arrange delivery and mark it delivered.",
    prepare(room) {
      for (let i = 0; i < 5; i++) {
        room.launch("bad-influence", 1);
        room.send("moth", "!a");
        room.send("rook", "!b");
        room.control("close");
        room.advance(1);
      }
      const album = room.snapshot().rewards.items.find(item => item.kind === "album");
      room.send("moth", "!points");
      room.redeem(album.id);
    },
    interact(room) {
      room.select("host");
      room.review("approve", room.snapshot().rewards.requests[0].id);
      room.select("moth");
    }
  }
];

export function prepareTourScene(native, index) {
  const room = createRoom(native, { clock: () => 1700000000000 });
  for (const [alias, prompt] of [["bad", 2], ["said", 3], ["break", 4], ["envelope", 1]]) {
    room.send("host", "/ab lineup add " + alias + " " + prompt, { silent: true });
  }
  const scene = tourScenes[index];
  scene.prepare(room);
  return { room, scene };
}
