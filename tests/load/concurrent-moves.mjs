#!/usr/bin/env node
/**
 * Staging-only concurrent move regression test.
 *
 * Requires a disposable traditional room already in 'move' phase, a legal
 * move/die for the authenticated participant, and an isolated Supabase project.
 * No credentials or test accounts are created by this script.
 *
 * Example:
 * APPROVED_STAGING_SUPABASE_URL=https://STAGING_REF.supabase.co \
 * SUPABASE_URL=https://STAGING_REF.supabase.co \
 * SUPABASE_ANON_KEY=... TEST_ACCESS_TOKEN=... \
 * TEST_ROOM_ID=... TEST_FROM=13 TEST_TO=8 TEST_DIE=5 TEST_PLAYER_SIDE=w \
 * CONFIRM_FRESH_UNTIMED_TEST_MATCH=YES \
 * node tests/load/concurrent-moves.mjs
 */
import assert from 'node:assert/strict';

const env = process.env;
const url = (env.SUPABASE_URL || '').replace(/\/$/, '');
const approved = (env.APPROVED_STAGING_SUPABASE_URL || '').replace(/\/$/, '');
const productionProject = 'zoivicpwtdfzigchubjq';
function abort(message) { throw new Error(message); }
if (!url || !approved || url !== approved) abort('Explicit exact-match staging URL approval is required');
const parsed = new URL(url);
if (parsed.protocol !== 'https:' || !/^[a-z0-9-]+\.supabase\.co$/.test(parsed.hostname))
  abort('Only a direct HTTPS Supabase staging host is accepted');
if (parsed.hostname === productionProject + '.supabase.co') abort('Production Supabase is forbidden');
if (parsed.username || parsed.password || parsed.port || parsed.pathname !== '/' || parsed.search || parsed.hash)
  abort('Staging URL must be a bare HTTPS Supabase origin');
for (const key of ['SUPABASE_ANON_KEY', 'TEST_ACCESS_TOKEN', 'TEST_ROOM_ID', 'TEST_FROM', 'TEST_TO', 'TEST_DIE'])
  if (!env[key]) abort('Missing required environment variable: ' + key);
if (!/^[0-9a-f-]{36}$/i.test(env.TEST_ROOM_ID)) abort('Invalid room UUID');
const from = Number(env.TEST_FROM), to = Number(env.TEST_TO), die = Number(env.TEST_DIE);
if (![from, to, die].every(Number.isInteger) || die < 1 || die > 6 ||
    from < 1 || from > 24 || to < 1 || to > 24 || from === to)
  abort('Only distinct, on-board points 1..24 are supported in this regression test');
const count = Number(env.CONCURRENT_REQUESTS || 20);
if (!Number.isInteger(count) || count < 2 || count > 50) abort('CONCURRENT_REQUESTS must be 2..50');

const endpoint = url + '/rest/v1/rpc/nardino_game_action_v88';
const headers = {
  apikey: env.SUPABASE_ANON_KEY,
  Authorization: 'Bearer ' + env.TEST_ACCESS_TOKEN,
  'Content-Type': 'application/json'
};
async function rpc(payload) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(endpoint, {
      method: 'POST', headers, body: JSON.stringify(payload), signal: controller.signal
    });
    const text = await response.text();
    let body;
    try { body = JSON.parse(text); } catch { body = { message: text.slice(0, 200) }; }
    return { ok: response.ok, status: response.status, body };
  } finally { clearTimeout(timeout); }
}
const base = { p_room_id: env.TEST_ROOM_ID };
const initial = await rpc({ ...base, p_action: 'open' });
if (!initial.ok || initial.body?.error || initial.body?.success === false)
  abort('Cannot read initial state (check staging auth and room)');
assert.equal(initial.body.state?.phase, 'move', 'Room must already be in move phase');
const version = Number(initial.body.version);
assert.ok(Number.isSafeInteger(version), 'Missing server version');
const state = initial.body.state;
const remaining = state.remaining;
assert.ok(Array.isArray(remaining) && remaining.every(n => Number.isInteger(n) && n >= 1 && n <= 6),
  'Malformed remaining dice');
assert.ok(remaining.includes(die), 'Selected die must be available');
if (remaining.length < 2)
  abort('Use a non-final die so that one move cannot legitimately finish the turn');
const actor = env.TEST_PLAYER_SIDE;
if (!['w', 'b'].includes(actor)) abort('TEST_PLAYER_SIDE must explicitly be w or b');
if (state.turn !== actor) abort('Authenticated test player is not on turn');
if (!Array.isArray(state.points) || state.points.length !== 24)
  abort('Expected a 24-point board snapshot');
if (state.pendingOffer && state.pendingOffer !== null)
  abort('Resolve pending offer before concurrency test');
const sign = actor === 'w' ? 1 : -1;
const beforePoints = state.points.map(Number);
if (!beforePoints.every(Number.isInteger)) abort('Malformed initial board');
// Restrict this regression to a simple, non-hitting checker move so that
// the expected board delta is unambiguous and can be asserted exactly.
if (beforePoints[from - 1] * sign <= 0)
  abort('Source does not contain a checker belonging to TEST_PLAYER_SIDE');
if (beforePoints[to - 1] * sign < 0)
  abort('Choose an empty or friendly destination (no hits in this test)');
if (beforePoints.some(n => Math.abs(n) > 15)) abort('Malformed checker counts');
if (Math.abs(to - from) !== die)
  abort('Source/destination distance must equal TEST_DIE');
