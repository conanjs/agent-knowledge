# Sources for the T-97 PostgreSQL additions (retrieved 2026-12-04)

Fetched with `curl` on 2026-12-04 (HTTP 200 each) and read as text. Quotes are short excerpts.

1. **PostgreSQL 18, CREATE TABLE** — https://www.postgresql.org/docs/18/sql-createtable.html
   - `UNIQUE` / `PRIMARY KEY ( column_name [, ... ] [, column_name WITHOUT OVERLAPS ] )`.
   - "UNIQUE (id, valid_at WITHOUT OVERLAPS) behaves like EXCLUDE USING GIST (id WITH =, valid_at WITH &&)."
   - "The WITHOUT OVERLAPS column must have a range or multirange type. Empty ranges/multiranges are not permitted."
   - The other columns "can be any type that can be compared for equality in a GiST index. By default, only range
     types are supported, but you can use other types by adding the btree_gist extension".
   - The created index: "if the constraint includes a WITHOUT OVERLAPS clause, it will use a GiST index".
2. **PostgreSQL 18, ALTER TABLE** — https://www.postgresql.org/docs/18/sql-altertable.html
   - `ADD table_constraint [ NOT VALID ]`: NOT VALID "is currently only allowed for foreign-key, CHECK, and not-null
     constraints".
   - `SET NOT NULL`: checked "by scanning the entire table, unless NOT VALID is specified; however, if a valid CHECK
     constraint exists (and is not dropped in the same command) which proves no NULL can exist, then the table scan is
     skipped. If a column has an invalid not-null constraint, SET NOT NULL validates it."
   - `VALIDATE CONSTRAINT` validates "a foreign key, check, or not-null constraint that was previously created as NOT
     VALID, by scanning the table".
   - `REPLICA IDENTITY`: "This option has no effect except when logical replication is in use."
3. **PostgreSQL 18, 29.1 Publication** — https://www.postgresql.org/docs/18/logical-replication-publication.html
   - 29.1.1: tables with replica identity `NOTHING`, `DEFAULT` without a primary key, or `USING INDEX` with a dropped
     index "cannot support UPDATE or DELETE operations when included in a publication replicating these actions.
     Attempting such operations will result in an error on the publisher." "INSERT operations can proceed regardless
     of any replica identity."
   - `FULL` "means the entire row becomes the key"; it "should only be used as a fallback if no other solution is
     possible"; "If a replica identity other than FULL is set on the publisher side, a replica identity comprising the
     same or fewer columns must also be set on the subscriber side."
4. **PostgreSQL 18 and 19, 19.11 Client Connection Defaults** — https://www.postgresql.org/docs/18/runtime-config-client.html,
   https://www.postgresql.org/docs/19/runtime-config-client.html
   - `transaction_timeout`, Note: "Prepared transactions are not subject to this timeout." (same sentence in both).
   - "Setting transaction_timeout in postgresql.conf is not recommended because it would affect all sessions."
5. **PostgreSQL 19, PREPARE TRANSACTION** — https://www.postgresql.org/docs/19/sql-prepare-transaction.html
   - "It is unwise to leave transactions in the prepared state for a long time." The transaction "continues to hold
     whatever locks it held".
6. **PostgreSQL 18, pg_upgrade** — https://www.postgresql.org/docs/18/pgupgrade.html
   - `--no-statistics`: "Do not restore statistics from the old cluster into the new cluster."
   - Statistics: pg_upgrade "will transfer most optimizer statistics … This does not transfer all statistics, such
     as those created explicitly with CREATE STATISTICS, custom statistics added by an extension, or statistics
     collected by the cumulative statistics system."
   - "First, use vacuumdb --all --analyze-in-stages --missing-stats-only to quickly generate minimal optimizer
     statistics for relations without any. Then, use vacuumdb --all --analyze-only to ensure all relations have
     updated cumulative statistics for triggering vacuum and analyze."
7. **PostgreSQL 18, vacuumdb** — https://www.postgresql.org/docs/18/app-vacuumdb.html
   - `--missing-stats-only`: "Only analyze relations that are missing statistics for a column, index expression, or
     extended statistics object." With `--analyze-in-stages` it "prevents vacuumdb from temporarily replacing existing
     statistics with ones generated with lower statistics targets".
   - `--analyze-in-stages`: "Run three stages of analyze; the first stage uses the lowest possible statistics target".
8. **PostgreSQL 18, E.7 Release 18** (release date 2025-09-25) — https://www.postgresql.org/docs/18/release-18.html
   - "pg_upgrade now retains optimizer statistics." "Allow pg_upgrade to preserve optimizer statistics … Extended
     statistics are not preserved. Also add pg_upgrade option --no-statistics".
   - "Change initdb default to enable data checksums … pg_upgrade requires matching cluster checksum settings, so this
     new option [--no-data-checksums] can be useful to upgrade non-checksum old clusters."
   - "Add vacuumdb option --missing-stats-only".
   - "Allow the specification of non-overlapping PRIMARY KEY, UNIQUE, and foreign key constraints … specified by
     WITHOUT OVERLAPS for PRIMARY KEY and UNIQUE".
   - "Allow ALTER TABLE to set the NOT VALID attribute of NOT NULL constraints"; "Store column NOT NULL specifications
     in pg_constraint".
9. **PostgreSQL 12, Release 12** (release date 2019-10-03) — https://www.postgresql.org/docs/12/release-12.html
   - "Allow ALTER TABLE ... SET NOT NULL to avoid unnecessary table scans … This can be optimized when the table's
     column constraints can be recognized as disallowing nulls."
