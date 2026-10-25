CREATE TABLE flight_google_guard(id integer PRIMARY KEY CHECK(id=1));
INSERT INTO flight_google_guard(id) VALUES(1);
CREATE TABLE flight_google_requests(id uuid PRIMARY KEY,account_key text NOT NULL,created_at timestamptz NOT NULL);
CREATE INDEX flight_google_requests_account_time ON flight_google_requests(account_key,created_at);
CREATE TABLE flight_google_cache(cache_key text PRIMARY KEY,payload jsonb NOT NULL,expires_at timestamptz NOT NULL);
CREATE TABLE flight_google_checkout(id uuid PRIMARY KEY,owner_id bigint NOT NULL,payload jsonb NOT NULL,expires_at timestamptz NOT NULL);
