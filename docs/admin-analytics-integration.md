# NARDINO Admin Analytics — isolated draft; NOT deployed

## Files to stage on GitHub test branch only
- Copy `admin-analytics.mjs` → repository root.
- Copy `site-analytics.mjs` → repository root.
- Copy `admin-analytics-proposal.sql` → `docs/database/admin-analytics-proposal.sql`. This is **not** an applied migration.
- Copy `admin-analytics.test.mjs` → repository root, or adjust its paths for tests; its SQL fixture is expected adjacent by default. (When staged in docs, change SQL test fixture path to `./docs/database/admin-analytics-proposal.sql`.)

## Minimal integration: safe frontend review while schema absent
1. In `admin-dashboard.mjs`, prepend a navigation link to the existing links array:
   ```js
   link(l('Analytics','آمار سایت'),'#admin-analytics'),
   ```
   immediately after `const links=row('portal-actions admin-actions',`.
2. Immediately after the existing `root.append(toolbar,overview);` insert:
   ```js
   const analyticsHost=row('admin-analytics-host');
   root.append(analyticsHost);
   void import('./admin-analytics.mjs?v=admin-analytics-v1').then(({mountAdminAnalytics})=>{
     mountAdminAnalytics(analyticsHost,{api,token,l});
   }).catch(()=>{
     const unavailable=box(l('Analytics unavailable','آمار در دسترس نیست'),
       element('p',l('The analytics module could not be loaded.','بارگذاری ماژول آمار انجام نشد.')));
     unavailable.id='admin-analytics';analyticsHost.append(unavailable);
   });
   ```
   This does not await the report or block existing Admin Messages/Ratings/etc.
   Existing `admin()` already verifies fresh password and server role.
3. In `admin.html` update only module cache key:
   `./admin-dashboard.mjs?v=582` → `./admin-dashboard.mjs?v=admin-analytics-v1`.
   Inspect latest source before replacement.
4. Admin then shows explicit unavailable/not enabled if RPC does not exist.
   The draft doesn't use sample/fabricated figures.
5. Collector remains `ANALYTICS_COLLECTION_ENABLED=false`, even if imported.
   Staging only does not mutate server or collect a visit.

## Later collector integration (only after backend approval and tests)
- Add `import './site-analytics.mjs?v=admin-analytics-v1';` in
  `portal-session.mjs`, first or second import. It initializes once per
  top-level page (not iframe). Existing account state only read, not refreshed.
  Review portal pages and account/login URLs; add explicit module imports on
  entry pages that do not use portal-session, or clarify visitor coverage.
- CPU engine `backgammon-play/game-v16.js`: add top-level
  `import {setAnalyticsGameActive} from '../site-analytics.mjs?v=admin-analytics-v1';`
  and at the very first line of its existing `function render(){`:
  ```js
  setAnalyticsGameActive(!!game&&game.phase!=='finished'&&
    (!preview||(previewMatchStarted&&!previewLeaving&&!previewAnalysisFromArchive))&&
    !archivedAnalysis&&(!daily||!!dailyLevel));
  ```
  This is a separate telemetry-only marker. Confirm symbols and render order
  against the actual latest version; don't touch gameplay/timers or turn logic.
- Online `backgammon-online/match.html` top-level module: add
  `import {setAnalyticsGameActive} from '../site-analytics.mjs?v=admin-analytics-v1';`.
  At start of existing top-level `function render(){`, separately add:
  ```js
  setAnalyticsGameActive(!!game&&!!room&&!!uid&&['w','b'].includes(role)&&
    reviewIndex===null&&!fromHistory&&!game.matchFinished&&
    game.phase!=='finished'&&!connectionLost&&!game.webDisconnectAt);
  ```
  **Do not apply this fragment blindly to a stale match.html.** Root is doing
  same-match two-device verification; leave its game-state logic unchanged.
  Ensure additional spectator/archive/game teardown routes mark inactive as
  needed. New telemetry initially covers only instrumented backgammon play.
- After explicitly approved schema, privacy/retention and isolated test,
  bump module keys and set ANALYTICS_COLLECTION_ENABLED true in test branch
  only. Confirm real test cohort records. Only enable main site after separate
  user approval. No host/source-specific signup metadata exists historically;
  report account totals as shared project, not split into fake cohorts.

## Definitions and validation gates
- Registration = currently existing non-anonymous Auth accounts (unverified
  included, separately labeled). Verified email accounts and completed active
  player profiles separate. Days use Melbourne local time. Removed accounts
  aren't reconstructed.
- Historical backgammon participation recorded by progress_matches; identified
  completed-match players (recorded, not necessarily current completed profile).
  Do not infer exact play minutes from archival first/last frames.
- Visitor = approximate unique random browser IDs per range/day, not humans.
  Visitor identifiers never joined to signed-in account IDs. No IP/fingerprint
  or URLs/query strings sent/stored. 90-day ID rotation.
- Signed-in account activity = per-user 30-second server buckets. Two devices or
  tabs sharing one auth account merge by composite PK; OR-matched gameplay
  flag across devices. Distinct active player counts not doubled. Time numbers
  are measured/coarse estimates, not server game-clock values. Opt-outs/offline,
  missing game hooks and browser throttling may undercount.
- Coverage timestamp set by first successful collector request in each cohort.
  Visitors and minutes null/not measured before any coverage; selected periods
  overlapping coverage report only collected observations.
- Details drilldown returns masked email, username, public player ID, country,
  verified status, signup timestamp, last recorded presence and gameplay, and
  selected-period activity/play minutes. No DOB, passwords, tokens, private
  UUIDs or raw email in response.
