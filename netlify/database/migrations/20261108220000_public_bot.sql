CREATE TABLE football_users (
  chat_id BIGINT PRIMARY KEY CHECK (chat_id > 0),
  leagues JSONB NOT NULL DEFAULT '[]',
  teams JSONB NOT NULL DEFAULT '[]',
  alerts BOOLEAN NOT NULL DEFAULT FALSE,
  subscribed_at TIMESTAMPTZ,
  blocked BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE football_updates (
  update_id BIGINT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE football_rate_limits (
  chat_id BIGINT PRIMARY KEY REFERENCES football_users(chat_id) ON DELETE CASCADE,
  window_start TIMESTAMPTZ NOT NULL DEFAULT now(),
  requests INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE football_outbox (
  id BIGSERIAL PRIMARY KEY,
  chat_id BIGINT NOT NULL REFERENCES football_users(chat_id) ON DELETE CASCADE,
  dedupe_key TEXT NOT NULL UNIQUE,
  payload JSONB NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('reply','alert')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sending','sent','failed','uncertain')),
  attempts INTEGER NOT NULL DEFAULT 0,
  available_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX football_outbox_pending ON football_outbox (available_at, id) WHERE status = 'pending';
CREATE INDEX football_users_alerts ON football_users (chat_id) WHERE alerts AND NOT blocked;
CREATE TABLE football_worker_state (id INTEGER PRIMARY KEY, cursor BIGINT NOT NULL DEFAULT 0);
INSERT INTO football_worker_state (id) VALUES (1);
ALTER TABLE football_users ADD COLUMN suspended BOOLEAN NOT NULL DEFAULT FALSE;
