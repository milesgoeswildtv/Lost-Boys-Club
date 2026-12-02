# AFTERDARK BROTHERHOOD · Couple-game rehearsal

Load the usual AFTERDARK scene. Keep the activity card away from the center of the camera. Stage Shared Code, all event tabs, Advanced Settings, and the Couple Games Broadcast Overlay in a Testbed copy. Add the overlay URL to OBS or Streamlabs before starting a round. Run `/ab couple overlay` to resend the active card after a source reconnect.

| Cue | On camera | Controls |
| --- | --- | --- |
| Doors open | Host A says “You know how to vote. The bad ideas are our department.” Host B brings up the first choice. | `/ab bad start 2` |
| Bad Influence | Chat picks which line gets delivered into his ear. Read the winning option and play off the reaction. | `!a` / `!b` · host can use `/ab couple close` |
| He Said / He Said | Privately pick A or B for who is more likely to say “on your knees” first. Chat predicts agree or split. Each of you defends his answer after the reveal. | `/ab said start 3` · close voting · `/ab couple reveal <a|b> <a|b>` |
| Make Him Break | Chat picks the opener. Give each guy 20 seconds. Let chat call the winner. | `/ab break start 4` · `/ab couple next` for each host |
| Open the envelope | Read the clues while chat guesses. Open the prompt, put the other guy on the spot, and let him answer back. | `/ab envelope start 2` · use `/ab couple next` for clues · `/ab couple close` to open |

The Games submenu uses `/ab 1` from the main menu and offers all four games. Use `/ab couple stop` to clear an active bit. The original arcade menu is available through the **Legacy arcade** setting. It defaults off.

Queue up to eight exact prompts before the show with `/ab lineup add <bad|said|break|envelope> <1–6>`. Use `/ab lineup` to check the order, `/ab lineup start` to start the next queued round, and `/ab lineup skip` to remove the next slot. Viewers can use `!lineup` to see game names. Sealed prompts and host answers stay backstage until reveal.

## Accept the rehearsal

- Verify the overlay shows each public prompt, available votes, countdown, handoff, and final result.
- For He Said, agree on a private way to mark both answers. Send both through the broadcaster chat command after voting closes. Anyone who sees that command at reveal sees only details being revealed at that moment.
- For The Black Envelope, confirm the private host prompt and accepted answer first appear in the reveal.
- Check the graphic beside the two of you on camera and on a phone. The existing Control Room can publish a manual card if the overlay needs a fallback.

[All 24 questions and cues](COUPLE_GAME_QUESTIONS.md)
