# AFTERHOURS architecture

## Event flow

The Developer Portal runs Shared Code before an event tab. Each tab provides the SDK capabilities its code needs through `LBC.setRuntime`. The game library routes chat, callbacks, and startup to existing room services and registered games. Shared Code also includes the legacy games, tip goal, rewards, tip menu, and announcement modules. This is a single deployable script with module boundaries inside it.

```text
Portal event tab → runtime bridge → game/room handler → KV and callbacks
                                           ↳ notices and native panel
```

## AFTERHOURS rounds

`lbc_afterhours_game_state` is the source of truth. Relevant chat commands and callbacks load the current snapshot. The snapshot keeps a deadline and a callback label, plus the game-specific payload. A new round carries a stable ID for reward deduplication. A round saved by the older version can continue using its original timestamp. The library ignores old AFTERHOURS entries in the general claim key because they can outlive the round.

Starting a round schedules its callback and persists the snapshot before announcing that play is live. Failed writes cancel the newly scheduled callback. A timed-out or manually stopped round clears its snapshot before announcing the result. A failed timeout write schedules a retry. App Start reconstructs the timer from the persisted deadline, and stale labels and late submissions are checked against the snapshot.

For wins, the same key stores a pending result before the app changes the viewer balance. The pending result locks the winner, closes entries, and defers new rounds. The viewer record stores any uncredited participation point and the five-point win alongside the last AFTERHOURS win ID in one write. The callback, App Start, or the next relevant game command can retry settlement. If profile credit succeeds and clearing the pending result fails, the saved win ID prevents a second credit even after later awards roll off the recent ID list. The result notice follows cleanup. An interruption after cleanup and before the notice can lose the notice.

Round and winner-profile reads use the SDK's missing-key default and preserve errors so a transient read failure cannot overwrite existing state. Deploy Shared Code with the matching event tabs to use this behavior. The simulator covers sequential failures and retries. Platform event serialization and parallel KV access remain unverified.

## Guess the Number

The original `lbc_v1_game` and `lbc_v1_records` keys still hold the round and scoreboard. New rounds carry their own callback label and round ID. Startup schedules the remaining time from the saved deadline. Older active rounds can recover using their original label and start timestamp. Submissions at or after the deadline trigger expiry.

Before updating the scoreboard, the game saves the outcome and closes submissions. The scoreboard saves the last applied round ID alongside its counters. The winner profile saves a separate Guess the Number receipt in the same write as its points, using the same credit function as AFTERHOURS wins. The app can retry each write and sends the result after cleanup. Other participation awards, Higher or Lower, and Couple Trivia still have separate recovery gaps.

## Reward redemption

The room's request record contains the next ID, retained requests, and one unfinished debit or refund. A redemption reserves its ID and records the intended debit before saving the viewer's balance. A decline records the intended refund before crediting the viewer. The profile write includes a receipt for that operation. Queue cleanup confirms the result and unlocks another operation. App Start, a retry callback, or a relevant reward command can resume it. Approval only needs a single queue write.

Old request arrays are read in place. The first successful mutation writes the new envelope under the same key, using the greater of the old sequence and the highest request ID plus one. Before any rollout, retain a copy of both old KV values and the viewer profiles needed for recovery. An older app version cannot read the new envelope. Backup restoration must account for any newer debits or refunds.

## Presentation and privacy

The panel uses the native three-row template. With a goal configured it shows the active AFTERHOURS game alongside goal progress. The `!game` command privately gives a viewer the entry command, time left, and relevant clue or choices. Answers stay in the round snapshot until the round concludes. Host commands use the platform owner flag. Existing welcomes retain a per-viewer cooldown, and anonymous tips contribute to totals without attaching their username to public outputs.

## Chaturbate V2 contracts

| Area | Verified from official documentation or pending verification |
| --- | --- |
| Runtime | The V2 IDE uses JavaScript event handlers and supports chat, tips, joins, and departures. The platform forbids external scripts and API calls. [V2 introduction](https://devportal.cb.dev/wiki/introduction) |
| Lifecycle | Apps run after installation. Upgrades can stop and restart the app and clear active callbacks. KV is scoped to the app and broadcaster. [App lifecycle](https://devportal.cb.dev/wiki/app-lifecycle) |
| Timers | A callback is scheduled by label and delay. The callback event supplies the label. [Callback event](https://devportal.cb.dev/wiki/event-handlers/callback) |
| Panel | Rendering uses Broadcast Panel Update and an exclusive permission. Reloads are throttled to one per second per app in a room. [Permissions](https://devportal.cb.dev/wiki/app-lifecycle) · [Panel reload](https://devportal.cb.dev/wiki/api/room-reload-panel) |
| Tip dialog | A permission-gated Tip Dialog Open event can provide choices. A selected choice appears as text in the tip message. Current source provides informational chat commands. [Tip options](https://devportal.cb.dev/wiki/api/room-set-tip-options) |
| Packaging | This repository stores the Portal scripts directly. The community AppV2 DevKit is a candidate if a future module split warrants TypeScript and build tooling. [AppV2 DevKit](https://github.com/recursivedesire/Chaturbate-AppV2-DevKit) |
| Platform tests | Confirm event payloads, timer behavior, production KV read/write semantics and limits, panel rendering, and tip-event identity in Testbed. |

## Stream integration

The integration branch combines the richer 11-game branch with the recoverable rounds and rewards work. The dispatcher reads active game snapshots for the host controls, private `!game` instructions, and the native panel. The relay remains the path for the existing OBS and Streamlabs visuals.

Codebreaker also publishes an `afterhours.codebreaker` event to the platform's native Broadcast Overlay. The start event sends the deadline. The result sends the public message and revealed code after settlement. The room outcome and scoreboard stay in Chaturbate. The website can rehearse the same start and result events with its simulated runtime. It does not receive live room state.
