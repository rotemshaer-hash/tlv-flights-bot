ALTER TABLE football_channel_navigation ADD COLUMN menu_version TEXT;
CREATE TABLE football_channel_league_links (
  channel TEXT NOT NULL,
  league TEXT NOT NULL,
  message_id BIGINT NOT NULL,
  PRIMARY KEY (channel, league)
);
