# Direct match cards — candidate, not deployed

Continues remote commit 8f6eb3f on work/football-public-v2-20261108. Never merge main or publish without user approval.

## Implemented
- Each recap is a branded PNG sent through Telegram sendPhoto, with a separate direct-match URL button. Own dark teal/lime frame; provisional brand אחרי השריקה; discreet source attribution. No copied thumbnails or reuploaded footage.
- Both on-demand commands and queued alerts use the same card payload. No league-homepage fallback.
- Six official-channel RSS configurations: Spain, Italy, Germany, France, Argentina, MLS.
- Four conservative HTML discovery adapters: UEFA Champions League, Sport5 Liga Leumit, Sport1 Premier League and Ligat Haal.
- Page items without trustworthy publication timestamps are available on demand only. The scanner ignores undated, stale, future and pre-subscription items.
- No Telegram sends, database provisioning, deployment or main merge performed.

## Source research and limits
Official channel pages identified:
- https://www.youtube.com/channel/UCQsH5XtIc9hONE1BQjucM0g — Ligue1 McDonald's English channel
- https://www.youtube.com/channel/UCJmCVoUfCBQb9lcfXIS8nXQ — Liga Profesional de Fútbol de la AFA
- https://www.youtube.com/channel/UCSZbXT5TLLW_i-5W8FZpFsg — Major League Soccer

Individual-match links observed on:
- https://www.uefa.com/uefachampionsleague/
- https://www.sport5.co.il/liga.aspx?FolderId=80
- https://www.mlssoccer.com/video/topics/match-highlights/

Discovery fixtures are synthetic examples of observed link structures, not archived full source pages. New live RSS fetches were not verified in the runtime: direct YouTube access is blocked by its network policy. Sport5's individual VOD page returned 403 to research fetch. Sport1 pages could not be read by research fetch; their adapter remains experimental. Do not describe those as production verified. Availability, HTML layout and playback in Israel must be smoke-tested before release. No restriction bypass is implemented.

## News sources researched separately
BBC documents football RSS in https://support.bbc.co.uk/platform/feeds/SportFeeds.htm and links feed terms. Candidate current URL: https://feeds.bbci.co.uk/sport/football/rss.xml. Not activated; current endpoint and redistribution conditions need checking.
Guardian documents section RSS at https://www.theguardian.com/help/feeds (append /rss). That page limits use to personal, non-commercial purposes. It is NOT enabled as a public monetized-bot news source.
The news publishing pipeline is not implemented by this change. Prefer source links and independently written concise summaries under suitable source permissions; do not silently copy articles or enable news notifications under recap-only consent.

## Validation
46 tests pass, including database integration, direct-URL selection, malicious host rejection, bounded response handling, PNG rendering and mocked Telegram multipart upload/429 handling. Production dependency audit reports zero known vulnerabilities.
Preview: docs/qa/match-card-preview.png, explicitly demonstration data.
Netlify config bundles the subset font and external native renderer. Actual Netlify packaging and sendPhoto delivery require an approved deploy/smoke test.
Earlier desktop/mobile screenshots predate this change and are not evidence of the new cards.
