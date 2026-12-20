---
name: run-football-highlights-bot
description: Run, drive, test, and deploy the football-highlights Telegram bot (Netlify Functions webhook that sends LaLiga / Serie A / Bundesliga highlight videos from the leagues' official YouTube feeds). Use when asked to start or run the bot, send it a message, see what it replies, check the live YouTube feeds, run its tests, or deploy it.
---

A Telegram bot with no long-running process: Telegram POSTs updates to the
Netlify Function `netlify/functions/telegram-webhook.js`, which replies via
the Telegram Bot API. Drive it with
`.claude/skills/run-football-highlights-bot/driver.mjs`. The driver runs the
real webhook handler in-process, captures what the bot would send back, and
prints it as a chat transcript. It can also probe the deployed site.

All paths are relative to the repo root.

## Talking to the owner

The owner (Rotem) works from a phone only and writes in Hebrew. Whenever you
send him somewhere (a GitHub setting, a Cloudflare page, BotFather), give one
full, clickable, direct link straight to that page, e.g.
`https://github.com/rotemshaer-hash/tlv-flights-bot/settings`. Don't make him
navigate menus by hand when a direct link exists.

## Prerequisites

Node 22 (`node --version` → v22.22.0 here). The app itself has no npm
dependencies. Nothing to install.

## Run (agent path)

Send messages to the real handler and see the bot's replies:

```bash
node .claude/skills/run-football-highlights-bot/driver.mjs chat "/start" "איטליה" "גרמניה" "ספרד" "אנגליה" "ישראל" "צרפת"
```

Expected output: the `/start` welcome with
`[keyboard: ספרד | איטליה | גרמניה / אנגליה | ישראל / כל הליגות]`. For the
YouTube leagues (ספרד/איטליה/גרמניה), a `⚽ <League> (<country>)` header,
then one message per highlight (`title / 📅 dd/mm / https://youtu.be/<id>  [link preview ON]`).
For the link leagues (אנגליה/ישראל), a single message linking to the
rights holder's video page on sport1.maariv.co.il. `צרפת` gets the "pick
from the buttons" fallback. Exit code is 0 when every message got HTTP 200
and at least one reply.

By default YouTube feeds come from `.claude/skills/run-football-highlights-bot/fixtures/*.xml`.
Those are real titles captured 08.11.2026 with fake `fx…` video ids. The
fixtures deliberately include a Serie A Italian/English duplicate pair
(GENOA-MILAN), pre-match/live/press-conference uploads that must be
filtered out, and a Bundesliga full-match video without "Highlights".

| command | what it does |
|---|---|
| `chat <msg...>` | real handler, fixture feeds, Telegram captured |
| `chat <msg...> --live` | same, but fetches real YouTube feeds (fails in the sandbox, see Gotchas) |
| `chat <msg> --bad-secret` | wrong webhook secret header; passes when the handler returns 403 and sends nothing |
| `remote-status` | GETs the **deployed** `feeds-status` endpoint: real feed data as production sees it |
| `remote-webhook <msg>` | POSTs one update to the **deployed** webhook; needs `WEBHOOK_SECRET` |

Webhook secret check:

```bash
node .claude/skills/run-football-highlights-bot/driver.mjs chat "/start" --bad-secret
```

Live data, through the deployed site (the only way to see real feeds from
the sandbox):

```bash
node .claude/skills/run-football-highlights-bot/driver.mjs remote-status
```

This prints `✓ <league>: N/15 uploads pass the highlight filter` plus the
latest titles, with `[H]` marking the ones the filter keeps. After changing
`isHighlight` or adding a league, run this to check the filter against the
channels' actual wording.

Deployed webhook accepts an update (secret = Netlify env var `WEBHOOK_SECRET`):

```bash
export WEBHOOK_SECRET=<value from Netlify site env vars>
node .claude/skills/run-football-highlights-bot/driver.mjs remote-webhook "איטליה"
# -> deployed webhook -> HTTP 200 ok
```

## Test

```bash
npm test
```

Runs every file in `tests/`; all should pass.

## Deploy

The Netlify site (id `21dfadae-e6a8-4e8c-bc45-da7eff549d82`) builds and
publishes to **production on every push to `work/football-public-v2-20261108`**
(build runs `npm ci`; pending migrations in
`netlify/database/migrations/` are applied before publish). So a push is a
production deploy: run the tests first. Watch it with the Netlify MCP tool
`netlify-open-deployments` (state `ready`, `error`, or `skipped` — a deploy
is skipped when the account's credit usage is exceeded, and is not retried
automatically). Then run `remote-status` to confirm production.

**At most one deploy a day (the owner's rule).** Each deploy costs about 15
Netlify credits; the bot deployed 85 times in one month. So:
1. Commit on a separate local branch (`work/daily`), not on the production
   branch, and don't push other branches either (a branch deploy costs too).
2. Once a day, when the owner says "פרוס", merge everything into
   `work/football-public-v2-20261108`, run `npm test`, and push once.
3. Exception: a fix for a broken bot or a security fix goes out at once.
Never deploy without the owner's "פרוס".

## Gotchas

- **Telegram and YouTube are unreachable from the sandbox.** Only
  `*.netlify.app` gets through. Real feed data only comes via
  `remote-status`, and a real Telegram reply can't be observed from here at
  all: `remote-webhook` sends to a fake chat id, so Telegram drops the reply.
- **`--live` fails in two different ways here.** Node's `fetch` ignores
  `HTTPS_PROXY`, so you get `getaddrinfo ENOTFOUND www.youtube.com`. With
  `NODE_USE_ENV_PROXY=1` you get `Proxy response (403) !== 200 when HTTP
  Tunneling` instead. Either way the bot replies `⚠️ לא הצלחתי להביא תקצירים…`
  and the driver still exits 0, because the bot did reply. That makes it a
  handy way to see the error path.
- **`remote-status` counts highlights before deduplication.** Serie A
  uploads each match twice (Italian and English title), so `italy: 11/15`
  turns into fewer videos actually sent. `matchKey()` in `lib/youtube.js`
  merges the pair.
- **The feed is capped at the channel's last ~15 uploads.** LaLiga posts
  mostly previews and press conferences, so at times it has 1–2 highlights.
  That is the real feed, not a bug.
- **Deploying uploads uncommitted files.** A leftover temp function goes to
  production too. Check `git status` before deploying.
- **Titles contain `|`.** If you regenerate fixtures, don't split on `|` in
  shell. Write them with Node.

## Troubleshooting

- **`driver error: remote-webhook needs WEBHOOK_SECRET in the env`**: export
  the value from the Netlify site's env vars first.
