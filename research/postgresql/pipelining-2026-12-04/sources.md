# Sources for T-132 (retrieved 2026-12-04)

Quotes are short excerpts.

1. **PostgreSQL 18, libpq 32.5 Pipeline Mode** — https://www.postgresql.org/docs/18/libpq-pipeline-mode.html
   - "multiple queries/results can be sent/received in a single network transaction"; uses more memory on client and server.
   - 32.5.1: in pipeline mode "command strings containing multiple SQL commands are disallowed, and so is `COPY`"; `PQsendQuery` disallowed (simple query protocol); `PQexec` is an error.
   - Non-blocking mode recommended: in blocking mode "it is possible for a client/server deadlock to occur".
   - 32.5.1.3: `PGRES_PIPELINE_ABORTED` for each remaining queued operation; sync result `PGRES_PIPELINE_SYNC`; implicit transaction: executed operations rolled back, later ones skipped; multiple explicit transactions: those committed before the error stay committed, the current one is aborted, later operations skipped.
   - Note: "The client must not assume that work is committed when it sends a COMMIT".
   - 32.5.2: `PQpipelineSync` sends a sync and flushes; `PQsendFlushRequest` flushes the server's output without a sync point.
   - 32.5.3: most useful when "network latency ('ping time') is high"; many small INSERT/UPDATE/DELETE.
2. **PostgreSQL 18, 54.2 Message Flow (54.2.3 Extended Query, 54.2.4 Pipelining)** — https://www.postgresql.org/docs/18/protocol-flow.html
   - Parse, Bind, Execute; Sync closes the current transaction if not inside BEGIN/COMMIT, "commit if no error, or roll back if error"; "Sync does not cause a transaction block opened with BEGIN to be closed."
   - On error the backend "reads and discards messages until a Sync is reached", then ReadyForQuery.
   - 54.2.4: implicit transaction block until Sync; "Independently-committable segments of the pipeline can be separated by Sync messages"; commands that cannot run in a transaction block fail "unless it is the first command after a Sync"; count ReadyForQuery messages, not command completions.
3. **psycopg 3, Pipeline mode support** — https://www.psycopg.org/psycopg3/docs/advanced/pipeline.html
   - `with conn.pipeline():`; sync points on `Pipeline.sync()`, `commit()`/`rollback()`, block exit; fetch "only flushes the query but doesn't issue a Sync".
   - After an error, skipped commands raise `PipelineAborted`; the line raising the error "is somewhat arbitrary".
   - Autocommit still uses an implicit transaction until Sync.
   - `executemany()` uses pipeline mode since 3.1; needs libpq 14 or later (`Pipeline.is_supported()`); described as experimental.
