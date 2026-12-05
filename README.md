# AFTERDARK BROTHERHOOD

**NO MAP. NO SUPERVISION. QUESTIONABLE DECISIONS.**

Afterdark Brotherhood is an interactive Chaturbate App V2 room experience built around two performers. AFTERHOURS is its free-to-play game pack. The room also has a scoreboard, tip acknowledgments and goals, a configurable tip menu and announcements, and participation-based loyalty points.

## Development

Clone this repository and use Node.js 22 or newer for local checks. The app scripts are plain JavaScript and the development suite uses built-in Node modules.

```sh
node --test tests/simulator.test.cjs tests/preview.test.mjs
```

The authored JavaScript is the deployable source. Shared Code and the files under `chaturbate/handlers/` map to individual Developer Portal tabs. Check each script before staging it in Testbed.

```sh
for script in chaturbate/shared_code.js chaturbate/handlers/*.js; do
  node --check "$script" || exit 1
done
```

## Playable room preview

Run `node preview/server.mjs` and open port 3000. The preview runs Bad Influence, He Said / He Said, Make Him Break, and The Black Envelope through the Chaturbate scripts. **Run sample night** plays a three-viewer vote and restarts the simulated app. Open **Overlay rehearsal** in a second tab to see the broadcast card change as you play. The Vault and Passport save in the current browser.

Open **Show preview** at `/tour.html` to see six scripted moments with the broadcast card, viewer chat, host cues, lineup, and a demo reward claim. Each scene starts with its own simulated state.

The **Reward shelf** lets simulated viewers request demo videos or albums with Brotherhood Points. Switch to **Host A** to review the claim, mark delivery, or refund it. **Tonight’s lineup** lets Host A queue exact prompts before starting them. [Loyalty and fulfillment](docs/GOALS_AND_REWARDS.md)

[Couple game questions and host cues](docs/COUPLE_GAME_QUESTIONS.md)

## Testbed deployment

For the pre-show smoke test, two-host cue sheet, and sample tip menu, see [Show-day setup](docs/SHOW_DAY.md).

1. Use an isolated V2 app in the Developer Portal and record the source commit being deployed.
2. Paste `chaturbate/shared_code.js` into **Shared Code**. Paste each file under `chaturbate/handlers/` into its matching event tab. Use **Chat Message** for `chat_message.js`, **User Leave** for `user_leave.js`, and **Tip Dialog Open** for `tip_dialog_open.js`.
3. Save and install the draft in Testbed. Grant **Broadcast panel** to verify the native panel and **Tip options** for the tip dropdown. Exercise chat with the permissions disabled as well.
4. Run the [Testbed checklist](docs/TESTING.md) with a broadcaster and two viewer accounts. Record the result and device details before seeking approval for a live release.

## Stream rehearsal

Stage the native couple game card under **Broadcast Overlays** in the Developer Portal using `chaturbate/overlays/couple-games.html` and `chaturbate/overlays/couple-games.js`. Add the resulting URL as a browser source for the encoder rehearsal. The existing relay overlay remains available for graphics and manual cards. [Run of show](docs/STREAM_REHEARSAL.md)

Use `node preview/build.mjs /path/to/dist` to package the browser preview and overlay demo for static hosting.

## Project documentation

- [Architecture and platform constraints](docs/ARCHITECTURE.md)
- [Feature status](docs/FEATURE_STATUS.md) and [product specification](docs/PRODUCT_SPEC.md)
- [Roadmap](docs/ROADMAP.md) and [ideas and opportunities](docs/IDEAS_AND_OPPORTUNITIES.md)
- [Changelog](docs/CHANGELOG.md) and [testing record](docs/TESTING.md)

Games are free to join. Internal points have no monetary value. Tips support the room and its goals. The broadcast graphics use smoked black, hot pink, and acid green.
