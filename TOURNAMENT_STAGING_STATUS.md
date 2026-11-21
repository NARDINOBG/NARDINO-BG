# Tournament management — staging release gate

Status: code committed on `nardino-v88-staging` only. **NOT deployed or tested against a staging database.**

## Files
- `tournament-admin.html`: Persian browser interface for signed-in participants and authorized admins.
- `migrations/20261121_tournament_management_staging.sql`: new isolated tournament tables, RLS, admin-checked RPCs.
- `migrations/20261121_tournament_online_results_staging.sql`: optional online room binding and verified game-result import; apply after foundation.
- `migrations/20261121_tournament_auto_results_staging.sql`: automatic AFTER INSERT trigger for newly saved game results; apply last on isolated staging only.

## Included
- Admin creates in-person/online tournaments and chooses manual/automatic control mode.
- Signed-in participants register themselves once, with display names, and can withdraw while registration is open.
- Admins can remove participants before drawing; removals and withdrawals are audited.
- Shareable registration URL and QR code.
- Admin-triggered randomized single-elimination draw (2–256 participants), or manual pre-draw ordering; registration closes on draw.
- Byes advance through empty slots; bracket displays all rounds.
- Admin records decisive match scores, advances winners, marks final complete.
- Admin schedules time and venue per match; audit trail for admin actions.
- Admin-only audited correction of recorded scores, blocked once the immediate downstream match is completed.
- Admin links a matching two-player online lobby room. A staging-only database trigger is designed to import new server-recorded results immediately; a manual import button remains as fallback, with winner validation and deduplication. Online imports use a **symbolic 1–0 bracket score** based on the authoritative winner ID; actual white/black game scores remain in the match result and audit log because host/guest-to-colour mapping is not established.
- Byes are re-evaluated after each result so later-round automatic advancement does not get stuck.
- No client-side database write grants. All writes use authenticated RPCs; privileged operations check `public.admin_users`.

## Known gaps before claiming complete
1. **Online results now have a proposed automatic server-side trigger**, in addition to manual import. An admin must still link the correct room ID before the game ends; automatic room creation/linking is not yet integrated into the lobby. The trigger is untested and MUST NOT be applied to production.
2. Manual mode now supports a manager-defined entrant order before drawing (adjacent entrants pair in round one). Changing entrants after draw and bracket rollback remain unsupported. Pre-draw removal/withdrawal is now supported. Admins can now correct completed scores if the immediate next match has not been completed; correction of already-played downstream matches is blocked.
3. Existing NARDINO login and navigation need integration testing; the page expects the existing Supabase browser session.
4. The QR code requires the third-party QRCode CDN to load; a self-hosted copy is preferable before release.
5. Signed-in users can read participant display names, but the migration now grants access only to non-sensitive entry columns (not user_id); a separate RPC reveals only the caller's own entry ID. Review privacy requirements before release.
6. No email notifications, real-time subscriptions, bulk check-in, waitlist, or offline registration.
7. No isolated Supabase staging project; do not apply the migration to production until one exists.
8. No end-to-end browser/device testing or database integration testing has been run.

## Required tests in an isolated Supabase project
- Admin and ordinary user sign-in; verify non-admin cannot create, draw, schedule, change mode, or record results.
- Anonymous access denied; self-registration requires authentication, blocks duplicate registration and closed registration.
- Participant can withdraw only their own registration before draw; admin can remove entrants only before draw; both denied after draw.
- 2, 3, 5, 6, 9, 16, 32, 256 entrants: verify every entrant appears once and byes reach the correct rounds.
- Draw twice: second draw rejected; scores cannot tie or be negative; duplicate result rejected.
- Winner advances exactly once; final marks tournament complete; invalid match IDs fail.
- Correct score before next-round completion (including changing winner), reject correction after next-round completion, audit old/new scores.
- Concurrent result submission and correction for the same tournament; verify consistent locking.
- Concurrency: two simultaneous registrations during draw, two simultaneous result submissions.
- QR scanning and registration on iPhone Safari and Android Chrome.
- Check SQL migration syntax, policies, grants, and confirm existing game tables remain unchanged.
- Online: link valid room before finish, reject wrong players, reject historical results, verify score/winner consistency, import exactly once; verify online winner ID, player pairing and game-result integrity; do not assume host=white or guest=black.
- Validate no production deployment or production SQL migrations occurred.

## Deployment plan
1. Create isolated Supabase staging project.
2. Apply migration there, test RPC and RLS using three test identities (admin, participant, outsider).
3. Configure staging frontend to use staging Supabase, not the production project.
4. Fix remaining features and run device testing.
5. Review production rollout, backups and migration timing before any merge.

