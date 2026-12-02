# AFTERDARK BROTHERHOOD · Run of show

This rehearsal pairs the native room with the existing Streamlabs or OBS look. The browser playtest lets you learn the commands with simulated viewers. Use a Chaturbate Testbed copy for the camera and native overlay rehearsal.

## Before the room opens

- Load the usual AFTERDARK scene. Keep activity cards in a corner and leave the camera's center clear. Use the existing AFTERDARK overlay for room alerts and visuals.
- In the Developer Portal copy, stage Shared Code, all eight event tabs, Advanced Settings, and the Codebreaker Broadcast Overlay together. The overlay files live under `chaturbate/overlays/`. Add the generated overlay URL as a browser source above the camera and check it on the encoder you plan to use. On Streamlabs Mobile, verify the Custom URL source on the phone.
- Check mic levels and cue assignments. Host A owns start, stop, and result controls. Host B reads the prompt, reacts to chat, and keeps the camera segment moving.
- Start a throwaway Codebreaker round in Testbed. Run `/ab codebreaker overlay` if the browser source joined late. Finish it with two test viewers and check that the same result appears in chat and on camera.

## A 15-minute opening set

| When | What viewers see and hear | Host action |
| --- | --- | --- |
| **Doors open · 0:00** | Host A says “Welcome to Afterdark. We’ll give you the prompt. Chat gets to decide where this goes.” Host B points out `!game` for anyone arriving late. | Open `/ab` privately. Keep the overlay clear of the camera until a round starts. |
| **First round · 1:00** | Codebreaker appears in a corner with the command and clock. Host B narrates the pressure without reading private hints. Give late arrivals one quick reminder about `!code`. | Host A sends `/ab codebreaker start`. After the result, read the winning name once and leave room for the reaction. |
| **Give chat the wheel · 4:00** | “A or B? We’ve got strong opinions. You get the final vote.” Each host argues for one of the actual displayed options, then reacts to the tally. | Start `/ab wyr start`. The existing overlay Control Room can show the prompt and post the final tally from chat. |
| **The room writes the bit · 8:00** | “Caption this. We’ll give you a pose and 90 seconds.” Host B performs a pose you both choose. The hosts read a short list of entries aloud and pick the line they want to feature. | Start `/ab caption start`. Use `/ab caption winner <username>` before the round ends. Use the verified result in the existing overlay Control Room. |
| **Close the set · 13:00** | Call out the memorable line or result and name the next activity. If the room is quiet, use One Word Story as an easy way back in. | Start `/ab story start` if you want another short round. Use `/ab 1` then `/ab 12` to end an active game from the menu. |

For a shorter opening, run Codebreaker and one audience vote. If the native card fails to refresh, keep playing through chat, hide that source, and use the existing Control Room to post the official result. If the automatic tip and follow feed is reconnecting, the host can still publish cards through the operator path once the overlay relay is connected.

## What to verify before a live show

- An owner can start and stop a round, and a viewer sees only their own private replies.
- The on-camera Codebreaker card shows only the public instructions and countdown during play. It reveals the answer after the saved result.
- A reconnect can recover the active card with `/ab codebreaker overlay`.
- The scene remains readable on a phone, and the presenters stay clear of the graphics.
- The site playtest and native room use consistent names and instructions. The site still stores simulated results in the browser.