- RLS locked on all internal telemetry tables, no direct anon/auth table reads
  or writes. New public write-only RPC uses fixed fields, server clock, origin
  allowlist and server-auth-derived UID; admin read RPCs invoke existing
  `is_nardino_admin` (password freshness + admin table + verified account).
- Spoofed or repeated anon traffic can distort estimates: before main-site
  enablement, bound write rates with existing managed rate limiting or a
  narrow gateway. That need not retain IP in analytics. Public RPC cannot
  promise exact humans or defend random UUID abuse alone.
- Approve data retention/notice before collector enablement; 90-day analytics
  purge statements are proposed in SQL comments, not automatically scheduled.
- **No SQL DDL or migration has been executed against live Supabase.** Review
  SQL in an isolated database; assert anon and ordinary authenticated users
  cannot call admin reads or access telemetry tables; admin role with fresh
  password sees summary and paginated details. Assert old-password admin
  denied, all cohort and time tests, real two-device bucket dedup, delete
  account cascades signed activity, day across DST, no historical fake data.
- Node syntax and five unit/static checks passed; no local PostgreSQL binary,
  so SQL execution/permissions checks and real browser integration remain.

## Double-disabled collection gate

The client collection constant remains false and no gameplay hooks are wired. The proposed SQL separately initializes both test and production collection settings to false, with RLS and direct grants revoked. The public ping exits before any coverage, visitor or activity storage when a deployment is not explicitly enabled on the server. Server-side enablement must be separately approved and occur only after notice, retention/rate-limit review and isolated runtime/RLS tests. Admin summary availability and a successful migration are not evidence that collection has been authorized. If collection is later paused, the UI must explicitly distinguish paused coverage from zero activity before representing those periods; no historical backfill is permitted.

Admin preview retains all KPI cards with 'Not measured' while the RPC is unavailable, without exposing or substituting actual personal data or figures.

## Test-only activation (separate review)

Use the corrected `docs/database/admin-analytics-proposal.sql` for the shared-project admin report; it initializes both collection gates OFF. Do **not** use the older v756 SQL. A synthetic disposable PostgreSQL WASM fixture executes this SQL and tests anonymous and nonadmin denial, stale password denial, fresh-admin summary/drilldown, cross-device deduplication, default-deny collection, production denial, 600-ping-per-minute per-deployment ceiling, and expiration of only analytics telemetry. Run `node --test admin-analytics.test.mjs` and with temporary `@electric-sql/pglite` installed run `node --test docs/database/admin-analytics-runtime.test.mjs`. No real user records needed.

The separate activation script `docs/database/admin-analytics-activate-test.sql` schedules nightly 90-day purge (existing pg_cron required) and turns on TEST only. It aborts if production is not disabled. Do not apply until the client consent notice is available. The rate cap is deliberately conservative; excessive traffic may undercount but cannot exceed 600 accepted pings per minute per site. No historical values reconstructed. Correction: dates with no accepted pings are null/not measured, not zero; selected-range totals reflect observations, and disabled status is explicit.

Client integration (test branch only, after preview and server report): add `import './site-analytics.mjs?v=admin-analytics-test-v2';` directly after the auth-config import in portal-session.mjs. The collector only starts with explicit browser-level opt-in and only on nardinobg.github.io. On backgammon-board-lab.html add this separate module immediately after the existing main script, or use the main module equivalent: 

```html
<script type="module">
 import {mountAnalyticsPrivacyNotice} from './site-analytics.mjs?v=admin-analytics-test-v2';
 mountAnalyticsPrivacyNotice();
</script>
```

The privacy notice contains the optional tracking purpose/data/retention, Allow and No thanks/turn off, and a compact Analytics privacy button to withdraw; decline removes local browser ID and blocks future pings. Existing game and auth logic unchanged. The intended CPU/online hooks in earlier sections are separate marker-only fragments. Use cache key `admin-analytics-test-v2` consistently to ensure the same module instance; update actual current game files only after coordination and use valid render-state symbols. Until those hooks are installed and measured, disclose that play minutes are not instrumented. Do not label observed zero play minutes as complete data. The consent logic and server gates have synthetic tests; real-browser + actual PostgREST request tests still required, and the pg_cron activation script was reviewed but not executed in WASM (extension unavailable there).

## Country and hour report (separate migration)

`docs/database/admin-analytics-country-hours.sql` is additive and report-only, with existing fresh-admin guard. It reports only measured authenticated account activity by **current profile-selected country flag, not residence or verified geolocation**, with Unknown for absent/invalid country. Anonymous browsers have no country and are not linked to accounts. The date window is Melbourne time; hour-of-day presentation can switch between Melbourne local and UTC. Each hour counts distinct account IDs across the selected period, not devices, and sums already deduplicated 30-second activity/play buckets. Clicking a measured hour reveals daily aggregate counts. Empty data is unmeasured rather than fabricated. No additional data collected. Apply after the corrected core analytics schema and validate admin role access separately.

## Clickable registered account metrics

Apply only the additive `docs/database/admin-analytics-accounts.sql` after the core report schema. Fresh-password admin role is required for all list calls; all nonanonymous Auth records, verified, unconfirmed, and existing player profile filters match the account KPI definition. Newest accounts first (stable order, 40 per page). The response contains only the same masked profile details and selected-period metrics as the date drilldown. Anonymous Auth account aggregate count is separate and never lists anonymous IDs or other details; it is **not** unique website visitors. A totals-only request (`p_limit=0`) returns no individual account records. The KPI cards open the corresponding page with a close button. No collection changes or game changes.
