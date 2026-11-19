CREATE TABLE football_channel_runs (
  channel TEXT NOT NULL,
  slot BIGINT NOT NULL,
  PRIMARY KEY (channel, slot)
);
