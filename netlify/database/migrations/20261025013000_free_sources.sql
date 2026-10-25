CREATE TABLE flight_comparisons (
 task_id text PRIMARY KEY REFERENCES flight_tasks(id) ON DELETE CASCADE,
 payload jsonb NOT NULL,
 checked_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE flight_route_context (
 destination text PRIMARY KEY,
 payload jsonb NOT NULL DEFAULT '{"status":"pending"}'::jsonb,
 checked_at timestamptz NOT NULL DEFAULT now()
);
