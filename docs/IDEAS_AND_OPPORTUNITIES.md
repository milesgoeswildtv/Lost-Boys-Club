# Ideas and opportunities

## Quick wins

**Coming Up slate.** Show the next two games between rounds so viewers know what’s worth sticking around for. Use titles from the saved lineup, an owner command, and the native card’s existing safe area. Keep the slate brief so the hosts can reset without filling the screen. **Difficulty** Low. **Recommendation** Build next after the first combined Testbed rehearsal.

**What’s On shortcut.** Show the viewer the active game, its entry command, and the current clue in a private notice. Late arrivals can catch up without a room-wide announcement. Reuse the `!game` response from the existing game snapshot in a shortcut handler. **Difficulty: low.** V2 currently allows one shortcut per app. **Recommendation:** build after selecting the best use for that slot. [V2 Shortcuts](https://devportal.cb.dev/wiki/shortcuts)

## High value

**The House Vault.** Each distinct player in a completed round adds one contribution to a common target, unlocking a host-scheduled co-op challenge. Quiet viewers get a free way to contribute, and regulars can watch the room’s progress across nights. Use durable round IDs, a shared counter, a configurable threshold and a completion event. **Difficulty: medium.** Tune the threshold around typical room size and add a recovery path for interrupted settlements. **Recommendation:** build after the reward recovery milestone.

## Experimental

**Season finale lighting.** Add a brief edge wash when a community milestone unlocks an extra round. Reuse the relay’s manual effects until the native community milestone is available. Frequent milestones would dilute the effect. **Difficulty** Medium. **Recommendation** Rehearse one host-triggered finale before automating it.

**Duo Relay.** One host gives a clue, the room answers, and the second host reveals the next stage. Both performers have an explicit role and viewers can join between stages. Use permission-checked host controls, a staged round definition and a skip action. **Difficulty: medium.** Handoffs add live workload. **Recommendation:** rehearse a short round in Testbed.

## Long-term opportunities

**Season Passport.** Players collect private stamps across different games. The collection rewards trying the full library and gives occasional visitors a goal that survives broadcasts. Use versioned viewer records, a season schedule, and an opt-in standings view. **Difficulty: medium-high.** Season variety and record retention determine its value. **Recommendation:** build after the game contract and private progression are established.

## Wild ideas

**The Room Writes the Finale.** Votes across a short run of broadcasts determine the final community challenge. Returning viewers can see the consequences of their choices. Use an authored branch graph, persisted story progress, and host-controlled pauses and recaps. **Difficulty: high.** Content production and missed-broadcast recaps are the main costs. **Recommendation:** pilot a three-session arc before investing in longer seasons.
