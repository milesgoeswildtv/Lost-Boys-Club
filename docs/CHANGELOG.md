# Changelog

## Show-day readiness

- Connected the saved chat menu to the native tip dialog with opt-in private exact-price notices. Preserved anonymous tips and separated room support from free-play points.
- Protected stored tip totals and menus on read failures, froze paused and ended targets, rejected late timed-goal progress, and made goal notices follow a successful save.
- Corrected the **User Leave** deployment mapping, removed unused code, escaped relay diagnostics, and stopped paired game entries from replacing the tip card in OBS. A timed card clears if its closing event does not arrive.

## AFTERHOURS broadcast effects

- Added phase labels, a deadline-driven countdown line, a clear Host B handoff, and separate motion cues for a tally, a couple reveal, and an opened envelope. Animation stays inside the card and respects reduced motion.
- Added a relay source mode for pairing the native game card with the existing alerts and room rail in one OBS scene.
- Added a broadcaster-triggered Coming Up card for the next two games in the saved lineup.

## Media rewards and tonight’s lineup

- Added video and photo-album offers, private viewer claim status, and a host queue for approvals, delivery tracking, and refundable undelivered requests.
- Added a saved lineup for exact prompt numbers with owner-only start and skip controls.
- Added both flows to the private browser playtest with simulated media offers.

## AFTERHOURS couple lineup

- Replaced the default arcade menu and browser game floor with Bad Influence, He Said / He Said, Make Him Break, and The Black Envelope.
- Added rotating or host-selected prompts, timed votes and host turns, private rehearsal locks, and a black, hot pink, and acid green broadcast card.
- Kept the earlier game handlers available for recovered rounds and optional archive access.

## Playable roadmap preview

- Added a browser room that runs the native scripts against simulated Chaturbate events with role switching, chat, tips, rewards, panel output, and restarts.
- Connected play to a cooperative House Vault, viewer XP and Passport stamps, and a two-host relay inside the preview.

## Guess the Number recovery

- Assigned each new round its own callback and restored the persisted deadline on restart.
- Recorded results before updating the scoreboard and the winner's points. Retries use receipts to apply each update once.
- Kept existing commands, scores, and saved rounds compatible.

## Recoverable reward redemption

- Recorded redemption debits and declined-request refunds before applying them. Storage retries use a receipt saved with the viewer balance.
- Preserved all open requests at queue capacity, retained existing request IDs during migration, and blocked review of ambiguous legacy IDs.
- Changed approval, debit, and refund confirmations to follow successful writes.

## Recoverable AFTERHOURS winner credit

- Persisted the winner before crediting points so failed reads, writes, and restarts can be retried without accepting a different winner.
- Added a win receipt to the viewer profile so cleanup retries preserve the original credit even after newer awards roll off the recent ID list.
- Distinguished a missing round or profile from a failed read on the settlement path. The Cloud shell now runs the Node suite directly.

## AFTERHOURS takeover checkpoint

- Loaded game state per relevant event and used the existing round snapshot as the authoritative state.
- Restored the original deadline after restart, rejected late submissions and stale callbacks, and made round writes fail before notices or scoring.
- Retained game commands, free-play scoring, the existing storage key, and compatibility with older round snapshots. Legacy starts now wait for an active AFTERHOURS round to finish or be stopped.
- Added private `!game` instructions and an active-game view in the native panel, including rooms with a configured goal.
- Added a zero-dependency simulator, a verification record, an initial roadmap, and a product ideas backlog.
