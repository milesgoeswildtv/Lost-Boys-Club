# AFTERHOURS show-day setup

## Before the camera goes live

1. Stage a copy of the app in Chaturbate Testbed. Paste `chaturbate/shared_code.js` into **Shared Code**, each script in `chaturbate/handlers/` into its matching event, and `chaturbate/advanced_settings.json` into **Advanced Settings**. The departure event is **User Leave**. The optional menu event is **Tip Dialog Open**. [Developer Portal](https://devportal.cb.dev/)
2. Put `chaturbate/overlays/couple-games.html` and `couple-games.js` in the app's **Couple Games** Broadcast Overlay. Add the Testbed overlay link above the camera as a full-canvas browser source in OBS. Grant the app **Broadcast panel** for the room panel and **Tip options** for the tip dialog. Tip options are exclusive to one app per room. [App permissions](https://devportal.cb.dev/wiki/app-lifecycle)
3. Verify the controls below with a broadcaster and one viewer. Use Testbed tokens and keep OBS streaming off. Use the previous known-working live setup if this build fails the rehearsal or there is no time to test it.

| Check | Action and expected result |
| --- | --- |
| Chat and native overlay | Broadcaster runs `/ab lineup add bad 2`, `/ab lineup add said 3`, then `/ab lineup show`. The slate lists both titles. `/ab lineup start` replaces it with the first prompt. |
| Vote and points | Viewer votes `!b` twice. The second vote is rejected privately. Broadcaster runs `/ab couple close`. Chat and OBS show A: 0 · B: 1. `!points` confirms one point from the vote. |
| Menu and goal | Add one test menu item and enable requests. Open Chaturbate's tip dialog as the viewer. Confirm the label and amount, send the listed amount, and verify one private match notice and the expected room-goal progress. |
| Next game | Run `/ab lineup start`. Both men pick their answers off camera. Close the chat vote, then use `/ab couple reveal a b` to reveal both picks in Host A and Host B order. |
| Relay alerts | If you use the separate relay source, check that it has a connected client and a recent successful poll. Rehearse one tip alert with the native game card visible. If the relay is down, use the native game overlay, chat acknowledgment, and Chaturbate panel for the show. |

The current hosted relay may still serve an earlier frontend and has reported HTTP 400 from its feed. The updated paired mode is in this package. See [OBS layering](STREAM_REHEARSAL.md).

## Menu for the two of you

Pick the prices and bits you both want to offer. These are example commands you can enter in Testbed first. Check `/ab menu show` for existing rows and choose prices that are available.

```text
/ab menu add 25 Make him blush with your dirtiest pickup line
/ab menu add 75 Whisper something filthy in his ear
/ab menu add 150 Slow striptease for him
/ab menu requests on
```

The native dropdown displays a price and request label. The viewer enters the listed token amount. A tip at that exact price sends the broadcaster a private **TIP MENU MATCH** so you can decide when to play the bit. Chat retains the ordinary tip acknowledgment. Use `/ab menu requests off` to switch the dropdown and matching off and keep the chat menu. [How Chaturbate’s tip dropdown works](https://devportal.cb.dev/wiki/api/room-set-tip-options)

For a shared room target, try `/ab goal set 300 The Slow Strip` and `/ab goal queue 600 Midnight Confessions`. The panel and `!goal` display progress. Both of you cue the bit after the goal is reached. Viewers can join every game for free and earn points through play.

## Opening run

- **Doors open.** Host A greets chat. Host B previews one menu request you’d both enjoy. Put the upcoming games on screen once.
- **Bad Influence, round 2.** Chat picks the line. One of you says it into the other man’s ear. Give the room a beat to see his reaction.
- **He Said / He Said, round 3.** Both of you commit privately before chat votes. At the reveal, each guy gets to defend his pick.
- **Make Him Break, round 4.** Give both men the same opener and 20 seconds apiece. End with a separate vote on who kept his composure.
- **The Black Envelope, round 2.** Read the clues while guesses are open. When you open it, let one guy deliver his answer, then hand the mic to the other.

Use `/ab couple stop` to clear an active game and move on. Use `/ab couple overlay` during a round to resend the card after an OBS source reconnect. [Full run of show](STREAM_REHEARSAL.md)
