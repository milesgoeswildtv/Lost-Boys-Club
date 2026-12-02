# Testing and verification

## Local simulation

```sh
node --test tests/simulator.test.cjs
```

The simulator runs the authored Shared Code and the original event tabs in a fresh JavaScript context per event. Room KV and the fake scheduler survive events. A simulated restart clears timers and runs App Start again. No broadcaster or real viewer data is used.

The takeover checkpoint exercised 17 scenarios in a V8 simulator with an adapter for the Node test APIs because the Cloud shell was unavailable. All passed. Before the fix, the initial 13 scenarios produced 11 failures on baseline `ec4b95f`, including Codebreaker participation and stale game claims. The actual Node CLI run is pending.

Coverage includes all five games, interleaved submissions, repeated votes and timeout callbacks, late answers, host authorization, legacy overlap, a pre-upgrade round, a failing registered module, restart before and after timeout, scheduling and KV write failure, joins, equal anonymous tips, and native panel output with and without a room goal.

## Chaturbate V2 Testbed

- [ ] Install the exact branch scripts in an isolated V2 Testbed app. Record the source commit, Testbed draft version, date, accounts used, and browser/device.
- [ ] Use the broadcaster and two viewers. Start and stop each game, join through chat, and check that a viewer cannot invoke owner controls. Check private replies and that answers stay hidden during play.
- [ ] Restart during a Codebreaker round, then after its deadline. Verify the original deadline, single result notice, and expected loyalty credit.
- [ ] Trigger two identical legitimate tips from one viewer, a tip from a second viewer, and an anonymous tip. Confirm the actual payload fields and aggregate/goal accounting. Document any available stable event identifier before implementing deduplication.
- [ ] Check ordinary chat, viewer entry/exit, a legacy game, announcements, and reward review. Confirm which events are actually installed in the Portal.
- [ ] Verify the native panel on desktop and mobile with and without a configured goal. Confirm chat controls and `!game` work when the panel permission is unavailable.
- [ ] Inspect editor diagnostics and record real callback timing, storage limits and return behavior observed. Verify the owner can stop a running game after recovery.

Testbed results and live verification are pending. The simulator models sequential events, synthetic payloads, and a controllable scheduler. Its passing cases do not establish platform serialization, read-failure recovery, or cross-key transaction safety.
