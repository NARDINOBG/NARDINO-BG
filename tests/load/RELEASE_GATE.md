# NARDINO performance and security release gate

This document describes **proposed tests**, not tests already executed. The staging branch is not a load-tested release.

## Isolation requirements (mandatory)

1. Provision a **separate** Supabase project, auth tenant, database and test accounts. Do not use project `zoivicpwtdfzigchubjq` or copy real user records.
2. Deploy this branch to an isolated preview hostname; never point load generators at `nardino-test.netlify.app`.
3. Apply staged migrations to the isolated database only, review all SECURITY DEFINER functions, RLS policies and EXECUTE grants, and run smoke tests before load.
4. Use disposable identities, rooms and messages; cap account creation to avoid auth-provider rate limits and unwanted email delivery.
5. Configure budgets, monitoring and a manual stop switch. Ensure the test can be stopped immediately if it affects shared infrastructure.

## Smoke test (existing read-only k6 script)

```sh
k6 run \
  -e BASE_URL=https://your-isolated-staging.example \
  -e APPROVED_STAGING_HOST=your-isolated-staging.example \
  -e PROFILE=smoke \
  tests/load/k6-readonly.js
```

`PROFILE=small`, `medium` and `large` generate 100, 300 and 600 **page-reading virtual users**, respectively. They do **not** simulate that many authenticated users or completed backgammon games. The test is not a browser rendering benchmark.

The optional authenticated presence-read path needs `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `TEST_JWT` and `TEST_ROOM_ID` for an isolated environment. Never commit JWTs or keys. Only use a valid participant's disposable JWT. The RPC must enforce membership; verify a nonparticipant is denied.

## Gameplay load test (not yet implemented)

Provision at least 300 separate active rooms and 600 disposable users, with two authorized players per room. A correct game simulation must:
- Open rooms, roll, move only legally, finish turns, and validate authoritative server versions.
- Include traditional and international rules, ties in opening rolls, undo restrictions, 12-second grace and bank charging.
- Include simultaneous actions and stale-version requests, verifying exactly one legal state transition.
- Include reconnects, background Safari sessions, multiple tabs and network failures; verify no false forfeit.
- Mix browsing, lobby, invitation and login flows with match traffic, using realistic think time.
- Never assume an RPC is read-only just because the action is named `open`; inspect its SQL and measure writes and lock contention.

Ramp up gradually: 100, 300, then 600 playing users, plus up to 400 non-playing users. Hold the peak for at least 15 minutes; perform a separate two-hour soak test. Abort on sustained errors or database saturation.

## Measurements and acceptance

Capture request rates, p50/p95/p99 latency **by endpoint**, HTTP/RPC failure rates, auth rate limits, Postgres CPU, connection count, query timings, lock waits, WAL volume, Realtime delivery lag, memory and cost. Measure the time from committed server move to opponent display, not just HTTP round-trip.

Provisional *targets*, subject to real device and infrastructure measurements:
- Successful game actions: >=99.9% (excluding expected invalid moves and deliberate offline faults).
- p95 authenticated match read <500 ms and p99 <1500 ms.
- p95 opponent update visible <1000 ms on a healthy network.
- No unauthorized reads/writes, negative bank balances, double moves or divergent authoritative states.
- No false disconnect forfeits during simulated infrastructure outages.

A successful page-load test does **not** establish gameplay capacity. Do not claim 600 concurrent players until the gameplay scenario is implemented, executed and reported with reproducible configuration.

## Security regression checklist

- Verify room membership for all RPCs, subscriptions, match reads and message writes.
- Confirm SECURITY DEFINER functions use fixed search paths and qualified relations.
- Ensure only server timestamps decide deadlines, forfeits and bank time.
- Rate-limit invitations, quick chat, login attempts and expensive match actions.
- Prevent clients from sending arbitrary state or changing another player's clock.
- Keep service-role credentials out of browser code and repository history.
- Confirm logs and load reports do not expose tokens or personal information.
