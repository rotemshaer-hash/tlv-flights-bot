CREATE TABLE flight_private_owner (
 id integer PRIMARY KEY CHECK(id=1),
 owner_id bigint,
 password_hash text NOT NULL,
 session_version integer NOT NULL DEFAULT 1,
 pair_hash text,
 pair_expires_at timestamptz,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE flight_login_attempts (
 key text PRIMARY KEY,
 tries integer NOT NULL DEFAULT 0,
 window_start timestamptz NOT NULL DEFAULT now()
);
