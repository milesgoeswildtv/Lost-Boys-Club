# AFTERDARK BROTHERHOOD — Control Room

The hosted Control Room is the operator-facing presentation console for the Streamlabs Mobile / OBS overlay.

## Sections

- **Overview:** live relay health, overlay-client count, last successful Chaturbate poll, failure count, and a local operator activity log.
- **Game Studio:** manually publish game start, update, results, and end cards to the overlay. The Chaturbate game itself continues to run in the App V2 runtime.
- **Broadcast Alerts:** compose a one-off overlay notice or load a quick transmission template.
- **Effects Studio:** manually launch one of the restrained AFTERDARK pink-and-acid-green broadcast treatments.
- **Popup Designer:** configure automatic event presentation preferences and sync them to connected overlays.
- **Broadcast Elements:** edit and persist the goal, activity, and Brotherhood panels; goal progress is manually set by the operator.
- **Room Systems:** quick-reference links for the existing broadcaster-only `/ab` command center.
- **Connections:** configure the Worker URL and private `EVENT_INGEST_TOKEN`, test the relay, and inspect health diagnostics.

## Deployment and connection model

- The hosted static page is served by the existing Cloudflare Pages project.
- The operator console calls the existing Cloudflare Worker `GET /health` and `POST /event` routes.
- The Worker remains responsible for authenticated publishing and WebSocket fan-out to the overlay.
- The Chaturbate Events API continues to be polled by the existing Durable Object while an overlay WebSocket client is connected.
- The Control Room does not introduce a new backend, database, authentication scheme, or secret.

## Credential handling

- The operator event token is stored in browser local storage only after the operator selects **Save on this device**.
- The token is never placed in a URL, activity log, or visible status text.
- The overlay WebSocket token is not used by this operator page.
- The health endpoint is safe to display and does not return secret values.
- Use a private browser profile or clear saved access when operating from a shared device.

## Important behavior boundaries

The Control Room publishes overlay presentation events. It is not a remote control API for the private Chaturbate App V2 runtime.

- Game cards and result cards are manually published presentation. The page does not determine a winner.
- Loyalty balances, reward approvals, VIP history, goals, giveaways, and viewer queue remain in the native `/ab` owner command flow.
- The operator activity list is local to the current page session. It is not a persistent event archive.
- A successful `POST /event` with zero delivered clients means the relay accepted the event but no overlay WebSocket was connected at that moment.

## Verification

The CI workflow checks `overlay/control.js` with `node --check`. The relay normalization test suite and Chaturbate bundle verifier continue to run unchanged. Browser-level validation should cover desktop and narrow iPhone widths, navigation, health refresh, saving/clearing credentials, game-card publishing, alert publishing, and the no-connected-overlay warning.


## Popup Designer settings

- The operator publishes an authenticated `overlay_settings` event through the existing `POST /event` route.
- The Durable Object stores the settings under its existing storage namespace and broadcasts the update to connected overlay clients.
- A newly connected overlay receives the last saved settings after its initial room connection message.
- The overlay applies enable/disable preferences, the minimum token threshold for tip popups, selected tip presentation style, and configured popup durations.
- These are presentation preferences only; they do not change Chaturbate event collection or native room state.
- Settings remain private to the relay and are not written into URLs, browser activity logs, or source control.

 
## Persistent Broadcast Elements

- The Broadcast Elements Studio publishes `overlay_state` through the existing authenticated `/event` route.
- The Durable Object stores the latest layout under its existing storage namespace and restores it to each newly connected overlay.
- Operators can show or hide the goal, activity, and Brotherhood rail panels, edit their labels, and set goal progress from 0–100%.
- Goal progress is explicitly operator-managed. The Chaturbate Events API feed is not treated as a native goal counter, and no automatic progress is fabricated.
- Optional goal announcements create a separate popup; quiet updates change only the persistent rail.
- These controls affect presentation only and do not change Chaturbate native goals, tips, games, membership, or room state.
