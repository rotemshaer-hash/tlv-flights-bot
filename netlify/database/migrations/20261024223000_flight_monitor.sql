CREATE TABLE flight_watches (
 id text PRIMARY KEY,
 chat_id bigint NOT NULL,
 criteria jsonb NOT NULL,
 active boolean NOT NULL DEFAULT true,
 once_only boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL
);
CREATE INDEX flight_watch_chat ON flight_watches(chat_id);
CREATE TABLE flight_tasks (
 id text PRIMARY KEY,
 query jsonb NOT NULL,
 next_run timestamptz NOT NULL DEFAULT now(),
 lease_until timestamptz,
 attempts integer NOT NULL DEFAULT 0,
 last_error text,
 last_success timestamptz
);
CREATE TABLE flight_watch_tasks (
 watch_id text REFERENCES flight_watches(id) ON DELETE CASCADE,
 task_id text REFERENCES flight_tasks(id) ON DELETE CASCADE,
 PRIMARY KEY(watch_id,task_id)
);
CREATE TABLE flight_observations (
 id bigserial PRIMARY KEY,
 task_id text REFERENCES flight_tasks(id) ON DELETE CASCADE,
 observed_at timestamptz NOT NULL DEFAULT now(),
 usd numeric NOT NULL CHECK(usd > 0),
 offer jsonb NOT NULL
);
CREATE INDEX flight_observation_task_time ON flight_observations(task_id,observed_at);
CREATE TABLE flight_alerts (
 id text PRIMARY KEY,
 watch_id text REFERENCES flight_watches(id) ON DELETE CASCADE,
 task_id text REFERENCES flight_tasks(id) ON DELETE CASCADE,
 kind text NOT NULL,
 usd numeric NOT NULL,
 state text NOT NULL DEFAULT 'pending',
 text_body text NOT NULL,
 buttons jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 sent_at timestamptz,
 lease_until timestamptz,
 expires_at timestamptz NOT NULL,
 send_attempts integer NOT NULL DEFAULT 0
);
CREATE INDEX flight_alert_watch_time ON flight_alerts(watch_id,created_at);
CREATE TABLE flight_scan_gate (
 id integer PRIMARY KEY CHECK(id=1),
 next_call_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO flight_scan_gate(id) VALUES (1);
CREATE TABLE flight_chat_guard(chat_id bigint PRIMARY KEY);
