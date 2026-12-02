# Changelog

## AFTERHOURS takeover checkpoint

- Loaded game state per relevant event and used the existing round snapshot as the authoritative state.
- Restored the original deadline after restart, rejected late submissions and stale callbacks, and made round writes fail before notices or scoring.
- Retained game commands, free-play scoring, the existing storage key, and compatibility with older round snapshots. Legacy starts now wait for an active AFTERHOURS round to finish or be stopped.
- Added private `!game` instructions and an active-game view in the native panel, including rooms with a configured goal.
- Added a zero-dependency simulator, a verification record, an initial roadmap, and a product ideas backlog.
