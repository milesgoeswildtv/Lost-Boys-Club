# Afterdark Brotherhood — Goals, Loyalty & VIP

## One progression economy

**Brotherhood Points** are the spendable balance in the native app. The browser playtest uses separate local XP and Passport stamps to show progression. Only Brotherhood Points pay for reward claims.

Points are engagement rewards only. They have no cash value, cannot be purchased, and do not improve game odds or grant paid-entry access. Tips never award loyalty points.

### Earning defaults

| Activity | Loyalty points |
|---|---:|
| Verified room viewing | 1 per complete 5 minutes |
| Meaningful chat engagement | 1, no more than once per 10 minutes |
| Valid entry in a couple game | 1 per viewer per round |
| Winning a legacy arcade game with a points prize | +5 bonus |
| First room visit of a UTC day | 2 |

Chat engagement ignores commands and very short messages. Duplicate/replayed game awards remain protected by their existing award IDs. Viewing time is measured from room-enter to room-exit events; sessions are capped at 24 hours. Sessions are not carried across an app restart, because continued presence cannot be verified after restart.

The earning values are configurable constants in the unified loyalty module.

### Viewer commands

- `!points` — current loyalty balance.
- `!rewards` — reward catalogue.
- `!redeem 1` — request a catalogue reward.
- `!claims` — privately check your latest requests and delivery status.
- `!profile` — balance, earned points, games played, wins, and VIP tier.
- `!vip` — your permanent room VIP tier and lifetime room-tip total.
- `!leaderboard wins|games|points` — top-five records.

### Broadcaster reward controls

- `/ab rewards add video 25 After the Lights`
- `/ab rewards add album 15 Green Room Album`
- `/ab rewards add 100 Reward name` — add a regular perk.
- `/ab rewards remove 1`
- `/ab rewards list`
- `/ab rewards pending`
- `/ab rewards approve 1`
- `/ab rewards deny 1` — denial refunds the requested points.
- `/ab rewards fulfill 1` — mark an approved video or album request delivered after you arrange delivery.
- `/ab rewards refund 1` — return points for an approved media request that hasn’t been delivered.
- `/ab points grant username 10` — manual loyalty bonus.
- `/ab admin` — control dashboard.
- `/ab admin vip` — VIP summary.

Each viewer may have up to the configured number of pending requests (three by default). The room retains 50 requests and preserves open requests ahead of closed history. If storage fails, the pending debit or refund can be retried. Approval records broadcaster fulfillment as due.

The media shelf stores titles, prices, and claim status. It keeps approved media requests in the host queue until you mark them delivered or issue a refund. Chaturbate V2 apps cannot grant access to Chaturbate photos or videos. Pick a private delivery method supported by your media host before listing a real reward. The playtest uses demo titles and simulated fulfillment. [Chaturbate V2 app capabilities](https://devportal.cb.dev/wiki/introduction)

## Permanent room VIP

VIP is independent of Loyalty Points. It is based only on tips received directly in this Chaturbate room. Other rooms, external purchases, platform purchases, and redeemed points do not count. VIP never expires and cannot be lost by spending points.

Chaturbate's published broadcaster conversion rate is **$0.05 per token**. This implementation uses that published room-tip conversion to calculate the displayed USD total: tokens × $0.05. It represents the broadcaster-side Chaturbate conversion value, not the viewer's retail purchase cost or a net payout after payment fees.

| Lifetime tips in this room | Permanent VIP tier |
|---:|---|
| $50 | The Curious |
| $100 | Little Tease |
| $250 | Bad Habit |
| $500 | House Favorite |
| $1,000 | The Obsession |
| $5,000 | Brotherhood Royalty |

Anonymous tips cannot be attributed to a member and therefore do not advance an individual VIP record. Tip-event deduplication uses the event ID when the event payload supplies one; otherwise a timestamp-based fallback is used and cannot guarantee perfect replay detection.

## Room goals, giveaways & queue

The existing advanced room-goal engine, tip menu, announcements, free-entry giveaways, games, and viewer queue remain separate room utilities. They do not create separate progression balances.

## Storage

- Loyalty activity cooldowns and daily visit markers: `lbc_ab_loyalty_activity_v1`.
- Watch session timestamps: `lbc_ab_watch_session_<username>`.
- VIP members and recent tip-event IDs: `lbc_ab_vip_members_v1`.
- Existing loyalty balances, award history, reward catalogue, and redemption requests retain their current `lbc_ab_rewards_*` keys.

The first successful request mutation writes the new queue format under the same key. For a rollback, account for any newer balance changes before restoring older KV records. [Storage design](ARCHITECTURE.md#reward-redemption)

## Deployment and QA

GitHub does not sync source into the Chaturbate Developer Portal. Update Shared Code and the event handlers in the portal, including the room-exit handler, then validate in Testbed. Confirm enter/exit events, duplicate/reconnect handling, 5-minute accrual, daily and chat cooldowns, game participation/win awards, VIP thresholds, anonymous tips, and reward redemption/refunds before live use.
