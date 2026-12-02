# AFTERHOURS architecture

## Event flow

The Developer Portal runs Shared Code before an event tab. Each tab provides the SDK capabilities its code needs through `LBC.setRuntime`. The game library routes chat, callbacks, and startup to existing room services and registered games. Shared Code also includes the legacy games, tip goal, rewards, tip menu, and announcement modules. This is a single deployable script with module boundaries inside it.

```text
Portal event tab → runtime bridge → game/room handler → KV and callbacks
                                           ↳ notices and native panel
```

## AFTERHOURS rounds

`lbc_afterhours_game_state` is the source of truth. Relevant chat commands and callbacks load the current snapshot. The snapshot keeps a deadline and a callback label, plus the game-specific payload. A new round carries a stable ID for reward deduplication. A round saved by the older version can continue using its original timestamp. The library ignores old AFTERHOURS entries in the general claim key because they can outlive the round.

Starting a round schedules its callback and persists the snapshot before announcing that play is live. Failed writes cancel the newly scheduled callback. Settling a round clears the snapshot before announcing or awarding a win. A failed timeout write schedules a retry. App Start reconstructs the timer from the persisted deadline, and stale labels and late submissions are checked against the snapshot.

Awarding points still writes a separate viewer record after round closure. A crash or viewer-record write failure during that gap can lose the award. The sequential simulator exercises interleaved events. It cannot establish how real concurrent events interact with KV or whether a multi-key transaction is possible. Treat durable reward settlement and storage-read failure behavior as follow-on work before expanding the economy.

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
