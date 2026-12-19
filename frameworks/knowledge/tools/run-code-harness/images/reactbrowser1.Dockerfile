# Probe image for runtime reactbrowser1 (frameworks/knowledge/research-agent.design.md §3.6): browser1's stack (Playwright
# 1.66.1 with its Chromium headless shell, next 16.5.2, react 19.3.1, react-dom 19.3.1, on node:24.22.1-bookworm-slim)
# plus the React libraries whose knowledge/react/ worked examples need a browser: @tanstack/react-query 5.108.9,
# @reduxjs/toolkit 2.16.0 with react-redux 9.3.1 (RTK Query's React hooks need it), @mui/material and
# @mui/material-nextjs 9.6.0 with @emotion/react 11.14.0, @emotion/styled 11.14.1 and @emotion/cache 11.14.0, and
# @mantine/core and @mantine/hooks 9.9.1, the versions of reactlibs1. It extends the browser1 image (Debian 12, which
# Playwright supports; reactlibs1 is Alpine, which it does not), so build that first. Built once with network access:
#   docker build -t kb-probe-reactbrowser1:1.0.0 - < reactbrowser1.Dockerfile
# /node_modules already links to /opt/kb/node_modules, so a probe requires the packages by name; probes then run in it
# with --network none.
FROM kb-probe-browser1:1.66.1
RUN npm install --no-fund --no-audit --save-exact @tanstack/react-query@5.108.9 @reduxjs/toolkit@2.16.0 \
    react-redux@9.3.1 @mui/material@9.6.0 @mui/material-nextjs@9.6.0 @emotion/react@11.14.0 @emotion/styled@11.14.1 \
    @emotion/cache@11.14.0 @mantine/core@9.9.1 @mantine/hooks@9.9.1 \
 && rm -rf /tmp/.npm /root/.npm \
 && node -e "for (const p of ['next','react','react-dom','playwright','@tanstack/react-query','@reduxjs/toolkit','react-redux','@mui/material','@mui/material-nextjs','@emotion/react','@mantine/core']) console.log(p, require('./node_modules/' + p + '/package.json').version)" \
 && node -e "require('playwright').chromium.launch().then(async (b) => { console.log('chromium', b.version()); await b.close(); })"
