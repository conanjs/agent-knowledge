# Probe image for runtime next16 (frameworks/knowledge/research-agent.design.md §3.6): next 16.5.2, react 19.3.1 and
# react-dom 19.3.1 on Node 24.22.1, enough for `next build` and `next start`. Built once with network access:
#   docker build -t kb-probe-next16:16.5.2 - < next16.Dockerfile
# A probe is a Node script that writes an app under /tmp (the only writable place), links its node_modules to
# /opt/kb/node_modules and runs /opt/kb/node_modules/.bin/next; probes then run in it with --network none.
FROM node:24.22.1-alpine
WORKDIR /opt/kb
RUN npm install --no-fund --no-audit --save-exact next@16.5.2 react@19.3.1 react-dom@19.3.1 \
 && node -e "for (const p of ['next','react','react-dom']) console.log(p, require(p + '/package.json').version)"
ENV HOME=/tmp NEXT_TELEMETRY_DISABLED=1
