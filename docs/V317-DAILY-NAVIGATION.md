# NARDINO V317 — Daily Game and Back navigation

Date: 2026-12-19 (Australia/Melbourne)
Base: d08999903bdd1c1fdad5ad59d9cf360ef7d7b8fd (test-v243)

## Changes
- Daily Game only: dedicated New Game button in the unused quick-chat control slot.
- Opens the original rules, target, speed, auto-roll and difficulty settings without surrendering.
- The active match remains saved until the player confirms starting a replacement; closing the settings resumes the existing board. Abandonment does not submit a completed result.
- A confirmed replacement starts with a new match ID and zero scores. The flag and usual Back/resume behavior stay independent.
- Pause AI/opening/forced-move scheduling while restart settings are open.
- Shared toolbar: Online Game now returns to Backgammon, not the deprecated redirect back into the lobby. Back closes an open lobby subsection first, then returns to the parent menu. Explicit menu navigation suppresses automatic match re-entry while retaining the resume link.
- Existing backend, room creation/deletion, AI rules and UI branding were not replaced.

## Validation
- JS syntax checks passed for the three modified scripts.
- `node --test tests/daily-navigation.test.cjs`: two focused logic regression tests passed. These execute actual navigation/settings functions with mock DOM state; they are not end-to-end tests.
- Local Chromium binary was unavailable, so live account, desktop/mobile rendering and end-to-end board interaction were not verified.
- Before deployment test from a real signed-in account: start Daily Game, move a checker, leave and re-enter, open New Game, cancel, verify same board, then confirm replacement. Test Create Room, My Rooms, Waiting Room, and nested Expired panel Back, then Backgammon and Main Menu. Confirm active online match remains accessible via resume.

Deployment not performed by this change; use the review branch / PR to avoid triggering an unverified live release.
