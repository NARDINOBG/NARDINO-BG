# Tournament management — staging release gate

Status: code committed on `nardino-v88-staging` only. **NOT deployed or tested against a staging database.**

## Files
- `tournament-admin.html`: Persian browser interface for signed-in participants and authorized admins.
- `migrations/20261121_tournament_management_staging.sql`: new isolated tournament tables, RLS, admin-checked RPCs.
- `migrations/20261121_tournament_online_results_staging.sql`: optional online room binding and verified game-result import; apply after foundation.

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
- Admin links a matching two-player online lobby room, then imports a server-recorded result created after linking, with winner validation and deduplication. Online imports use a **symbolic 1–0 bracket score** based on the authoritative winner ID; actual white/black game scores remain in the match result and audit log because host/guest-to-colour mapping is not established.
- Byes are re-evaluated after each result so later-round automatic advancement does not get stuck.
- No client-side database write grants. All writes use authenticated RPCs; privileged operations check `public.admin_users`.

## Known gaps before claiming complete
1. **Online results can now be imported from authoritative match records**, but an admin must link the correct room ID before the game ends and click 'دریافت نتیجه آنلاین'. This is not unattended automatic syncing; match creation and linking are not yet integrated into the game lobby.
2. Manual mode now supports a manager-defined entrant order before drawing (adjacent entrants pair in round one). Changing entrants after draw and bracket rollback remain unsupported. Pre-draw removal/withdrawal is now supported. Admins can now correct completed scores if the immediate next match has not been completed; correction of already-played downstream matches is blocked.
3. Existing NARDINO login and navigation need integration testing; the page expects the existing Supabase browser session.
4. The QR code requires the third-party QRCode CDN to load; a self-hosted copy is preferable before release.
5. Signed-in users can read all tournament participant display names and (currently) participant user IDs via the UI query; minimize exposed identifiers and review privacy requirements before release.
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
