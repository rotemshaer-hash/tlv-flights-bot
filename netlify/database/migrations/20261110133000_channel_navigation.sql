CREATE TABLE football_channel_navigation (
  channel TEXT PRIMARY KEY,
  message_id BIGINT,
  pinned BOOLEAN NOT NULL DEFAULT FALSE
);
