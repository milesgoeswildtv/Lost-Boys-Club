# Testing and verification

## Local simulation

```sh
node --test tests/simulator.test.cjs tests/preview.test.mjs
```

The simulator runs the authored Shared Code and the original event tabs in a fresh JavaScript context per event. Room KV and the fake scheduler survive events. A simulated restart clears timers and runs App Start again. No broadcaster or real viewer data is used.

The full suite passes 62 scenarios on Node v24.22.3. All ten Guess the Number regression cases failed on the earlier checkpoint, commit `4b75695`. The bundle verifier passed `node --check`.

Coverage includes all five games, interleaved submissions, repeated votes and timeout callbacks, late answers, host authorization, legacy overlap, a pre-upgrade round, a failing registered module, restart before and after timeout, scheduling and KV failure, joins, equal anonymous tips, and native panel output with and without a room goal. Winner-credit tests cover rejected profile writes across restart, failed cleanup after successful credit, failed profile reads, and a failed round read during a start command.

Redemption tests cover a failed request write, restart during debit, replay during cleanup, interrupted refunds, queue read errors, old sequence migration, full queues, durable approval notices, and ambiguous legacy IDs.

Guess the Number tests cover restart and expiry, replay of an earlier callback, a late winning answer, migration of stored rounds and scores, and recovery from timer, submission, scoreboard, reward, and cleanup failures.

## Playable preview

The preview harness starts and stops all eight games through their actual chat scripts. Automated tests cover private notices, restart recovery, the sample vote, the Vault's two-viewer requirement, saved Passport progress, and the Duo Relay host handoff. Headless Chromium checks exercise the interactive preview on desktop and at mobile viewport widths, including reward redemption and refund.

The House Vault, XP, badges, the Season Passport, and Duo Relay run in the preview harness. They have no native handlers yet. Real Chaturbate event delivery, panel layout and permissions, and simultaneous KV access remain Testbed checks.

## Chaturbate V2 Testbed

- [ ] Install the exact branch scripts in an isolated V2 Testbed app. Record the source commit, Testbed draft version, date, accounts used, and browser/device.
- [ ] Use the broadcaster and two viewers. Start and stop each game, join through chat, and check that a viewer cannot invoke owner controls. Check private replies and that answers stay hidden during play.
- [ ] Restart during a Codebreaker round, then after its deadline. Verify the original deadline, single result notice, and expected loyalty credit.
- [ ] Repeat the restart check for Guess the Number and verify `!scoreboard` and the winning viewer's `!points` after the original deadline or a successful guess.
- [ ] Trigger two identical legitimate tips from one viewer, a tip from a second viewer, and an anonymous tip. Confirm the actual payload fields and aggregate/goal accounting. Document any available stable event identifier before implementing deduplication.
- [ ] Check ordinary chat, viewer entry/exit, a legacy game, announcements, and reward review. Confirm which events are actually installed in the Portal.
- [ ] Redeem a reward with a viewer balance, verify its debit and request ID, restart the draft, then deny the request. Verify the balance is restored and repeating the deny leaves it unchanged.
- [ ] Verify the native panel on desktop and mobile with and without a configured goal. Confirm chat controls and `!game` work when the panel permission is unavailable.
- [ ] Inspect editor diagnostics and record real callback timing, storage limits and return behavior observed. Verify the owner can stop a running game after recovery.

Testbed results and live verification are pending. The Cloud browser failed to initialize before it could reach the Developer Portal. The simulator models sequential events, synthetic payloads, and a controllable scheduler. Platform event serialization, callback rescheduling semantics, and parallel KV behavior still need verification.

## Integration checkpoint

The integration branch brings together the 11-game native and stream branch and the takeover recovery fixes. Run the Node suite, the bundle verifier, and the relay normalization suite. Integration cases cover all game starts and stops, private host navigation, a late viewer, disabled starts, a migrated reward queue, viewer-exit credit, and publish-after-settlement behavior for Codebreaker.

The local preview includes the existing overlay's demo route at `/stream/index.html?demo=1`. The new native Codebreaker card needs a Testbed install and an encoder rehearsal. [Run of show and acceptance steps](STREAM_REHEARSAL.md)

The relay alarm fixtures cover a rejected cursor, a changed feed URL, and an unexpected continuation URL. The deployed relay still reported a historical HTTP 400 and zero connected clients when checked. The source recovery change has yet to be exercised against the broadcaster's real event feed.

## Couple lineup verification

The current suite plays all four new games through native handlers and checks archive defaults, restart recovery, vote locking, host-only reveals, multi-stage timers, hidden envelope prompts, and failed writes. Launch the private playtest and open **Overlay rehearsal** in another tab to follow prompt and result events. The native Chaturbate overlay still needs the Testbed rehearsal.

## Media claims and lineup

The 62-scenario suite checks free-play funding, private claims, host-only review, undelivered refunds after restart, retry protection, and retained requests after a shelf edit. Lineup cases check exact prompt selection, active-round protection, private prompt numbers, and a failed start preserving its queued slot. The browser rehearsal uses demo content and host fulfillment actions. Confirm platform behavior in Testbed before using these features in the live room.

## Broadcast effects

The simulator checks phase duration, overlay resend after restart, and clue progress without changing the deadline. Chromium rehearsal checks the native overlay alongside the relay at 720p and 1080p, the tour on a phone-sized viewport, reduced motion, resend without a second entrance, and old cue rejection. It also verifies that the relay continues showing tip alerts in the paired scene and that its game window is available with the default URL. Verify the native events and both browser sources together in the Chaturbate [Testbed rehearsal](STREAM_REHEARSAL.md).

The Coming Up simulator case checks broadcaster authorization, title-only output, active-game protection, and queue preservation. The Chromium rehearsal checks expiry, replacement by the next round, and loading and expiring a slate in the secondary overlay tab.

## Show-day verification

The app simulator covers the opt-in native menu, exact-price matching, anonymous identity handling, private notices, and rejected storage operations. Goal tests exercise pause, late tips, queue advancement, and a failed completion write. Chromium confirms the paired relay keeps the tip card when vote events arrive, diagnostics render as text, and a timed game card clears if its closing event does not arrive. Static lint checks the production JavaScript for undeclared names and unused local code.

The hosted relay reported HTTP 400 from its upstream feed and zero overlay clients when checked. Its hosted overlay did not include paired mode. Those readings do not establish whether a newly connected source will recover. The signed-in Chaturbate Testbed run and the broadcaster’s OBS check remain open. Use [the pre-show checklist](SHOW_DAY.md) to record the result.
