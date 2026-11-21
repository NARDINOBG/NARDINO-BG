# Concurrent move audit — server RPC v88 / v78 (2026-11-21)

**Status:** Review only. No production SQL was modified and no concurrency test was run.

## Confirmed code-level risk

The deployed `nardino_game_action_v88` traditional-rule wrapper reads
`nardino_live_matches.state` without `FOR UPDATE` before evaluating
`traditionalHitPoint`, available dice and higher-die restrictions.
It then delegates to `nardino_game_action_v78`, which eventually delegates
to `nardino_game_action_v77`. v78 does take `FOR UPDATE` on the match,
but **after** the wrapper's rule checks.

Two overlapping moves can therefore inspect the same old state before
either one commits. A later `p_version` check in v77 may reject the second
move, but that is a dependency that needs a targeted concurrency test and
verification of the exact v77 lock/version order. Do not infer that the
wrapper's checks themselves are serialized.

The wrapper also performs a separate update to `traditionalHitPoint` after
the delegated action returns. This should be tested as one atomic transaction
with the underlying move, including an error after the delegated action.

## Required before any v89 server migration

1. Inspect `pg_get_functiondef` for v77, v78 and v88 in the **isolated**
   test database; record table-lock acquisition order and version checks.
2. Verify all callers send `p_version` for state-changing actions, and
   the server rejects a missing or stale version (never trust the UI alone).
3. Add a **server-side** lock before traditional-rule validation, using a
   consistent lock order with v77 to prevent deadlocks. Avoid extra locks
   held across network calls.
4. Test that two concurrent requests with the same room/version yield
   exactly one successful state transition and one rejection, not two moves.
5. Test concurrent traditional `move` versus `undo`, `roll`, `end_turn`,
   `offer_double` and a room closure. Traditional undo and doubling must
   always be denied.
6. Confirm `traditionalHitPoint` is consistent with the committed move
   and returned state; no orphan marker after a rejected move.
7. Verify no unauthorized user can call the RPC, including through a
   direct REST request; check SECURITY DEFINER grants and search paths.
8. Capture p95/p99 action latency and PostgreSQL lock waits at 300 rooms
   before accepting a lock-strategy change.

## Reproduction protocol (isolated staging only)

Create a disposable traditional room with two test participants and a legal
position with two dice. Capture the current server version `v`. Issue
20 parallel `move` calls **from the same authenticated player**, all with
`p_version=v` and the same legal move, using a synchronized barrier.
Query the final authoritative row and action responses.

**Pass:** exactly one accepted transition, final version `v+1`,
exactly one checker movement, consistent marker, and no unexpected SQL errors.

Repeat for different legal moves using the same `v`, both player identities,
stale versions, invalid dice, and rapid reconnects. Repeat with injected
latency and at least 300 independent rooms. Use disposable credentials and
do not run this against production.

## Release gate

Until the server-side race is reviewed and the above tests pass, do not claim
that simultaneous moves are fully protected merely because the frontend
discards stale responses. The frontend protects rendering; the database
must enforce game integrity.
