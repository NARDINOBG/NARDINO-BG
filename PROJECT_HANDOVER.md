# NARDINO — disaster recovery and project handover

Last updated: 2026-11-21. This is a development handover, **not a verified full backup**.

## Where the project lives
- GitHub repository: https://github.com/NARDINOBG/NARDINO
- Production branch: `main`. **Do not merge staging without review and tests.**
- Development branch: `nardino-v88-staging`.
- Draft PR: https://github.com/NARDINOBG/NARDINO/pull/1
- Production website: https://nardino-test.netlify.app
- Production Supabase project ref: `zoivicpwtdfzigchubjq` (Australia/Sydney region).
- No independent Supabase staging database has been confirmed.
- Do not place secrets, access tokens, user data, or database dumps in this repository.

## Product requirements (17)
1. Match lengths 1, 3, 5, 9, 11 points (no 2-point option).
2. Traditional Iranian rules server-side; international mode may allow doubling.
3. iPhone landscape/Dynamic Island safe areas; Roll, Undo, Done placement.
4. Neon-green Roll, orange Undo, circular timer.
5. 12 seconds per roll; 2-minute bank per match point.
6. Last 30 seconds of bank: red flashing timer and beep each second.
7. Critical time warning audible even if ordinary sound is muted, subject to OS audio restrictions.
8. Improved player profiles, flags and sound controls outside doubling cube.
9. Real-time preset English quick-chat and emojis near player avatars.
10. Traditional mode must never permit doubling.
11. Animated ~3-second opening dice, tie rerolls, starter announcement; server authority.
12. International Undo; traditional Undo forbidden.
13. International smaller die selectable; traditional higher die priority.
14. Invite approval: green accept above red reject with press feedback.
15. Safari reconnect, return to lobby without resigning, Return to Game.
16. Server-confirmed cumulative 3-minute disconnection per player; pause clocks/moves, restore on reconnect, avoid punishing global outages; automatic loss at expiry requires explicit product review.
17. iPhone/Mac home-screen app icon, including actual image assets.

## Current state — do not overclaim
- Numerous frontend changes and SQL migration candidates are committed on staging.
- A presence foundation migration and a v88 traditional move-lock migration are **staged only** and have **not** been deployed.
- The concurrent move test `tests/load/concurrent-moves.mjs` is committed but **has not run** against an independent staging project.
- k6 load tests and release gate documents exist under `tests/load/`; load and soak testing are **not complete**.
- Production database received earlier 12-second clock changes, while production frontend may still show 30 seconds: **audit this mismatch before release**.
- Quick-chat, full server-authoritative disconnect pause/forfeit and final app icon assets are not complete.
- No production release of staging frontend is confirmed.
- Last known staging commit before this handover: `baa36727d392826dee3d8bbf6c089c3c7bab7892`.
- GitHub history is authoritative for subsequent commits.

## Supabase production inventory (read-only, 2026-11-21)
Public schema tables seen: `admin_users`, `private_state`, `public_state`, `nardino_rooms`, `nardino_lobby_rooms`, `nardino_live_matches`, `nardino_match_results`, `nardino_tournament_match_history`. All reported RLS enabled. This is not an exhaustive inventory of auth, storage, extensions, secrets, policies or external integrations.
Recent applied migrations include v70, v73, v75, v77, v78, v79, v80, v81 and 2026-11-21 clock and 11-point updates. Obtain a fresh authoritative schema export before restoration.

## Next priorities
1. Independently back up GitHub branches, tags, history and remote configuration.
2. Create encrypted production database backup using official Supabase tools; verify restoration to a separate project.
3. Record Netlify build settings, environment-variable **names** (not secret values), domain/DNS and deploy configuration.
4. Audit server lock order before applying the proposed v88 `FOR UPDATE` change.
5. Finish features 9, 11, 16, 17; verify iPhone/Mac layout and timer behavior.
6. Run concurrent move tests, release gates and sustained load against isolated staging.
7. Coordinate database + frontend deployment only after explicit owner approval.

## Recovery safety rules
- Never test load, concurrency, destructive migrations, or restore procedures against production.
- Never commit a real database dump or service-role key to GitHub.
- Require independent backups and a tested restore before merging staging.
- Never assume an old chat transcript is needed: inspect GitHub commit history and this handover.
- Keep offline encrypted copies on the owner's Mac and a separate external drive.