## Automatic online trigger release checks

- Create an isolated Supabase staging project and apply migrations in order: foundation, online results, auto results.
- Verify result writer uses INSERT on public.nardino_match_results; check its INSERT permissions and trigger ownership.
- Test real online result inserts: linked match advances once; unrelated rooms and results predating linkage are ignored; duplicate inserts do not advance twice; final marks tournament completed.
- Verify bad or conflicting tournament state cannot prevent ordinary online game result saving (trigger catches errors and emits a database warning).
- Test concurrent inserts and manual result corrections; confirm security-definer trigger cannot be abused by forged result rows under existing RLS policies.
- Connect lobby match creation to bracket linking; do not claim fully hands-free tournament creation yet.

## Additional staging hardening

- Result trigger now aborts and rolls back tournament-only updates when a downstream bracket slot is occupied; the outer exception handler preserves the core game-result INSERT.
- Frontend no longer requests other participants' user IDs. Column-level grants restrict reads of the entries table; `nardino_tournament_my_entry` returns the caller's registration ID only.
- **Still untested**: SQL syntax, trigger behavior, RPC permissions and real game integration. Production must remain untouched until isolated tests pass.

## Staging validation added (not executed)

- `tests/tournament_staging_schema_checks.sql` checks table/RPC existence, RLS, restricted participant-ID reads, draw grant signature and enabled online result trigger. Run only on a separately provisioned staging database after all migrations.
- Fixed the incorrect draw function grant signature (`uuid` vs `uuid,uuid[]`), which would have broken migration execution.
- Fixed the frontend registration button still checking removed `user_id` fields; it now uses the caller-only registration RPC.
- These are static code changes only; no isolated database exists yet and no migration or test has been run against production.

## Isolated Supabase staging created and schema smoke test run (2026-11-21)

- Project: `NARDINO Tournament Staging`, ref `tpoujqtkcdimbpzncpsp`, region `ap-southeast-2`. Distinct from production `zoivicpwtdfzigchubjq`. Supabase quoted $0/month at creation.
- Project began empty (no auth users or production game tables). Created minimal dependency scaffolds (`admin_users`, `nardino_lobby_rooms`, `nardino_match_results`) **only on staging**. These stand-ins are not a full clone of production schema.
- Successfully applied foundation, online import, auto-result trigger, and scoped anonymous-execute revocation migrations on staging.
- First foundation migration attempt failed on malformed function delimiters; fixed and reran successfully.
- First schema smoke test exposed Supabase's explicit default anonymous EXECUTE grants; fixed with `migrations/20261121_tournament_revoke_anon_staging.sql`. The second schema smoke test **passed** (no exception).
- **Still outstanding**: authenticated end-to-end user simulations, actual game writer compatibility, bracket race tests, browser/UI tests, staging game lobby parity and deployment. Do not apply to production yet.

## Transactional bracket tests (2026-11-21)

- Executed a four-user SQL smoke scenario on isolated staging: create, register as each user, draw, complete both semifinals, complete final, assert tournament completed. Passed; transaction rolled back.
- Executed a three-user BYE scenario: one automatic BYE, one first-round match, final, assert tournament completed. Passed; transaction rolled back.
- Saved the four-user scenario in `tests/tournament_staging_e2e_rollback.sql`.
- These tests simulate authenticated JWT sub claims within SQL; they do **not** test real browser auth, online game result ingestion, or API exposure.

## Staging scaffold security lockdown (2026-11-21)

- Applied `lock_down_incomplete_staging_scaffold_tables` **only** to isolated Supabase `tpoujqtkcdimbpzncpsp`.
- Enabled RLS on `public.admin_users`, `public.nardino_lobby_rooms`, and `public.nardino_match_results` and revoked table privileges from `anon`, `authenticated`, and `PUBLIC` (deny-by-default until real schema and ownership policies are ready).
- Verified all nine current public tables have RLS enabled and no direct `anon`/`authenticated` grants remain on the three scaffold tables.
- These three tables are deliberately NOT ready for client lobby/match traffic. The staging database is still missing the complete production-compatible game schema; no two-device game, load, or real concurrency test has been executed.
- Next: provision an independently tested, sanitized game schema and minimal safe RLS/RPC grants; verify auth, room creation/join, game state, and reconnect against staging before inviting testers. Never target production Supabase `zoivicpwtdfzigchubjq`.

## Additional RPC security gate (2026-11-21)

