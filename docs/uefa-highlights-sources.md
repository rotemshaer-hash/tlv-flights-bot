# UEFA highlights: sources and runtime configuration

The public catalogue is partial. A completed fixture does not necessarily have
a public, account-free recap available to viewers in Israel. Never report the
number of collected clips as complete coverage of all played fixtures.

## YouTube Data API

Set `YOUTUBE_API_KEY` as a secret Netlify environment variable, with Functions
scope in Production, then redeploy. The key must belong to a Google Cloud project
with YouTube Data API v3 enabled. It stays on the server.

Setup pages:
- https://console.cloud.google.com/apis/library/youtube.googleapis.com
- https://console.cloud.google.com/apis/credentials

The adapter reads uploads from allowlisted federation channels and requests
video metadata in batches of at most 50. It checks owning channel, publication
within 48 hours, public/processed status, age restrictions and availability in
Israel. Private, blocked, future and live videos are excluded. An explicit API
denial cannot be replaced by the temporary reviewed cache.

Each list call uses one quota unit. Upload playlists are cached for a day and
public results for five minutes in warm instances. No paid proxy is enabled.
Without this variable, `source_check=1` reports `configured:false`; the HTML
collector and bounded independent reviews remain fallbacks, not full coverage.

## Other publishers

Walla discovery uses its football feed and checks the actual public HLS playlist.
Repeated articles are deduplicated by embedded player id. Only publisher links
are shown to users; media is never rehosted. Registration-gated UEFA pages and
geoblocked broadcasters are not fallback watch links.

Reviewed third-party or fan footage is restricted to specific checked video ids
and clearly attributed. It is not described as an official broadcast recap.
