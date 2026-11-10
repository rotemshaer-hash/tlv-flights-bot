CREATE TABLE football_channel_sources (
  channel TEXT NOT NULL,
  league TEXT NOT NULL,
  PRIMARY KEY (channel, league)
);
CREATE TABLE football_channel_posts (
  channel TEXT NOT NULL,
  url TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('baseline','claimed','sent')),
  PRIMARY KEY (channel, url)
);