- Revoked PUBLIC/anon EXECUTE on seven SECURITY DEFINER game-action and quick-chat RPC overloads in isolated staging. Supabase security advisor no longer reports anonymous SECURITY DEFINER execution findings.
- Remaining advisor findings: 21 authenticated-executable SECURITY DEFINER functions (require function-by-function authorization audit) and six RLS-enabled tables without policies (intentionally deny-by-default for incomplete scaffolds or internal-only tables).
- This security hardening does **not** make the incomplete staging lobby playable. Do not invite real two-device testers until game schema and auth policies are implemented and tested.

## Isolated lobby scaffold compatibility (2026-11-21)

- Applied staging-only migration `add_missing_isolated_staging_lobby_status_and_board_style`: added `status text NOT NULL DEFAULT 'waiting'` and `board_style text NOT NULL DEFAULT 'modern'` to `public.nardino_lobby_rooms`; status constrained to waiting/active/finished/cancelled.
- Verified both columns via `information_schema.columns`. This fixes two missing dependencies observed in game RPC definitions but **does not establish full game schema parity** or enable client access.
- Table RLS remains enabled and browser table grants remain revoked. Full lobby/game policy design, staging auth users, end-to-end tests and frontend deploy remain outstanding.

## Match-length dependency and transactional smoke blocker (2026-11-21)

- Staging-only migration `add_isolated_staging_match_length_dependency` added `nardino_lobby_rooms.match_length text NOT NULL DEFAULT '1'` with a constrained match length format; this is required by `nardino_game_action_v77`.
- Attempted a BEGIN/ROLLBACK smoke test to create an active two-player room and call `nardino_game_action_v88('open')`. The insert was rejected by `nardino_lobby_rooms_host_id_fkey` because the synthetic UUID is not an actual auth user. No persistent test row was created.
- Do not bypass foreign keys or insert fake identities into auth.users. Next create two genuine staging Auth test users using approved Auth mechanisms, then run transactional game initialization with those IDs and verify rollback; thereafter design and test client RLS/grants.

## Live two-device release gate audit (2026-11-21)

- Inspected `play.html` and `match.html` on `nardino-v88-staging`. `play.html` already invokes `sb.auth.signInAnonymously()` when no session exists; manually creating email/password test users is not inherently necessary if anonymous Auth is enabled.
- The frontend expects lobby columns `host_name`, `pending_guest_id`, `guest_name`, `created_at`, `expires_at`, `requested_at`, `last_result`, `rematch_host_ready`, `rematch_guest_ready`; these were absent from the inspected isolated staging lobby schema.
- Verified missing staging RPCs: `nardino_lobby_request_join`, `nardino_lobby_respond`, `nardino_lobby_cancel_request`, `nardino_lobby_rematch_v79`. `nardino_game_action_v88` exists, but this does not establish end-to-end readiness.
- Staging auth.users count was 0. Staging lobby has no client grants/RLS policies for the required lobby operations. Public Netlify URL and deploy-preview URL were not fetchable from the available web checker; no public reachability or browser two-device success is claimed.
- The uploaded `nardino-live-17-test.html` is a standalone localStorage checklist linking to `https://nardino-test.netlify.app`; it is not a game client and does not provide backend test credentials.
- Release gate remains BLOCKED. Reconstruct and secure lobby schema/RPCs, verify anonymous Auth settings, run real two-client authenticated flows, then share verified test link.

## Staging lobby implementation progress (2026-11-21)

Applied ONLY to staging Supabase `tpoujqtkcdimbpzncpsp`:
- Migration `enable_secure_isolated_staging_lobby_basics`: added lobby frontend-required columns, default room UUID, constrained status/style, RLS SELECT/INSERT/DELETE policies for authenticated users, and scoped grants. No unrestricted UPDATE grant.
- Migration `add_guarded_staging_lobby_join_request_respond`: implemented SECURITY DEFINER RPCs `nardino_lobby_request_join`, `nardino_lobby_respond`, `nardino_lobby_cancel_request` with `auth.uid()` guards and participant/host checks. Revoked anonymous/PUBLIC execution.
- Migration `add_isolated_staging_rematch_rpc`: implemented `nardino_lobby_rematch_v79` with participant checks and paired rematch readiness. Revoked anonymous/PUBLIC execution.
- Read-only DB query verified three lobby policies, three request/response RPCs, zero auth users. Migrations reported success. **These are implementation checks, NOT end-to-end browser tests.**
- HTTP curl to `nardino-test.netlify.app/play.html`, deploy preview, and Supabase Auth settings all returned `000` from this execution environment (no verified public reachability; network limitation possible).
- Remaining: test anonymous Auth settings and creation, RLS from actual JWT identities, lobby lifecycle with two users, match initialization and moves, Realtime, UI and all 17 checklist items; inspect/remediate security warnings. Do not label release ready until completed.
