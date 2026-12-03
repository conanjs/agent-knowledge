-- The stores' tables, as the docs' migrations create them, and the lab's counting tables.
-- Run on an empty database before each feature/store pair.
DROP SCHEMA IF EXISTS nest_outbox CASCADE;
DROP TABLE IF EXISTS locks, idempotency_keys, lab_job_runs, lab_sections, lab_charges, lab_orders, lab_effects;
DROP SEQUENCE IF EXISTS locks_fencing_token_seq;

-- docs.nestjs.com/reliability/locks, "With TypeORM": the migration of the locks table and its sequence
CREATE SEQUENCE "locks_fencing_token_seq";
CREATE TABLE "locks" (
  "key" text NOT NULL,
  "owner" text,
  "fencing_token" bigint NOT NULL,
  "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
  CONSTRAINT "PK_locks" PRIMARY KEY ("key")
);

-- docs.nestjs.com/reliability/idempotency, "Store keys in PostgreSQL": the idempotency_keys migration
CREATE TABLE "idempotency_keys" (
  "key_hash" text PRIMARY KEY NOT NULL,
  "key" text NOT NULL,
  "fingerprint" text NOT NULL,
  "owner" text,
  "response" json,
  "expires_at" bigint NOT NULL
);
CREATE INDEX "idempotency_keys_expires_at_idx" ON "idempotency_keys" USING btree ("expires_at");

-- The lab's counting tables
CREATE TABLE lab_job_runs (id bigserial PRIMARY KEY, instance text NOT NULL, job text NOT NULL, tick bigint NOT NULL, fencing_token bigint);
CREATE TABLE lab_sections (id bigserial PRIMARY KEY, instance text NOT NULL, fencing_token bigint NOT NULL, holders int NOT NULL);
CREATE TABLE lab_charges (id bigserial PRIMARY KEY, charge_id uuid NOT NULL, instance text NOT NULL, order_id text NOT NULL, method text);
CREATE TABLE lab_orders (id uuid PRIMARY KEY, instance text NOT NULL, topic text NOT NULL);
CREATE TABLE lab_effects (id bigserial PRIMARY KEY, message_id text NOT NULL, entry_id text NOT NULL, instance text NOT NULL);
