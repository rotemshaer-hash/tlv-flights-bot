-- Champions League games seen on Sport 5's matchday table, kept after the
-- table moves on so late recaps can still be matched to their game.
CREATE TABLE football_fixtures (
  league TEXT NOT NULL,
  home TEXT NOT NULL,
  away TEXT NOT NULL,
  day DATE NOT NULL,
  kickoff TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (league, home, away, day)
);

-- One-off channel events (goal round-ups, evening summaries, owner alerts,
-- quiet-source markers), each claimed once.
CREATE TABLE football_channel_events (
  channel TEXT NOT NULL,
  key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (channel, key)
);
