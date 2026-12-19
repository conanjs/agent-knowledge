# Probe image for runtime typeorm1 (frameworks/knowledge/research-agent.design.md §3.6): TypeORM 1.1.4 and pg 8.23.1 on
# Node 24.22.1, with a PostgreSQL 18.7 server in the same image. Built once with network access:
#   docker build -t kb-probe-typeorm1:1.1.4-pg18.7 - < typeorm1.Dockerfile
# The runtime's command is `kb-with-postgres node <probe>`: it creates a throw-away cluster in /tmp as the probe's user
# (superuser postgres, trust authentication, no TCP port), starts the server on the Unix socket /tmp/.s.PGSQL.5432, then
# runs the probe, which connects with host '/tmp'. The server stops with the container. /node_modules links to the
# packages, so the probe requires them by name.
FROM node:24.22.1-bookworm-slim AS node

FROM postgres:18.7
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm
WORKDIR /opt/kb
RUN npm install --no-fund --no-audit --save-exact typeorm@1.1.4 pg@8.23.1 \
 && node -e "for (const p of ['typeorm','pg']) console.log(p, require('./node_modules/' + p + '/package.json').version)" && postgres --version
RUN ln -s /opt/kb/node_modules /node_modules
RUN printf '%s\n' '#!/bin/sh' \
  'initdb -D /tmp/pg -U postgres --auth=trust --no-sync -E UTF8 >/tmp/initdb.log 2>&1 || { cat /tmp/initdb.log >&2; exit 1; }' \
  "pg_ctl -D /tmp/pg -l /tmp/pg.log -w -o \"-k /tmp -c listen_addresses='' -c fsync=off -c shared_buffers=16MB\" start >/dev/null || { cat /tmp/pg.log >&2; exit 1; }" \
  'exec "$@"' > /usr/local/bin/kb-with-postgres && chmod 755 /usr/local/bin/kb-with-postgres
ENV HOME=/tmp
ENTRYPOINT []
