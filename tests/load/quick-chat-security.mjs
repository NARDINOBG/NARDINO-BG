#!/usr/bin/env node
/**
 * NARDINO quick-chat security integration test — isolated staging only.
 *
 * Requires Node 18+ and an expendable ACTIVE match with two test users plus a
 * third authenticated nonparticipant. This script SENDS test chat messages.
 * It never operates against the known production project or without explicit
 * exact-host approval.
 *
 * STAGING_SUPABASE_URL=https://...supabase.co
 * APPROVED_STAGING_SUPABASE_URL=https://...supabase.co
 * STAGING_ANON_KEY=...
 * CHAT_ROOM_ID=<active staging lobby UUID>
 * CHAT_HOST_JWT=...
 * CHAT_GUEST_JWT=...
 * CHAT_OUTSIDER_JWT=...
 * CONFIRM_DISPOSABLE_STAGING_CHAT_ROOM=YES
 * node tests/load/quick-chat-security.mjs
 */
import assert from 'node:assert/strict';

const env = process.env;
const url = (env.STAGING_SUPABASE_URL || '').replace(/\/$/, '');
const approved = (env.APPROVED_STAGING_SUPABASE_URL || '').replace(/\/$/, '');
const production = 'https://zoivicpwtdfzigchubjq.supabase.co';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function need(name) {
  const v = env[name];
  assert.ok(v, `Missing ${name}`);
  return v;
}
assert.ok(url.startsWith('https://') && url.endsWith('.supabase.co'), 'Use a real HTTPS staging Supabase URL');
assert.notEqual(url, production, 'Refusing production Supabase project');
assert.equal(url, approved, 'Staging URL must exactly match explicit approval');
assert.equal(need('CONFIRM_DISPOSABLE_STAGING_CHAT_ROOM'), 'YES');
const anon = need('STAGING_ANON_KEY');
const room = need('CHAT_ROOM_ID');
assert.match(room, uuid, 'Invalid room UUID');
const host = need('CHAT_HOST_JWT');
const guest = need('CHAT_GUEST_JWT');
const outsider = need('CHAT_OUTSIDER_JWT');
assert.equal(new Set([host, guest, outsider]).size, 3, 'Three different authenticated identities required');

async function request(token, path, payload, method = 'POST') {
  const response = await fetch(`${url}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: anon,
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      accept: 'application/json',
      prefer: 'return=representation',
    },
    ...(payload === undefined ? {} : {body: JSON.stringify(payload)}),
    signal: AbortSignal.timeout(12000),
  });
  const raw = await response.text();
  let data;
  try { data = JSON.parse(raw); } catch { data = raw; }
  return {status: response.status, ok: response.ok, data};
}
const rpc = (token, name, payload) => request(token, `rpc/${name}`, payload);
const denied = (r, name) => assert.ok(!r.ok, `${name} unexpectedly succeeded: ${JSON.stringify(r.data)}`);
const ok = (r, name) => assert.ok(r.ok, `${name} failed: HTTP ${r.status} ${JSON.stringify(r.data)}`);

console.log('Checking outsider and direct-table access on approved staging project');
denied(await rpc(outsider, 'nardino_quick_chat_recent', {p_room_id: room, p_after_id: 0}), 'outsider read');
denied(await rpc(outsider, 'nardino_quick_chat_send', {p_room_id: room, p_phrase: 'Good luck!'}), 'outsider send');
denied(await request(host, `nardino_match_quick_chat?room_id=eq.${room}&select=id`, undefined, 'GET'), 'direct table SELECT');
denied(await request(host, 'nardino_match_quick_chat', {room_id: room, phrase: 'Good luck!'}), 'direct table INSERT');

const before = await rpc(guest, 'nardino_quick_chat_recent', {p_room_id: room, p_after_id: 0});
ok(before, 'guest read');
assert.ok(Array.isArray(before.data), 'recent RPC must return an array');
denied(await rpc(host, 'nardino_quick_chat_send', {p_room_id: room, p_phrase: '<script>alert(1)</script>'}), 'arbitrary text');
denied(await rpc(host, 'nardino_quick_chat_send', {p_room_id: room, p_phrase: '  Good luck!'}), 'modified preset');

console.log('Sending one disposable chat message and verifying recipient visibility');
const sent = await rpc(host, 'nardino_quick_chat_send', {p_room_id: room, p_phrase: 'Good luck!'});
ok(sent, 'first send');
assert.ok(Number.isSafeInteger(Number(sent.data?.id)), 'send must return message ID');
const id = Number(sent.data.id);
const after = await rpc(guest, 'nardino_quick_chat_recent', {p_room_id: room, p_after_id: id - 1});
ok(after, 'recipient read');
assert.ok(after.data.some(x => Number(x.id) === id && x.phrase === 'Good luck!'), 'guest cannot see host message');

console.log('Verifying immediate repeated send is rate-limited');
denied(await rpc(host, 'nardino_quick_chat_send', {p_room_id: room, p_phrase: 'Nice move!'}), 'immediate repeated send');

console.log('PASS: participant permissions, preset validation, delivery, and rate limit');
