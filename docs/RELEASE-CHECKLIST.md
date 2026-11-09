> Latest source/card status: [MATCH-SOURCES-2026-11-09.md](MATCH-SOURCES-2026-11-09.md). This supersedes earlier link-only source counts below.

# Football public v2 — release candidate, not published

## Continuation point

Repository: `rotemshaer-hash/tlv-flights-bot`.
Branch: `work/football-public-v2-20261108`.
Base commit: `8dd92ace4f78b57fcd5fb1f4ca4b57b77da1c781`.
Preserves the security fixes `ed203d1` (required token + webhook secret) and
`8dd92ac` (authenticated POST setup). Keeps the original league sources,
YouTube filtering, alternate-language deduplication and link-only leagues.
The proposed public-facing name “אחרי השריקה” is presentation copy only;
no Telegram account or Netlify site was renamed.

## Implemented

- Telegram private-user registration; no username/phone collection.
- Ten league/competition preferences; 18 curated team filters in Spain, Italy and Germany.
  This is a starter catalogue, not a complete/current league roster.
- Legacy country buttons continue to work. `/latest` uses saved preferences.
- Explicit alerts opt-in, pause, data export, confirmation-based erasure.
- Parameterized PostgreSQL queries and migrations for Netlify Database.
- Transactional incoming-update deduplication, per-user limits, durable outbox.
- Scheduled feed scan every five minutes; 100 users per pass, cursor rotation.
- Per-user and per-highlight deduplication. No old subscription backlog (>48h).
- Delivery states: pending, sending, sent, failed, uncertain. Rate-limit retry
  honors Telegram retry_after; 403 disables delivery. Unknown outcomes are
  quarantined instead of risking duplicate sends.
- Administrator statistics, paginated user list, suspend/resume API. Resume
  does not restore consent; the user must opt in again.
- Owner-configured affiliate offers, off by default, clearly disclosed and
  visible only through `/offers`. No checkout, billing, or earnings claims.
- Responsive Hebrew public landing page, source availability tabs, privacy page.
- Fail-closed setup, separate admin secrets, request size caps, static CSP,
  sanitized logs, HTTP deadlines, no production messaging from previews.

## Verified locally

42 Node tests passed, including original 17 tests and PostgreSQL-compatible
PGlite integration tests executing the actual schema and queries. These cover
rollback, independent users, duplicate updates, notification filtering and
repeat scans, opt-out, erasure cascade, rate limits, 403, 429, ambiguous delivery,
retention cleanup and admin suspension.
`npm audit --omit=dev --audit-level=high`: zero reported vulnerabilities.
Desktop browser visual QA and 360/390 pixel iframe viewports; league source
switching and privacy page. Iframe content widths are 345/375 due to scrollbar.
No horizontal overflow in those narrow views. This is responsive browser QA,
not a physical-phone or Telegram end-to-end test.

## Observed Netlify state

Site ID: `21dfadae-e6a8-4e8c-bc45-da7eff549d82`.
Published deploy: `6af0db1e622197c3948f0eea` (uploaded before security commits).
No deployment, setup call, real Telegram send, or production DB write was made.
Environment metadata includes TELEGRAM_BOT_TOKEN and WEBHOOK_SECRET, but lacks
SETUP_ADMIN_KEY, ADMIN_API_KEY, TELEGRAM_BOT_USERNAME and activation flags.
The two existing Telegram variables are not marked secret in Netlify metadata;
review secret marking through Netlify settings before launch. No values were
printed or committed. Unrelated legacy API keys were left untouched.

## Required before public release

1. Approve the candidate code and public-facing name; supply operator contact
   details for the privacy page. No actual affiliate account is configured yet.
2. Confirm Netlify Database availability and account costs before provisioning.
   The code adds @netlify/database; a future deploy can auto-provision a DB and
   apply migrations. This session did not activate any billable service.
3. Set independent random SETUP_ADMIN_KEY and ADMIN_API_KEY in Netlify settings,
   Functions scope. Review token/secret flags and production-only scopes. Set
   TELEGRAM_BOT_USERNAME to the verified existing bot username, without @.
