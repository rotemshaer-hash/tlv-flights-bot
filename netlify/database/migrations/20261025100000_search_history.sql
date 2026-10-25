CREATE TABLE flight_search_history (
 id uuid PRIMARY KEY,
 owner_id bigint NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 criteria jsonb NOT NULL,
 summary jsonb NOT NULL,
 state text NOT NULL CHECK(state IN ('completed','cancelled','error'))
);
CREATE INDEX flight_search_history_owner_time ON flight_search_history(owner_id,created_at DESC);
