# Feature status

The four couple games are the default in the native menu and private playtest. The original arcade uses an opt-in setting. [Couple game questions](COUPLE_GAME_QUESTIONS.md) · [Rehearsal](STREAM_REHEARSAL.md)

Baseline `ec4b95f` on `main` contained one Shared Code script, seven event tabs, operational notes, and no executable test suite. Existing QA records describe mocked checks of earlier releases. This matrix describes current source and test coverage.

| Feature | Status and evidence |
| --- | --- |
| Codebreaker, Word Scramble, Would You Rather, Position Impossible, Charades | Authored at baseline. Fresh-event simulation reproduced broken participation or timer behavior. The takeover branch rehydrates the round, and success paths for all five pass the simulator. Testbed pending. |
| AFTERHOURS restart, timeout, and winner handling | Now covered for startup before and after expiry, stale labels, late answers, and transient snapshot write failures. Callback delivery and simultaneous real requests remain unverified. |
| Broadcaster controls | Existing owner-gated commands. Simulation covers viewer rejection and mutual exclusion between an AFTERHOURS round and legacy game starts. |
| Guess the Number and scoreboard | Simulation covers saved rounds, original deadlines, stale callbacks, late entries, and retryable scoreboard and winner credits. Testbed pending. |
| Higher or Lower and Couple Trivia | Authored legacy modules. Full play, recovery, and scoring regressions remain open. |
| Below-camera panel | Authored as a native template. The branch renders active AFTERHOURS information and retains a goal row when configured. Desktop and mobile Testbed pending. |
| Tip totals, acknowledgment, and room goals | Simulation covers equal anonymous tips, aggregate totals, acknowledgment cooldown, timed stage changes, paused progress, late tips, and rejected writes. Real tip identity and concurrent delivery remain Testbed checks. |
| Viewer recognition | Source has welcome and User Leave handlers. Simulation covers repeat-join cooldown and one credit for a completed viewing interval. Verify actual User Leave delivery in Testbed. |
| Loyalty | Points, reward catalog, requests, and host review. Simulated debits and refunds resume after interrupted writes. The queue preserves unreviewed requests, reads the prior storage format, and rejects ambiguous duplicate IDs during review. Real callback and KV behavior remain unverified. |
| AFTERHOURS winner credit | Pending outcomes resume after restart or storage errors in simulation. The viewer profile records the confirmation alongside credit. Parallel platform events and older game settlement remain unverified. |
| Tip menu and announcements | The saved tip menu serves private chat replies and can populate Chaturbate’s tip dialog. Simulation verifies the opt-in switch, owner-only exact-price match notices, and anonymous tips. The native dropdown and scheduled announcements need Testbed verification. |
| One Word Story, Afterdark Dare Deck, Caption Clash | Preserved from the richer stream branch. The simulator covers start and stop for all three. A fresh event can now stop a saved round. |
| Native broadcast overlay | Codebreaker and the default four couple games emit public-safe game cards. The new relay source can suppress per-vote popups in paired mode. Browser rehearsal passed. Chaturbate Testbed and OBS verification are pending. |
| Community and progression | House Vault, Duo Relay, XP, an achievement badge, and the Season Passport are playable in the browser preview. Native deployment is pending. |
| Native shortcuts | Planned candidate. |
