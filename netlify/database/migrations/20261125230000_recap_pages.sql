-- Public web pages, one per recap the channel job has seen, so search
-- engines can send "תקציר ..." searches to the channel.
CREATE TABLE football_recap_pages (
  id TEXT PRIMARY KEY,
  league TEXT NOT NULL,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  source TEXT NOT NULL,
  published TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX football_recap_pages_league ON football_recap_pages (league, created_at DESC);