4. Approve a deployment explicitly. Do not merge main automatically. Keep
   BOT_DELIVERY_ENABLED=false and NOTIFICATIONS_ENABLED=false during deployment
   preparation. Preview contexts cannot send to Telegram even if flags are true.
5. Rehearse on a separate test bot/site and isolated database; then verify the
   real deployment's DB migration, functions and security headers. Local PGlite
   does not prove live Netlify provisioning, concurrent pg.Pool locks, or bundling.
6. After approval, activate production delivery and register the webhook through
   authenticated POST /setup. Never use the old anonymous browser setup flow.
   Ensure token and secret agree with Telegram. Test from the owner's private
   chat: /start → /leagues → /teams → /latest → /alerts_on → /stop → /delete.
7. Enable NOTIFICATIONS_ENABLED only after the smoke test; inspect the protected
   admin endpoint for pending/uncertain messages and blocked users. Scheduled
   cleanup and reply delivery run when BOT_DELIVERY_ENABLED is true even if
   alerts scanning is off. Turning delivery off also pauses retention cleanup;
   run cleanup before resuming if the service was disabled for a long time.
8. For monetization, configure only an approved partner's actual HTTPS link and
   terms, then set OFFERS_ENABLED=true. No revenue exists merely from this code.

## Admin API

`GET /.netlify/functions/admin-users` with `x-admin-key` returns aggregate counts,
delivery status counts and up to 50 members. Use `?cursor=<nextCursor>` for next
page. `POST` with the same header and JSON
`{"chatId":123,"action":"suspend"}` or `"resume"` changes a member's status.
Do not put the key in URLs, source files, screenshots, browser localStorage or
committed shell scripts. No anonymous user list is exposed.

## Scale and operational limitations

- Polling is best-effort, not live scoring; public RSS retains ~15 uploads.
- Team detection uses source titles and aliases; it can miss inconsistent names.
- The worker handles 100 subscribers and at most 40 messages per pass, with a
  time budget; review throughput and backlog before widening launch.
- sendMessage has no idempotency key. A crash after Telegram accepts a message
  but before DB acknowledgement leaves an uncertain record. It is deliberately
  not auto-retried. Review it operationally; do not promise exactly-once delivery.
- This release does not include payments/subscriptions, a browser admin console,
  click/revenue attribution, live Telegram tests or a production load test.
- Removing an already delivered Telegram message is outside erasure scope.
  Backup retention is controlled by the hosting provider.

## Preserve no-publication constraint

Commit messages use `[skip netlify] [skip ci]` to suppress automatic deploys.
Do not open an unmarked PR (Netlify can publish Deploy Previews). Any future PR
must also carry `[skip netlify]` in its title until deployment is approved.
Official reference: https://docs.netlify.com/deploy/manage-deploys/manage-deploys-overview/#skip-a-deploy

## Five added competitions (2026-11-09)

All five appear in the existing Telegram bot, league preferences and the website.
They are source links for now, not automatically fetched individual highlights.
No feed or Israel playback test was completed for these additions: direct access
to youtube.com from the execution environment was blocked by network policy.
Do not mistake this for evidence that the leagues themselves lack RSS feeds.

| Competition | Configured source |
|---|---|
| Champions League | https://www.uefa.com/uefachampionsleague/video/ |
| Ligue 1 | https://www.youtube.com/@Ligue1 |
| Argentina Liga Profesional | https://afaplay.tv/ |
| MLS | https://www.mlssoccer.com/video/topics/match-highlights/ |
| Israel Liga Leumit | https://www.sport5.co.il/liga.aspx?FolderId=80 |

These pages were verified via web retrieval. AFA Play may require registration
or a paid package; the bot explicitly states this and does not sell access.
Automatic alerts remain available only for the original three YouTube feeds.
The next source-integration step is to verify official channel IDs, live feed
contents and playback in Israel, then replace each link-only entry with a tested
feed and add team aliases. No scraping or publication was performed.

Telegram is the primary product; the website is an optional introduction.
