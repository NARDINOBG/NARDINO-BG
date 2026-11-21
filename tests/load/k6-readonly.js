// NARDINO pre-production load test. Never point this at production.
// Usage: k6 run -e BASE_URL=https://your-isolated-staging.example -e APPROVED_STAGING_HOST=your-isolated-staging.example -e PROFILE=smoke tests/load/k6-readonly.js
// Optional authenticated RPC reads: -e SUPABASE_URL=... -e SUPABASE_ANON_KEY=... -e TEST_JWT=... -e TEST_ROOM_ID=...
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

const base = (__ENV.BASE_URL || '').replace(/\/$/, '');
const approvedHost = (__ENV.APPROVED_STAGING_HOST || '').trim().toLowerCase();
const profile = __ENV.PROFILE || 'smoke';
const profiles = { smoke: 2, small: 100, medium: 300, large: 600 };
if (!(profile in profiles)) throw new Error('PROFILE must be smoke, small, medium, or large');
if (!/^https:\/\//.test(base)) throw new Error('BASE_URL must be HTTPS');
const host = new URL(base).hostname.toLowerCase();
if (!approvedHost || host !== approvedHost)
  throw new Error('APPROVED_STAGING_HOST must exactly match BASE_URL hostname');
if (!/staging|preview|localhost|127\.0\.0\.1|test-isolated/i.test(host))
  throw new Error('Refusing non-staging target; use an isolated staging/preview hostname');
if (/nardino-test\.netlify\.app|supabase\.co/i.test(base))
  throw new Error('Production target forbidden');
const supabase = (__ENV.SUPABASE_URL || '').replace(/\/$/, '');
if (supabase && !/^https:\/\//.test(supabase)) throw new Error('Invalid SUPABASE_URL');
if (supabase && !/__test__|staging|preview|isolated/i.test(supabase))
  throw new Error('SUPABASE_URL must clearly identify an isolated test project');
const authFields = [supabase, __ENV.SUPABASE_ANON_KEY, __ENV.TEST_JWT, __ENV.TEST_ROOM_ID];
if (authFields.some(Boolean) && !authFields.every(Boolean))
  throw new Error('Authenticated presence test requires all four SUPABASE_* and TEST_* settings');
const auth = authFields.every(Boolean);
const invalidContent = new Rate('invalid_page_content');
const presenceErrors = new Rate('presence_rpc_errors');
const presenceLatency = new Trend('presence_rpc_duration_ms', true);
export const options = {
  scenarios: {
    browsing: { executor: 'constant-vus', vus: profiles[profile], duration: profile === 'smoke' ? '30s' : '5m', exec: 'browse' },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<800', 'p(99)<2000'],
    invalid_page_content: ['rate<0.01'],
    ...(auth ? { presence_rpc_errors: ['rate<0.01'], presence_rpc_duration_ms: ['p(95)<800'] } : {}),
  },
  userAgent: 'NARDINO-staging-load-test/1.0',
};
export function browse() {
  // Match page is a verified repository route. Do not test guessed URLs.
  const path = '/match.html';
  const response = http.get(base+path, { redirects: 3, tags: { workflow: 'browse', page: path } });
  const valid = response.status === 200 && /<html|<!doctype/i.test(response.body || '');
  invalidContent.add(!valid);
  check(response, { 'page returned valid HTML': () => valid });
  if (auth && Math.random() < 0.2) {
    const result = http.post(supabase+'/rest/v1/rpc/nardino_match_presence_status',
      JSON.stringify({ p_room_id: __ENV.TEST_ROOM_ID }),
      { headers: {
        'Content-Type': 'application/json',
        apikey: __ENV.SUPABASE_ANON_KEY,
        Authorization: 'Bearer '+__ENV.TEST_JWT,
      }, tags: { workflow: 'presence-read' } });
    presenceErrors.add(result.status !== 200);
    presenceLatency.add(result.timings.duration);
    check(result, { 'presence read authorized': r => r.status === 200 });
  }
  sleep(2+Math.random()*4);
}
// This is a read-only baseline, NOT a simulation of 300 actual matches.
// For gameplay stress tests provision isolated accounts/rooms and validate
// correct moves, turn order, reconnect, clock and database metrics separately.

// k6 writes a portable report after the run; metrics are measurements, not
// promises about gameplay concurrency or server/database saturation.
export function handleSummary(data) {
  return { 'stdout': JSON.stringify({
    vus: profiles[profile],
    authenticatedPresenceReads: auth,
    scope: 'static page requests plus optional one-room authorized presence reads; NOT concurrent gameplay',
    requests: data.metrics.http_reqs?.values?.count ?? null,
    failureRate: data.metrics.http_req_failed?.values?.rate ?? null,
    p95Ms: data.metrics.http_req_duration?.values?.['p(95)'] ?? null,
    p99Ms: data.metrics.http_req_duration?.values?.['p(99)'] ?? null,
    presenceErrorRate: data.metrics.presence_rpc_errors?.values?.rate ?? null,
    presenceP95Ms: data.metrics.presence_rpc_duration_ms?.values?.['p(95)'] ?? null,
    thresholds: Object.fromEntries(Object.entries(data.metrics).filter(([,v]) => v.thresholds).map(([k,v]) => [k,v.thresholds])),
  }, null, 2) + '\n' };
}
