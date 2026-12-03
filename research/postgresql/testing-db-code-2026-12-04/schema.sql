-- T-133: the code under test. A CHECK constraint, a row-level security policy and a trigger.
CREATE EXTENSION IF NOT EXISTS pgtap;
DO $$ BEGIN CREATE ROLE app_user NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;  -- roles are cluster-wide
CREATE TABLE accounts (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tenant     text   NOT NULL,
    balance    numeric NOT NULL CONSTRAINT balance_not_negative CHECK (balance >= 0),
    updated_at timestamptz NOT NULL DEFAULT 'epoch'
);
ALTER TABLE accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON accounts TO app_user
    USING (tenant = current_setting('app.tenant', true));
GRANT SELECT, INSERT, UPDATE ON accounts TO app_user;
CREATE FUNCTION touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at := clock_timestamp(); RETURN NEW; END $$;
CREATE TRIGGER accounts_touch BEFORE UPDATE ON accounts FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TABLE ledger (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    account_id bigint NOT NULL REFERENCES accounts (id) DEFERRABLE INITIALLY DEFERRED
);
