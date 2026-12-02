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

Run `node preview/server.mjs` and open port 3000. The preview executes the 11-game room scripts against simulated Chaturbate events. The Overlay rehearsal link opens the existing broadcast graphics in demo mode. It also provides room-specific prototypes for the House Vault, Duo Relay, and a Season Passport. Preview progress lives in the current browser.

Start with **Run sample night** to vote as three viewers, restart the simulated app, and unlock the House Vault. Open the co-op challenge and switch viewers to turn two keys. In **Duo Relay**, reveal a clue as Host A, solve it as a viewer, then switch to Host B to reveal the next clue. **Test controls** includes a clock skip, a simulated tip, and a points grant for trying a redemption. Select Host A for reward review.

## Testbed deployment

1. Use an isolated V2 app in the Developer Portal and record the source commit being deployed.
2. Paste `chaturbate/shared_code.js` into **Shared Code**. Paste each file under `chaturbate/handlers/` into its matching event tab. Use **Chat Message** for `chat_message.js` and **Broadcast Panel Update** for `broadcast_panel_update.js`.
3. Save and install the draft in Testbed. Grant **Broadcast panel** to verify the native panel. Exercise chat with that permission disabled as well.
4. Run the [Testbed checklist](docs/TESTING.md) with a broadcaster and two viewer accounts. Record the result and device details before seeking approval for a live release.

## Stream rehearsal

Stage the native Codebreaker card under **Broadcast Overlays** in the Developer Portal using `chaturbate/overlays/codebreaker.html` and `chaturbate/overlays/codebreaker.js`. Add the resulting URL as a browser source for the encoder rehearsal. The existing relay overlay remains available for graphics and manual cards. [Run of show](docs/STREAM_REHEARSAL.md)

Use `node preview/build.mjs /path/to/dist` to package the browser preview and overlay demo for static hosting.

## Project documentation

- [Architecture and platform constraints](docs/ARCHITECTURE.md)
- [Feature status](docs/FEATURE_STATUS.md) and [product specification](docs/PRODUCT_SPEC.md)
- [Roadmap](docs/ROADMAP.md) and [ideas and opportunities](docs/IDEAS_AND_OPPORTUNITIES.md)
- [Changelog](docs/CHANGELOG.md) and [testing record](docs/TESTING.md)

Games are free to join. Internal points have no monetary value. Tips support the room and its goals. The visual identity is an underground zine with black, off-white, and muted red.
