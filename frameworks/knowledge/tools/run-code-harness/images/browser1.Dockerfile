# Probe image for runtime browser1 (frameworks/knowledge/research-agent.design.md §3.6): Playwright 1.66.1 with its
# Chromium headless shell, next to the app stack of next16 and nestauth1 at the same versions (next 16.5.2, react 19.3.1,
# react-dom 19.3.1, @nestjs/authentication 1.0.0 on NestJS 12.6.3), so one probe can start a Next.js app and an API and
# drive them with a browser on loopback. Built once with network access:
#   docker build -t kb-probe-browser1:1.66.1 - < browser1.Dockerfile
# It is not built on next16 or nestauth1: those are Alpine (musl), and Playwright's browsers do not support musl. Debian
# 12 (bookworm) is a supported system. `--with-deps` installs the libraries and fonts the browser needs; `--only-shell`
# installs only the headless shell that headless launches use. The browser lives in /opt/kb/ms-playwright, outside
# HOME (/tmp at run time). /node_modules links to the packages, so the probe requires them by name.
FROM node:24.22.1-bookworm-slim
WORKDIR /opt/kb
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/kb/ms-playwright
RUN npm install --no-fund --no-audit --save-exact next@16.5.2 react@19.3.1 react-dom@19.3.1 \
    @nestjs/authentication@1.0.0 @nestjs/common@12.6.3 @nestjs/core@12.6.3 @nestjs/platform-express@12.6.3 \
    reflect-metadata@0.2.2 rxjs@7.8.2 playwright@1.66.1 \
 && npx playwright install --with-deps --only-shell chromium \
 && rm -rf /var/lib/apt/lists/* /root/.npm \
 && node -e "for (const p of ['next','react','@nestjs/authentication','@nestjs/core','playwright']) console.log(p, require('./node_modules/' + p + '/package.json').version)" \
 && node -e "require('playwright').chromium.launch().then(async (b) => { console.log('chromium', b.version()); await b.close(); })"
RUN ln -s /opt/kb/node_modules /node_modules
ENV HOME=/tmp NEXT_TELEMETRY_DISABLED=1