if ((actor === 'w' && to > from) || (actor === 'b' && to < from))
  abort('Move direction does not match player side');
const beforeBar = Number(state[actor === 'w' ? 'barW' : 'barB'] || 0);
const beforeOff = Number(state[actor === 'w' ? 'offW' : 'offB'] || 0);
if (beforeBar !== 0)
  abort('A player with checkers on the bar must enter those first');
for (const field of ['barW', 'barB', 'offW', 'offB']) {
  const value = Number(state[field] ?? 0);
  if (!Number.isInteger(value) || value < 0 || value > 15)
    abort('Malformed checker count: ' + field);
}
for (const side of ['w', 'b']) {
  const signForSide = side === 'w' ? 1 : -1;
  const onBoard = beforePoints.reduce((sum, n) => sum + Math.max(0, n * signForSide), 0);
  if (onBoard + Number(state[side === 'w' ? 'barW' : 'barB'] || 0) +
      Number(state[side === 'w' ? 'offW' : 'offB'] || 0) !== 15)
    abort('Checker conservation failed for side ' + side);
}
const legalTarget = actor === 'w' ? from - die : from + die;
if (to !== legalTarget) abort('Target must match the exact die and move direction');
// The test must not be run while clocks or pending state transitions are near expiry.
// A read-only snapshot is insufficient to prove that an open RPC cannot
// advance timeouts; the operator must use a fresh disposable match.
if (env.CONFIRM_FRESH_UNTIMED_TEST_MATCH !== 'YES')
  abort('Set CONFIRM_FRESH_UNTIMED_TEST_MATCH=YES after checking that the disposable match has ample time');

const payload = { ...base, p_action: 'move', p_from: from, p_to: to, p_die: die, p_version: version };
console.log(JSON.stringify({ phase: 'start', requests: count, version, room: env.TEST_ROOM_ID }));
// Start all requests in the same event-loop turn, without awaiting between them.
const results = await Promise.allSettled(Array.from({ length: count }, () => rpc(payload)));
const transportFailures = results.filter(r => r.status === 'rejected');
const accepted = r => r.status === 'fulfilled' && r.value.ok &&
  r.value.body?.success !== false && !r.value.body?.error &&
  Number.isSafeInteger(Number(r.value.body?.version));
const successes = results.filter(accepted);
const rejected = results.filter(r => r.status === 'fulfilled' && !accepted(r));
const ambiguous = rejected.filter(r => r.value.ok &&
  r.value.body?.success !== false && !r.value.body?.error);
if (ambiguous.length) abort('Ambiguous HTTP-success responses: inspect RPC response schema before interpreting results');
const after = await rpc({ ...base, p_action: 'open' });
if (!after.ok || after.body?.error || after.body?.success === false)
  abort('Cannot read final authoritative state');
const finalVersion = Number(after.body.version);
const finalState = after.body.state;
assert.ok(Array.isArray(finalState?.points) && finalState.points.length === 24,
  'Malformed final board');
const afterPoints = finalState.points.map(Number);
assert.ok(afterPoints.every(Number.isInteger), 'Malformed final checker positions');
const afterBar = Number(finalState[actor === 'w' ? 'barW' : 'barB'] || 0);
const afterOff = Number(finalState[actor === 'w' ? 'offW' : 'offB'] || 0);
const sourceIndex = from - 1, destinationIndex = to - 1;
const expected = [...beforePoints];
if (from >= 1 && from <= 24) expected[sourceIndex] -= sign;
if (to >= 1 && to <= 24) {
  expected[destinationIndex] += sign;
}
const expectedBar = beforeBar;
const expectedOff = beforeOff;
const successVersions = successes.map(r => Number(r.value.body?.version));
const summary = {
  phase: 'result', requests: count, successes: successes.length,
  rejected: rejected.length, transportFailures: transportFailures.length,
  initialVersion: version, finalVersion, successVersions,
  rejectionCodes: rejected.reduce((a, r) => {
    const code = r.value.body?.code || String(r.value.status);
    a[code] = (a[code] || 0) + 1;
    return a;
  }, {})
};
console.log(JSON.stringify(summary, null, 2));
assert.equal(transportFailures.length, 0, 'Transport failures make the result inconclusive');
assert.equal(successes.length, 1, 'Exactly one concurrent move must succeed');
assert.equal(rejected.length, count - 1, 'All duplicate-version moves must be rejected');
assert.equal(finalVersion, version + 1, 'Exactly one state transition expected');
assert.equal(finalState.phase, state.phase, 'Single checker move must preserve move phase');
assert.deepEqual(finalState.remaining, remaining.filter((_, i) => i !== remaining.indexOf(die)),
  'Exactly the selected die must be consumed');
assert.deepEqual(successVersions, [version + 1], 'Successful move must return next version');
assert.deepEqual(afterPoints, expected, 'Board must reflect exactly one checker move');
assert.equal(afterBar, expectedBar, 'Moving player's bar must change exactly once');
assert.equal(afterOff, expectedOff, 'Moving player's borne-off count must change exactly once');
assert.equal(finalState.turn, state.turn, 'One checker move must not switch turns');
// Note: v77's open can legitimately advance a timed-out match. Run with ample
// time bank, no pending timeout, and inspect final state manually as well.
console.log('PASS: single accepted transition from the shared version');
